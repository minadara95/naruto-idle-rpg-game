// Naruto Shippuuden Idle RPG — Main App Controller
import {
  HERO_ROSTER,
  HERO_MAP,
  RARITY_META,
  CLASS_META,
  GEAR_SLOTS,
  STAGE_CHAPTERS,
  SEASON_MISSIONS,
  formatNum,
  getHeroStats,
  getActiveSynergies,
  getTeamPower,
  getLevelUpCost,
  rollGear,
} from "./data.js";
import { loadState, saveState, computeOfflineRewards } from "./storage.js";
import { BattleEngine } from "./battle.js";
import { audio } from "./audio.js";

let { state, offlineSec } = loadState();
audio.muted = !!state.muted;

let activeTab = "battle";
let activeBanner = "standard";
let cutinTimeout = null;
let bannerTimeout = null;
let toastTimeout = null;

// DOM Refs
const $ = (id) => document.getElementById(id);

const engine = new BattleEngine($("battle-canvas"), () => state, {
  onLog: addLog,
  onBanner: showBanner,
  onCutin: showCutin,
  onHudUpdate: renderBattleHud,
  onReward: () => {
    saveState(state);
    renderTopbar();
    if (activeTab === "tower") renderTower();
    if (activeTab === "village") renderVillage();
  },
});

function init() {
  bindEvents();
  renderTopbar();
  renderBattleHud();
  renderSynergies();
  engine.start();

  // Auto-save every 8s
  setInterval(() => saveState(state), 8000);

  // Show offline rewards modal if player was away >= 60s
  if (offlineSec >= 60) {
    showOfflineModal(offlineSec);
  }
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      audio.click();
      switchTab(btn.dataset.tab);
    });
  });

  $("btn-mute").addEventListener("click", () => {
    state.muted = !state.muted;
    audio.muted = state.muted;
    $("btn-mute").textContent = state.muted ? "🔇" : "🔊";
    saveState(state);
  });
  $("btn-mute").textContent = state.muted ? "🔇" : "🔊";

  $("btn-speed").addEventListener("click", () => {
    audio.click();
    state.speed = state.speed === 1 ? 2 : 1;
    $("btn-speed").textContent = `${state.speed}x`;
    $("btn-speed").classList.toggle("on", state.speed === 2);
    saveState(state);
  });
  $("btn-speed").textContent = `${state.speed}x`;
  $("btn-speed").classList.toggle("on", state.speed === 2);

  $("btn-auto").addEventListener("click", () => {
    audio.click();
    state.autoUlt = !state.autoUlt;
    $("btn-auto").textContent = state.autoUlt ? "AUTO" : "MAN";
    $("btn-auto").classList.toggle("on", state.autoUlt);
    saveState(state);
  });
  $("btn-auto").classList.toggle("on", state.autoUlt);

  $("btn-prev-stage").addEventListener("click", () => {
    audio.click();
    if (engine.mode === "tower") return;
    if (state.stage > 1) {
      state.stage -= 1;
      engine.retry();
      renderBattleHud();
      showToast(`Moved to Stage ${state.stage}`);
    }
  });

  $("btn-boss-toggle").addEventListener("click", () => {
    audio.click();
    engine.retry();
    showToast("Restarted wave!");
  });

  $("btn-offline").addEventListener("click", () => {
    audio.click();
    showOfflineModal(Math.max(1800, offlineSec));
    offlineSec = 0;
  });

  document.querySelectorAll(".banner-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      audio.click();
      activeBanner = btn.dataset.banner;
      document.querySelectorAll(".banner-tab").forEach(b => b.classList.toggle("active", b === btn));
      renderSummon();
    });
  });

  $("btn-start-tower").addEventListener("click", () => {
    audio.click();
    switchTab("battle");
    engine.setMode("tower");
    showBanner(`TOWER FL. ${state.towerFloor}`);
  });

  $("btn-prestige").addEventListener("click", () => {
    if (state.maxStage < 5) {
      showToast("Reach Stage 5 to Prestige!");
      return;
    }
    state.prestige += 1;
    state.offlineCapHours = state.prestige >= 3 ? 24 : state.prestige >= 1 ? 12 : 8;
    state.stage = 1;
    state.gems += 300;
    state.scrolls += 5;
    Object.values(state.heroes).forEach(h => { h.level = 1; });
    audio.ult();
    saveState(state);
    engine.syncAllies();
    engine.retry();
    renderAll();
    showToast(`Prestige ${state.prestige}! +25% ALL STATS`);
  });

  $("modal-close").addEventListener("click", closeModal);
  $("modal-overlay").addEventListener("click", (e) => {
    if (e.target === $("modal-overlay")) closeModal();
  });
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll(".tab-view").forEach(v => v.classList.toggle("active", v.id === `tab-${tab}`));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "heroes") renderHeroes();
  if (tab === "summon") renderSummon();
  if (tab === "tower") renderTower();
  if (tab === "village") renderVillage();
  if (tab === "battle") renderBattleHud();
}

