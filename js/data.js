// Naruto Shippuuden Idle RPG — Game Data & Constants
// Matches game_spec/spec.md (v0.2) and character_design/*.png

export const RARITY_ORDER = ["R", "SR", "SSR", "UR"];

export const RARITY_META = {
  R:   { label: "R",   color: "#7dd3fc", bg: "#12344d", mult: 1.0,  shardNeed: [20, 40, 60, 100, 150], gachaRate: 0.50 },
  SR:  { label: "SR",  color: "#c084fc", bg: "#2e164a", mult: 1.22, shardNeed: [25, 50, 75, 120, 180], gachaRate: 0.34 },
  SSR: { label: "SSR", color: "#fbbf24", bg: "#4a2c0a", mult: 1.48, shardNeed: [30, 60, 90, 150, 220], gachaRate: 0.13 },
  UR:  { label: "UR",  color: "#ff5c38", bg: "#4f1111", mult: 1.82, shardNeed: [40, 80, 120, 180, 260], gachaRate: 0.03 },
};

export const CLASS_META = {
  tank:    { label: "Tank",             short: "TANK", color: "#4ade80", icon: "🛡", desc: "Frontline shields & taunt" },
  melee:   { label: "DPS Melee",        short: "MELEE", color: "#fb923c", icon: "⚔", desc: "Burst, cleave & crits" },
  ranged:  { label: "DPS Ranged / Mage",short: "MAGE", color: "#38bdf8", icon: "✦", desc: "AoE jutsu & debuffs" },
  support: { label: "Support / Healer", short: "SUPP", color: "#f472b6", icon: "✚", desc: "Healing, buffs & cleanse" },
};

export const GEAR_SLOTS = [
  { id: "weapon",    label: "Weapon",    icon: "🗡", primary: "atk" },
  { id: "headband",  label: "Headband",  icon: "🎗", primary: "def" },
  { id: "vest",      label: "Vest",      icon: "🥋", primary: "hp" },
  { id: "accessory", label: "Accessory", icon: "📿", primary: "crit" },
  { id: "relic",     label: "Relic",     icon: "🔮", primary: "spd" },
];

export const GEAR_TEMPLATES = {
  weapon:    { R: "Kunai Blade",       SR: "Chakra Tanto",       SSR: "Flying Thunder Kunai", UR: "Sage Rasen Blade" },
  headband:  { R: "Leaf Headband",     SR: "Jonin Forehead",     SSR: "Reinforced Plate",     UR: "Hokage Band" },
  vest:      { R: "Chunin Vest",       SR: "Flak Jacket",        SSR: "ANBU Combat Armor",    UR: "Kurama Cloak" },
  accessory: { R: "Shuriken Pouch",    SR: "Scroll Case",        SSR: "Uchiha Crest",         UR: "Toad Sage Bead" },
  relic:     { R: "Chakra Tag",        SR: "Byakugan Lens",      SSR: "Hashirama Charm",      UR: "Rinnegan Shard" },
};

