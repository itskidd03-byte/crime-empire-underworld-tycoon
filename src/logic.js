import {
  CATALOG_BY_ID, PRESTIGE_TIERS, EXPANSIONS, DAY_LENGTH, RANKS, LOFT_Y, FLOOR_H, MAX_FLOORS, ESTATES, FLOOR_PLANS,
  DISTRICTS, HEAT_THRESHOLDS, WANTED_LABELS, VEHICLE_BY_ID, HEIST_ROLES, HEISTS, clamp,
  FLEET_UPGRADES, TRAINING,
} from './data.js';

// ---------------------------------------------------------------------------
// Districts, fleet, training and shelves (small shared helpers)
// ---------------------------------------------------------------------------
export function controlledDistricts(state) {
  return (state.districts || []).filter((d) => d.id !== 'underground' && d.player >= 50 && d.player > d.rival);
}
export function turfIncomePerMin(state) {
  return controlledDistricts(state).reduce((a, d) => a + (d.income || 0), 0);
}
export function fleetSlots(state) { return clamp(1 + (state.fleetLevel || 0), 1, FLEET_UPGRADES.length); }
export function fleetUpgradeCost(state) {
  const next = (state.fleetLevel || 0) + 1;
  return FLEET_UPGRADES[next] ? FLEET_UPGRADES[next].cost : null;
}
export function trainingCost(level) { return Math.round(TRAINING.baseCost * Math.pow(TRAINING.growth, level || 0)); }
export function shelfCap(item, storeLevel = 0) { return 6 + 2 * Math.max(0, ((item && item.levelUp) || 1) - 1) + 2 * Math.max(0, storeLevel || 0); }
export function candidateSlots(state) { return 5 + Math.max(0, (state && state.safehouseLevel) || 0); }
// A district perk is active while the player controls that district.
export function hasPerk(state, districtId) {
  const d = (state.districts || []).find((x) => x.id === districtId);
  return !!(d && d.id !== 'underground' && d.player >= 50 && d.player > d.rival);
}
// Rival strength in a district. Grudge makes the crew stronger; sabotage cuts it 30% while active.
export function districtRivalStrength(state, district, time = 0) {
  if (!district) return 1;
  let strength = district.strength ?? 1;
  const rv = district.rivalId ? (state.rivals || []).find((r) => r.id === district.rivalId) : null;
  if (rv) strength *= 1 + clamp(rv.grudge || 0, 0, 100) / 250;
  if ((district.sabotageUntil || 0) > time) strength *= 0.7;
  return strength;
}
// Seconds a hurt crew member stays out. Home Ground perk and the safehouse shorten it.
export function hurtDuration(state, seconds) {
  let mult = 1 - 0.12 * Math.max(0, (state && state.safehouseLevel) || 0);
  if (hasPerk(state, 'residential')) mult *= 0.75;
  return seconds * mult;
}
export function goalProgress(state, goal) {
  if (goal.special === 'districts') return controlledDistricts(state).length;
  if (goal.special === 'training') return state.training || 0;
  if (goal.special === 'fleet') return state.fleetLevel || 0;
  if (goal.special === 'crew') return (state.employees || []).length;
  return Math.round((state.stats && state.stats[goal.stat]) || 0);
}
// Heist missions live in data or on the contract board.
export function findMission(state, id) {
  return HEISTS.find((m) => m.id === id) || (state.contracts || []).find((c) => c.id === id) || null;
}
export function repairCost(state, strength = 1) { return Math.round(350 + (state.tier || 0) * 250 + strength * 220); }
export function fastestCarSpeed(state) {
  let best = 0;
  for (const v of (state.vehicles || [])) {
    const d = VEHICLE_BY_ID[v.type];
    if (!d) continue;
    const sp = d.speed * (1 + 0.1 * ((v.upgrades && v.upgrades.engine) || 0));
    if (sp > best) best = sp;
  }
  return best || 18;
}
// Chance that the getaway car escapes a police chase on the way home.
// A crew member with the Fast Driver trait adds +8%.
export function heistEscapeChance(state, diff, crewIds = []) {
  let c = 0.45 + (fastestCarSpeed(state) - 18) * 0.035 - (diff && diff.id === 'loud' ? 0.12 : 0);
  if ((crewIds || []).some((id) => { const e = (state.employees || []).find((x) => x.id === id); return e && e.trait === 'driver'; })) c += 0.08;
  return clamp(c, 0.3, 0.97);
}

