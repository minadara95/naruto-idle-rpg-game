// Real-Time Auto-Battle Engine (Canvas 2D, Retro Pixel Style)
import {
  HERO_MAP,
  RARITY_META,
  STAGE_CHAPTERS,
  ENEMY_TYPES,
  getHeroStats,
  rollGear,
} from "./data.js";
import { audio } from "./audio.js";

const AVATAR_CACHE = {};
function getAvatar(heroId) {
  if (!AVATAR_CACHE[heroId]) {
    const img = new Image();
    img.src = HERO_MAP[heroId].avatar;
    AVATAR_CACHE[heroId] = img;
  }
  return AVATAR_CACHE[heroId];
}

export class BattleEngine {
  constructor(canvas, getState, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.getState = getState;
    this.cb = callbacks; // { onLog, onBanner, onCutin, onHudUpdate, onWaveEnd, onReward }

    this.mode = "stage"; // "stage" | "tower"
    this.wave = 1;
    this.maxWaves = 3;
    this.running = true;
    this.pausedTimer = 0;
    this.shake = 0;
    this.time = 0;

    this.allies = [];
    this.enemies = [];
    this.effects = [];
    this.particles = [];
    this.floats = [];
    this.buffPartyAtkTimer = 0;

    this.rafId = null;
    this.lastFrame = 0;
    this.hudAccum = 0;
  }

