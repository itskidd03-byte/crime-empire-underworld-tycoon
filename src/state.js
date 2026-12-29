import {
  OFFICIALS, RIVALS, DISTRICTS, RANKS, SPECIALIZATIONS, STOCK_META, CATALOG_BY_ID,
  CREW_TRAIT_IDS, CONTRACT_TYPES, PRESTIGE_TIERS, GOALS, SAFEHOUSE_UPGRADES, STORE_UPGRADES, TRAINING,   FLEET_UPGRADES, MAX_FLOORS, ESTATES,
  clamp, randInt, pick, uid,
} from './data.js';
import { randomLook } from './models.js';

// Note: helper arrays below keep generation deterministic enough without extra deps.
const FIRST = ['Nico', 'Mara', 'Dante', 'Rosa', 'Silas', 'Vera', 'Enzo', 'Nadia', 'Cass', 'Milo', 'Juno', 'Rook', 'Tess', 'Omar', 'Lena', 'Cruz', 'Ivy', 'Bruno', 'Sable', 'Theo', 'Kira', 'Axel', 'Nora', 'Vince', 'Zara', 'Hugo', 'Pia', 'Jax', 'Etta', 'Memo'];
const LAST = ['Vale', 'Moretti', 'Kane', 'Solis', 'Drake', 'Voss', 'Reyes', 'Kovac', 'Sloane', 'Mercer', 'Sato', 'Rourke', 'Bishop', 'Costa', 'Hale', 'Mako', 'Vidal', 'Wren', 'Cross', 'Sable', 'Okafor', 'Luna', 'Frost', 'Dax', 'Petrova', 'Moss', 'Cinder', 'Quill'];

function randomName() {
  return `${pick(FIRST)} ${pick(LAST)}`;
}

export function makeEmployee(overrides = {}) {
  const spec = overrides.spec || pick(SPECIALIZATIONS);
  const quality = overrides.quality || 0;
  const boost = clamp(quality, 0, 40);
  const eff = overrides.efficiency ?? randInt(36 + boost * 0.5, 68 + boost);
  const combat = overrides.combat ?? randInt(22 + boost * 0.5, 62 + boost);
  const rank = overrides.rank || 0;
  const salaryBase = RANKS[rank].salary;
  const e = {
    id: uid('emp'),
    name: overrides.name || randomName(),
    look: overrides.look || randomLook(),
    rank,
    spec,
    xp: overrides.xp ?? 0,
    salary: overrides.salary ?? Math.round(salaryBase * (0.9 + eff / 500)),
    trait: overrides.trait || pick(CREW_TRAIT_IDS),
    loyalty: overrides.loyalty ?? randInt(40, 76),
    morale: overrides.morale ?? randInt(54, 86),
    efficiency: Math.round(eff),
    combat: Math.round(combat),
    assignedTo: null,
    heistId: null,
    injuredUntil: 0,
    detainedUntil: 0,
    lastRaiseDay: 0,
    joinedDay: 1,
    ...overrides,
  };
  e.spec = spec;
  e.rank = rank;
  return e;
}

export function makeCandidate(quality = 0, tier = 0) {
  const e = makeEmployee({ quality: quality + tier * 2 });
  const cost = Math.round(400 + (e.efficiency + e.combat) * 6 + (e.loyalty + e.morale) * 1.5 + (tier * 120));
  return { ...e, candidate: true, cost };
}

function makeOfficial(def) {
  return {
    ...def,
    known: !!def.known,
    relationship: def.known ? randInt(12, 24) : 0,
    suspicion: 0,
    recruited: false,
    lastFavorAt: -999,
    lastGiftAt: -999,
    lastAction: '',
  };
}

function makeRivals() {
  return RIVALS.map((r) => ({ ...r, power: randInt(48, 66), relation: randInt(-22, -6), grudge: 0, lastMoveAt: 0 }));
}

export function freshDayStats() {
  return { earned: 0, spent: 0, turf: 0, customers: 0, heistsWon: 0, heistsFailed: 0 };
}