// ---------------------------------------------------------------------------
// Warehouse bounds and expansion helpers
// ---------------------------------------------------------------------------

// Height of one floor. Level 0 is the ground floor, level 1 is +4 m, level 5 is +20 m.
export function floorY(level) { return Math.max(0, Math.round(Number(level) || 0)) * FLOOR_H; }
// Which warehouse property the player owns (index in ESTATES).
export function estateIndex(state) { return clamp(Math.round(Number(state && state.estate) || 0), 0, ESTATES.length - 1); }
// How many stories the warehouse has (1..6).
export function warehouseFloors(state) { return clamp(Math.round(Number(state && state.floors) || 1), 1, MAX_FLOORS); }
// True when a full floor slab exists at this level (level 0 is always built).
export function floorBuilt(state, level) { return (level || 0) <= 0 || warehouseFloors(state) > level; }

export function warehouseBounds(state) {
  const est = ESTATES[estateIndex(state)];
  const b = { xMin: -est.halfW, xMax: est.halfW, zMin: -est.depth, zMax: 15 };
  for (const id of state.expansions || []) {
    const e = EXPANSIONS.find((x) => x.id === id);
    if (!e) continue;
    if (e.dx > 0) b.xMax += e.dx; else if (e.dx < 0) b.xMin += e.dx;
    b.zMin -= e.dz;
  }
  return b;
}

// Camera distance that fits the whole warehouse footprint on screen.
export function warehouseViewRadius(state) {
  const b = warehouseBounds(state);
  return clamp(Math.max(b.xMax - b.xMin, b.zMax - b.zMin) * 1.3, 52, 140);
}

export function nextBayInfo(state, id) {
  const e = EXPANSIONS.find((x) => x.id === id);
  if (!e) return null;
  return {
    def: e,
    owned: (state.expansions || []).includes(id),
    unlocked: state.tier >= e.reqTier,
    affordable: state.cash >= e.cost,
  };
}

// ---------------------------------------------------------------------------
// Footprints, elevation and OBB collision
// ---------------------------------------------------------------------------

export function footprint(def, rot = 0) {
  const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
  return { ex: (c * def.w + s * def.d) / 2, ez: (s * def.w + c * def.d) / 2 };
}

export function itemBaseY(item, def) {
  if (def.platform) return 0;
  return floorY(item.level) + (item.y || 0);
}

export function itemYRanges(item, def) {
  if (def.platform) return { y0: LOFT_Y, y1: LOFT_Y + Math.max(0.35, def.h) };
  const base = itemBaseY(item, def);
  return { y0: base, y1: base + Math.max(0.05, def.h) };
}

export function obbOverlap(a, b, margin = 0.05) {
  // a,b: {x,z,w,d,rot}
  const ax = { x: Math.cos(a.rot), z: -Math.sin(a.rot) };
  const az = { x: Math.sin(a.rot), z: Math.cos(a.rot) };
  const bx = { x: Math.cos(b.rot), z: -Math.sin(b.rot) };
  const bz = { x: Math.sin(b.rot), z: Math.cos(b.rot) };
  const dx = b.x - a.x, dz = b.z - a.z;
  const hx = a.w / 2 - margin, hz = a.d / 2 - margin, gx = b.w / 2 - margin, gz = b.d / 2 - margin;
  for (const axis of [ax, az, bx, bz]) {
    const ra = hx * Math.abs(axis.x * ax.x + axis.z * ax.z) + hz * Math.abs(axis.x * az.x + axis.z * az.z);
    const rb = gx * Math.abs(axis.x * bx.x + axis.z * bx.z) + gz * Math.abs(axis.x * bz.x + axis.z * bz.z);
    const dist = Math.abs(dx * axis.x + dz * axis.z);
    if (dist >= ra + rb) return false;
  }
  return true;
}