function renderAll() {
  renderTopbar();
  renderSynergies();
  renderBattleHud();
  if (activeTab === "heroes") renderHeroes();
  if (activeTab === "summon") renderSummon();
  if (activeTab === "tower") renderTower();
  if (activeTab === "village") renderVillage();
}

function renderTopbar() {
  $("res-ryo").textContent = formatNum(state.ryo);
  $("res-exp").textContent = formatNum(state.exp);
  $("res-gems").textContent = formatNum(state.gems);
  $("res-scrolls").textContent = formatNum(state.scrolls);
}

function renderSynergies() {
  const syns = getActiveSynergies(state.party);
  const html = syns.length
    ? syns.map(s => `<span class="syn-pill">✦ ${s.name}: ${s.label}</span>`).join("")
    : `<span class="syn-none">No active bonds — pair Team 7 / Team 8 / Sensei!</span>`;
  $("battle-synergies").innerHTML = html;
  const hs = $("hero-synergies");
  if (hs) hs.innerHTML = html;
}

function renderBattleHud() {
  const isTower = engine.mode === "tower";
  const chapIdx = isTower
    ? (state.towerFloor % STAGE_CHAPTERS.length)
    : Math.floor((state.stage - 1) / 3) % STAGE_CHAPTERS.length;
  const chap = STAGE_CHAPTERS[chapIdx];
  $("stage-title").textContent = isTower
    ? `Ninja Tower · Floor ${state.towerFloor}`
    : `Stage ${state.stage} · ${chap.name}`;
  $("team-power").textContent = formatNum(getTeamPower(state));
  $("hud-prestige").textContent = state.prestige;
  $("mode-badge").textContent = isTower ? "TOWER" : "STAGE";
  $("mode-badge").className = `badge ${isTower ? "badge-tower" : "badge-stage"}`;
  $("wave-info").textContent = isTower ? `Boss Battle` : `Wave ${engine.wave}/${engine.maxWaves}`;

  const hud = $("party-hud");
  hud.innerHTML = "";
  engine.allies.forEach(u => {
    const ready = !u.dead && u.chakra >= 100;
    const div = document.createElement("div");
    div.className = `hud-hero${ready ? " ready" : ""}${u.dead ? " dead" : ""}`;
    div.innerHTML = `
      ${ready ? `<span class="ult-tag">ULT</span>` : ""}
      <img src="${u.hero.avatar}" alt="${u.name}" />
      <div class="hud-name">${u.name}</div>
      <div class="mini-bar bar-hp"><div style="width:${Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100))}%"></div></div>
      <div class="mini-bar bar-ck"><div style="width:${Math.min(100, u.chakra)}%"></div></div>
    `;
    div.addEventListener("click", () => {
      if (engine.triggerManualUlt(u.id)) {
        renderBattleHud();
      } else {
        audio.click();
        openHeroModal(u.id);
      }
    });
    hud.appendChild(div);
  });
}