// Three random contract jobs for the board. Rewards grow with prestige tier.
export function makeContracts(state) {
  const tier = state.tier || 0;
  const avail = CONTRACT_TYPES.filter((t) => (t.tier || 0) <= tier);
  const pool = avail.length ? avail : [CONTRACT_TYPES[0]];
  const colors = ['#e8b552', '#4ea8d8', '#e04863', '#50d6a0'];
  const districts = (state.districts || []).filter((d) => d.id !== 'underground');
  const list = [];
  for (let i = 0; i < 3; i++) {
    const t = pick(pool);
    const scale = 1 + 0.22 * tier + i * 0.05;
    const d = districts.length ? pick(districts) : { id: 'commercial' };
    list.push({
      id: uid('ct'), templateId: t.id, name: `${t.name} #${i + 1}`, cat: t.cat, code: t.code, color: pick(colors),
      tier: t.tier || 0, roles: [...t.roles], minCrew: t.roles.length,
      reward: [Math.round(t.reward[0] * scale), Math.round(t.reward[1] * scale)],
      prep: Math.round(t.prep * (1 + tier * 0.15)), heat: t.heat, duration: t.duration, security: t.security,
      gear: [...t.gear], desc: t.desc, districtId: d.id,
    });
  }
  return list;
}

function makeDistricts() {
  return DISTRICTS.map((d) => ({ ...d }));
}

export function defaultStock() {
  return Object.fromEntries(Object.keys(STOCK_META).map((k) => [k, 0]));
}

export function createInitialState(quality = 'high') {
  const starterOffice = {
    uid: uid('it'), type: 'small_office', x: -15.4, y: 0, z: -11.3, rot: 0, level: 0,
    levelUp: 1, active: true, style: 0,
  };
  const nico = makeEmployee({
    name: 'Nico Vale', spec: 'Weapons', efficiency: 62, combat: 54, loyalty: 68, morale: 74, salary: 98,
  });
  nico.look = { ...nico.look, clothing: '#232a36', shirt: '#c9bfa8', accent: '#9e1230', hairStyle: 0, beard: true, glasses: false, hat: 'none' };
  const candidates = [];
  for (let i = 0; i < 5; i++) candidates.push(makeCandidate(0, 0));
  const now = Date.now();
  const st = {
    version: 1,
    createdAt: now,
    savedAt: now,
    elapsed: 0,
    clock: 16 * 60,
    day: 1,
    cash: 75000,
    bank: 0,
    influence: 10,
    prestigePoints: 0,
    tier: 0,
    heat: 4,
    wanted: 0,
    items: [starterOffice],
    employees: [nico],
    candidates,
    vehicles: [{
      id: uid('veh'), type: 'starter', color: '#3b424c', x: 7.5, z: 23, rot: 0,
      upgrades: { engine: 0, turbo: 0, tires: 0, armor: 0 },
    }],
    activeVehicleId: null,
    rideAlongId: null,
    gear: { masks: 1, lockpicks: 1 },
    stock: defaultStock(),
    training: 0,
    fleetLevel: 0,
    safehouseLevel: 0,
    storeLevel: 0,
    goals: { claimed: [] },
    dayStats: freshDayStats(),
    lastReport: null,
    contracts: [],
    officials: OFFICIALS.map(makeOfficial),
    rivals: makeRivals(),
    districts: makeDistricts(),
    expansions: [],
    estate: 0,
    floors: 1,
    heists: [],
    activeHeists: [],
    lastHeistResult: null,
    drive: null,
    pendingEvent: null,
    pendingEnforcement: null,
    inspection: null,
    nextEventAt: 24,
    nextPoliceAt: 70,
    protectionUntil: 0,
    investigationDelayUntil: 0,
    warningUntil: 0,
    shutdownUntil: 0,
    courtFavor: 0,
    demandBoost: 0,
    demandBoostUntil: 0,
    rep: { feared: 8, respected: 8, connected: 4, flashy: 6 },
    stats: {
      lifetimeEarned: 0, runEarned: 0, heistsWon: 0, heistsFailed: 0, itemsPlaced: 0,
      employeesHired: 1, bribes: 0, days: 1, territories: 0, raidsSurvived: 0, missionsLaunched: 0,
      customers: 0, turfEarned: 0, chasesEscaped: 0, chasesLost: 0, defendsWon: 0,
    },
    tutorial: { station: false, staffed: false, stock: false, hire: false, heist: false, bribe: false, expand: false, dismissed: false },
    settings: {
      quality, sound: true, gridSnap: true, freePlacement: false, snapObjects: true,
      tutorial: true, showHints: true, sensitivity: 1, showFps: false,
      sfxVolume: 0.8, musicVolume: 0.5, vibrate: true,
    },
    log: [
      { text: 'You take the keys to an empty warehouse in the Industrial District.', kind: 'info', t: 0 },
      { text: 'Nico Vale is waiting by the old office. He needs a workstation.', kind: 'info', t: 0 },
    ],
    news: [],
    lastFinanceCache: null,
  };
  st.contracts = makeContracts(st);
  return st;
}