export function pointInDeck(px, pz, deckItem, deckDef, margin = 0.1) {
  const dx = px - deckItem.x, dz = pz - deckItem.z;
  const c = Math.cos(deckItem.rot), s = Math.sin(deckItem.rot);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= deckDef.w / 2 - margin && Math.abs(lz) <= deckDef.d / 2 - margin;
}

export function onAnyDeck(state, x, z, rot, def, excludeId = null) {
  for (const it of state.items) {
    const d = CATALOG_BY_ID[it.type];
    if (!d || !d.platform || it.uid === excludeId) continue;
    // test all four corners of the footprint against the deck
    const c = Math.cos(rot), s = Math.sin(rot);
    let ok = true;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = sx * def.w / 2, lz = sz * def.d / 2;
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      if (!pointInDeck(wx, wz, it, d, 0.05)) { ok = false; break; }
    }
    if (ok) return it;
  }
  return null;
}

// Returns list of conflicting items (empty = clear).
export function placementConflicts(state, candidate, def, opts = {}) {
  const { ignoreBounds = false, ignoreCollision = false } = opts;
  const conflicts = { bounds: false, outsideDeck: false, overlaps: [], needDeck: false };
  if (def.noCollide) return conflicts;
  const bounds = warehouseBounds(state);
  const { ex, ez } = footprint(def, candidate.rot);
  const pad = 0.06;
  // wall-like thin items can sit near edges; everything must fit inside the shell
  const canUse = candidate.level === 1 || def.heightAdjust || def.kind === 'decor' ? 0 : 0;
  if (!ignoreBounds) {
    if (candidate.x - ex < bounds.xMin + 0.12 || candidate.x + ex > bounds.xMax - 0.12 ||
        candidate.z - ez < bounds.zMin + 0.12 || candidate.z + ez > bounds.zMax - 0.2) conflicts.bounds = true;
  }
  if (candidate.level >= 1) {
    // Crew and objects need a staircase or elevator to use any upper floor.
    const access = state.items.some((it) => { const d = CATALOG_BY_ID[it.type]; return d && d.levelAccess; });
    if (floorBuilt(state, candidate.level)) {
      if (!access) conflicts.outsideDeck = true; // reuse flag as "no level access"
    } else if (candidate.level === 1) {
      // 1-story warehouse: the old Loft Deck rule still works.
      const deck = onAnyDeck(state, candidate.x, candidate.z, candidate.rot, def, candidate.uid || null);
      if (!deck) conflicts.needDeck = true;
      else if (!access) conflicts.outsideDeck = true;
    } else {
      conflicts.needDeck = true; // that floor has not been built yet
    }
  }
  if (ignoreCollision) return conflicts;
  const cy = itemYRanges(candidate, def);
  for (const it of state.items) {
    if (it.uid === candidate.uid) continue;
    const od = CATALOG_BY_ID[it.type];
    if (!od || od.noCollide) continue;
    if (def.platform && it.level === 1) continue;
    if (od.platform && candidate.level === 1) continue;
    const oy = itemYRanges(it, od);
    if (cy.y0 >= oy.y1 - 0.06 || oy.y0 >= cy.y1 - 0.06) continue;
    if (obbOverlap({ x: candidate.x, z: candidate.z, w: def.w, d: def.d, rot: candidate.rot },
      { x: it.x, z: it.z, w: od.w, d: od.d, rot: it.rot }, 0.06)) {
      conflicts.overlaps.push(it.uid);
    }
  }
  return conflicts;
}

export function itemUnlocked(def, state) {
  return (def.tier || 0) <= state.tier;
}

export function isUniqueOwned(state, type, exceptUid = null) {
  const def = CATALOG_BY_ID[type];
  if (!def || !def.unique) return false;
  return state.items.some((it) => it.type === type && it.uid !== exceptUid);
}

// ---------------------------------------------------------------------------
// Employees / staffing
// ---------------------------------------------------------------------------

export function isEmployeeAvailable(e, time) {
  if (!e) return false;
  if ((e.injuredUntil || 0) > time) return false;
  if ((e.detainedUntil || 0) > time) return false;
  if (e.heistId) return false;
  return true;
}