// HEROES TAB
function renderHeroes() {
  renderSynergies();
  $("party-count").textContent = `${state.party.length}/5`;

  // Active 5-slot Party strip
  const pSlots = $("party-slots");
  pSlots.innerHTML = "";
  for (let i = 0; i < 5; i++) {
    const hid = state.party[i];
    const div = document.createElement("div");
    div.className = `party-slot${hid ? " filled" : ""}`;
    if (hid) {
      const h = HERO_MAP[hid];
      div.innerHTML = `<img src="${h.avatar}" alt="${h.shortName}" /><div class="slot-label">${h.shortName}</div>`;
      div.addEventListener("click", () => {
        audio.click();
        openHeroModal(hid);
      });
    } else {
      div.innerHTML = `<div class="slot-label">EMPTY</div>`;
    }
    pSlots.appendChild(div);
  }

  // Full 8-hero Roster grid
  const grid = $("hero-grid");
  grid.innerHTML = "";
  HERO_ROSTER.forEach(hero => {
    const owned = state.heroes[hero.id];
    const rm = RARITY_META[hero.rarity];
    const cm = CLASS_META[hero.role];
    const inParty = state.party.includes(hero.id);
    const card = document.createElement("div");
    card.className = `hero-card${owned ? "" : " locked"}`;
    const stars = owned ? "★".repeat(owned.stars) + "☆".repeat(5 - owned.stars) : "LOCKED";
    card.innerHTML = `
      ${inParty ? `<span class="in-party-dot">IN</span>` : ""}
      <img class="hero-card-img" src="${hero.avatar}" alt="${hero.shortName}" style="border-color:${rm.color}" />
      <div class="hero-card-info">
        <div class="hc-name">${hero.name}</div>
        <div class="hc-meta">
          <span class="rarity-tag" style="background:${rm.bg};color:${rm.color}">${rm.label}</span>
          <span style="color:${cm.color}">${cm.icon} ${cm.short}</span>
        </div>
        <div class="hc-meta">${owned ? `Lv.${owned.level}/100` : `Summon to unlock`}</div>
        <div class="stars-row">${stars}</div>
      </div>
    `;
    card.addEventListener("click", () => {
      audio.click();
      openHeroModal(hero.id);
    });
    grid.appendChild(card);
  });
}