export const HERO_ROSTER = [
  {
    id: "naruto",
    name: "Naruto Uzumaki",
    shortName: "Naruto",
    rarity: "UR",
    role: "melee",
    faction: "Team 7",
    element: "Wind",
    color: "#ff8c24",
    portrait: "assets/portraits/naruto.png",
    avatar: "assets/avatars/naruto.png",
    baseStats: { hp: 1420, atk: 168, def: 78, spd: 112, crit: 18, critDmg: 170, pen: 14, heal: 0 },
    growth:    { hp: 118,  atk: 16.5, def: 6.4 },
    skills: [
      { id: "naruto_s1", name: "Rasengan", type: "active", cd: 5.5, img: "assets/skills/naruto_s1.png", power: 2.1, effect: "burst", fx: "rasengan", desc: "Smashes nearest enemy with a spiraling wind sphere for 210% ATK." },
      { id: "naruto_s2", name: "Shadow Clone Jutsu", type: "active", cd: 9.0, img: "assets/skills/naruto_s2.png", power: 0.9, effect: "multi", hits: 3, fx: "clone", desc: "Summons clones to strike 3 random enemies for 90% ATK each." },
      { id: "naruto_s3", name: "Rasenshuriken", type: "passive", cd: 0, img: "assets/skills/naruto_s3.png", power: 1.5, effect: "crit_atk", fx: "shuriken", desc: "Passive: +12% Crit Rate and +15% ATK against bosses." },
      { id: "naruto_s4", name: "Nine-Tails Chakra Mode", type: "ultimate", cd: 0, img: "assets/skills/naruto_s4.png", power: 3.4, effect: "aoe_buff", fx: "kyuubi", desc: "Ultimate: Unleashes Kurama chakra for 340% AoE ATK & boosts party ATK +25% for 6s." },
    ],
  },
  {
    id: "sasuke",
    name: "Sasuke Uchiha",
    shortName: "Sasuke",
    rarity: "UR",
    role: "ranged",
    faction: "Team 7",
    element: "Lightning",
    color: "#60a5fa",
    portrait: "assets/portraits/sasuke.png",
    avatar: "assets/avatars/sasuke.png",
    baseStats: { hp: 1160, atk: 185, def: 64, spd: 120, crit: 22, critDmg: 185, pen: 24, heal: 0 },
    growth:    { hp: 96,   atk: 18.0, def: 5.2 },
    skills: [
      { id: "sasuke_s1", name: "Chidori", type: "active", cd: 5.0, img: "assets/skills/sasuke_s1.png", power: 2.35, effect: "burst", fx: "chidori", desc: "Piercing lightning strike ignoring 25% DEF for 235% ATK." },
      { id: "sasuke_s2", name: "Fireball Jutsu", type: "active", cd: 8.5, img: "assets/skills/sasuke_s2.png", power: 1.45, effect: "aoe_burn", fx: "fireball", desc: "Launches a blazing fireball hitting all enemies for 145% ATK + burn." },
      { id: "sasuke_s3", name: "Chidori Stream", type: "passive", cd: 0, img: "assets/skills/sasuke_s3.png", power: 0, effect: "pen_spd", fx: "lightning", desc: "Passive: +18% Armor Pen and +10% Attack Speed." },
      { id: "sasuke_s4", name: "Amaterasu", type: "ultimate", cd: 0, img: "assets/skills/sasuke_s4.png", power: 3.6, effect: "aoe_burn", fx: "amaterasu", desc: "Ultimate: Black flames engulf all foes for 360% ATK and heavy DoT." },
    ],
  },
  {
    id: "kakashi",
    name: "Kakashi Hatake",
    shortName: "Kakashi",
    rarity: "SSR",
    role: "melee",
    faction: "Team 7",
    element: "Lightning",
    color: "#38bdf8",
    portrait: "assets/portraits/kakashi.png",
    avatar: "assets/avatars/kakashi.png",
    baseStats: { hp: 1280, atk: 148, def: 82, spd: 118, crit: 20, critDmg: 165, pen: 16, heal: 0 },
    growth:    { hp: 108,  atk: 14.2, def: 6.8 },
    skills: [
      { id: "kakashi_s1", name: "Lightning Blade", type: "active", cd: 5.8, img: "assets/skills/kakashi_s1.png", power: 2.15, effect: "burst", fx: "chidori", desc: "Cuts through the frontline with Raikiri for 215% ATK." },
      { id: "kakashi_s2", name: "Earth Wall", type: "active", cd: 10.0, img: "assets/skills/kakashi_s2.png", power: 0.25, effect: "shield_party", fx: "earth", desc: "Raises a Mud Wall shielding all allies for 25% Max HP." },
      { id: "kakashi_s3", name: "Sharingan Prediction", type: "passive", cd: 0, img: "assets/skills/kakashi_s3.png", power: 0, effect: "dodge_crit", fx: "sharingan", desc: "Passive: +10% Crit Rate and +12% Party DEF." },
      { id: "kakashi_s4", name: "Kamui", type: "ultimate", cd: 0, img: "assets/skills/kakashi_s4.png", power: 3.1, effect: "aoe_debuff", fx: "kamui", desc: "Ultimate: Warps space for 310% AoE ATK & shreds enemy DEF." },
    ],
  },
  {
    id: "sakura",
    name: "Sakura Haruno",
    shortName: "Sakura",
    rarity: "SSR",
    role: "support",
    faction: "Team 7",
    element: "Earth",
    color: "#f472b6",
    portrait: "assets/portraits/sakura.png",
    avatar: "assets/avatars/sakura.png",
    baseStats: { hp: 1240, atk: 124, def: 86, spd: 115, crit: 12, critDmg: 150, pen: 5, heal: 32 },
    growth:    { hp: 104,  atk: 11.4, def: 7.2 },
    skills: [
      { id: "sakura_s1", name: "Cherry Blossom Clash", type: "active", cd: 6.5, img: "assets/skills/sakura_s1.png", power: 1.65, effect: "aoe", fx: "earth", desc: "Shatters the ground dealing 165% ATK to front enemies." },
      { id: "sakura_s2", name: "Medical Ninjutsu", type: "active", cd: 7.0, img: "assets/skills/sakura_s2.png", power: 1.9, effect: "heal_party", fx: "heal", desc: "Restores HP to the whole party equal to 190% ATK and cleanses debuffs." },
      { id: "sakura_s3", name: "Strength of a Hundred Seal", type: "passive", cd: 0, img: "assets/skills/sakura_s3.png", power: 0, effect: "heal_boost", fx: "heal", desc: "Passive: +20% Healing Power and +10% Max HP." },
      { id: "sakura_s4", name: "Shannaro! Punch", type: "ultimate", cd: 0, img: "assets/skills/sakura_s4.png", power: 2.6, effect: "heal_and_smash", fx: "sakura", desc: "Ultimate: Smashes all enemies for 260% ATK and heals allies 25% HP." },
    ],
  },
  {
    id: "yamato",
    name: "Yamato",
    shortName: "Yamato",
    rarity: "SSR",
    role: "tank",
    faction: "Team 7",
    element: "Wood",
    color: "#4ade80",
    portrait: "assets/portraits/yamato.png",
    avatar: "assets/avatars/yamato.png",
    baseStats: { hp: 1920, atk: 106, def: 122, spd: 96, crit: 10, critDmg: 145, pen: 5, heal: 0 },
    growth:    { hp: 162,  atk: 9.8,  def: 10.6 },
    skills: [
      { id: "yamato_s1", name: "Wood Prison", type: "active", cd: 7.5, img: "assets/skills/yamato_s1.png", power: 1.35, effect: "taunt_stun", fx: "wood", desc: "Traps enemies in timber for 135% ATK and taunts foes." },
      { id: "yamato_s2", name: "Wood Clone", type: "active", cd: 9.5, img: "assets/skills/yamato_s2.png", power: 0.32, effect: "shield_self", fx: "wood", desc: "Creates a defensive clone granting 32% Max HP shield." },
      { id: "yamato_s3", name: "Nativity of Trees", type: "passive", cd: 0, img: "assets/skills/yamato_s3.png", power: 0, effect: "tank_aura", fx: "wood", desc: "Passive: +18% Max HP and +15% Party DEF." },
      { id: "yamato_s4", name: "Wood Wall", type: "ultimate", cd: 0, img: "assets/skills/yamato_s4.png", power: 1.9, effect: "shield_party", fx: "wood", desc: "Ultimate: Raises a massive Wood Dome shielding allies 38% HP and countering foes." },
    ],
  },
  {
    id: "hinata",
    name: "Hinata Hyuga",
    shortName: "Hinata",
    rarity: "SR",
    role: "melee",
    faction: "Team 8",
    element: "Yin-Yang",
    color: "#a78bfa",
    portrait: "assets/portraits/hinata.png",
    avatar: "assets/avatars/hinata.png",
    baseStats: { hp: 1180, atk: 122, def: 74, spd: 114, crit: 18, critDmg: 160, pen: 16, heal: 0 },
    growth:    { hp: 96,   atk: 11.8, def: 6.2 },
    skills: [
      { id: "hinata_s1", name: "Gentle Fist Strike", type: "active", cd: 5.5, img: "assets/skills/hinata_s1.png", power: 1.85, effect: "burst", fx: "trigram", desc: "Strikes chakra tenketsu for 185% ATK ignoring part of DEF." },
      { id: "hinata_s2", name: "8 Trigrams 64 Palms", type: "active", cd: 8.8, img: "assets/skills/hinata_s2.png", power: 1.35, effect: "aoe", fx: "trigram", desc: "Rapid palm barrage hitting foes for 135% ATK and slowing them." },
      { id: "hinata_s3", name: "Byakugan Activation", type: "passive", cd: 0, img: "assets/skills/hinata_s3.png", power: 0, effect: "crit_atk", fx: "trigram", desc: "Passive: +14% Crit Rate and +10% Armor Pen." },
      { id: "hinata_s4", name: "Twin Lion Fists", type: "ultimate", cd: 0, img: "assets/skills/hinata_s4.png", power: 2.9, effect: "aoe", fx: "lions", desc: "Ultimate: Dual chakra lions unleash 290% AoE ATK & drain enemy momentum." },
    ],
  },
  {
    id: "shino",
    name: "Shino Aburame",
    shortName: "Shino",
    rarity: "SR",
    role: "ranged",
    faction: "Team 8",
    element: "Yin-Yang",
    color: "#34d399",
    portrait: "assets/portraits/shino.png",
    avatar: "assets/avatars/shino.png",
    baseStats: { hp: 1090, atk: 128, def: 70, spd: 108, crit: 14, critDmg: 155, pen: 18, heal: 0 },
    growth:    { hp: 88,   atk: 12.2, def: 5.8 },
    skills: [
      { id: "shino_s1", name: "Parasitic Insects", type: "active", cd: 6.0, img: "assets/skills/shino_s1.png", power: 1.55, effect: "aoe_burn", fx: "bugs", desc: "Swarms foes for 155% ATK and applies chakra-drain DoT." },
      { id: "shino_s2", name: "Insect Clone", type: "active", cd: 9.0, img: "assets/skills/shino_s2.png", power: 0.22, effect: "shield_self", fx: "bugs", desc: "Scatters into beetles granting 22% Max HP barrier." },
      { id: "shino_s3", name: "Insect Sphere", type: "passive", cd: 0, img: "assets/skills/shino_s3.png", power: 0, effect: "pen_spd", fx: "bugs", desc: "Passive: +12% Armor Pen and +10% DEF." },
      { id: "shino_s4", name: "Nano-Sized Venom Beetles", type: "ultimate", cd: 0, img: "assets/skills/shino_s4.png", power: 2.75, effect: "aoe_burn", fx: "bugs", desc: "Ultimate: Infects all foes with venom beetles for 275% AoE ATK + poison." },
    ],
  },
  {
    id: "kiba",
    name: "Kiba Inuzuka",
    shortName: "Kiba",
    rarity: "R",
    role: "melee",
    faction: "Team 8",
    element: "Wind",
    color: "#fbbf24",
    portrait: "assets/portraits/kiba.png",
    avatar: "assets/avatars/kiba.png",
    baseStats: { hp: 1080, atk: 112, def: 64, spd: 116, crit: 16, critDmg: 155, pen: 10, heal: 0 },
    growth:    { hp: 86,   atk: 10.6, def: 5.0 },
    skills: [
      { id: "kiba_s1", name: "Fang Over Fang", type: "active", cd: 5.2, img: "assets/skills/kiba_s1.png", power: 1.75, effect: "multi", hits: 2, fx: "fang", desc: "Spins with Akamaru hitting 2 enemies for 175% ATK." },
      { id: "kiba_s2", name: "Man-Beast Clone", type: "active", cd: 8.5, img: "assets/skills/kiba_s2.png", power: 1.3, effect: "burst", fx: "fang", desc: "Transforms for ferocious melee burst (130% ATK + speed)." },
      { id: "kiba_s3", name: "Dynamic Marking", type: "passive", cd: 0, img: "assets/skills/kiba_s3.png", power: 0, effect: "crit_atk", fx: "fang", desc: "Passive: +10% Crit Rate and +8% Party SPD." },
      { id: "kiba_s4", name: "Double Wolf Fang", type: "ultimate", cd: 0, img: "assets/skills/kiba_s4.png", power: 2.5, effect: "aoe", fx: "fang", desc: "Ultimate: Giant two-headed wolf tears through all foes for 250% ATK." },
    ],
  },
];

