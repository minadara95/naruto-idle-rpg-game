// Real-Time Auto-Battle Engine (Canvas 2D, Retro Pixel Style)
// Upgraded with full on-field character movement, dash trails, jumps,
// traveling projectiles, shadow clones, and signature jutsu choreography.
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
    this.cb = callbacks;

    this.mode = "stage"; // "stage" | "tower"
    this.wave = 1;
    this.maxWaves = 3;
    this.pausedTimer = 0;
    this.shake = 0;
    this.time = 0;
    this.flashAlpha = 0;
    this.flashColor = "#fff";

    this.allies = [];
    this.enemies = [];
    this.projectiles = [];
    this.clones = [];      // Shadow Clones / Wood Clones / Decoys
    this.groundZones = []; // 8 Trigrams, Earth Wall, Wood Prison, Kamui vortex, etc.
    this.effects = [];
    this.particles = [];
    this.afterimages = [];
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

  makeMotion() {
    return {
      state: "idle", // idle | dash | jump_slam | spin | return | cast
      timer: 0,
      dur: 0.4,
      startX: 0,
      startY: 0,
      targetX: 0,
      targetY: 0,
      jumpH: 0,
      spinAng: 0,
      scaleX: 1,
      scaleY: 1,
      tilt: 0,
      onHit: null,
      hitFired: false,
      recoilX: 0,
      phase: Math.random() * Math.PI * 2,
      ghostTimer: 0,
    };
  }

  syncAllies() {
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
        x: pos.x - (existing ? 0 : 45), // slide in from left on first spawn
        y: pos.y,
        z: 0, // vertical jump height above ground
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
        atkTimer: 0.45 + Math.random() * 0.55,
        cd1: 2.0 + Math.random() * 1.4,
        cd2: 4.0 + Math.random() * 2.0,
        hitFlash: 0,
        burnTimer: 0,
        dead: false,
        auraColor: null,
        auraTimer: 0,
        orbColor: null,
        orbTimer: 0,
        motion: this.makeMotion(),
      };
    });
  }

  getAllySlots() {
    return [
      { x: 118, y: 168 },
      { x: 128, y: 228 },
      { x: 64,  y: 152 },
      { x: 56,  y: 204 },
      { x: 68,  y: 254 },
    ];
  }

  getEnemySlots() {
    return [
      { x: 300, y: 168 },
      { x: 292, y: 228 },
      { x: 356, y: 154 },
      { x: 364, y: 204 },
      { x: 350, y: 254 },
    ];
  }

  spawnEncounter(resetAllies = false) {
    const state = this.getState();
    if (resetAllies || this.allies.length === 0) {
      this.allies = [];
      this.syncAllies();
      this.allies.forEach((a, i) => {
        a.hp = a.maxHp;
        a.shield = 0;
        a.dead = false;
        a.chakra = 35 + i * 5;
        a.x = -30 - i * 18;
        a.y = a.baseY;
        a.z = 0;
        a.motion.state = "return";
      });
    } else {
      this.allies.forEach(a => {
        if (!a.dead) {
          a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.18));
          a.chakra = Math.min(100, a.chakra + 15);
        }
      });
    }

    this.effects = [];
    this.projectiles = [];
    this.clones = [];
    this.groundZones = [];
    this.afterimages = [];
    this.buffPartyAtkTimer = 0;

    const isTower = this.mode === "tower";
    const levelIndex = isTower ? state.towerFloor * 2.2 : state.stage;
    this.maxWaves = isTower ? 1 : 3;
    const isBossWave = isTower || (this.wave === this.maxWaves && state.stage % 2 === 0);

    const scale = Math.pow(1.21, levelIndex - 1) * (isTower ? 1.18 : 1.0);
    const enemySlots = this.getEnemySlots();
    const count = isBossWave ? 4 : Math.min(5, 2 + this.wave);

    this.enemies = [];
    for (let i = 0; i < count; i++) {
      const isBoss = isBossWave && i === 0;
      const typePool = isBoss ? ENEMY_TYPES.filter(e => e.isBoss) : ENEMY_TYPES.filter(e => !e.isBoss);
      const t = typePool[Math.floor((levelIndex + i * 3) % typePool.length)];
      const hpMult = isBoss ? 3.2 : 0.95 + i * 0.08;
      const atkMult = isBoss ? 1.45 : 0.85;
      const maxHp = Math.round(780 * scale * hpMult);
      const pos = enemySlots[i] || { x: 320, y: 190 };
      const e = {
        id: `e_${this.wave}_${i}`,
        name: isBoss ? `BOSS: ${t.name}` : t.name,
        side: "enemy",
        isBoss,
        type: t,
        baseX: pos.x,
        baseY: pos.y,
        x: 445 + i * 24, // enter dynamically from the right
        y: pos.y,
        z: 0,
        maxHp,
        hp: maxHp,
        shield: 0,
        atk: Math.round(58 * scale * atkMult),
        def: Math.round(28 * scale * (isBoss ? 1.3 : 1)),
        spd: isBoss ? 86 : 78 + (i % 3) * 8,
        crit: isBoss ? 14 : 6,
        critDmg: 145,
        pen: isBoss ? 10 : 0,
        atkTimer: 0.9 + Math.random() * 0.8,
        hitFlash: 0,
        burnTimer: 0,
        burnDmg: 0,
        dead: false,
        motion: this.makeMotion(),
      };
      e.motion.state = "return";
      this.enemies.push(e);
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

  // Movement Helpers
  startDash(u, tx, ty, dur, onHit, opts = {}) {
    const m = u.motion;
    m.state = opts.spin ? "spin" : opts.jump ? "jump_slam" : "dash";
    m.timer = 0;
    m.dur = dur;
    m.startX = u.x;
    m.startY = u.y;
    m.targetX = tx;
    m.targetY = ty;
    m.jumpH = opts.jumpH || (opts.jump ? 58 : 10);
    m.onHit = onHit || null;
    m.hitFired = false;
    m.spinAng = 0;
    m.ghostTimer = 0;
    if (opts.orbColor) {
      u.orbColor = opts.orbColor;
      u.orbTimer = dur + 0.18;
    }
    this.spawnDust(u.x, u.baseY + 18, 5);
  }

  startCast(u, dur = 0.36, orbColor = null) {
    const m = u.motion;
    if (m.state !== "idle") return;
    m.state = "cast";
    m.timer = 0;
    m.dur = dur;
    m.scaleX = 1.18;
    m.scaleY = 0.86;
    if (orbColor) {
      u.orbColor = orbColor;
      u.orbTimer = dur + 0.12;
    }
  }

  spawnProjectile(opts) {
    const dx = opts.tx - opts.x;
    const dy = opts.ty - opts.y;
    const dist = Math.hypot(dx, dy) || 1;
    const spd = opts.speed || 380;
    this.projectiles.push({
      x: opts.x,
      y: opts.y,
      tx: opts.tx,
      ty: opts.ty,
      vx: (dx / dist) * spd,
      vy: (dy / dist) * spd,
      life: dist / spd + 0.05,
      color: opts.color || "#38bdf8",
      kind: opts.kind || "orb", // orb | fireball | shuriken | kunai | lion | beetle | amaterasu
      size: opts.size || 10,
      rot: 0,
      onHit: opts.onHit || null,
      target: opts.target || null,
      side: opts.side || "ally",
    });
  }

  spawnClone(u, tx, ty, delay, tint, onHit) {
    this.clones.push({
      heroId: u.id,
      x: u.x,
      y: u.y,
      startX: u.x,
      startY: u.y,
      tx,
      ty,
      delay,
      timer: 0,
      dur: 0.34,
      tint: tint || "rgba(255,200,120,0.75)",
      hitFired: false,
      onHit,
    });
    this.spawnBurst(u.x, u.y, "#f1f5f9", 7);
  }

  spawnGroundZone(kind, x, y, life, color, radius = 44) {
    this.groundZones.push({ kind, x, y, life, maxLife: life, color, radius });
  }

  spawnDust(x, y, count = 4) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 45,
        vy: -12 - Math.random() * 25,
        g: 40,
        color: "rgba(226,214,195,0.7)",
        size: 3 + Math.floor(Math.random() * 3),
        life: 0.25 + Math.random() * 0.18,
      });
    }
  }

  update(dt, rawDt) {
    this.time += rawDt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - rawDt * 20);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - rawDt * 2.4);
    if (this.buffPartyAtkTimer > 0) this.buffPartyAtkTimer = Math.max(0, this.buffPartyAtkTimer - dt);

    // Afterimages
    this.afterimages = this.afterimages.filter(g => {
      g.life -= rawDt;
      return g.life > 0;
    });

    // Particles & floats
    this.particles = this.particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      return p.life > 0;
    });
    this.floats = this.floats.filter(f => {
      f.life -= rawDt;
      f.y -= 30 * rawDt;
      return f.life > 0;
    });
    this.effects = this.effects.filter(fx => {
      fx.life -= rawDt;
      return fx.life > 0;
    });
    this.groundZones = this.groundZones.filter(z => {
      z.life -= rawDt;
      return z.life > 0;
    });

    // Update projectiles
    this.projectiles = this.projectiles.filter(p => {
      p.rot += dt * 16;
      if (p.target && !p.target.dead) {
        const dx = p.target.x - p.x;
        const dy = p.target.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const spd = Math.hypot(p.vx, p.vy);
        p.vx = (dx / dist) * spd;
        p.vy = (dy / dist) * spd;
        if (dist < 18) {
          p.onHit?.();
          return false;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      // Trail sparkles
      if (Math.random() < 0.7) {
        this.particles.push({
          x: p.x,
          y: p.y,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30,
          g: 0,
          color: p.color,
          size: p.kind === "fireball" ? 4 : 2,
          life: 0.16,
        });
      }
      if (p.life <= 0) {
        p.onHit?.();
        return false;
      }
      return true;
    });

    // Update Shadow Clones / Wood Clones
    this.clones = this.clones.filter(c => {
      if (c.delay > 0) {
        c.delay -= dt;
        return true;
      }
      c.timer += dt;
      const t = Math.min(1, c.timer / c.dur);
      if (t < 0.55) {
        const p = t / 0.55;
        const ease = 1 - Math.pow(1 - p, 2);
        c.x = c.startX + (c.tx - c.startX) * ease;
        c.y = c.startY + (c.ty - c.startY) * ease;
      } else {
        if (!c.hitFired) {
          c.hitFired = true;
          c.onHit?.();
          this.spawnBurst(c.x, c.y, "#f8fafc", 8);
        }
      }
      return c.timer < c.dur + 0.12;
    });

    // Update unit motion physics (even during short pause so entrances look smooth)
    [...this.allies, ...this.enemies].forEach(u => this.updateUnitMotion(u, dt, rawDt));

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

    // Ally AI & Actions
    aliveAllies.forEach(u => {
      if (u.hitFlash > 0) u.hitFlash -= rawDt;
      if (u.auraTimer > 0) u.auraTimer -= dt;
      if (u.orbTimer > 0) u.orbTimer -= dt;
      u.chakra = Math.min(100, u.chakra + dt * 4.5);

      const busy = u.motion.state === "dash" || u.motion.state === "jump_slam" || u.motion.state === "spin";

      if (state.autoUlt && u.chakra >= 100 && !busy) {
        this.castUltimate(u);
        return;
      }

      u.cd1 -= dt;
      u.cd2 -= dt;
      if (busy) return;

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
        u.atkTimer = 1.3;
        const target = this.pickTarget(aliveEnemies);
        if (!target) return;
        u.chakra = Math.min(100, u.chakra + 12);

        if (u.role === "melee" || u.role === "tank") {
          // Physically dash across the field to engage the enemy!
          this.startDash(u, target.x - 30, target.y, 0.38, () => {
            if (!target.dead) this.dealDamage(u, target, 1.0, "slash");
          });
        } else {
          // Ranged/Support steps back slightly and throws a kunai/chakra bolt!
          this.startCast(u, 0.28, u.hero.color);
          u.motion.recoilX = -9;
          this.spawnProjectile({
            x: u.x + 14,
            y: u.y - 4,
            tx: target.x,
            ty: target.y,
            target,
            color: u.hero.color,
            kind: u.id === "shino" ? "beetle" : "kunai",
            size: 7,
            speed: 390,
            onHit: () => {
              if (!target.dead) this.dealDamage(u, target, 1.0, "bolt");
            },
          });
        }
      }
    });

    // Enemy AI & Actions
    aliveEnemies.forEach(e => {
      if (e.hitFlash > 0) e.hitFlash -= rawDt;
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        if (Math.random() < dt * 2.2) {
          this.applyRawDamage(e, Math.max(1, e.burnDmg), false, "#fb923c");
        }
      }
      if (e.motion.state === "dash" || e.motion.state === "jump_slam") return;

      e.atkTimer -= dt * (e.spd / 100);
      if (e.atkTimer <= 0) {
        e.atkTimer = e.isBoss ? 1.65 : 1.9;
        const target = this.pickEnemyTarget(aliveAllies);
        if (!target) return;
        this.startDash(e, target.x + 30, target.y, e.isBoss ? 0.48 : 0.42, () => {
          if (!target.dead) this.dealDamage(e, target, e.isBoss ? 1.2 : 1.0, "enemy_slash");
        }, { jump: e.isBoss, jumpH: 26 });
      }
    });

    this.hudAccum += rawDt;
    if (this.hudAccum > 0.12) {
      this.hudAccum = 0;
      this.cb.onHudUpdate?.();
    }
  }

  updateUnitMotion(u, dt, rawDt) {
    const m = u.motion;
    if (u.dead) return;

    // Ease squash & stretch back to normal
    m.scaleX += (1 - m.scaleX) * Math.min(1, rawDt * 12);
    m.scaleY += (1 - m.scaleY) * Math.min(1, rawDt * 12);
    m.recoilX += (0 - m.recoilX) * Math.min(1, rawDt * 10);

    if (m.state === "dash" || m.state === "jump_slam" || m.state === "spin") {
      m.timer += dt;
      const p = Math.min(1, m.timer / m.dur);
      const easeOut = 1 - Math.pow(1 - p, 2);

      u.x = m.startX + (m.targetX - m.startX) * easeOut;
      u.y = m.startY + (m.targetY - m.startY) * easeOut;
      u.z = Math.sin(p * Math.PI) * m.jumpH;
      m.tilt = (u.side === "ally" ? 1 : -1) * 0.22 * (1 - p);

      if (m.state === "spin") {
        m.spinAng += dt * 32;
      }

      // Spawn ghost afterimages during high-speed movement
      m.ghostTimer -= rawDt;
      if (m.ghostTimer <= 0 && p < 0.9) {
        m.ghostTimer = 0.04;
        this.afterimages.push({
          side: u.side,
          id: u.id,
          type: u.type,
          isBoss: u.isBoss,
          x: u.x,
          y: u.y - u.z,
          life: 0.18,
          maxLife: 0.18,
        });
      }

      if (p >= 0.72 && !m.hitFired) {
        m.hitFired = true;
        m.scaleX = 1.28;
        m.scaleY = 0.76;
        if (m.jumpH > 28) this.spawnDust(u.x, u.y + 18, 9);
        m.onHit?.();
      }
      if (p >= 1) {
        m.state = "return";
        m.timer = 0;
        m.tilt = 0;
        m.spinAng = 0;
        u.z = 0;
      }
      return;
    }

    if (m.state === "return") {
      const dx = u.baseX - u.x;
      const dy = u.baseY - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 2) {
        u.x = u.baseX;
        u.y = u.baseY;
        u.z = 0;
        m.state = "idle";
      } else {
        const spd = Math.min(1, dt * 8.5);
        u.x += dx * spd;
        u.y += dy * spd;
        u.z = Math.abs(Math.sin(this.time * 18 + m.phase)) * 4;
        m.tilt = dx > 0 ? 0.08 : -0.08;
        if (Math.random() < dt * 7) this.spawnDust(u.x, u.y + 18, 1);
      }
      return;
    }

    if (m.state === "cast") {
      m.timer += dt;
      if (m.timer >= m.dur) m.state = "idle";
    }

    // Idle patrol / breathing footwork — every character moves alive on the field!
    const swayAmp = u.role === "melee" ? 5.5 : u.role === "tank" ? 3 : 4;
    const targetX = u.baseX + Math.sin(this.time * 2.2 + m.phase) * swayAmp + m.recoilX;
    const targetY = u.baseY + Math.cos(this.time * 1.7 + m.phase) * 2.2;
    u.x += (targetX - u.x) * Math.min(1, rawDt * 10);
    u.y += (targetY - u.y) * Math.min(1, rawDt * 10);
    u.z = Math.abs(Math.sin(this.time * 4.2 + m.phase)) * 2.5;
    m.tilt = Math.sin(this.time * 2.2 + m.phase) * 0.04;
  }

  pickTarget(list) {
    if (!list.length) return null;
    return list.slice().sort((a, b) => a.baseX - b.baseX)[0];
  }

  pickEnemyTarget(allies) {
    if (!allies.length) return null;
    const tank = allies.find(a => a.role === "tank");
    if (tank && Math.random() < 0.62) return tank;
    return allies[Math.floor(Math.random() * allies.length)];
  }

  castSkill(u, sk) {
    const aliveAllies = this.allies.filter(a => !a.dead);
    const aliveEnemies = this.enemies.filter(e => !e.dead);
    if (!aliveEnemies.length) return;
    u.chakra = Math.min(100, u.chakra + 16);

    const primaryTarget = this.pickTarget(aliveEnemies);

    // Signature Movement & Choreography by Hero + Skill!
    if (sk.id === "naruto_s1") {
      // Rasengan: fast dash with spinning cyan orb
      this.startDash(u, primaryTarget.x - 26, primaryTarget.y, 0.42, () => {
        if (!primaryTarget.dead) this.dealDamage(u, primaryTarget, sk.power, "rasengan");
      }, { orbColor: "#38bdf8", jumpH: 14 });
      this.cb.onLog?.(`${u.name} charges with ${sk.name}!`);
      return;
    }

    if (sk.id === "naruto_s2") {
      // Shadow Clone Jutsu: spawn 3 dashing clones hitting enemies from different angles
      this.startCast(u, 0.4, "#fbbf24");
      for (let i = 0; i < 3; i++) {
        const t = aliveEnemies[i % aliveEnemies.length];
        this.spawnClone(u, t.x - 22, t.y + (i - 1) * 14, i * 0.09, "rgba(255,165,0,0.8)", () => {
          if (!t.dead) this.dealDamage(u, t, sk.power, "clone");
        });
      }
      this.cb.onLog?.(`${u.name} summons Shadow Clones!`);
      return;
    }

    if (sk.id === "sasuke_s1" || sk.id === "kakashi_s1") {
      // Chidori / Lightning Blade: ultra-fast lightning dash!
      this.startDash(u, primaryTarget.x - 20, primaryTarget.y, 0.30, () => {
        if (!primaryTarget.dead) this.dealDamage(u, primaryTarget, sk.power, "chidori");
      }, { orbColor: "#e0f2fe", jumpH: 8 });
      this.cb.onLog?.(`${u.name} slashes with ${sk.name}!`);
      return;
    }

    if (sk.id === "sasuke_s2") {
      // Fireball Jutsu: step back & launch giant traveling fireball
      this.startCast(u, 0.42, "#ff6b1a");
      u.motion.recoilX = -16;
      this.spawnProjectile({
        x: u.x + 18,
        y: u.y - 4,
        tx: 320,
        ty: 196,
        color: "#ff6b1a",
        kind: "fireball",
        size: 19,
        speed: 310,
        onHit: () => {
          this.shake = Math.max(this.shake, 5);
          aliveEnemies.forEach(t => {
            if (!t.dead) {
              this.dealDamage(u, t, sk.power, "fireball");
              t.burnTimer = 4.0;
              t.burnDmg = Math.round(u.atk * 0.35);
            }
          });
        },
      });
      this.cb.onLog?.(`${u.name} breathes ${sk.name}!`, "crit");
      return;
    }

    if (sk.id === "sakura_s1") {
      // Cherry Blossom Clash: high leap and ground-shattering slam!
      this.startDash(u, primaryTarget.x - 24, primaryTarget.y, 0.52, () => {
        this.shake = Math.max(this.shake, 7);
        this.spawnGroundZone("shockwave", primaryTarget.x, primaryTarget.y + 12, 0.45, "#f472b6", 62);
        aliveEnemies.slice(0, 2).forEach(t => {
          if (!t.dead) this.dealDamage(u, t, sk.power, "sakura");
        });
      }, { jump: true, jumpH: 68 });
      this.cb.onLog?.(`${u.name} leaps for ${sk.name}!`);
      return;
    }

    if (sk.id === "kiba_s1") {
      // Fang Over Fang: spinning tornado drill across enemies!
      this.startDash(u, primaryTarget.x + 18, primaryTarget.y, 0.48, () => {
        aliveEnemies.slice(0, 2).forEach(t => {
          if (!t.dead) this.dealDamage(u, t, sk.power, "fang");
        });
      }, { spin: true, orbColor: "#fde68a", jumpH: 18 });
      this.cb.onLog?.(`${u.name} spins with ${sk.name}!`);
      return;
    }

    if (sk.id === "hinata_s2") {
      // 8 Trigrams 64 Palms: glowing trigram circle under feet + rapid AoE pulse!
      this.startDash(u, primaryTarget.x - 36, primaryTarget.y, 0.50, () => {
        this.spawnGroundZone("trigram", u.x, u.y + 12, 0.85, "#60a5fa", 58);
        aliveEnemies.forEach(t => {
          if (!t.dead) this.dealDamage(u, t, sk.power, "trigram");
        });
      }, { orbColor: "#60a5fa" });
      this.cb.onLog?.(`${u.name} triggers ${sk.name}!`, "crit");
      return;
    }

    if (sk.id === "shino_s1") {
      // Parasitic Insects: beetle swarm flying to every enemy
      this.startCast(u, 0.36, "#34d399");
      aliveEnemies.forEach((t, i) => {
        this.spawnProjectile({
          x: u.x + 12,
          y: u.y + (i - 1) * 10,
          tx: t.x,
          ty: t.y,
          target: t,
          color: "#34d399",
          kind: "beetle",
          size: 11,
          speed: 280,
          onHit: () => {
            if (!t.dead) {
              this.dealDamage(u, t, sk.power, "bugs");
              t.burnTimer = 4.0;
              t.burnDmg = Math.round(u.atk * 0.35);
            }
          },
        });
      });
      this.cb.onLog?.(`${u.name} unleashes ${sk.name}!`);
      return;
    }

    if (sk.id === "yamato_s1") {
      // Wood Prison: timber cage snaps onto enemy!
      this.startCast(u, 0.36, "#4ade80");
      this.spawnGroundZone("wood_prison", primaryTarget.x, primaryTarget.y, 1.35, "#854d0e", 26);
      this.dealDamage(u, primaryTarget, sk.power, "wood");
      this.cb.onLog?.(`${u.name} traps enemy in ${sk.name}!`);
      return;
    }

    if (sk.id === "yamato_s2") {
      // Wood Clone beside Yamato
      this.startCast(u, 0.32, "#4ade80");
      this.spawnClone(u, u.x + 28, u.y + 8, 0, "rgba(161,98,7,0.8)", () => {});
    }

    if (sk.id === "kakashi_s2") {
      this.spawnGroundZone("earth_wall", 160, 198, 1.4, "#a16207", 48);
    }

    // Generic fallback effects (heals, shields, remaining skills)
    if (sk.effect === "heal_party") {
      this.startCast(u, 0.4, "#4ade80");
      const healAmt = Math.round(u.atk * sk.power * (1 + (u.heal || 0) / 100));
      aliveAllies.forEach(a => {
        a.hp = Math.min(a.maxHp, a.hp + healAmt);
        this.spawnGroundZone("heal_ring", a.x, a.y + 14, 0.55, "#4ade80", 24);
        this.spawnFloat(a.x, a.y - 26, `+${healAmt}`, "#4ade80", false);
      });
      audio.heal();
      this.cb.onLog?.(`${u.name} casts ${sk.name} (+${healAmt} HP)`, "heal");
    } else if (sk.effect === "shield_party") {
      aliveAllies.forEach(a => {
        const sh = Math.round(a.maxHp * sk.power);
        a.shield += sh;
        this.spawnFloat(a.x, a.y - 26, `SHD +${sh}`, "#7dd3fc", false);
      });
      this.cb.onLog?.(`${u.name} casts ${sk.name}! Party shielded.`, "heal");
    } else if (sk.effect === "shield_self") {
      const sh = Math.round(u.maxHp * sk.power);
      u.shield += sh;
      this.spawnFloat(u.x, u.y - 26, `SHD +${sh}`, "#7dd3fc", false);
    } else {
      this.startDash(u, primaryTarget.x - 28, primaryTarget.y, 0.4, () => {
        if (!primaryTarget.dead) this.dealDamage(u, primaryTarget, sk.power, sk.fx);
      }, { orbColor: u.hero.color });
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
    this.shake = 12;
    this.flashAlpha = 0.55;
    this.flashColor = u.hero.color;
    this.cb.onCutin?.(u.hero.name, sk.name, sk.img);
    this.cb.onLog?.(`⚡ ${u.name}: ${sk.name.toUpperCase()}!`, "ult");

    // Signature Ult Movement & Arena Effects
    if (u.id === "naruto") {
      // Nine-Tails Chakra Mode: golden aura + dash smash across center!
      u.auraColor = "#ff8c00";
      u.auraTimer = 6.0;
      this.buffPartyAtkTimer = 6.0;
      this.startDash(u, 278, 198, 0.56, () => {
        this.spawnGroundZone("shockwave", 310, 198, 0.65, "#ff8c00", 88);
        aliveEnemies.forEach(t => { if (!t.dead) this.dealDamage(u, t, sk.power, "kyuubi", true); });
      }, { jump: true, jumpH: 48, orbColor: "#fbbf24" });
      return;
    }

    if (u.id === "sasuke") {
      // Amaterasu: black flames ignite across every enemy!
      this.startCast(u, 0.55, "#1e1b4b");
      aliveEnemies.forEach(t => {
        this.spawnGroundZone("amaterasu", t.x, t.y + 10, 1.5, "#1e1b4b", 28);
        this.dealDamage(u, t, sk.power, "amaterasu", true);
        t.burnTimer = 5.5;
        t.burnDmg = Math.round(u.atk * 0.55);
      });
      return;
    }

    if (u.id === "kakashi") {
      // Kamui: huge swirling dark vortex pulls enemies toward center!
      this.startCast(u, 0.5, "#7e22ce");
      this.spawnGroundZone("kamui", 322, 198, 1.2, "#9333ea", 64);
      aliveEnemies.forEach(t => {
        t.x = (t.x + 322) / 2;
        t.y = (t.y + 198) / 2;
        t.def = Math.max(5, Math.round(t.def * 0.72));
        this.dealDamage(u, t, sk.power, "kamui", true);
      });
      return;
    }

    if (u.id === "sakura") {
      // Shannaro! Punch: massive sky-high leap slam + party heal!
      this.startDash(u, 290, 198, 0.64, () => {
        this.shake = 14;
        this.spawnGroundZone("shockwave", 300, 200, 0.65, "#f472b6", 92);
        aliveEnemies.forEach(t => { if (!t.dead) this.dealDamage(u, t, sk.power, "sakura", true); });
        aliveAllies.forEach(a => {
          const h = Math.round(a.maxHp * 0.25);
          a.hp = Math.min(a.maxHp, a.hp + h);
          this.spawnGroundZone("heal_ring", a.x, a.y + 14, 0.6, "#4ade80", 26);
          this.spawnFloat(a.x, a.y - 26, `+${h}`, "#4ade80", false);
        });
      }, { jump: true, jumpH: 88, orbColor: "#f472b6" });
      return;
    }

    if (u.id === "yamato") {
      // Wood Wall: huge timber shield dome + counter
      this.spawnGroundZone("earth_wall", 162, 198, 1.8, "#4ade80", 62);
      aliveAllies.forEach(a => {
        const sh = Math.round(a.maxHp * 0.38);
        a.shield += sh;
        this.spawnFloat(a.x, a.y - 26, `WALL +${sh}`, "#4ade80", false);
      });
      aliveEnemies.forEach(t => this.dealDamage(u, t, sk.power, "wood", true));
      return;
    }

    if (u.id === "hinata") {
      // Twin Lion Fists: dual glowing blue lion energy projectiles!
      this.startDash(u, 240, 198, 0.5, () => {
        aliveEnemies.forEach(t => {
          if (!t.dead) this.dealDamage(u, t, sk.power, "lions", true);
        });
      }, { orbColor: "#38bdf8" });
      return;
    }

    if (u.id === "kiba") {
      // Double Wolf Fang: spinning mega tornado straight across the enemy ranks!
      this.startDash(u, 338, 198, 0.6, () => {
        this.spawnGroundZone("shockwave", 320, 198, 0.5, "#fde68a", 72);
        aliveEnemies.forEach(t => { if (!t.dead) this.dealDamage(u, t, sk.power, "fang", true); });
      }, { spin: true, jumpH: 26, orbColor: "#fde68a" });
      return;
    }

    // Shino or default Ult
    this.startCast(u, 0.5, u.hero.color);
    aliveEnemies.forEach(t => {
      this.spawnProjectile({
        x: u.x + 14,
        y: u.y,
        tx: t.x,
        ty: t.y,
        target: t,
        color: "#34d399",
        kind: "beetle",
        size: 16,
        speed: 310,
        onHit: () => {
          if (!t.dead) {
            this.dealDamage(u, t, sk.power, "bugs", true);
            t.burnTimer = 5.0;
            t.burnDmg = Math.round(u.atk * 0.5);
          }
        },
      });
    });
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

    // Hit knockback recoil
    target.motion.recoilX = target.side === "enemy" ? (isUlt ? 16 : 9) : -(isUlt ? 14 : 7);
    target.motion.scaleX = 0.82;
    target.motion.scaleY = 1.18;

    this.spawnEffect(fxType, target.x, target.y, isUlt);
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
    this.spawnFloat(target.x + (Math.random() - 0.5) * 16, target.y - target.z - 26, isCrit ? `${dmg}!` : `${dmg}`, color, isCrit);
    this.spawnBurst(target.x, target.y - target.z, color, isCrit ? 9 : 5);

    if (target.hp <= 0) {
      target.hp = 0;
      target.dead = true;
      this.spawnBurst(target.x, target.y, "#f8fafc", 16);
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

    if (this.wave < this.maxWaves) {
      this.wave += 1;
      state.ryo += Math.round(90 * Math.pow(1.18, state.stage - 1));
      state.exp += Math.round(75 * Math.pow(1.17, state.stage - 1));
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
    if (this.mode === "tower") this.mode = "stage";
    this.wave = 1;
    setTimeout(() => this.spawnEncounter(true), 1200);
  }

  spawnEffect(fx, x, y, isUlt) {
    const colors = {
      rasengan: "#38bdf8", shuriken: "#7dd3fc", chidori: "#e0f2fe", lightning: "#60a5fa",
      fireball: "#ff6b1a", amaterasu: "#1e1b4b", wood: "#4ade80", earth: "#d97706",
      bugs: "#34d399", fang: "#fde68a", trigram: "#c084fc", lions: "#60a5fa",
      kamui: "#9333ea", kyuubi: "#ff8c00", sakura: "#f472b6", bolt: "#38bdf8",
      slash: "#f8fafc", enemy_slash: "#fb7185", clone: "#fbbf24",
    };
    this.effects.push({
      fx,
      x,
      y,
      color: colors[fx] || "#fff",
      life: isUlt ? 0.52 : 0.24,
      maxLife: isUlt ? 0.52 : 0.24,
      big: isUlt,
    });
  }

  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 120;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        g: 185,
        color,
        size: 2 + Math.floor(Math.random() * 3),
        life: 0.25 + Math.random() * 0.25,
      });
    }
  }

  spawnFloat(x, y, text, color, big) {
    this.floats.push({ x, y, text, color, big, life: big ? 0.95 : 0.72 });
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

    // Clouds
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    const cx1 = (this.time * 8) % (W + 80) - 40;
    const cx2 = (this.time * 5 + 210) % (W + 80) - 40;
    ctx.fillRect(cx1, 22, 46, 12);
    ctx.fillRect(cx1 + 10, 14, 24, 10);
    ctx.fillRect(cx2, 44, 52, 12);
    ctx.fillRect(cx2 + 8, 36, 26, 10);

    // Midground silhouettes
    ctx.fillStyle = chap.accent;
    for (let i = 0; i < 10; i++) {
      const mx = i * 48 - 10;
      const mh = 26 + ((i * 19) % 34);
      ctx.fillRect(mx, 130 - mh, 50, mh + 10);
    }
    if (chap.bg === "konoha") {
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
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(0, 180, W, 2);
    ctx.fillRect(0, 232, W, 2);

    // Ground Zones (Trigram circle, shockwaves, heal rings, Amaterasu, Kamui)
    this.groundZones.forEach(z => this.drawGroundZone(ctx, z));

    // Afterimage dash ghosts
    this.afterimages.forEach(g => {
      const a = (g.life / g.maxLife) * 0.42;
      ctx.save();
      ctx.globalAlpha = a;
      if (g.side === "ally") {
        const img = getAvatar(g.id);
        if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, g.x - 19, g.y - 19, 38, 38);
      } else {
        ctx.fillStyle = g.type.body;
        ctx.fillRect(g.x - 14, g.y - 18, 28, 36);
      }
      ctx.restore();
    });

    // Units sorted by ground Y
    const allUnits = [...this.allies, ...this.enemies].sort((a, b) => a.y - b.y);
    allUnits.forEach(u => {
      if (u.dead) return;
      if (u.side === "ally") this.drawAlly(ctx, u);
      else this.drawEnemy(ctx, u);
    });

    // Shadow / Wood Clones
    this.clones.forEach(c => {
      if (c.delay > 0) return;
      ctx.save();
      ctx.globalAlpha = 0.72;
      const img = getAvatar(c.heroId);
      if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, c.x - 18, c.y - 18, 36, 36);
      ctx.strokeStyle = c.tint;
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x - 19, c.y - 19, 38, 38);
      ctx.restore();
    });

    // Projectiles
    this.projectiles.forEach(p => this.drawProjectile(ctx, p));

    // Impact Effects
    this.effects.forEach(fx => {
      const a = fx.life / fx.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      const r = (fx.big ? 38 : 20) * (1.25 - a * 0.5);
      if (fx.fx === "chidori" || fx.fx === "lightning") {
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = fx.big ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(fx.x - 16, fx.y - 26);
        ctx.lineTo(fx.x + 6, fx.y - 6);
        ctx.lineTo(fx.x - 8, fx.y + 8);
        ctx.lineTo(fx.x + 14, fx.y + 22);
        ctx.stroke();
      } else if (fx.fx === "slash" || fx.fx === "enemy_slash") {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(fx.x - 18, fx.y - 18);
        ctx.lineTo(fx.x + 18, fx.y + 18);
        ctx.stroke();
      } else {
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r * 0.42, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    });

    // Particles
    this.particles.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    });

    // Ultimate Screen Flash
    if (this.flashAlpha > 0) {
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha * 0.35;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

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

  drawGroundZone(ctx, z) {
    const a = z.life / z.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    if (z.kind === "shockwave" || z.kind === "heal_ring") {
      const r = z.radius * (1.15 - a * 0.55);
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(z.x, z.y, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (z.kind === "trigram") {
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(z.x, z.y, z.radius, z.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(z.x, z.y, z.radius * 0.6, z.radius * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (z.kind === "wood_prison") {
      ctx.fillStyle = "#713f12";
      for (let i = -2; i <= 2; i++) {
        ctx.fillRect(z.x + i * 9 - 2, z.y - 26, 4, 46);
      }
      ctx.fillRect(z.x - 22, z.y - 22, 44, 5);
    } else if (z.kind === "earth_wall") {
      ctx.fillStyle = z.color;
      ctx.fillRect(z.x - 10, z.y - z.radius, 20, z.radius * 2);
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.strokeRect(z.x - 10, z.y - z.radius, 20, z.radius * 2);
    } else if (z.kind === "amaterasu") {
      ctx.fillStyle = "#090412";
      for (let i = 0; i < 4; i++) {
        const fx = z.x + Math.sin(this.time * 12 + i * 2) * 10;
        const fh = 18 + Math.cos(this.time * 16 + i) * 10;
        ctx.fillRect(fx - 5, z.y - fh, 10, fh);
      }
    } else if (z.kind === "kamui") {
      const r = z.radius * (0.6 + 0.4 * Math.sin(this.time * 10));
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(z.x, z.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#090412";
      ctx.beginPath();
      ctx.arc(z.x, z.y, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawProjectile(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === "fireball") {
      ctx.fillStyle = "#ff5500";
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === "kunai") {
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-6, -2, 12, 4);
      ctx.fillStyle = p.color;
      ctx.fillRect(-8, -3, 4, 6);
    } else if (p.kind === "beetle") {
      ctx.fillStyle = "#064e3b";
      ctx.fillRect(-5, -4, 10, 8);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(-2, -2, 4, 4);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawAlly(ctx, u) {
    const m = u.motion;
    const x = Math.round(u.x);
    const y = Math.round(u.y - u.z);
    const size = 40;
    const rm = RARITY_META[u.rarity] || RARITY_META.R;

    // Ground shadow shrinks smoothly as hero jumps higher!
    const shScale = Math.max(0.45, 1 - u.z / 120);
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(x, u.y + 20, 18 * shScale, 6 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active Kurama / Buff Aura behind hero
    if (u.auraTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(this.time * 16) * 0.2;
      ctx.fillStyle = u.auraColor || "#ff8c00";
      ctx.beginPath();
      ctx.arc(x, y, 28 + Math.sin(this.time * 12) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(m.state === "spin" ? m.spinAng : m.tilt);
    ctx.scale(m.scaleX, m.scaleY);

    if (u.chakra >= 100) {
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 3;
      ctx.strokeRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6);
    }

    ctx.fillStyle = rm.bg;
    ctx.fillRect(-size / 2 - 2, -size / 2 - 2, size + 4, size + 4);
    const img = getAvatar(u.id);
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
    } else {
      ctx.fillStyle = u.hero.color;
      ctx.fillRect(-size / 2, -size / 2, size, size);
    }
    ctx.strokeStyle = rm.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(-size / 2 - 1, -size / 2 - 1, size + 2, size + 2);

    if (u.hitFlash > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.68)";
      ctx.fillRect(-size / 2, -size / 2, size, size);
    }
    if (u.shield > 0) {
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2;
      ctx.strokeRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6);
    }
    ctx.restore();

    // Active spinning Jutsu Orb held out front during dash/cast!
    if (u.orbTimer > 0 && u.orbColor) {
      ctx.fillStyle = u.orbColor;
      ctx.beginPath();
      ctx.arc(x + 22, y + 2, 8 + Math.sin(this.time * 30) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + 22, y + 2, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // HP & Chakra bars track hero smoothly
    this.drawBar(ctx, x - 20, y - 28, 40, 5, u.hp / u.maxHp, "#4ade80");
    this.drawBar(ctx, x - 20, y - 22, 40, 3, u.chakra / 100, u.chakra >= 100 ? "#fbbf24" : "#38bdf8");
  }

  drawEnemy(ctx, e) {
    const m = e.motion;
    const x = Math.round(e.x);
    const y = Math.round(e.y - e.z);
    const sc = e.type.scale;
    const w = Math.round(30 * sc);
    const h = Math.round(38 * sc);

    const shScale = Math.max(0.45, 1 - e.z / 100);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(x, e.y + 20, 16 * sc * shScale, 6 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(m.tilt);
    ctx.scale(m.scaleX, m.scaleY);

    ctx.fillStyle = e.type.body;
    ctx.fillRect(-w / 2, -h / 6, w, h * 0.65);
    if (e.isBoss) {
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(-6, 2, 10, 6);
      ctx.fillRect(4, 10, 8, 5);
    }
    ctx.fillStyle = "#e2c2a2";
    ctx.fillRect(-10 * sc, -h / 2, 20 * sc, 16 * sc);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-11 * sc, -h / 2 - 4, 22 * sc, 8 * sc);
    ctx.fillStyle = e.type.band;
    ctx.fillRect(-10 * sc, -h / 2 + 2, 20 * sc, 4 * sc);
    ctx.fillStyle = e.isBoss ? "#ff2a2a" : "#0f172a";
    ctx.fillRect(-7 * sc, -h / 2 + 8 * sc, 4 * sc, 3 * sc);
    ctx.fillRect(1 * sc, -h / 2 + 8 * sc, 4 * sc, 3 * sc);

    if (e.hitFlash > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }
    ctx.restore();

    if (e.isBoss) {
      ctx.font = "bold 9px 'Press Start 2P', monospace";
      ctx.fillStyle = "#fbbf24";
      ctx.textAlign = "center";
      ctx.fillText("BOSS", x, y - h / 2 - 14);
    }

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