export function normalizeState(saved, quality = 'high') {
  const base = createInitialState(quality);
  if (!saved || typeof saved !== 'object') return base;
  const s = { ...base, ...saved };
  s.settings = { ...base.settings, ...(saved.settings || {}) };
  s.stats = { ...base.stats, ...(saved.stats || {}) };
  s.tutorial = { ...base.tutorial, ...(saved.tutorial || {}) };
  s.rep = { ...base.rep, ...(saved.rep || {}) };
  s.gear = { ...base.gear, ...(saved.gear || {}) };
  s.stock = { ...base.stock, ...(saved.stock || {}) };
  if (!Array.isArray(s.items)) s.items = base.items;
  if (!Array.isArray(s.employees)) s.employees = base.employees;
  if (!Array.isArray(s.candidates)) s.candidates = base.candidates;
  if (!Array.isArray(s.vehicles)) s.vehicles = base.vehicles;
  for (const key of ['officials', 'rivals', 'districts']) if (!Array.isArray(s[key])) s[key] = base[key];
  // Fill new district fields (strength, income, travel) for older saves.
  s.districts = s.districts.map((d) => ({ ...(DISTRICTS.find((x) => x.id === d.id) || {}), ...d }));
  s.tier = clamp(Math.round(Number(s.tier) || 0), 0, PRESTIGE_TIERS.length - 1);
  s.training = clamp(Math.round(Number(s.training) || 0), 0, TRAINING.max);
  s.fleetLevel = clamp(Math.round(Number(s.fleetLevel) || 0), 0, FLEET_UPGRADES.length - 1);
  s.safehouseLevel = clamp(Math.round(Number(s.safehouseLevel) || 0), 0, SAFEHOUSE_UPGRADES.length);
  s.storeLevel = clamp(Math.round(Number(s.storeLevel) || 0), 0, STORE_UPGRADES.length);
  if (!s.goals || !Array.isArray(s.goals.claimed)) s.goals = { claimed: [] };
  s.goals.claimed = s.goals.claimed.filter((id) => GOALS.some((g) => g.id === id));
  if (!s.dayStats || typeof s.dayStats !== 'object') s.dayStats = freshDayStats();
  s.dayStats = { ...freshDayStats(), ...s.dayStats };
  for (const r of s.rivals) if (typeof r.grudge !== 'number') r.grudge = 0;
  for (const d of s.districts) {
    if (typeof d.sabotageUntil !== 'number') d.sabotageUntil = 0;
    if (typeof d.lastSabotageAt !== 'number') d.lastSabotageAt = -999;
  }
  // The board can be empty late in a day, so only build contracts when a save has none stored.
  const validContract = (c) => c && typeof c.id === 'string' && Array.isArray(c.roles) && Array.isArray(c.reward) && c.reward.length === 2 && Array.isArray(c.gear) && typeof c.prep === 'number' && typeof c.duration === 'number';
  if (!Array.isArray(saved.contracts)) s.contracts = makeContracts(s);
  else {
    const list = saved.contracts.filter(validContract);
    s.contracts = (list.length || !saved.contracts.length) ? list : makeContracts(s);
  }
  for (const it of (s.items || [])) if (typeof it.shelf !== 'number') it.shelf = 0;
  if (!Array.isArray(s.heists)) s.heists = [];
  if (!Array.isArray(s.activeHeists)) s.activeHeists = [];
  if (!Array.isArray(s.expansions)) s.expansions = [];
  s.estate = clamp(Math.round(Number(s.estate) || 0), 0, ESTATES.length - 1);
  s.floors = clamp(Math.round(Number(s.floors) || 1), 1, MAX_FLOORS);
  for (const e of s.employees) {
    if (!CREW_TRAIT_IDS.includes(e.trait)) e.trait = pick(CREW_TRAIT_IDS);
    if (!e.look) e.look = randomLook();
    e.assignedTo = e.assignedTo || null; e.heistId = e.heistId || null;
    e.injuredUntil = e.injuredUntil || 0; e.detainedUntil = e.detainedUntil || 0;
  }
  for (const c of s.candidates) {
    if (!CREW_TRAIT_IDS.includes(c.trait)) c.trait = pick(CREW_TRAIT_IDS);
    if (!c.look) c.look = randomLook();
  }
  // ensure catalog references are still valid
  s.items = s.items.filter((it) => CATALOG_BY_ID[it.type]);
  return s;
}