function openHeroModal(heroId) {
  const hero = HERO_MAP[heroId];
  const owned = state.heroes[heroId];
  const rm = RARITY_META[hero.rarity];
  const cm = CLASS_META[hero.role];

  if (!owned) {
    openModal(`
      <div class="hd-top">
        <img class="hd-portrait" src="${hero.portrait}" style="border-color:${rm.color}" />
        <div>
          <div class="pixel-heading" style="text-align:left">${hero.name}</div>
          <div class="hc-meta"><span class="rarity-tag" style="background:${rm.bg};color:${rm.color}">${rm.label}</span> ${cm.icon} ${cm.label}</div>
          <p class="muted-text" style="margin-top:8px">Recruit ${hero.shortName} from the <strong>Summon</strong> tab!</p>
        </div>
      </div>
      ${hero.skills.map(sk => `
        <div class="skill-card">
          <img src="${sk.img}" alt="${sk.name}" />
          <div><div class="sk-name">[${sk.type.toUpperCase()}] ${sk.name}</div><div class="sk-desc">${sk.desc}</div></div>
        </div>
      `).join("")}
    `);
    return;
  }

  const stats = getHeroStats(heroId, state);
  const cost = getLevelUpCost(owned.level);
  const canLv = owned.level < 100 && state.ryo >= cost.ryo && state.exp >= cost.exp;
  const needShards = owned.stars < 5 ? rm.shardNeed[owned.stars] : null;
  const canAsc = needShards !== null && (owned.shards || 0) >= needShards;
  const inParty = state.party.includes(heroId);

  const gearHtml = GEAR_SLOTS.map(slot => {
    const g = owned.gear?.[slot.id];
    const gColor = g ? RARITY_META[g.rarity].color : "#64748b";
    return `
      <div class="gear-slot" data-slot="${slot.id}" style="border-color:${gColor}">
        <strong>${slot.icon}</strong>
        <div>${g ? `${g.rarity}` : slot.label.slice(0, 4)}</div>
      </div>
    `;
  }).join("");

  openModal(`
    <div class="hd-top">
      <img class="hd-portrait" src="${hero.portrait}" style="border-color:${rm.color}" />
      <div style="flex:1">
        <div style="font-family:var(--pixel-font);font-size:10px;color:${rm.color}">${hero.name}</div>
        <div class="stars-row" style="margin:3px 0">${"★".repeat(owned.stars)}${"☆".repeat(5 - owned.stars)}</div>
        <div class="hc-meta">
          <span class="rarity-tag" style="background:${rm.bg};color:${rm.color}">${rm.label}</span>
          <span>${cm.icon} ${cm.short}</span>
          <span>${hero.faction}</span>
        </div>
        <div class="hd-stats-grid">
          <div>HP: <strong>${formatNum(stats.hp)}</strong></div>
          <div>ATK: <strong>${formatNum(stats.atk)}</strong></div>
          <div>DEF: <strong>${formatNum(stats.def)}</strong></div>
          <div>SPD: <strong>${stats.spd}</strong></div>
          <div>CRIT: <strong>${stats.crit}%</strong></div>
          <div>PWR: <strong style="color:var(--gold)">${formatNum(stats.power)}</strong></div>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px">
      <button id="m-btn-lv" class="big-btn green" ${canLv ? "" : "disabled"}>
        ${owned.level >= 100 ? "MAX LV 100" : `LV UP (${formatNum(cost.ryo)}🪙)`}
      </button>
      <button id="m-btn-asc" class="big-btn gold" ${canAsc ? "" : "disabled"}>
        ${needShards === null ? "MAX 5★" : `★ UP (${owned.shards || 0}/${needShards})`}
      </button>
    </div>
    <button id="m-btn-party" class="big-btn ${inParty ? "orange" : ""} full" style="margin-bottom:8px">
      ${inParty ? "REMOVE FROM PARTY" : "ADD TO PARTY (MAX 5)"}
    </button>

    <div class="panel-title"><span>GEAR (5 SLOTS)</span><span class="sub-hint">Tap slot to equip/forge</span></div>
    <div class="gear-grid">${gearHtml}</div>

    <div class="panel-title" style="margin-top:8px"><span>JUTSU & SKILLS</span></div>
    ${hero.skills.map(sk => `
      <div class="skill-card">
        <img src="${sk.img}" alt="${sk.name}" />
        <div>
          <div class="sk-name">[${sk.type.toUpperCase()}] ${sk.name}</div>
          <div class="sk-desc">${sk.desc}</div>
        </div>
      </div>
    `).join("")}
  `);

  $("m-btn-lv")?.addEventListener("click", () => {
    const c = getLevelUpCost(owned.level);
    if (owned.level < 100 && state.ryo >= c.ryo && state.exp >= c.exp) {
      state.ryo -= c.ryo;
      state.exp -= c.exp;
      owned.level += 1;
      audio.levelUp();
      engine.syncAllies();
      saveState(state);
      renderAll();
      openHeroModal(heroId);
    }
  });

  $("m-btn-asc")?.addEventListener("click", () => {
    const need = rm.shardNeed[owned.stars];
    if (owned.stars < 5 && (owned.shards || 0) >= need) {
      owned.shards -= need;
      owned.stars += 1;
      audio.ult();
      engine.syncAllies();
      saveState(state);
      renderAll();
      showToast(`${hero.shortName} ascended to ${owned.stars}★!`);
      openHeroModal(heroId);
    }
  });

  $("m-btn-party")?.addEventListener("click", () => {
    if (inParty) {
      if (state.party.length <= 1) {
        showToast("Need at least 1 hero in party!");
        return;
      }
      state.party = state.party.filter(id => id !== heroId);
    } else {
      if (state.party.length >= 5) {
        showToast("Party full (5/5)! Remove one first.");
        return;
      }
      if (!state.party.includes(heroId)) state.party.push(heroId);
    }
    audio.click();
    engine.syncAllies();
    saveState(state);
    renderAll();
    openHeroModal(heroId);
  });

  document.querySelectorAll(".gear-slot").forEach(el => {
    el.addEventListener("click", () => {
      const slotId = el.dataset.slot;
      const matching = state.inventoryGear.filter(g => g.slot === slotId);
      if (matching.length > 0) {
        // Equip best matching gear from inventory
        matching.sort((a, b) => b.value - a.value);
        const best = matching[0];
        if (!owned.gear) owned.gear = {};
        if (owned.gear[slotId]) state.inventoryGear.push(owned.gear[slotId]);
        owned.gear[slotId] = best;
        state.inventoryGear = state.inventoryGear.filter(g => g.uid !== best.uid);
        audio.levelUp();
        showToast(`Equipped ${best.rarity} ${best.name}!`);
        engine.syncAllies();
        saveState(state);
        renderAll();
        openHeroModal(heroId);
      } else if (state.ore >= 5) {
        // Quick-forge a piece directly using 5 Ninja Ore!
        state.ore -= 5;
        state.totalForges += 1;
        const g = rollGear(slotId);
        if (!owned.gear) owned.gear = {};
        if (owned.gear[slotId]) state.inventoryGear.push(owned.gear[slotId]);
        owned.gear[slotId] = g;
        audio.summon(g.rarity === "UR" || g.rarity === "SSR");
        showToast(`Forged ${g.rarity} ${g.name}! (-5 Ore)`);
        engine.syncAllies();
        saveState(state);
        renderAll();
        openHeroModal(heroId);
      } else {
        showToast("No gear in bag. Need 5 Ninja Ore to forge!");
      }
    });
  });
}