export const HERO_MAP = Object.fromEntries(HERO_ROSTER.map(h => [h.id, h]));

// Synergy / Bond definitions (matches spec: element/faction or character pairs)
export const SYNERGIES = [
  { id: "team7_2", name: "Team 7 (2)", req: ["naruto", "sasuke", "sakura", "kakashi", "yamato"], count: 2, bonus: { hpPct: 10 }, label: "+10% HP" },
  { id: "team7_4", name: "Team 7 (4)", req: ["naruto", "sasuke", "sakura", "kakashi", "yamato"], count: 4, bonus: { atkPct: 18, hpPct: 12 }, label: "+18% ATK, +12% HP" },
  { id: "team8_2", name: "Team 8 (2)", req: ["hinata", "kiba", "shino"], count: 2, bonus: { crit: 10, spdPct: 8 }, label: "+10% Crit, +8% SPD" },
  { id: "team8_3", name: "Team 8 (3)", req: ["hinata", "kiba", "shino"], count: 3, bonus: { atkPct: 15, crit: 12 }, label: "+15% ATK, +12% Crit" },
  { id: "rivals",  name: "Rivals: Naruto & Sasuke", req: ["naruto", "sasuke"], count: 2, bonus: { atkPct: 15, crit: 8 }, label: "+15% ATK, +8% Crit" },
  { id: "sensei",  name: "Konoha Sensei", req: ["kakashi", "yamato"], count: 2, bonus: { defPct: 20, hpPct: 10 }, label: "+20% DEF, +10% HP" },
  { id: "bond_nh", name: "Warm Bond: Naruto & Hinata", req: ["naruto", "hinata"], count: 2, bonus: { hpPct: 14, atkPct: 8 }, label: "+14% HP, +8% ATK" },
];