  start() {
    this.spawnEncounter(true);
    this.lastFrame = performance.now();
    const loop = (now) => {
      const rawDt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      const state = this.getState();
      const dt = rawDt * (state.speed || 1);
      this.update(dt, rawDt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  setMode(mode) {
    this.mode = mode;
    this.wave = 1;
    this.spawnEncounter(true);
    this.cb.onHudUpdate?.();
  }

  retry() {
    this.wave = 1;
    this.spawnEncounter(true);
  }

  syncAllies() {
    // Called when party or upgrades change; refreshes ally roster cleanly
    const state = this.getState();
    const slotCoords = this.getAllySlots();
    this.allies = state.party.slice(0, 5).map((heroId, idx) => {
      const hero = HERO_MAP[heroId];
      const stats = getHeroStats(heroId, state);
      const pos = slotCoords[idx] || { x: 80, y: 170 };
      const existing = this.allies.find(a => a.id === heroId);
      const hpRatio = existing ? Math.max(0.25, existing.hp / Math.max(1, existing.maxHp)) : 1;
      return {
        id: heroId,
        hero,
        name: hero.shortName,
        side: "ally",
        role: hero.role,
        rarity: hero.rarity,
        baseX: pos.x,
        baseY: pos.y,
        x: pos.x,
        y: pos.y,
        lunge: 0,
        maxHp: stats.hp,
        hp: existing ? Math.round(stats.hp * hpRatio) : stats.hp,
        shield: existing ? existing.shield : 0,
        atk: stats.atk,
        def: stats.def,
        spd: stats.spd,
        crit: stats.crit,
        critDmg: stats.critDmg,
        pen: stats.pen,
        heal: stats.heal,
        chakra: existing ? existing.chakra : 30 + idx * 8,
        atkTimer: 0.4 + Math.random() * 0.5,
        cd1: 2.2 + Math.random() * 1.2,
        cd2: 4.5 + Math.random() * 2.0,
        hitFlash: 0,
        burnTimer: 0,
        dead: false,
      };
    });
  }

  getAllySlots() {
    // 2 frontline (Tank/Melee) + 3 backline (Ranged/Support)
    return [
      { x: 118, y: 168 }, // slot 0 (front top)
      { x: 126, y: 226 }, // slot 1 (front bot)
      { x: 64,  y: 152 }, // slot 2 (back top)
      { x: 58,  y: 204 }, // slot 3 (back mid)
      { x: 68,  y: 252 }, // slot 4 (back bot)
    ];
  }

  getEnemySlots() {
    return [
      { x: 300, y: 168 },
      { x: 294, y: 226 },
      { x: 356, y: 154 },
      { x: 362, y: 204 },
      { x: 352, y: 252 },
    ];
  }

  spawnEncounter(resetAllies = false) {
    const state = this.getState();
    if (resetAllies || this.allies.length === 0) {
      this.allies = [];
      this.syncAllies();
      this.allies.forEach(a => { a.hp = a.maxHp; a.shield = 0; a.dead = false; a.chakra = 35; });
    } else {
      // Partial heal between waves
      this.allies.forEach(a => {
        if (!a.dead) {
          a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.18));
          a.chakra = Math.min(100, a.chakra + 15);
        }
      });
    }

    this.effects = [];
    this.buffPartyAtkTimer = 0;
    const isTower = this.mode === "tower";
    const levelIndex = isTower ? state.towerFloor * 2.2 : state.stage;
    this.maxWaves = isTower ? 1 : 3;
    const isBossWave = isTower || (this.wave === this.maxWaves && state.stage % 2 === 0);

    const scale = Math.pow(1.21, levelIndex - 1) * (isTower ? 1.18 : 1.0);
    const enemySlots = this.getEnemySlots();

    const count = isBossWave ? 4 : Math.min(5, 2 + Math.floor(this.wave / 1) );
    this.enemies = [];
    for (let i = 0; i < count; i++) {
      const isBoss = isBossWave && i === 0;
      const typePool = isBoss ? ENEMY_TYPES.filter(e => e.isBoss) : ENEMY_TYPES.filter(e => !e.isBoss);
      const t = typePool[Math.floor((levelIndex + i * 3) % typePool.length)];
      const hpMult = isBoss ? 3.2 : 0.95 + i * 0.08;
      const atkMult = isBoss ? 1.45 : 0.85;
      const maxHp = Math.round(780 * scale * hpMult);
      const pos = enemySlots[i] || { x: 320, y: 190 };
      this.enemies.push({
        id: `e_${this.wave}_${i}`,
        name: isBoss ? `BOSS: ${t.name}` : t.name,
        side: "enemy",
        isBoss,
        type: t,
        baseX: pos.x,
        baseY: pos.y,
        x: pos.x,
        y: pos.y,
        lunge: 0,
        maxHp,
        hp: maxHp,
        shield: 0,
        atk: Math.round(58 * scale * atkMult),
        def: Math.round(28 * scale * (isBoss ? 1.3 : 1)),
        spd: isBoss ? 86 : 78 + (i % 3) * 8,
        crit: isBoss ? 14 : 6,
        critDmg: 145,
        pen: isBoss ? 10 : 0,
        atkTimer: 0.7 + Math.random() * 0.8,
        hitFlash: 0,
        burnTimer: 0,
        burnDmg: 0,
        dead: false,
      });
    }
    this.pausedTimer = 0.25;
    this.cb.onHudUpdate?.();
  }

  triggerManualUlt(heroId) {
    const unit = this.allies.find(a => a.id === heroId && !a.dead);
    if (!unit || unit.chakra < 100) return false;
    this.castUltimate(unit);
    return true;
  }

  update(dt, rawDt) {
    this.time += rawDt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - rawDt * 18);
    if (this.buffPartyAtkTimer > 0) this.buffPartyAtkTimer = Math.max(0, this.buffPartyAtkTimer - dt);

    // Update particles & floating text
    this.particles = this.particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      return p.life > 0;
    });
    this.floats = this.floats.filter(f => {
      f.life -= rawDt;
      f.y -= 28 * rawDt;
      return f.life > 0;
    });
    this.effects = this.effects.filter(fx => {
      fx.life -= rawDt;
      if (fx.moveTo) {
        fx.x += (fx.tx - fx.x) * Math.min(1, rawDt * 9);
        fx.y += (fx.ty - fx.y) * Math.min(1, rawDt * 9);
      }
      return fx.life > 0;
    });

    if (this.pausedTimer > 0) {
      this.pausedTimer -= rawDt;
      return;
    }

    const aliveAllies = this.allies.filter(u => !u.dead);
    const aliveEnemies = this.enemies.filter(u => !u.dead);

    if (aliveEnemies.length === 0) {
      this.handleVictory();
      return;
    }
    if (aliveAllies.length === 0) {
      this.handleDefeat();
      return;
    }

    const state = this.getState();

    // Update Allies
    aliveAllies.forEach(u => {
      if (u.hitFlash > 0) u.hitFlash -= rawDt;
      if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - rawDt * 5);
      u.x = u.baseX + u.lunge * 48;
      u.chakra = Math.min(100, u.chakra + dt * 4.5);

      if (state.autoUlt && u.chakra >= 100) {
        this.castUltimate(u);
        return;
      }

      u.cd1 -= dt;
      u.cd2 -= dt;
      if (u.cd2 <= 0) {
        const sk = u.hero.skills[1];
        u.cd2 = sk.cd;
        this.castSkill(u, sk);
        return;
      }
      if (u.cd1 <= 0) {
        const sk = u.hero.skills[0];
        u.cd1 = sk.cd;
        this.castSkill(u, sk);
        return;
      }

      u.atkTimer -= dt * (u.spd / 100);
      if (u.atkTimer <= 0) {
        u.atkTimer = 1.25;
        const target = this.pickTarget(aliveEnemies);
        if (target) {
          u.lunge = u.role === "melee" || u.role === "tank" ? 1 : 0.35;
          u.chakra = Math.min(100, u.chakra + 12);
          this.dealDamage(u, target, 1.0, u.role === "ranged" ? "bolt" : "slash");
        }
      }
    });

    // Update Enemies
    aliveEnemies.forEach(e => {
      if (e.hitFlash > 0) e.hitFlash -= rawDt;
      if (e.lunge > 0) e.lunge = Math.max(0, e.lunge - rawDt * 5);
      e.x = e.baseX - e.lunge * 46;

      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        if (Math.random() < dt * 2.2) {
          this.applyRawDamage(e, Math.max(1, e.burnDmg), false, "#fb923c");
        }
      }

      e.atkTimer -= dt * (e.spd / 100);
      if (e.atkTimer <= 0) {
        e.atkTimer = e.isBoss ? 1.55 : 1.75;
        const target = this.pickEnemyTarget(aliveAllies);
        if (target) {
          e.lunge = 0.8;
          this.dealDamage(e, target, e.isBoss ? 1.2 : 1.0, "enemy_slash");
        }
      }
    });

    this.hudAccum += rawDt;
    if (this.hudAccum > 0.12) {
      this.hudAccum = 0;
      this.cb.onHudUpdate?.();
    }
  }

  pickTarget(list) {
    if (!list.length) return null;
    // Prefer frontline (lowest x)
    return list.slice().sort((a, b) => a.baseX - b.baseX)[0];
  }

  pickEnemyTarget(allies) {
    if (!allies.length) return null;
    // Taunt/Tank preference
    const tank = allies.find(a => a.role === "tank");
    if (tank && Math.random() < 0.62) return tank;
    return allies[Math.floor(Math.random() * allies.length)];
  }

  castSkill(u, sk) {
    const aliveAllies = this.allies.filter(a => !a.dead);
    const aliveEnemies = this.enemies.filter(e => !e.dead);
    if (!aliveEnemies.length) return;

    u.chakra = Math.min(100, u.chakra + 16);
    u.lunge = 0.7;

    if (sk.effect === "heal_party") {
      const healAmt = Math.round(u.atk * sk.power * (1 + (u.heal || 0) / 100));
      aliveAllies.forEach(a => {
        a.hp = Math.min(a.maxHp, a.hp + healAmt);
        this.spawnFloat(a.x, a.y - 26, `+${healAmt}`, "#4ade80", false);
        this.spawnBurst(a.x, a.y, "#4ade80", 7);
      });
      audio.heal();
      this.cb.onLog?.(`${u.name} casts ${sk.name} (+${healAmt} HP)`, "heal");
    } else if (sk.effect === "shield_party") {
      aliveAllies.forEach(a => {
        const sh = Math.round(a.maxHp * sk.power);
        a.shield += sh;
        this.spawnFloat(a.x, a.y - 26, `SHD +${sh}`, "#7dd3fc", false);
        this.spawnBurst(a.x, a.y, "#7dd3fc", 6);
      });
      this.cb.onLog?.(`${u.name} casts ${sk.name}! Party shielded.`, "heal");
    } else if (sk.effect === "shield_self") {
      const sh = Math.round(u.maxHp * sk.power);
      u.shield += sh;
      this.spawnFloat(u.x, u.y - 26, `SHD +${sh}`, "#7dd3fc", false);
      this.spawnBurst(u.x, u.y, "#7dd3fc", 8);
    } else if (sk.effect === "multi") {
      const hits = sk.hits || 2;
      for (let i = 0; i < hits; i++) {
        const t = aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
        if (t) this.dealDamage(u, t, sk.power, sk.fx);
      }
      this.cb.onLog?.(`${u.name} uses ${sk.name}!`);
    } else if (sk.effect === "aoe" || sk.effect === "aoe_burn") {
      aliveEnemies.forEach(t => {
        this.dealDamage(u, t, sk.power, sk.fx);
        if (sk.effect === "aoe_burn") {
          t.burnTimer = 4.0;
          t.burnDmg = Math.round(u.atk * 0.35);
        }
      });
      this.cb.onLog?.(`${u.name} casts ${sk.name}!`, "crit");
    } else {
      const t = this.pickTarget(aliveEnemies);
      if (t) this.dealDamage(u, t, sk.power, sk.fx);
      this.cb.onLog?.(`${u.name} hits with ${sk.name}!`);
    }
  }

  castUltimate(u) {
    const sk = u.hero.skills[3];
    u.chakra = 0;
    const aliveAllies = this.allies.filter(a => !a.dead);
    const aliveEnemies = this.enemies.filter(e => !e.dead);
    if (!aliveEnemies.length) return;

    audio.ult();
    this.shake = 10;
    this.cb.onCutin?.(u.hero.name, sk.name, sk.img);
    this.cb.onLog?.(`⚡ ${u.name}: ${sk.name.toUpperCase()}!`, "ult");

    if (sk.effect === "aoe_buff") {
      this.buffPartyAtkTimer = 6.0;
    }
    if (sk.effect === "heal_and_smash") {
      aliveAllies.forEach(a => {
        const h = Math.round(a.maxHp * 0.25);
        a.hp = Math.min(a.maxHp, a.hp + h);
        this.spawnFloat(a.x, a.y - 26, `+${h}`, "#4ade80", false);
      });
    }
    if (sk.effect === "shield_party") {
      aliveAllies.forEach(a => {
        const sh = Math.round(a.maxHp * 0.38);
        a.shield += sh;
        this.spawnFloat(a.x, a.y - 26, `WALL +${sh}`, "#4ade80", false);
      });
    }

    aliveEnemies.forEach(t => {
      this.dealDamage(u, t, sk.power, sk.fx, true);
      if (sk.effect === "aoe_burn") {
        t.burnTimer = 5.5;
        t.burnDmg = Math.round(u.atk * 0.55);
      }
      if (sk.effect === "aoe_debuff") {
        t.def = Math.max(5, Math.round(t.def * 0.72));
      }
    });
    this.cb.onHudUpdate?.();
  }

  dealDamage(attacker, target, mult = 1.0, fxType = "slash", isUlt = false) {
    if (target.dead) return;
    let atk = attacker.atk;
    if (attacker.side === "ally" && this.buffPartyAtkTimer > 0) atk *= 1.25;
    const isCrit = Math.random() * 100 < (attacker.crit || 0);
    const penFactor = 1 - Math.min(0.8, (attacker.pen || 0) / 100);
    const effDef = target.def * penFactor;
    const dmgReduction = 100 / (100 + effDef * 0.9);
    let dmg = Math.max(8, Math.round(atk * mult * dmgReduction * (0.9 + Math.random() * 0.2)));
    if (isCrit) dmg = Math.round(dmg * ((attacker.critDmg || 160) / 100));

    // Spawn visual FX
    this.spawnEffect(fxType, attacker.x, attacker.y, target.x, target.y, isUlt);
    if (isCrit || isUlt) {
      this.shake = Math.max(this.shake, isUlt ? 9 : 4);
      audio.hit(true);
    } else if (attacker.side === "ally") {
      audio.hit(false);
    }

    this.applyRawDamage(target, dmg, isCrit, attacker.side === "ally" ? (isCrit ? "#fbbf24" : "#fff") : "#ff5c5c");
  }

  applyRawDamage(target, dmg, isCrit, color) {
    if (target.dead) return;
    let rem = dmg;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, rem);
      target.shield -= absorbed;
      rem -= absorbed;
    }
    target.hp -= rem;
    target.hitFlash = 0.14;
    this.spawnFloat(target.x + (Math.random() - 0.5) * 16, target.y - 26, isCrit ? `${dmg}!` : `${dmg}`, color, isCrit);
    this.spawnBurst(target.x, target.y, color, isCrit ? 9 : 4);

    if (target.hp <= 0) {
      target.hp = 0;
      target.dead = true;
      this.spawnBurst(target.x, target.y, "#f8fafc", 14);
    }
  }

  handleVictory() {
    const state = this.getState();
    if (this.mode === "tower") {
      const fl = state.towerFloor;
      const gems = 80 + fl * 20;
      const ore = 6 + Math.floor(fl * 1.5);
      const ryo = 500 + fl * 220;
      state.towerFloor += 1;
      state.gems += gems;
      state.ore += ore;
      state.ryo += ryo;
      audio.victory();
      this.cb.onBanner?.(`FLOOR ${fl} CLEARED!`);
      this.cb.onLog?.(`Tower Fl.${fl} cleared! +${gems}💎 +${ore}⛏`, "win");
      this.cb.onReward?.({ tower: true });
      this.mode = "stage";
      this.wave = 1;
      this.pausedTimer = 1.4;
      setTimeout(() => this.spawnEncounter(true), 1200);
      return;
    }

    // Stage wave progression
    if (this.wave < this.maxWaves) {
      this.wave += 1;
      const ryo = Math.round(90 * Math.pow(1.18, state.stage - 1));
      const exp = Math.round(75 * Math.pow(1.17, state.stage - 1));
      state.ryo += ryo;
      state.exp += exp;
      this.spawnEncounter(false);
    } else {
      const clearedStage = state.stage;
      const ryo = Math.round(280 * Math.pow(1.2, clearedStage - 1));
      const exp = Math.round(240 * Math.pow(1.18, clearedStage - 1));
      const gems = 25 + (clearedStage % 3 === 0 ? 45 : 0);
      const ore = clearedStage % 2 === 0 ? 3 : 1;
      state.ryo += ryo;
      state.exp += exp;
      state.gems += gems;
      state.ore += ore;
      state.stage += 1;
      if (state.stage > state.maxStage) state.maxStage = state.stage;

      let gearMsg = "";
      if (clearedStage % 3 === 0) {
        const g = rollGear(["weapon", "headband", "vest", "accessory", "relic"][Math.floor(Math.random() * 5)]);
        state.inventoryGear.push(g);
        gearMsg = ` + ${g.rarity} ${g.name}`;
      }
      audio.victory();
      this.cb.onBanner?.(`STAGE ${clearedStage} CLEAR!`);
      this.cb.onLog?.(`Cleared Stage ${clearedStage}! +${ryo}🪙 +${gems}💎${gearMsg}`, "win");
      this.wave = 1;
      this.pausedTimer = 1.25;
      this.cb.onReward?.({ stage: clearedStage });
      this.spawnEncounter(true);
    }
  }

  handleDefeat() {
    this.cb.onBanner?.("DEFEAT · RETRYING");
    this.cb.onLog?.("Party defeated! Upgrade heroes or equip gear.", "crit");
    this.pausedTimer = 1.5;
    if (this.mode === "tower") {
      this.mode = "stage";
    }
    this.wave = 1;
    setTimeout(() => this.spawnEncounter(true), 1200);
  }

  spawnEffect(fx, x0, y0, x1, y1, isUlt) {
    const colors = {
      rasengan: "#38bdf8", shuriken: "#7dd3fc", chidori: "#e0f2fe", lightning: "#60a5fa",
      fireball: "#ff6b1a", amaterasu: "#1e1b4b", wood: "#4ade80", earth: "#d97706",
      bugs: "#34d399", fang: "#fde68a", trigram: "#c084fc", lions: "#60a5fa",
      kamui: "#7e22ce", kyuubi: "#ff5c00", sakura: "#f472b6", bolt: "#38bdf8",
    };
    this.effects.push({
      fx,
      x: fx === "bolt" || fx === "fireball" || fx === "shuriken" ? x0 : x1,
      y: fx === "bolt" || fx === "fireball" || fx === "shuriken" ? y0 : y1,
      tx: x1,
      ty: y1,
      moveTo: fx === "bolt" || fx === "fireball" || fx === "shuriken",
      color: colors[fx] || "#fff",
      life: isUlt ? 0.55 : 0.28,
      maxLife: isUlt ? 0.55 : 0.28,
      big: isUlt,
    });
  }

  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        g: 180,
        color,
        size: 2 + Math.floor(Math.random() * 3),
        life: 0.25 + Math.random() * 0.25,
      });
    }
  }

  spawnFloat(x, y, text, color, big) {
    this.floats.push({ x, y, text, color, big, life: big ? 0.95 : 0.7 });
  }

  render() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const state = this.getState();
    const chapIdx = this.mode === "tower"
      ? (state.towerFloor % STAGE_CHAPTERS.length)
      : Math.floor((state.stage - 1) / 3) % STAGE_CHAPTERS.length;
    const chap = STAGE_CHAPTERS[chapIdx];

    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 140);
    skyGrad.addColorStop(0, chap.sky[0]);
    skyGrad.addColorStop(1, chap.sky[1]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, 140);

    // Distant retro clouds / moon
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    const cx1 = (this.time * 8) % (W + 80) - 40;
    const cx2 = (this.time * 5 + 210) % (W + 80) - 40;
    ctx.fillRect(cx1, 22, 46, 12);
    ctx.fillRect(cx1 + 10, 14, 24, 10);
    ctx.fillRect(cx2, 44, 52, 12);
    ctx.fillRect(cx2 + 8, 36, 26, 10);

    // Midground silhouettes (Konoha cliff / trees / mountains)
    ctx.fillStyle = chap.accent;
    for (let i = 0; i < 10; i++) {
      const mx = i * 48 - 10;
      const mh = 26 + ((i * 19) % 34);
      ctx.fillRect(mx, 130 - mh, 50, mh + 10);
    }
    if (chap.bg === "konoha") {
      // Iconic stylized Hokage cliff faces
      ctx.fillStyle = "#8f6f4c";
      ctx.fillRect(70, 74, 280, 62);
      ctx.fillStyle = "#a98660";
      for (let f = 0; f < 4; f++) {
        ctx.fillRect(92 + f * 62, 84, 34, 30);
        ctx.fillStyle = "#4b3824";
        ctx.fillRect(98 + f * 62, 94, 8, 6);
        ctx.fillRect(112 + f * 62, 94, 8, 6);
        ctx.fillStyle = "#a98660";
      }
    }

    // Battlefield ground
    ctx.fillStyle = chap.ground;
    ctx.fillRect(0, 132, W, H - 132);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 132, W, 6);
    // Pixel lane stripes
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(0, 180, W, 2);
    ctx.fillRect(0, 232, W, 2);

    // Sort units by Y for pseudo-depth
    const allUnits = [...this.allies, ...this.enemies].sort((a, b) => a.baseY - b.baseY);
    allUnits.forEach(u => {
      if (u.dead) return;
      if (u.side === "ally") this.drawAlly(ctx, u);
      else this.drawEnemy(ctx, u);
    });

    // Effects
    this.effects.forEach(fx => {
      const a = fx.life / fx.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      const r = (fx.big ? 38 : 20) * (1.2 - a * 0.5);
      if (fx.fx === "chidori" || fx.fx === "lightning") {
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = fx.big ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(fx.x - 16, fx.y - 26);
        ctx.lineTo(fx.x + 4, fx.y - 8);
        ctx.lineTo(fx.x - 6, fx.y + 6);
        ctx.lineTo(fx.x + 14, fx.y + 20);
        ctx.stroke();
      } else if (fx.fx === "kamui") {
        ctx.strokeStyle = "#c084fc";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#090412";
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    });

    // Particles
    this.particles.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    });

    // Floating damage numbers
    this.floats.forEach(f => {
      ctx.font = f.big ? "bold 13px 'Press Start 2P', monospace" : "bold 10px 'Press Start 2P', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#000";
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    });

    ctx.restore();
  }

  drawAlly(ctx, u) {
    const bob = Math.sin(this.time * 5 + u.baseY) * 2.5;
    const x = Math.round(u.x);
    const y = Math.round(u.y + bob);
    const size = 40;
    const rm = RARITY_META[u.rarity] || RARITY_META.R;

    // Ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(x, u.baseY + 20, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chakra ready glow
    if (u.chakra >= 100) {
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 3;
      ctx.strokeRect(x - size / 2 - 3, y - size / 2 - 3, size + 6, size + 6);
    }

    // Frame + Portrait
    ctx.fillStyle = rm.bg;
    ctx.fillRect(x - size / 2 - 2, y - size / 2 - 2, size + 4, size + 4);
    const img = getAvatar(u.id);
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    } else {
      ctx.fillStyle = u.hero.color;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
    ctx.strokeStyle = rm.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - size / 2 - 1, y - size / 2 - 1, size + 2, size + 2);

    if (u.hitFlash > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
    if (u.shield > 0) {
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2;
      ctx.strokeRect(x - size / 2 - 3, y - size / 2 - 3, size + 6, size + 6);
    }

    // HP Bar
    this.drawBar(ctx, x - 20, y - 28, 40, 5, u.hp / u.maxHp, "#4ade80");
    // Chakra Bar
    this.drawBar(ctx, x - 20, y - 22, 40, 3, u.chakra / 100, u.chakra >= 100 ? "#fbbf24" : "#38bdf8");
  }

  drawEnemy(ctx, e) {
    const bob = Math.sin(this.time * 4.5 + e.baseX) * 2.5;
    const x = Math.round(e.x);
    const y = Math.round(e.y + bob);
    const sc = e.type.scale;
    const w = Math.round(30 * sc);
    const h = Math.round(38 * sc);

    // Ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(x, e.baseY + 20, 16 * sc, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Procedural pixel enemy shinobi
    ctx.fillStyle = e.type.body; // Cloak/body
    ctx.fillRect(x - w / 2, y - h / 6, w, h * 0.65);
    if (e.isBoss) {
      // Akatsuki-style red cloud accent
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(x - 6, y + 2, 10, 6);
      ctx.fillRect(x + 4, y + 10, 8, 5);
    }
    // Head
    ctx.fillStyle = "#e2c2a2";
    ctx.fillRect(x - 10 * sc, y - h / 2, 20 * sc, 16 * sc);
    // Hair/hood
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(x - 11 * sc, y - h / 2 - 4, 22 * sc, 8 * sc);
    // Headband
    ctx.fillStyle = e.type.band;
    ctx.fillRect(x - 10 * sc, y - h / 2 + 2, 20 * sc, 4 * sc);
    // Eyes
    ctx.fillStyle = e.isBoss ? "#ff2a2a" : "#0f172a";
    ctx.fillRect(x - 7 * sc, y - h / 2 + 8 * sc, 4 * sc, 3 * sc);
    ctx.fillRect(x + 1 * sc, y - h / 2 + 8 * sc, 4 * sc, 3 * sc);

    if (e.hitFlash > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
    }

    // Boss crown
    if (e.isBoss) {
      ctx.font = "bold 9px 'Press Start 2P', monospace";
      ctx.fillStyle = "#fbbf24";
      ctx.textAlign = "center";
      ctx.fillText("BOSS", x, y - h / 2 - 14);
    }

    // HP bar
    const bw = e.isBoss ? 52 : 36;
    this.drawBar(ctx, x - bw / 2, y - h / 2 - 10, bw, 5, e.hp / e.maxHp, e.isBoss ? "#ff4d4d" : "#fb7185");
  }

  drawBar(ctx, x, y, w, h, ratio, color) {
    const r = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = "#070c14";
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.round(w * r), h);
  }
}