export function employeeRank(e) { return RANKS[clamp(e.rank || 0, 0, RANKS.length - 1)]; }

export function employeeEffectiveEfficiency(e, state, fin = null) {
  const tier = PRESTIGE_TIERS[state.tier] || PRESTIGE_TIERS[0];
  const rank = e.rank || 0;
  const base = (e.efficiency || 50) + rank * 2.5;
  const effMult = (fin ? fin.bonuses.eff : 0) + tier.eff;
  const moraleFactor = 0.78 + clamp(e.morale || 0, 0, 100) / 230;
  return clamp(base * effMult * moraleFactor, 15, 260);
}

export function bestVehicleHeistBonus(state) {
  let best = 0;
  for (const v of state.vehicles || []) {
    const d = VEHICLE_BY_ID[v.type];
    if (!d) continue;
    const bonus = (d.heistBonus || 0) + ((v.upgrades && v.upgrades.armor) || 0);
    if (bonus > best) best = bonus;
  }
  return best;
}

export function heistRoomPlaced(state) {
  return state.items.some((it) => it.type === 'heist_room');
}

// ---------------------------------------------------------------------------
// Financials
// ---------------------------------------------------------------------------

export function computeFinance(state, simTime = 0) {
  const tier = PRESTIGE_TIERS[state.tier] || PRESTIGE_TIERS[0];
  const items = state.items || [];
  const employees = state.employees || [];
  const operating = [];
  const staffCounts = new Map();

  for (const it of items) {
    const def = CATALOG_BY_ID[it.type];
    if (!def) continue;
    let staff = 0;
    if (def.staff > 0) {
      for (const e of employees) {
        if (e.assignedTo === it.uid && isEmployeeAvailable(e, simTime) && staff < def.staff) staff++;
      }
    }
    staffCounts.set(it.uid, staff);
    const active = it.active !== false;
    const staffed = def.staff === 0 || staff >= def.staff;
    const damaged = (it.damagedUntil || 0) > simTime;
    const ops = active && staffed && !damaged;
    operating.push({ it, def, ops, staff, staffed, active, damaged });
  }

  // Bonuses from operating rooms / structures / security.
  const bonuses = {
    income: 0, eff: 0, heist: 0, raid: 0, loyalty: 0, hireQuality: 0, weaponsIncome: 0,
    confiscation: 0, influencePerDay: 0, respect: 0, flashy: 0, defense: 0,
  };
  for (const o of operating) {
    if (!o.ops) continue;
    const b = o.def.bonus || {};
    if (b.income) bonuses.income += b.income;
    if (b.eff) bonuses.eff += b.eff;
    if (b.heist) bonuses.heist += b.heist;
    if (b.raid) bonuses.raid += b.raid;
    if (b.loyalty) bonuses.loyalty += b.loyalty;
    if (b.hireQuality) bonuses.hireQuality += b.hireQuality;
    if (b.weaponsIncome && o.def.cat === 'weapons') bonuses.weaponsIncome += b.weaponsIncome;
    // weaponsIncome room bonus applies to all weapon stations (handled below)
    if (o.def.cat === 'rooms' && b.weaponsIncome) bonuses.weaponsIncome += b.weaponsIncome;
    if (b.confiscation) bonuses.confiscation += b.confiscation;
    if (b.influencePerDay) bonuses.influencePerDay += b.influencePerDay;
    if (b.respect) bonuses.respect += b.respect;
    if (b.flashy) bonuses.flashy += b.flashy;
    if (b.defense) bonuses.defense += b.defense;
  }
  bonuses.raid = Math.min(0.55, bonuses.raid);

  // Turf bonus + turf income from districts where the player controls the streets.
  const turf = controlledDistricts(state);
  const turfBonus = Math.min(0.3, turf.length * 0.05);
  const turfIncome = turfIncomePerMin(state);

  const demand = (state.demandBoostUntil || 0) > simTime ? (1 + (state.demandBoost || 0)) : 1;
  const repFlashy = clamp(state.rep?.flashy || 0, 0, 100) * 0.001;
  const shutdown = simTime < (state.shutdownUntil || 0);
  const incomeMult = (tier.mult + bonuses.income + turfBonus + repFlashy) * demand;

  const breakdown = [];
  let grossPerMin = 0, overheadPerDay = 0;
  const effMap = new Map();
  for (const o of operating) {
    const { it, def } = o;
    overheadPerDay += def.opCost || 0;
    if (def.staff > 0) {
      const assigned = employees.filter((e) => e.assignedTo === it.uid && isEmployeeAvailable(e, simTime)).slice(0, def.staff);
      const avgEff = assigned.length ? assigned.reduce((s, e) => s + employeeEffectiveEfficiency(e, state, { bonuses }), 0) / assigned.length : 0;
      effMap.set(it.uid, avgEff);
      o.avgEff = avgEff;
    }
    let inc = 0;
    if (o.ops && !shutdown && def.income > 0) {
      const lvl = 1 + 0.25 * ((it.levelUp || 1) - 1);
      let staffFactor = 1;
      if (def.staff > 0) staffFactor = clamp(0.5 + 0.5 * ((o.avgEff || 50) / 100), 0.4, 1.75);
      let catMult = 1;
      if (def.cat === 'weapons') catMult += bonuses.weaponsIncome;
      inc = def.income * lvl * incomeMult * staffFactor * catMult;
      grossPerMin += inc;
    }
    breakdown.push({
      uid: it.uid, type: it.type, name: def.name, cat: def.cat, income: inc, baseIncome: def.income,
      level: it.levelUp || 1, staff: o.staff, needed: def.staff, staffed: o.staffed, active: o.active,
      operating: o.ops && !shutdown, risk: def.risk, opCostDay: def.opCost, avgEff: o.avgEff || 0,
      damaged: o.damaged, shelf: it.shelf || 0,
    });
  }

  let wagesPerDay = 0;
  for (const e of employees) wagesPerDay += e.salary || 0;

  const wagesPerMin = wagesPerDay / DAY_LENGTH * 60;
  const overheadPerMin = overheadPerDay / DAY_LENGTH * 60;
  const netPerMin = grossPerMin - wagesPerMin - overheadPerMin;

  const itemValue = items.reduce((s, it) => {
    const d = CATALOG_BY_ID[it.type];
    if (!d) return s;
    return s + d.price * (0.72 + 0.12 * ((it.levelUp || 1) - 1));
  }, 0);
  const vehicleValue = (state.vehicles || []).reduce((s, v) => {
    const d = VEHICLE_BY_ID[v.type];
    if (!d) return s;
    const up = Object.values(v.upgrades || {}).reduce((a, b) => a + b, 0);
    return s + d.price * 0.55 + up * 1200;
  }, 0);
  const stockUnits = Object.values(state.stock || {}).reduce((a, b) => a + b, 0);
  const stockValue = stockUnits * 140;
  const cash = state.cash || 0, bank = state.bank || 0;
  // Money put into the warehouse property and floors keeps part of its value.
  let propertySpend = ESTATES[estateIndex(state)].cost || 0;
  for (const p of FLOOR_PLANS) if (p.floor <= warehouseFloors(state)) propertySpend += p.cost;
  const propertyValue = Math.round(propertySpend * 0.7);
  const businessValue = itemValue + vehicleValue + stockValue + propertyValue;
  const empireValue = cash + bank + businessValue;
  const runEarned = state.stats?.runEarned || 0;
  const rawPP = Math.floor(Math.max(0, (empireValue - 60000) / 8000) + runEarned / 18000 + turf.length * 1.5);
  const gain = Math.max(0, rawPP);
  const nextTier = state.tier + 1 < PRESTIGE_TIERS.length ? PRESTIGE_TIERS[state.tier + 1] : null;
  const canPrestige = !!nextTier && (state.prestigePoints + gain) >= nextTier.pp;

  // heat generated by businesses, per minute
  let heatPerMin = 0;
  for (const o of operating) {
    if (o.ops && !shutdown && o.def.risk > 0) heatPerMin += o.def.risk * 0.096 * heatGainMult(state);
  }

  const raidReduction = clamp(bonuses.raid + (CATALOG_BY_ID['intelligence_center'] ? 0 : 0), 0, 0.8);

  return {
    tier, bonuses, turf, turfBonus, turfIncome, incomeMult, demand, shutdown, grossPerMin, wagesPerMin, overheadPerMin,
    netPerMin, wagesPerDay, overheadPerDay, dayNet: netPerMin * DAY_LENGTH, breakdown, itemValue, vehicleValue,
    stockValue, propertyValue, businessValue, empireValue, gain, nextTier, canPrestige, wagesPerDayTotal: wagesPerDay,
    heatPerMin, heatMult: heatGainMult(state), raidReduction, heistRoom: heistRoomPlaced(state),
    hourlyGross: grossPerMin * 60, hourlyNet: netPerMin * 60,
  };
}