export const STAGE_CHAPTERS = [
  { name: "Konoha Gates",     bg: "konoha",  sky: ["#4ea8de", "#90e0ef"], ground: "#6b705c", accent: "#a5a58d" },
  { name: "Forest of Death",  bg: "forest",  sky: ["#2d6a4f", "#52b788"], ground: "#3a5a40", accent: "#588157" },
  { name: "Hidden Sand",      bg: "desert",  sky: ["#e09f3e", "#fff3b0"], ground: "#b08968", accent: "#ddb892" },
  { name: "Akatsuki Hideout", bg: "cave",    sky: ["#1f242d", "#3c2a4d"], ground: "#2c2e3e", accent: "#5e548e" },
  { name: "Final Valley",     bg: "valley",  sky: ["#370617", "#9d0208"], ground: "#3d405b", accent: "#6d597a" },
];

export const ENEMY_TYPES = [
  { name: "Rogue Genin",     color: "#94a3b8", band: "#ef4444", body: "#334155", scale: 1.0,  isBoss: false },
  { name: "Sound Shinobi",   color: "#a78bfa", band: "#f59e0b", body: "#4c1d95", scale: 1.05, isBoss: false },
  { name: "Mist Swordsman",  color: "#38bdf8", band: "#e2e8f0", body: "#1e3a8a", scale: 1.12, isBoss: false },
  { name: "Sand Puppet",     color: "#fbbf24", band: "#78350f", body: "#92400e", scale: 1.1,  isBoss: false },
  { name: "Zetsu Clone",     color: "#4ade80", band: "#f8fafc", body: "#14532d", scale: 1.15, isBoss: false },
  { name: "Akatsuki Captain",color: "#f43f5e", band: "#f8fafc", body: "#0f172a", scale: 1.38, isBoss: true },
  { name: "Tailed Beast Shade", color: "#ff5c38", band: "#fbbf24", body: "#7f1d1d", scale: 1.5, isBoss: true },
];