// SUMMON (GACHA) TAB
function renderSummon() {
  const panel = $("summon-panel");
  if (activeBanner === "gear") {
    panel.innerHTML = `
      <div class="pixel-heading">FORGE · GEAR SUMMON</div>
      <div class="muted-text" style="text-align:center">Roll weapons, headbands, vests, accessories & relics!</div>
      <div class="rate-list">
        <span style="color:#ff5c38">UR 4%</span>
        <span style="color:#fbbf24">SSR 14%</span>
        <span style="color:#c084fc">SR 32%</span>
        <span style="color:#7dd3fc">R 50%</span>
      </div>
      <div class="muted-text" style="text-align:center">Ninja Ore: <strong style="color:var(--gold)">${state.ore}</strong> · Bag: ${state.inventoryGear.length} items</div>
      <div class="pull-btns">
        <button id="btn-pull-1" class="big-btn orange">FORGE 1x<br/>(5 Ore)</button>
        <button id="btn-pull-10" class="big-btn gold">FORGE 10x<br/>(45 Ore)</button>
      </div>
    `;
    $("btn-pull-1").onclick = () => doGearPull(1, 5);
    $("btn-pull-10").onclick = () => doGearPull(10, 45);
    return;
  }

  const isRateUp = activeBanner === "rateup";
  const featured = HERO_MAP[state.rateUpHero] || HERO_MAP.naruto;
  panel.innerHTML = `
    <div class="pixel-heading">${isRateUp ? `RATE-UP · ${featured.name.toUpperCase()}` : "STANDARD SHINOBI SUMMON"}</div>
    <img class="summon-hero-showcase" src="${isRateUp ? featured.skills[3].img : "assets/skills/naruto_s2.png"}" alt="Banner" />
    ${isRateUp ? `
      <div style="display:flex;gap:6px;margin-bottom:6px">
        <button class="mini-btn ${state.rateUpHero === "naruto" ? "on" : ""}" id="pick-naruto" style="flex:1">Rate-Up: Naruto (UR)</button>
        <button class="mini-btn ${state.rateUpHero === "sasuke" ? "on" : ""}" id="pick-sasuke" style="flex:1">Rate-Up: Sasuke (UR)</button>
      </div>
    ` : ""}
    <div class="rate-list">
      <span style="color:#ff5c38">UR 3%</span>
      <span style="color:#fbbf24">SSR 13%</span>
      <span style="color:#c084fc">SR 34%</span>
      <span style="color:#7dd3fc">R 50%</span>
    </div>
    <div class="muted-text" style="text-align:center">
      SSR Pity: <strong>${state.pitySSR}/30</strong> · UR Pity: <strong>${state.pityUR}/60</strong>
    </div>
    <div class="pull-btns">
      <button id="btn-pull-1" class="big-btn orange">SUMMON 1x<br/>(1 📜 or 150💎)</button>
      <button id="btn-pull-10" class="big-btn gold">SUMMON 10x<br/>(10 📜 or 1350💎)</button>
    </div>
  `;
  $("pick-naruto")?.addEventListener("click", () => { state.rateUpHero = "naruto"; renderSummon(); });
  $("pick-sasuke")?.addEventListener("click", () => { state.rateUpHero = "sasuke"; renderSummon(); });
  $("btn-pull-1").onclick = () => doHeroPull(1, isRateUp);
  $("btn-pull-10").onclick = () => doHeroPull(10, isRateUp);
}