export function heatGainMult(state) {
  const tier = state.tier || 0;
  const connected = clamp(state.rep?.connected || 0, 0, 100) * 0.002;
  const perk = hasPerk(state, 'entertainment') ? 0.15 : 0;
  return clamp(1 - connected - tier * 0.02 - perk, 0.2, 1.2);
}

// ---------------------------------------------------------------------------
// Heat / wanted
// ---------------------------------------------------------------------------

export function wantedLevel(heat) {
  let lvl = 0;
  for (let i = 1; i < HEAT_THRESHOLDS.length; i++) if (heat >= HEAT_THRESHOLDS[i]) lvl = i;
  return lvl;
}

export function wantedInfo(heat) {
  const level = wantedLevel(heat);
  return { level, label: WANTED_LABELS[level], min: HEAT_THRESHOLDS[level], next: HEAT_THRESHOLDS[Math.min(HEAT_THRESHOLDS.length - 1, level + 1)] };
}

export function heistChance(state, mission, diff, assignments, fin) {
  const tier = PRESTIGE_TIERS[state.tier] || PRESTIGE_TIERS[0];
  let total = 0, count = 0, matched = 0;
  const used = new Set();
  for (const role of mission.roles) {
    const id = assignments[role];
    if (!id || used.has(id)) continue;
    const e = state.employees.find((x) => x.id === id);
    if (!e) continue;
    used.add(id);
    const eff = employeeEffectiveEfficiency(e, state, fin);
    const combat = (e.combat || 40) + (e.rank || 0) * 4;
    const xpScore = Math.min(28, (e.xp || 0) / 50);
    const score = eff * 0.3 + combat * 0.25 + (e.morale || 50) * 0.15 + (e.loyalty || 50) * 0.15 + xpScore + (e.rank || 0) * 3;
    total += score; count++;
    const pref = HEIST_ROLES[role]?.spec;
    const match = e.spec === pref || (role === 'Muscle' && e.spec === 'Weapons');
    if (match) matched++;
  }
  if (count === 0) return 0;
  const avg = total / count;
  const roleRatio = matched / Math.max(1, mission.roles.length);
  const vehicle = bestVehicleHeistBonus(state);
  const feared = clamp(state.rep?.feared || 0, 0, 80);
  let chance = 22 + avg * 0.55 + roleRatio * 14 + vehicle * 1.5 + (fin?.bonuses?.heist || 0) + feared * 0.05
    + diff.chanceMod - mission.security * 6.5 - mission.tier * 1.5 + (state.tier - mission.tier) * 1.5;
  if (count < mission.roles.length) chance -= (mission.roles.length - count) * 12;
  return Math.round(clamp(chance, 4, 95));
}

export function bestCrewForRole(state, mission, role, exclude = new Set(), time = 0) {
  const pref = HEIST_ROLES[role]?.spec;
  return (state.employees || [])
    .filter((e) => isEmployeeAvailable(e, time) && !exclude.has(e.id))
    .sort((a, b) => {
      const am = (a.spec === pref || (role === 'Muscle' && a.spec === 'Weapons')) ? 1 : 0;
      const bm = (b.spec === pref || (role === 'Muscle' && b.spec === 'Weapons')) ? 1 : 0;
      return (bm - am) * 100 + (b.efficiency + b.combat + (b.rank || 0) * 15) - (a.efficiency + a.combat + (a.rank || 0) * 15);
    })[0] || null;
}