export const SEASON_MISSIONS = [
  { id: "m_stage5",   title: "Reach Stage 5",     target: 5,   type: "stage",    reward: { gems: 300, scrolls: 5 } },
  { id: "m_stage15",  title: "Reach Stage 15",    target: 15,  type: "stage",    reward: { gems: 600, scrolls: 10 } },
  { id: "m_tower5",   title: "Clear Tower Fl. 5", target: 5,   type: "tower",    reward: { gems: 400, ore: 20 } },
  { id: "m_pulls10",  title: "Summon 10 Times",   target: 10,  type: "pulls",    reward: { scrolls: 5, ryo: 5000 } },
  { id: "m_level20",  title: "Hero Lv. 20",       target: 20,  type: "maxLevel", reward: { gems: 350, exp: 4000 } },
  { id: "m_forge3",   title: "Forge 3 Gear",      target: 3,   type: "forges",   reward: { ore: 15, ryo: 4000 } },
];

export function formatNum(n) {
  const num = Math.floor(n || 0);
  if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(2) + "B";
  if (num >= 1_000_000)     return (num / 1_000_000).toFixed(2) + "M";
  if (num >= 10_000)        return (num / 1_000).toFixed(1) + "K";
  return num.toLocaleString();
}

export function getHeroStats(heroId, state) {
  const base = HERO_MAP[heroId];
  const owned = state.heroes[heroId];
  if (!base || !owned) return null;

  const lv = owned.level || 1;
  const stars = owned.stars || 0;
  const starMult = 1 + stars * 0.22;
  const prestigeMult = 1 + (state.prestige || 0) * 0.25;
  const guildAtkPct = (state.guild?.atkLv || 0) * 5;
  const guildHpPct = (state.guild?.hpLv || 0) * 6;

  let hp = (base.baseStats.hp + base.growth.hp * (lv - 1)) * starMult * prestigeMult;
  let atk = (base.baseStats.atk + base.growth.atk * (lv - 1)) * starMult * prestigeMult;
  let def = (base.baseStats.def + base.growth.def * (lv - 1)) * starMult * prestigeMult;
  let spd = base.baseStats.spd;
  let crit = base.baseStats.crit;
  let critDmg = base.baseStats.critDmg;
  let pen = base.baseStats.pen;
  let heal = base.baseStats.heal;

  // Gear bonuses
  const gearList = owned.gear || {};
  Object.values(gearList).forEach(g => {
    if (!g) return;
    if (g.stat === "hp") hp += g.value;
    if (g.stat === "atk") atk += g.value;
    if (g.stat === "def") def += g.value;
    if (g.stat === "crit") crit += g.value;
    if (g.stat === "spd") spd += g.value;
  });

  // Guild buff
  atk *= (1 + guildAtkPct / 100);
  hp *= (1 + guildHpPct / 100);

  // Passive skill bonuses
  if (base.id === "naruto") { crit += 12; }
  if (base.id === "sasuke") { pen += 18; spd *= 1.10; }
  if (base.id === "kakashi") { crit += 10; }
  if (base.id === "sakura") { hp *= 1.10; heal += 20; }
  if (base.id === "yamato") { hp *= 1.18; }
  if (base.id === "hinata") { crit += 14; pen += 10; }
  if (base.id === "shino") { pen += 12; def *= 1.10; }
  if (base.id === "kiba") { crit += 10; }

  // Synergy bonuses (for heroes in active party)
  const activeSynergies = getActiveSynergies(state.party);
  activeSynergies.forEach(syn => {
    if (state.party.includes(heroId)) {
      if (syn.bonus.atkPct) atk *= (1 + syn.bonus.atkPct / 100);
      if (syn.bonus.hpPct)  hp  *= (1 + syn.bonus.hpPct / 100);
      if (syn.bonus.defPct) def *= (1 + syn.bonus.defPct / 100);
      if (syn.bonus.spdPct) spd *= (1 + syn.bonus.spdPct / 100);
      if (syn.bonus.crit)   crit += syn.bonus.crit;
    }
  });

  return {
    hp: Math.round(hp),
    atk: Math.round(atk),
    def: Math.round(def),
    spd: Math.round(spd),
    crit: Math.min(95, Math.round(crit)),
    critDmg: Math.round(critDmg),
    pen: Math.min(80, Math.round(pen)),
    heal: Math.round(heal),
    power: Math.round(hp * 0.14 + atk * 1.9 + def * 1.1 + spd * 1.6 + crit * 8),
  };
}