function doHeroPull(count, isRateUp) {
  const gemCost = count === 10 ? 1350 : 150;
  if (state.scrolls >= count) {
    state.scrolls -= count;
  } else if (state.gems >= gemCost) {
    state.gems -= gemCost;
  } else {
    showToast("Need more Scrolls or Gems!");
    return;
  }

  const results = [];
  let hasHigh = false;
  for (let i = 0; i < count; i++) {
    state.totalPulls += 1;
    state.pitySSR += 1;
    state.pityUR += 1;

    let rarity = "R";
    const r = Math.random();
    if (state.pityUR >= 60 || r < 0.03) {
      rarity = "UR";
      state.pityUR = 0;
      state.pitySSR = 0;
    } else if (state.pitySSR >= 30 || r < 0.16) {
      rarity = "SSR";
      state.pitySSR = 0;
    } else if (r < 0.50) {
      rarity = "SR";
    }
    if (rarity === "UR" || rarity === "SSR") hasHigh = true;

    let pool = HERO_ROSTER.filter(h => h.rarity === rarity);
    let hero;
    if (rarity === "UR" && isRateUp && Math.random() < 0.72) {
      hero = HERO_MAP[state.rateUpHero];
    } else {
      hero = pool[Math.floor(Math.random() * pool.length)];
    }

    const isNew = !state.heroes[hero.id];
    const shardsGain = rarity === "UR" ? 20 : rarity === "SSR" ? 15 : 12;
    if (isNew) {
      state.heroes[hero.id] = { level: 1, stars: 0, shards: 10, gear: {} };
    } else {
      state.heroes[hero.id].shards = (state.heroes[hero.id].shards || 0) + shardsGain;
    }
    results.push({ hero, isNew, shardsGain });
  }

  audio.summon(hasHigh);
  saveState(state);
  renderAll();

  openModal(`
    <div class="pixel-heading">SUMMON RESULTS (${count}x)</div>
    <div class="pull-grid">
      ${results.map(res => {
        const rm = RARITY_META[res.hero.rarity];
        return `
          <div class="pull-item ${res.hero.rarity.toLowerCase()}">
            <img src="${res.hero.avatar}" alt="${res.hero.shortName}" />
            <div>
              <div style="font-family:var(--pixel-font);font-size:7px;color:${rm.color}">${res.hero.rarity} · ${res.hero.shortName}</div>
              <div style="font-size:13px;color:var(--text-dim)">${res.isNew ? "NEW HERO!" : `+${res.shardsGain} Shards`}</div>
            </div>
          </div>
        `;
      }).join("")}
    </div>
    <button class="big-btn gold full" id="close-pull-btn">AWESOME!</button>
  `);
  $("close-pull-btn").onclick = closeModal;
}

function doGearPull(count, oreCost) {
  if (state.ore < oreCost) {
    showToast(`Need ${oreCost} Ninja Ore!`);
    return;
  }
  state.ore -= oreCost;
  state.totalForges += count;
  const items = [];
  for (let i = 0; i < count; i++) {
    const slot = GEAR_SLOTS[Math.floor(Math.random() * GEAR_SLOTS.length)].id;
    const g = rollGear(slot);
    state.inventoryGear.push(g);
    items.push(g);
  }
  audio.summon(items.some(g => g.rarity === "UR" || g.rarity === "SSR"));
  saveState(state);
  renderAll();

  openModal(`
    <div class="pixel-heading">FORGED ${count}x GEAR</div>
    <div class="pull-grid">
      ${items.map(g => {
        const rm = RARITY_META[g.rarity];
        return `
          <div class="pull-item ${g.rarity.toLowerCase()}">
            <div style="font-size:22px">${GEAR_SLOTS.find(s => s.id === g.slot).icon}</div>
            <div>
              <div style="font-family:var(--pixel-font);font-size:7px;color:${rm.color}">${g.rarity} ${g.name}</div>
              <div style="font-size:13px;color:var(--green)">+${g.value} ${g.stat.toUpperCase()}</div>
            </div>
          </div>
        `;
      }).join("")}
    </div>
    <button class="big-btn gold full" id="close-forge-btn">EQUIP IN HEROES</button>
  `);
  $("close-forge-btn").onclick = closeModal;
}