export function getActiveSynergies(party) {
  return SYNERGIES.filter(syn => {
    const matchCount = syn.req.filter(id => party.includes(id)).length;
    return matchCount >= syn.count;
  });
}

export function getTeamPower(state) {
  return state.party.reduce((sum, id) => {
    const s = getHeroStats(id, state);
    return sum + (s ? s.power : 0);
  }, 0);
}

export function getLevelUpCost(level) {
  return {
    ryo: Math.round(120 * Math.pow(1.13, level - 1)),
    exp: Math.round(100 * Math.pow(1.12, level - 1)),
  };
}

export function rollGear(slotId, forcedRarity = null) {
  const slot = GEAR_SLOTS.find(s => s.id === slotId) || GEAR_SLOTS[0];
  let rarity = forcedRarity;
  if (!rarity) {
    const r = Math.random();
    if (r < 0.04) rarity = "UR";
    else if (r < 0.18) rarity = "SSR";
    else if (r < 0.50) rarity = "SR";
    else rarity = "R";
  }
  const mult = RARITY_META[rarity].mult;
  const baseVal = {
    atk:  32,
    def:  18,
    hp:   260,
    crit: 6,
    spd:  8,
  }[slot.primary];
  const jitter = 0.85 + Math.random() * 0.35;
  const value = Math.max(1, Math.round(baseVal * mult * mult * jitter));
  return {
    uid: "g_" + Date.now() + "_" + Math.floor(Math.random() * 99999),
    slot: slot.id,
    name: GEAR_TEMPLATES[slot.id][rarity],
    rarity,
    stat: slot.primary,
    value,
  };
}