// TOWER TAB
function renderTower() {
  const fl = state.towerFloor;
  const recPower = Math.round(1400 * Math.pow(1.26, fl - 1));
  $("tower-floor-num").textContent = fl;
  $("tower-rec-power").textContent = `Rec. Power: ${formatNum(recPower)}`;
  $("tower-rewards").innerHTML = `
    <span>+${80 + fl * 20} 💎</span>
    <span>+${6 + Math.floor(fl * 1.5)} ⛏</span>
    <span>+${formatNum(500 + fl * 220)} 🪙</span>
  `;
  const milestones = [5, 10, 15, 25, 50];
  $("tower-milestones").innerHTML = milestones.map(m => `
    <div class="row-item">
      <span>Floor ${m} ${fl > m ? "✅" : "🔒"}</span>
      <span style="color:var(--gold)">+${m * 40}💎 · +${Math.ceil(m / 2)}📜</span>
    </div>
  `).join("");
}

// VILLAGE TAB (Prestige / Guild / Season)
function renderVillage() {
  $("prestige-lv").textContent = `Lv. ${state.prestige}`;
  $("prestige-desc").textContent = state.maxStage < 5
    ? `Reach Stage 5 to unlock Prestige reset. Grants permanent +25% All Stats & higher Offline Cap.`
    : `Ready to Prestige! Reset Stage & Hero Levels to gain permanent +25% All Stats, +300💎 & +5📜.`;
  $("prestige-stats").innerHTML = `
    <div class="p-stat"><strong>+${state.prestige * 25}%</strong><span>Stat Mult</span></div>
    <div class="p-stat"><strong>${state.offlineCapHours}h</strong><span>Offline Cap</span></div>
    <div class="p-stat"><strong>${state.maxStage}</strong><span>Best Stage</span></div>
  `;
  $("btn-prestige").disabled = state.maxStage < 5;

  // Guild
  $("guild-name").textContent = state.guild.name;
  $("guild-lv").textContent = `Lv. ${state.guild.level}`;
  const atkCost = 400 + state.guild.atkLv * 350;
  const hpCost = 400 + state.guild.hpLv * 350;
  $("guild-actions").innerHTML = `
    <div class="row-item">
      <div><div>Guild ATK Buff (+${state.guild.atkLv * 5}%)</div><div class="sub-hint">Next: +5% Party ATK</div></div>
      <button class="mini-btn orange" id="g-atk-btn">${formatNum(atkCost)}🪙</button>
    </div>
    <div class="row-item">
      <div><div>Guild HP Buff (+${state.guild.hpLv * 6}%)</div><div class="sub-hint">Next: +6% Party HP</div></div>
      <button class="mini-btn green" id="g-hp-btn">${formatNum(hpCost)}🪙</button>
    </div>
  `;
  $("g-atk-btn").onclick = () => {
    if (state.ryo < atkCost) return showToast("Not enough Ryo!");
    state.ryo -= atkCost; state.guild.atkLv += 1; state.guild.level += 1;
    audio.levelUp(); engine.syncAllies(); saveState(state); renderAll();
  };
  $("g-hp-btn").onclick = () => {
    if (state.ryo < hpCost) return showToast("Not enough Ryo!");
    state.ryo -= hpCost; state.guild.hpLv += 1; state.guild.level += 1;
    audio.levelUp(); engine.syncAllies(); saveState(state); renderAll();
  };

  // Season Missions
  const maxLv = Math.max(...Object.values(state.heroes).map(h => h.level));
  $("season-missions").innerHTML = SEASON_MISSIONS.map(m => {
    const val = m.type === "stage" ? state.maxStage
      : m.type === "tower" ? state.towerFloor - 1
      : m.type === "pulls" ? state.totalPulls
      : m.type === "forges" ? state.totalForges
      : maxLv;
    const claimed = state.claimedMissions.includes(m.id);
    const done = val >= m.target;
    const rewardText = Object.entries(m.reward).map(([k, v]) => `+${v} ${k === "gems" ? "💎" : k === "scrolls" ? "📜" : k === "ore" ? "⛏" : k === "exp" ? "📘" : "🪙"}`).join(" ");
    return `
      <div class="row-item">
        <div>
          <div>${m.title} (${Math.min(val, m.target)}/${m.target})</div>
          <div class="sub-hint">${rewardText}</div>
        </div>
        <button class="mini-btn ${claimed ? "" : done ? "gold" : ""}" data-mid="${m.id}" ${claimed || !done ? "disabled" : ""}>
          ${claimed ? "DONE" : done ? "CLAIM" : "LOCK"}
        </button>
      </div>
    `;
  }).join("");

  document.querySelectorAll("[data-mid]").forEach(btn => {
    btn.addEventListener("click", () => {
      const m = SEASON_MISSIONS.find(x => x.id === btn.dataset.mid);
      if (!m || state.claimedMissions.includes(m.id)) return;
      state.claimedMissions.push(m.id);
      Object.entries(m.reward).forEach(([k, v]) => { state[k] = (state[k] || 0) + v; });
      audio.victory();
      saveState(state);
      renderAll();
      showToast(`Claimed: ${m.title}!`);
    });
  });
}