export function createInitialState() {
  return {
    ryo: 1800,
    exp: 1200,
    gems: 1500,
    scrolls: 12,
    ore: 20,
    stage: 1,
    maxStage: 1,
    towerFloor: 1,
    prestige: 0,
    offlineCapHours: 8, // 8h -> 12h (prestige 1) -> 24h (prestige 3)
    totalPulls: 0,
    totalForges: 0,
    pitySSR: 0,
    pityUR: 0,
    rateUpHero: "naruto",
    speed: 1,
    autoUlt: true,
    muted: false,
    lastSave: Date.now(),
    lastGuildTribute: 0,
    guild: { name: "Leaf Will of Fire", level: 1, exp: 0, atkLv: 0, hpLv: 0 },
    claimedMissions: [],
    // Starter team (5 distinct heroes covering Tank / Melee / Ranged / Support!)
    heroes: {
      naruto:  { level: 1, stars: 0, shards: 15, gear: {} },
      sasuke:  { level: 1, stars: 0, shards: 10, gear: {} },
      sakura:  { level: 1, stars: 0, shards: 15, gear: {} },
      yamato:  { level: 1, stars: 0, shards: 10, gear: {} },
      kiba:    { level: 1, stars: 0, shards: 20, gear: {} },
    },
    party: ["yamato", "naruto", "kiba", "sasuke", "sakura"],
    inventoryGear: [
      rollGear("weapon", "SR"),
      rollGear("vest", "R"),
    ],
  };
}