// OFFLINE REWARDS
function showOfflineModal(seconds) {
  const rew = computeOfflineRewards(state, seconds);
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  openModal(`
    <div class="pixel-heading">⏱ IDLE REWARDS</div>
    <p class="muted-text" style="text-align:center">Away for <strong>${hrs}h ${mins}m</strong> (Cap: ${state.offlineCapHours}h)</p>
    <div class="prestige-stats">
      <div class="p-stat"><strong>+${formatNum(rew.ryo)}</strong><span>Ryo 🪙</span></div>
      <div class="p-stat"><strong>+${formatNum(rew.exp)}</strong><span>EXP 📘</span></div>
      <div class="p-stat"><strong>+${rew.gems}</strong><span>Gems 💎</span></div>
    </div>
    <button class="big-btn gold full" id="claim-offline-btn">CLAIM REWARDS</button>
  `);
  $("claim-offline-btn").onclick = () => {
    state.ryo += rew.ryo;
    state.exp += rew.exp;
    state.ore += rew.ore;
    state.gems += rew.gems;
    audio.victory();
    saveState(state);
    renderTopbar();
    closeModal();
    showToast(`Claimed +${formatNum(rew.ryo)} Ryo & +${formatNum(rew.exp)} EXP!`);
  };
}

// UI HELPERS
function addLog(msg, cls = "") {
  const log = $("battle-log");
  if (!log) return;
  const line = document.createElement("div");
  line.className = `log-line ${cls}`;
  line.textContent = msg;
  log.appendChild(line);
  while (log.children.length > 25) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
}

function showCutin(heroName, skillName, img) {
  const el = $("ult-cutin");
  $("ult-cutin-img").src = img;
  $("ult-cutin-hero").textContent = heroName.toUpperCase();
  $("ult-cutin-skill").textContent = skillName.toUpperCase() + "!";
  el.classList.remove("hidden");
  el.style.animation = "none";
  void el.offsetWidth;
  el.style.animation = "";
  clearTimeout(cutinTimeout);
  cutinTimeout = setTimeout(() => el.classList.add("hidden"), 1300);
}

function showBanner(text) {
  const el = $("battle-banner");
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => el.classList.add("hidden"), 1250);
}

function showToast(text) {
  const el = $("toast");
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add("hidden"), 1800);
}

function openModal(html) {
  $("modal-body").innerHTML = html;
  $("modal-overlay").classList.remove("hidden");
}

function closeModal() {
  $("modal-overlay").classList.add("hidden");
}

init();
