import {
  CATALOG_BY_ID, EXPANSIONS, PRESTIGE_TIERS, RANKS, GIFT_COST, FAVORS, VEHICLES, VEHICLE_BY_ID,
  VEHICLE_UPGRADES, MAX_UPGRADE_LEVEL, GEAR, HEISTS, HEIST_DIFFICULTIES, HEIST_ROLES, DISTRICTS_BY_ID,
  STOCK_META, SAVE_KEY, SAVE_SLOT_COUNT, STATION_STOCK, DAY_LENGTH, HEAT_THRESHOLDS, LOFT_Y, QUALITY_PRESETS,
  TRAINING, FLEET_MAX_LEVEL, FLEET_UPGRADES, GOALS, CONTRACT_TYPES, SAFEHOUSE_UPGRADES, STORE_UPGRADES, ESTATES, FLOOR_PLANS, MAX_FLOORS, uid, clamp, randInt, randRange, pick, fmtTime, money,
} from './data.js';
import { makeEmployee, makeCandidate, createInitialState, normalizeState, makeContracts, freshDayStats } from './state.js';
import {
  computeFinance, isEmployeeAvailable, employeeEffectiveEfficiency, wantedLevel, heistChance,
  heistRoomPlaced, bestCrewForRole, bestVehicleHeistBonus, warehouseBounds, itemUnlocked, isUniqueOwned,
  fleetSlots, fleetUpgradeCost, trainingCost, shelfCap, findMission, hasPerk, hurtDuration, goalProgress, candidateSlots, districtRivalStrength,
  estateIndex, warehouseFloors, warehouseViewRadius, floorBuilt,
} from './logic.js';
import { HEIST_DISTRICTS } from './sim.js';

const LAYOUTS_KEY = 'crime-empire-layouts-v1';
export const MAX_ITEM_LEVEL = 5;

// Text for the "hold the block" option on a rival attack.
function rivalDefendDesc(odds) {
  const pct = Math.round(odds.chance * 100);
  const train = odds.dp.training ? ` incl. training +${odds.dp.training}` : '';
  return `${pct}% chance to hold with defence ${odds.dp.power}${odds.bonus ? ` (includes +${odds.bonus} from you at the block)` : ''} (crew ${odds.dp.crewPower}${train} + security ${odds.dp.security}). Rival strength ×${Number(odds.strength).toFixed(2)}. Win: +6 control, rival -5, +2 influence, heat +4, repair bill ${money(odds.repair)} paid from cash and bank. Lose: -8 control, rival +5, one crew member hurt and one station damaged.`;
}

export function itemUpgradeCost(def, levelUp = 1) {
  return Math.round(def.price * 0.55 * (levelUp || 1));
}
export function itemSellValue(def, levelUp = 1) {
  return Math.round(def.price * 0.6 * (1 + 0.12 * ((levelUp || 1) - 1)));
}

export const actionMethods = {
  // =========================================================================
  // Money helpers
  // =========================================================================
  canPay(amount) {
    const s = this.state;
    return (s.cash + s.bank) >= (amount || 0) - 0.01;
  },

  payMoney(amount) {
    const s = this.state;
    amount = Math.round(amount || 0);
    if (amount <= 0) return true;
    if (!this.canPay(amount)) return false;
    let left = amount;
    const c = Math.min(Math.max(0, s.cash), left); s.cash -= c; left -= c;
    if (left > 0) {
      const fee = Math.min(80, Math.round(left * 0.004));
      const take = Math.min(s.bank, left + fee);
      s.bank -= take; left -= Math.max(0, take - fee);
    }
    if (left > 0) s.cash -= left;
    if (s.dayStats) s.dayStats.spent += amount;
    return true;
  },

  credit(amount) {
    const s = this.state;
    amount = Math.round(amount || 0);
    s.cash += amount;
    if (amount > 0) { s.stats.lifetimeEarned += amount; s.stats.runEarned += amount; if (s.dayStats) s.dayStats.earned += amount; }
  },

  // =========================================================================
  // Staffing
  // =========================================================================
  autoAssign(notify = true) {
    const s = this.state;
    const access = !!this.nearestLevelAccess(0, 0);
    let changed = 0;
    for (const e of s.employees) {
      if (!e.assignedTo) continue;
      const it = s.items.find((i) => i.uid === e.assignedTo);
      const d = it ? CATALOG_BY_ID[it.type] : null;
      if (!it || !d || !(d.staff > 0) || it.active === false || ((it.level || 0) >= 1 && !access)) {
        e.assignedTo = null; changed++;
      }
    }
    const stations = s.items.filter((it) => {
      const d = CATALOG_BY_ID[it.type];
      return d && d.staff > 0 && it.active !== false && !((it.level || 0) >= 1 && !access);
    });
    stations.sort((a, b) => {
      const da = CATALOG_BY_ID[a.type], db = CATALOG_BY_ID[b.type];
      return ((db.income || 0) - (da.income || 0)) || ((db.kind === 'room' ? 1 : 0) - (da.kind === 'room' ? 1 : 0));
    });
    for (const it of stations) {
      const d = CATALOG_BY_ID[it.type];
      let count = s.employees.filter((e) => e.assignedTo === it.uid && isEmployeeAvailable(e, this.simTime)).length;
      while (count < d.staff) {
        const pool = s.employees.filter((e) => isEmployeeAvailable(e, this.simTime) && !e.assignedTo);
        if (!pool.length) break;
        const pref = d.spec;
        pool.sort((a, b) => {
          const am = a.spec === pref ? 1 : 0, bm = b.spec === pref ? 1 : 0;
          return (bm - am) * 100 + ((b.efficiency || 0) - (a.efficiency || 0)) + (((b.combat || 0) - (a.combat || 0)) * 0.2);
        });
        const chosen = pool[0];
        chosen.assignedTo = it.uid;
        count++; changed++;
      }
    }
    if (changed) {
      if (s.tutorial.station && !s.tutorial.staffed) {
        const any = s.items.some((it) => {
          const d = CATALOG_BY_ID[it.type];
          return d && d.staff > 0 && s.employees.some((e) => e.assignedTo === it.uid && isEmployeeAvailable(e, this.simTime));
        });
        if (any) s.tutorial.staffed = true;
      }
      this.finance = computeFinance(s, this.simTime);
      if (this.selectedId) this.emit('selection', this.selectedItemInfo());
      if (notify) this.emit('state:major');
    }
    return changed;
  },

  // Gang training at the hideout: each level adds defence power to every available crew member.
  trainCrew() {
    const s = this.state;
    const level = s.training || 0;
    if (level >= TRAINING.max) { this.toast('The crew has reached the highest training level.', 'info'); return false; }
    const cost = trainingCost(level);
    if (!this.canPay(cost)) { this.toast(`Training costs ${money(cost)}. Not enough money.`, 'error'); this.emit('sound', 'error'); return false; }
    this.payMoney(cost);
    s.training = level + 1;
    this.addLog(`Gang training level ${s.training}: every available crew member gains +${TRAINING.perCrew} defence power.`, 'good');
    this.toast(`Training level ${s.training}. +${TRAINING.perCrew} defence per crew member.`, 'success');
    this.emit('sound', 'upgrade');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  refreshCandidates() {
    const s = this.state;
    const cost = 500;
    if (!this.payMoney(cost)) { this.toast('Not enough money to refresh the recruit list.', 'error'); this.emit('sound', 'error'); return false; }
    const fin = this.finance || computeFinance(s, this.simTime);
    s.candidates = [];
    for (let i = 0; i < candidateSlots(s); i++) s.candidates.push(makeCandidate(fin.bonuses.hireQuality || 0, s.tier));
    this.emit('sound', 'cash');
    this.emit('state:major');
    return true;
  },

  hireCandidate(index) {
    const s = this.state;
    const c = s.candidates[index];
    if (!c) return false;
    if (!this.canPay(c.cost)) { this.toast(`Not enough money. ${c.name} wants a $${c.cost.toLocaleString()} signing fee.`, 'error'); this.emit('sound', 'error'); return false; }
    if (!this.payMoney(c.cost)) return false;
    s.candidates.splice(index, 1);
    const { candidate, cost, ...rest } = c;
    const e = makeEmployee({
      ...rest, id: uid('emp'), assignedTo: null, heistId: null, injuredUntil: 0, detainedUntil: 0,
      joinedDay: this.day, lastRaiseDay: 0,
    });
    s.employees.push(e);
    s.stats.employeesHired = (s.stats.employeesHired || 0) + 1;
    s.tutorial.hire = true;
    const fin = this.finance || computeFinance(s, this.simTime);
    if (s.candidates.length < candidateSlots(s)) s.candidates.push(makeCandidate(fin.bonuses.hireQuality || 0, s.tier));
    this.syncEmployeeActors();
    this.autoAssign(false);
    this.addLog(`${e.name} joined the crew as a ${RANKS[e.rank || 0].name} (${e.spec}).`, 'hire');
    this.toast(`${e.name} joined the crew.`, 'success');
    this.emit('sound', 'hire');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  removeEmployeeInternal(id) {
    const s = this.state;
    const idx = s.employees.findIndex((e) => e.id === id);
    if (idx < 0) return;
    s.employees.splice(idx, 1);
    const actor = this.employeeActors.get(id);
    if (actor) { this.employeeRoot.remove(actor.char.group); this.employeeActors.delete(id); }
    if (s.rideAlongId === id) s.rideAlongId = null;
    for (const it of s.items) { /* assignments live on employees only */ }
    this.autoAssign(false);
    this.refreshEmployeeVisibility();
    this.finance = computeFinance(s, this.simTime);
    if (this.selectedId) this.emit('selection', this.selectedItemInfo());
    this.emit('state:major');
  },

  fireEmployee(id) {
    const s = this.state;
    const e = s.employees.find((x) => x.id === id);
    if (!e) return false;
    if (e.heistId) { this.toast(`${e.name} is out on a job right now.`, 'warn'); return false; }
    const severance = Math.round((e.salary || 0) * 2);
    if (!this.payMoney(severance)) { this.toast(`You need $${severance.toLocaleString()} for severance pay.`, 'error'); return false; }
    this.removeEmployeeInternal(id);
    const msg = e.id === s.rideAlongId ? '' : '';
    this.addLog(`${e.name} was let go. Severance: $${severance.toLocaleString()}.`, 'warn');
    this.toast(`${e.name} left the crew.`, 'info');
    this.emit('sound', 'cash');
    return true;
  },

  promoteEmployee(id) {
    const s = this.state;
    const e = s.employees.find((x) => x.id === id);
    if (!e) return false;
    const cur = e.rank || 0, next = cur + 1;
    if (next >= RANKS.length) { this.toast(`${e.name} already holds the highest rank.`, 'info'); return false; }
    const def = RANKS[next];
    if ((e.xp || 0) < 100) { this.toast(`${e.name} needs 100 XP to be promoted (has ${Math.floor(e.xp || 0)}). Send them on heists.`, 'warn'); return false; }
    if ((def.reqTier || 0) > s.tier) { this.toast(`${def.name} requires the ${PRESTIGE_TIERS[def.reqTier].name} prestige tier.`, 'warn'); return false; }
    const cost = Math.round(1200 * Math.pow(next + 1, 1.7));
    if (!this.payMoney(cost)) { this.toast(`Promotion costs $${cost.toLocaleString()}.`, 'error'); return false; }
    e.rank = next; e.xp = Math.max(0, (e.xp || 0) - 100);
    e.salary = Math.round(e.salary * (RANKS[next].salary / RANKS[cur].salary));
    e.loyalty = clamp(e.loyalty + 6, 0, 100); e.morale = clamp(e.morale + 8, 0, 100);
    this.syncEmployeeActors(true);
    this.autoAssign(false);
    this.addLog(`${e.name} was promoted to ${def.name}. New salary: $${e.salary.toLocaleString()}/day.`, 'gold');
    this.toast(`${e.name} is now a ${def.name}.`, 'good');
    this.emit('sound', 'good');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  giveRaise(id, pct = 0.12) {
    const s = this.state;
    const e = s.employees.find((x) => x.id === id);
    if (!e) return false;
    e.salary = Math.round(e.salary * (1 + pct));
    e.morale = clamp(e.morale + 8, 0, 100);
    e.loyalty = clamp(e.loyalty + 10, 0, 100);
    e.lastRaiseDay = this.day;
    this.addLog(`${e.name} got a ${Math.round(pct * 100)}% raise. New salary: $${e.salary.toLocaleString()}/day.`, 'hire');
    this.toast(`${e.name} appreciates the raise.`, 'success');
    this.emit('sound', 'cash');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  giveBonus(id, amount = 1000) {
    const s = this.state;
    const e = s.employees.find((x) => x.id === id);
    if (!e) return false;
    amount = Math.max(100, Math.round(amount));
    if (!this.payMoney(amount)) { this.toast('Not enough money for that bonus.', 'error'); return false; }
    e.morale = clamp(e.morale + 8 + amount / 500, 0, 100);
    e.loyalty = clamp(e.loyalty + 10 + amount / 350, 0, 100);
    e.lastRaiseDay = this.day;
    this.addLog(`Bonus of $${amount.toLocaleString()} paid to ${e.name}.`, 'money');
    this.toast(`${e.name} got a $${amount.toLocaleString()} bonus.`, 'success');
    this.emit('sound', 'cash');
    this.emit('state:major');
    return true;
  },

  setRideAlong(id) {
    const s = this.state;
    s.rideAlongId = (s.rideAlongId === id) ? null : id;
    const e = s.employees.find((x) => x.id === s.rideAlongId);
    this.toast(e ? `${e.name} will ride along when you drive.` : 'Ride-along cleared.', 'info');
    this.emit('state:major');
  },

  // =========================================================================
  // Items: sell, upgrade, toggle, move
  // =========================================================================
  startPlacing(type, existingUid = null) {
    this.startPlacement(type, existingUid);
  },

  sellItem(uid) {
    const s = this.state;
    const item = s.items.find((it) => it.uid === uid);
    if (!item) return false;
    const def = CATALOG_BY_ID[item.type];
    if (!def) return false;
    if (def.platform && s.items.some((it) => it.uid !== uid && (it.level || 0) === 1 && !floorBuilt(s, 1))) {
      this.toast('Remove the upper-level objects before selling this Loft Deck.', 'warn'); return false;
    }
    if (def.levelAccess) {
      const others = s.items.filter((it) => it.uid !== uid && CATALOG_BY_ID[it.type] && CATALOG_BY_ID[it.type].levelAccess);
      if (!others.length && s.items.some((it) => it.uid !== uid && (it.level || 0) >= 1)) {
        this.toast('Upper-floor objects need a Staircase or Elevator. Sell or move them first.', 'warn'); return false;
      }
    }
    const refund = itemSellValue(def, item.levelUp || 1);
    if (this.placing && this.placing.existingUid === uid) this.cancelPlacement(true);
    for (const e of s.employees) if (e.assignedTo === uid) e.assignedTo = null;
    s.items = s.items.filter((it) => it.uid !== uid);
    this.removeItemMesh(uid);
    if (this.selectedId === uid) this.deselect();
    this.credit(refund);
    this.autoAssign(false);
    this.addLog(`Sold ${def.name} for $${refund.toLocaleString()}.`, 'money');
    this.toast(`Sold ${def.name} for $${refund.toLocaleString()}.`, 'success');
    this.emit('sound', 'cash');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  upgradeItem(uid) {
    const s = this.state;
    const item = s.items.find((it) => it.uid === uid);
    if (!item) return false;
    const def = CATALOG_BY_ID[item.type];
    if (!def || !(def.income > 0)) { this.toast('This object has no business output to upgrade.', 'info'); return false; }
    const lvl = item.levelUp || 1;
    if (lvl >= MAX_ITEM_LEVEL) { this.toast(`${def.name} is already at maximum level.`, 'info'); return false; }
    const cost = itemUpgradeCost(def, lvl);
    if (!this.payMoney(cost)) { this.toast(`Upgrade costs $${cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    item.levelUp = lvl + 1;
    this.refreshItemVisual(uid);
    this.addLog(`Upgraded ${def.name} to level ${lvl + 1} for $${cost.toLocaleString()}.`, 'build');
    this.toast(`${def.name} upgraded to level ${lvl + 1} (+25% output).`, 'success');
    this.emit('sound', 'upgrade');
    this.finance = computeFinance(s, this.simTime);
    this.selectedId = uid; this.updateSelectionRing(); this.emit('selection', this.selectedItemInfo());
    this.emit('state:major');
    return true;
  },

  toggleItemActive(uid) {
    const s = this.state;
    const item = s.items.find((it) => it.uid === uid);
    if (!item) return false;
    const def = CATALOG_BY_ID[item.type];
    if (!def || !(def.staff > 0 || def.income > 0 || def.bonus && Object.keys(def.bonus).length)) { this.toast('This object has no active effect to pause.', 'info'); return false; }
    item.active = item.active === false;
    this.autoAssign(false);
    const on = item.active !== false;
    this.addLog(`${def.name} ${on ? 'resumed operations' : 'paused'}.`, 'info');
    this.toast(`${def.name} ${on ? 'resumed' : 'paused'}.`, 'info');
    this.emit('sound', 'tick');
    this.finance = computeFinance(s, this.simTime);
    if (this.selectedId) this.emit('selection', this.selectedItemInfo());
    this.emit('state:major');
    return true;
  },

  // =========================================================================
  // Heists
  // =========================================================================
  // =========================================================================
  // Goals, hideout / store upgrades and sabotage
  // =========================================================================
  claimGoal(goalId) {
    const s = this.state;
    const goal = GOALS.find((g) => g.id === goalId);
    if (!goal) return false;
    if (!s.goals || !Array.isArray(s.goals.claimed)) s.goals = { claimed: [] };
    const claimed = s.goals.claimed;
    if (claimed.includes(goalId)) return false;
    if (goalProgress(s, goal) < goal.target) return false;
    claimed.push(goalId);
    this.credit(goal.reward);
    this.addLog(`Goal complete: ${goal.name}. Reward ${money(goal.reward)}.`, 'gold');
    this.toast(`Goal complete: ${goal.name} · +${money(goal.reward)}`, 'success');
    this.emit('sound', 'good');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  upgradeSafehouse() {
    const s = this.state;
    const cur = s.safehouseLevel || 0;
    const next = SAFEHOUSE_UPGRADES[cur];
    if (!next || next.level !== cur + 1) { this.toast('The safehouse is fully upgraded.', 'info'); return false; }
    if (!this.canPay(next.cost)) { this.toast(`${next.name} costs ${money(next.cost)}. Not enough money.`, 'error'); this.emit('sound', 'error'); return false; }
    this.payMoney(next.cost);
    s.safehouseLevel = cur + 1;
    // Open the new recruit opening at once, not only on the next day.
    const fin = this.finance || computeFinance(s, this.simTime);
    if (s.candidates.length < candidateSlots(s)) s.candidates.push(makeCandidate(fin.bonuses.hireQuality || 0, s.tier));
    this.addLog(`Safehouse upgraded to level ${s.safehouseLevel} (${next.name}): ${next.desc}`, 'build');
    this.toast(`Safehouse: ${next.name}. ${next.desc}`, 'success');
    this.emit('sound', 'upgrade');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  upgradeStore() {
    const s = this.state;
    const cur = s.storeLevel || 0;
    const next = STORE_UPGRADES[cur];
    if (!next || next.level !== cur + 1) { this.toast('The store is fully upgraded.', 'info'); return false; }
    if (!this.canPay(next.cost)) { this.toast(`${next.name} costs ${money(next.cost)}. Not enough money.`, 'error'); this.emit('sound', 'error'); return false; }
    this.payMoney(next.cost);
    s.storeLevel = cur + 1;
    if (this.selectedId) this.emit('selection', this.selectedItemInfo());
    this.addLog(`Store upgraded to level ${s.storeLevel} (${next.name}): ${next.desc}`, 'build');
    this.toast(`Store: ${next.name}. ${next.desc}`, 'success');
    this.emit('sound', 'upgrade');
    this.emit('state:major');
    return true;
  },

  sabotageCost(districtId) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    if (!d) return 0;
    return Math.round((1500 + s.tier * 700) * (d.strength || 1));
  },

  // Spend cash to slow a rival district: 30% lower rival strength for 120s.
  sabotageDistrict(districtId) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    if (!d || d.id === 'underground') return false;
    if ((d.rival || 0) < 4) { this.toast(`No rival crew is left to sabotage in ${d.name}.`, 'info'); return false; }
    if ((d.sabotageUntil || 0) > this.simTime) { this.toast(`Sabotage in ${d.name} is already active for ${Math.ceil(d.sabotageUntil - this.simTime)}s.`, 'info'); return false; }
    const cd = 60 - (this.simTime - (d.lastSabotageAt ?? -999));
    if (cd > 0) { this.toast(`The crew in ${d.name} needs ${Math.ceil(cd)}s before another sabotage.`, 'info'); return false; }
    const cost = this.sabotageCost(districtId);
    if (!this.canPay(cost)) { this.toast(`Sabotage in ${d.name} costs ${money(cost)}.`, 'error'); this.emit('sound', 'error'); return false; }
    this.payMoney(cost);
    d.lastSabotageAt = this.simTime; d.sabotageUntil = this.simTime + 120;
    d.rival = clamp(d.rival - 3, 0, 100);
    const rv = s.rivals.find((r) => r.id === d.rivalId);
    if (rv) rv.grudge = clamp((rv.grudge || 0) + 10, 0, 100);
    this.addLog(`Sabotage in ${d.name}: rival strength 30% lower for 120s, rival -3, grudge +10. Cost ${money(cost)}.`, 'gold');
    this.toast(`Sabotage in ${d.name}: rival strength -30% for 120s.`, 'success');
    this.emit('sound', 'good');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  launchHeist(missionId, diffId, assignments = {}) {
    const s = this.state;
    const mission = findMission(s, missionId);
    if (!mission) return { ok: false, error: 'Unknown mission.' };
    const diff = HEIST_DIFFICULTIES.find((d) => d.id === diffId) || HEIST_DIFFICULTIES[1];
    const fail = (msg) => { this.toast(msg, 'warn'); this.emit('sound', 'error'); return { ok: false, error: msg }; };
    if (mission.templateId && s.activeHeists.some((h) => !h.resolved && h.missionId === missionId)) return fail('This contract is already out with a crew. Wait for them to come back.');
    if (!s.items.some((it) => it.type === 'heist_room' && it.active !== false)) return fail('Place a Heist Planning Room and keep it active before planning a job.');
    if (s.jailUntil > this.simTime) return fail('You are in custody. Plan the job after release.');
    if (s.pendingEnforcement) return fail('Deal with the police at the warehouse first.');
    const outCars = s.activeHeists.filter((h) => !h.resolved).length;
    const slots = fleetSlots(s);
    if (outCars >= slots) return fail(slots <= 1
      ? 'The getaway car is still out on a job. Wait for the crew to return, or upgrade the getaway fleet in CARS.'
      : `All ${slots} getaway cars are out on jobs. Wait for one to return, or add another car in CARS.`);
    if ((mission.tier || 0) > s.tier) return fail(`${mission.name} unlocks at prestige tier ${mission.tier + 1} (${PRESTIGE_TIERS[mission.tier].name}).`);
    const crewIds = [], used = new Set();
    for (const role of mission.roles) {
      const id = assignments[role];
      if (!id) return fail(`Assign a crew member to the ${role} role.`);
      if (used.has(id)) return fail('Each crew member can hold only one role.');
      const e = s.employees.find((x) => x.id === id);
      if (!e) return fail('Crew member not found.');
      if (!isEmployeeAvailable(e, this.simTime)) return fail(`${e.name} is not available right now.`);
      used.add(id); crewIds.push(id);
    }
    for (const g of mission.gear) {
      if ((s.gear[g] || 0) < 1) return fail(`Missing gear: ${GEAR[g].name}. Buy it in the Inventory tab.`);
    }
    const cost = Math.round((mission.prep || 0) * (diff.costMult || 1));
    if (!this.canPay(cost)) return fail(`Planning and launch costs $${cost.toLocaleString()}. You do not have enough money.`);
    this.payMoney(cost);
    for (const g of mission.gear) s.gear[g] = (s.gear[g] || 0) - 1;
    const fin = this.finance || computeFinance(s, this.simTime);
    const chance = heistChance(s, mission, diff, assignments, fin);
    const now = Date.now();
    const h = {
      id: uid('heist'), missionId, diffId: diff.id, crewIds, roles: { ...assignments }, chance, prepCost: cost,
      gearSpent: [...mission.gear], districtId: mission.districtId || HEIST_DISTRICTS[mission.id] || 'commercial',
      startedAt: now, endsAt: now + mission.duration * 1000, resolved: false,
    };
    s.activeHeists.push(h);
    // A crew member who rides in the player's passenger seat leaves the car for the job.
    if (s.rideAlongId && crewIds.includes(s.rideAlongId)) {
      s.rideAlongId = null;
      if (this.vehiclePassenger && crewIds.includes(this.vehiclePassenger.empId)) {
        if (this.vehiclePassenger.parent) this.vehiclePassenger.parent.remove(this.vehiclePassenger.wrapper);
        this.vehiclePassenger = null;
      }
    }
    for (const id of crewIds) {
      const e = s.employees.find((x) => x.id === id);
      e.heistId = h.id; e.assignedTo = null;
      const actor = this.employeeActors.get(id);
      if (actor) { actor.state = 'heistOut'; actor.defending = false; actor.carried = false; actor.transit = null; actor.workUid = null; actor.haul = null; actor.char.group.visible = true; }
    }
    s.stats.missionsLaunched = (s.stats.missionsLaunched || 0) + 1;
    s.tutorial.heist = true;
    this.refreshEmployeeVisibility();
    this.spawnHeistCar('out', crewIds, { heistId: h.id });
    this.autoAssign(false);
    this.addLog(`Crew leaves for ${mission.name} (${diff.name} plan, ${chance}% chance). Prep cost $${cost.toLocaleString()}.`, 'heist');
    this.toast(`${crewIds.length} crew members left for ${mission.name}.`, 'info');
    this.emit('sound', 'heistStart');
    this.emit('heist:launched', h);
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return { ok: true, heist: h };
  },

  clearHeistResult() {
    this.state.lastHeistResult = null;
    this.emit('state:major');
  },

  // =========================================================================
  // Officials, gifts and favors
  // =========================================================================
  giftOfficial(id) {
    const s = this.state;
    const o = s.officials.find((x) => x.id === id);
    if (!o || !o.known) return false;
    if (!this.payMoney(GIFT_COST)) { this.toast(`A suitable gift costs $${GIFT_COST.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    const gain = randInt(9, 16) + Math.round((o.corruption || 40) / 40);
    o.relationship = clamp(o.relationship + gain, 0, 100);
    o.suspicion = clamp((o.suspicion || 0) - 4, 0, 100);
    o.lastGiftAt = this.simTime;
    let extra = '';
    if (o.relationship >= 92 && !o.recruited) {
      o.recruited = true;
      s.rep.connected = clamp(s.rep.connected + 3, 0, 100);
      extra = ' They are now a loyal ally and send +1 influence each day.';
      this.addLog(`${o.name} is now a trusted ally of the organization.`, 'influence');
    }
    this.addLog(`Gift of $${GIFT_COST.toLocaleString()} delivered to ${o.name} (${o.role}). Relationship ${Math.round(o.relationship)}%.${extra}`, 'influence');
    this.toast(`${o.name}: relationship ${Math.round(o.relationship)}%.${o.recruited ? ' Loyal ally.' : ''}`, 'success');
    this.emit('sound', 'cash');
    this.emit('state:major');
    return true;
  },

  favorOdds(o, key) {
    if (!o) return { accept: 0, betray: 0, refuse: 1, cd: 0, ready: false };
    const cd = Math.max(0, 35 - (this.simTime - (o.lastFavorAt ?? -999)));
    const accept = clamp(0.34 + o.relationship / 200 + (o.loyalty || 30) / 320 + (o.recruited ? 0.15 : 0) - (o.suspicion || 0) / 260 - (key === 'protect' || key === 'legal' ? 0.06 : 0), 0.12, 0.95);
    const betray = clamp(0.05 + (o.risk || 20) / 400 + (o.suspicion || 0) / 300 - (o.loyalty || 30) / 600, 0.02, 0.32);
    return { accept, betray, refuse: Math.max(0, 1 - accept - betray), cd, ready: cd <= 0 };
  },

  requestFavor(id, key) {
    const s = this.state;
    const o = s.officials.find((x) => x.id === id);
    const fav = FAVORS[key];
    if (!o || !fav || !o.known) return false;
    if (!(o.favors || []).includes(key)) { this.toast(`${o.name} cannot help with that.`, 'info'); return false; }
    if (!o.recruited && o.relationship < 24) { this.toast(`${o.name} does not trust you enough yet. Raise the relationship to 24% with gifts first.`, 'warn'); return false; }
    const cd = 35 - (this.simTime - (o.lastFavorAt ?? -999));
    if (cd > 0) { this.toast(`${o.name} needs ${Math.ceil(cd)}s before another favor.`, 'info'); return false; }
    if (s.influence < fav.cost) { this.toast(`This favor costs ${fav.cost} influence. You have ${Math.floor(s.influence)}.`, 'warn'); return false; }
    if (key === 'connect' && !s.officials.some((x) => !x.known)) { this.toast('Every official is already a known contact.', 'info'); return false; }
    if (key === 'protect' && s.protectionUntil > this.simTime) { this.toast('Protection is already active.', 'info'); return false; }
    s.influence -= fav.cost;
    o.lastFavorAt = this.simTime;
    const odds = this.favorOdds(o, key);
    const chance = odds.accept, betrayChance = odds.betray;
    const roll = Math.random();
    if (roll < chance) {
      o.lastAction = 'accepted';
      o.relationship = clamp(o.relationship + 4, 0, 100);
      s.tutorial.bribe = true;
      let msg = '';
      if (key === 'heat') {
        const cut = Math.round(10 + (o.corruption || 40) * 0.15 + (o.influence || 20) * 0.05);
        this.addHeat(-cut); msg = `${o.name} buries a report. Heat -${cut}.`;
      } else if (key === 'delay') {
        s.investigationDelayUntil = Math.max(s.investigationDelayUntil || 0, this.simTime + 180);
        this.nextPoliceAt = Math.max(this.nextPoliceAt || 0, this.simTime + 180);
        msg = `${o.name} stalls the paperwork. No enforcement actions for 3 minutes.`;
      } else if (key === 'intel') {
        s.warningUntil = Math.max(s.warningUntil || 0, this.simTime + 120);
        msg = `${o.name} gives you advance warning. For 2 minutes, fines cost 25% less and you get more notice before inspections.`;
      } else if (key === 'legal') {
        s.courtFavor = Math.min(3, (s.courtFavor || 0) + 1);
        msg = `${o.name} promises a favor in court. Court Favor +1 (${s.courtFavor}/3). It adds +16% when you contest a court case.`;
      } else if (key === 'protect') {
        s.protectionUntil = Math.max(s.protectionUntil || 0, this.simTime + 150);
        if (s.pendingEnforcement && (s.pendingEnforcement.kind === 'inspection' || s.pendingEnforcement.kind === 'raid')) {
          s.pendingEnforcement = null; s.inspection = null; this.dismissGateOfficers();
        }
        msg = `${o.name} puts the warehouse under protection for 2.5 minutes. No inspections or raids.`;
      } else if (key === 'connect') {
        const locked = s.officials.filter((x) => !x.known).sort((a, b) => (a.tier || 0) - (b.tier || 0));
        if (locked.length) {
          const t = locked[0]; t.known = true; t.relationship = Math.max(t.relationship, 16);
          msg = `${o.name} introduces you to ${t.name} (${t.role}). New contact unlocked.`;
        } else { o.relationship = clamp(o.relationship + 8, 0, 100); msg = `${o.name} deepens the alliance.`; }
      }
      this.addLog(msg, 'influence');
      this.toast(msg, 'success');
      this.emit('sound', 'influence');
      this.emit('state:major');
      return { ok: true, outcome: 'accepted' };
    }
    if (roll < chance + betrayChance) {
      o.lastAction = 'betrayed';
      o.relationship = clamp(o.relationship - 16, 0, 100);
      o.suspicion = clamp((o.suspicion || 0) + 18, 0, 100);
      this.addHeat(8);
      s.warningUntil = 0;
      this.nextPoliceAt = Math.min(this.nextPoliceAt || 9999, this.simTime + 8);
      this.addLog(`${o.name} pretended to agree, then tipped off the precinct. Heat +8 and an enforcement team is on the way in about 8 seconds.`, 'danger');
      this.toast(`${o.name} betrayed you! Heat +8.`, 'danger');
      this.emit('sound', 'alert');
      this.emit('state:major');
      return { ok: false, outcome: 'betrayed' };
    }
    o.lastAction = 'refused';
    o.relationship = clamp(o.relationship - 3, 0, 100);
    o.suspicion = clamp((o.suspicion || 0) + 4, 0, 100);
    this.addLog(`${o.name} refuses to help. "Not now. Do not ask again today." ${fav.cost} influence was still spent.`, 'warn');
    this.toast(`${o.name} refused. Influence spent.`, 'warn');
    this.emit('sound', 'error');
    this.emit('state:major');
    return { ok: false, outcome: 'refused' };
  },

  // =========================================================================
  // Dynamic city events
  // =========================================================================
  triggerEvent(forcedType = null, meta = {}) {
    const s = this.state;
    if (s.pendingEvent) return false;
    const fin = this.finance || computeFinance(s, this.simTime);
    const now = this.simTime, expires = now + 48;
    const mk = (o) => ({ id: uid('ev'), expiresAt: expires, ...o });
    const builders = {
      rival_attack: () => {
        let d = meta.districtId ? s.districts.find((x) => x.id === meta.districtId) : null;
        if (!d) d = s.districts.filter((x) => x.id !== 'underground').sort((a, b) => b.rival - a.rival)[0];
        const rival = s.rivals.find((x) => x.id === d.rivalId) || { name: 'A rival crew', boss: 'Their boss' };
        const payCost = Math.round(2000 + s.tier * 600 + d.player * 20);
        const odds = this.rivalDefenseOdds(d.id);
        return mk({
          type: 'rival_attack', title: `${rival.name} move on ${d.name}`, icon: '⚔', tone: 'danger',
          text: `${rival.boss}'s crew is pushing into ${d.name} and tearing down your tags. Your control is ${Math.round(d.player)}% against their ${Math.round(d.rival)}%.`,
          expireOption: 'ignore',
          options: [
            { id: 'defend', label: 'Send the crew to hold the block', desc: rivalDefendDesc(odds), tone: 'danger' },
            { id: 'pay_them_off', label: 'Buy a truce', cost: payCost, desc: `Pay $${payCost.toLocaleString()} · control -3 · rival +2. Nobody gets hurt.`, tone: 'gold' },
            { id: 'ignore', label: 'Let them have the corner', desc: 'Do nothing · control -6 · rival +6 · respected -2.', tone: 'neutral' },
          ],
          data: { districtId: d.id, rivalId: d.rivalId, payCost },
        });
      },
      crackdown: () => {
        const payCost = Math.round(2500 + s.tier * 500);
        return mk({
          type: 'crackdown', title: 'Citywide Police Crackdown', icon: '⛨', tone: 'warn',
          text: 'After a week of bad headlines, the mayor orders extra patrols across every district. Police are watching known fronts closely.',
          expireOption: 'ignore',
          options: [
            { id: 'lay_low', label: 'Close the shutters and lay low', desc: 'Cut business activity in half for 90 seconds · heat -10.', tone: 'blue' },
            { id: 'bribe_cops', label: 'Fund the overtime account', cost: payCost, desc: `Pay $${payCost.toLocaleString()} · 62% chance heat -6 and patrols back off for 60s · otherwise heat +6.`, tone: 'gold' },
            { id: 'ignore', label: 'Keep working as usual', desc: 'No cost · heat +4 · an enforcement team may arrive sooner.', tone: 'neutral' },
          ],
          data: { payCost },
        });
      },
      opportunity: () => {
        const investCost = clamp(Math.round(2500 + s.tier * 700 + (s.cash + s.bank) * 0.015), 2500, 9500);
        return mk({
          type: 'opportunity', title: 'Business Opportunity', icon: '◆', tone: 'gold',
          text: 'A freight broker offers you a share in a shipment of fictional luxury goods. He talks fast, but the paperwork looks real.',
          expireOption: 'pass',
          options: [
            { id: 'invest', label: 'Invest in the shipment', cost: investCost, desc: `Pay $${investCost.toLocaleString()} · 68% chance to receive $${Math.round(investCost * 1.8).toLocaleString()} back plus +30% demand for 90s · 32% chance the deal collapses and the money is lost.`, tone: 'gold' },
            { id: 'tip', label: 'Sell the tip to a contact', desc: 'No cost · influence +3 · connected +2.', tone: 'blue' },
            { id: 'pass', label: 'Walk away', desc: 'No effect.', tone: 'neutral' },
          ],
          data: { investCost },
        });
      },
      finder: () => {
        const keys = Object.keys(STOCK_META);
        const k1 = pick(keys); let k2 = pick(keys); if (k2 === k1) k2 = keys[(keys.indexOf(k1) + 3) % keys.length];
        const lot = [{ key: k1, qty: randInt(10, 20) }, { key: k2, qty: randInt(8, 16) }];
        const lotCost = Math.round(1500 + s.tier * 400 + randInt(0, 600));
        return mk({
          type: 'finder', title: 'Goods For Sale', icon: '▣', tone: 'info',
          text: 'A warehouse hand whispers that a crate of untracked goods is sitting in a lock-up, cheap and without questions.',
          expireOption: 'pass',
          options: [
            { id: 'buy', label: 'Buy the crate', cost: lotCost, desc: `Pay $${lotCost.toLocaleString()} · receive ${lot[0].qty} ${STOCK_META[k1].name.toLowerCase()} and ${lot[1].qty} ${STOCK_META[k2].name.toLowerCase()} for your stock.`, tone: 'gold' },
            { id: 'report', label: 'Tip off the precinct', desc: 'No cost · heat -6 · respected +1. The goods are seized.', tone: 'blue' },
            { id: 'pass', label: 'Leave it', desc: 'No effect.', tone: 'neutral' },
          ],
          data: { lot, lotCost },
        });
      },
      demand_surge: () => mk({
        type: 'demand_surge', title: 'Demand Is Surging', icon: '↑', tone: 'gold',
        text: 'Word is spreading about your operation. Buyers from three districts are looking for what you sell tonight.',
        expireOption: 'quiet',
        options: [
          { id: 'push', label: 'Push the product through street contacts', desc: 'No cost · income +40% for 150 seconds · heat +4.', tone: 'gold' },
          { id: 'quiet', label: 'Serve the regulars only', desc: 'No cost · income +15% for 100 seconds · no extra heat.', tone: 'blue' },
        ],
        data: {},
      }),
      recruiter: () => {
        const spec = pick(['Weapons', 'Production', 'Sales', 'Security', 'Tech', 'Driving']);
        const hireCost = Math.round(1800 + s.tier * 500);
        return mk({
          type: 'recruiter', title: 'A Talented Recruit', icon: '✦', tone: 'gold',
          text: `A ${spec.toLowerCase()} specialist with a clean record is looking for steady work. They will join today for a signing fee.`,
          expireOption: 'decline',
          options: [
            { id: 'hire', label: 'Sign them now', cost: hireCost, desc: `Pay $${hireCost.toLocaleString()} · a new ${spec} specialist joins your crew immediately with strong stats.`, tone: 'gold' },
            { id: 'decline', label: 'Not today', desc: 'No effect.', tone: 'neutral' },
          ],
          data: { spec, hireCost },
        });
      },
      loyal_crew: () => {
        const n = Math.max(1, s.employees.length);
        const bonusCost = Math.max(1200, 400 * n);
        return mk({
          type: 'loyal_crew', title: 'The Crew Wants a Word', icon: '☰', tone: 'info',
          text: 'Your people gather by the office. They have worked hard and want to know that the boss has noticed.',
          expireOption: 'dismiss',
          options: [
            { id: 'bonus', label: 'Pay a bonus to everyone', cost: bonusCost, desc: `Pay $${bonusCost.toLocaleString()} · every employee gains +8 morale and +6 loyalty.`, tone: 'gold' },
            { id: 'speech', label: 'Give a short speech', desc: 'No cost · every employee gains +3 morale and +2 loyalty · respected +1.', tone: 'blue' },
            { id: 'dismiss', label: 'Tell them to get back to work', desc: 'No cost · every employee loses 5 morale and 3 loyalty.', tone: 'danger' },
          ],
          data: { bonusCost },
        });
      },
      reporter: () => {
        const payCost = 2200 + s.tier * 300;
        return mk({
          type: 'reporter', title: 'Reporter Asking Questions', icon: '✎', tone: 'warn',
          text: 'A local reporter is asking neighbours about your warehouse, your cars and where the money comes from.',
          expireOption: 'ignore',
          options: [
            { id: 'pay_off', label: 'Buy the story', cost: payCost, desc: `Pay $${payCost.toLocaleString()} · heat -5 · flashy +3. The story is killed.`, tone: 'gold' },
            { id: 'threaten', label: 'Send a warning', desc: 'Feared +3 · heat +3 · 30% chance the reporter runs the story anyway, adding heat +8.', tone: 'danger' },
            { id: 'ignore', label: 'Say nothing', desc: '35% chance the story raises heat +7 and makes you more flashy.', tone: 'neutral' },
          ],
          data: { payCost },
        });
      },
      charity: () => {
        const donateCost = 2000 + s.tier * 300;
        return mk({
          type: 'charity', title: 'Community Outreach', icon: '♥', tone: 'good',
          text: 'A youth club in the neighbourhood is about to close. A donation from a local businessman would keep the lights on.',
          expireOption: 'ignore',
          options: [
            { id: 'donate', label: 'Make a donation', cost: donateCost, desc: `Pay $${donateCost.toLocaleString()} · respected +6 · heat -3. Every employee gains +2 loyalty.`, tone: 'gold' },
            { id: 'ignore', label: 'Not interested', desc: 'No effect.', tone: 'neutral' },
          ],
          data: { donateCost },
        });
      },
      // High heat brings real pressure: a shakedown takes cash or stored goods.
      shakedown: () => {
        const w = Math.max(3, wantedLevel(s.heat));
        const payCost = Math.round(1200 + s.tier * 500 + w * 550);
        const fineCost = Math.round(1800 + s.tier * 400 + w * 650);
        return mk({
          type: 'shakedown', title: 'Police Shakedown at the Gate', icon: '⛨', tone: 'warn',
          text: `Your heat is high (W${w}). Patrols stop your people on every corner, and a sergeant wants a word about "protection money" for the precinct.`,
          expireOption: 'stock',
          options: [
            { id: 'pay', label: 'Pay the sergeant', cost: payCost, desc: `Pay $${payCost.toLocaleString()} · heat -6 · no goods lost. They look the other way for now.`, tone: 'gold' },
            { id: 'stock', label: 'Hand over goods', desc: 'Lose 30% of stored goods · heat -4 · no cash changes hands.', tone: 'blue' },
            { id: 'refuse', label: 'Refuse and keep working', desc: `Fine of $${fineCost.toLocaleString()} · heat +5 · no goods lost.`, tone: 'danger' },
          ],
          data: { payCost, fineCost, stockPct: 0.3 },
        });
      },
    };
    let ev = null;
    if (forcedType && builders[forcedType]) ev = builders[forcedType]();
    else {
      const pool = ['crackdown', 'opportunity', 'finder', 'demand_surge', 'reporter', 'charity', 'recruiter'];
      if (s.employees.length) pool.push('loyal_crew');
      if (s.districts.some((d) => d.id !== 'underground' && d.rival >= 55)) pool.push('rival_attack', 'rival_attack');
      if (wantedLevel(s.heat) >= 3) pool.push('shakedown', 'shakedown');
      const last = this.runtime.lastEventType;
      const filtered = pool.filter((t) => t !== last);
      const type = pick(filtered.length ? filtered : pool);
      ev = builders[type]();
      this.runtime.lastEventType = type;
    }
    if (!ev) return false;
    s.pendingEvent = ev;
    this.addLog(`City event: ${ev.title}.`, 'event');
    this.toast(`City event: ${ev.title}`, 'info');
    this.emit('sound', 'event');
    this.emit('state:major');
    return true;
  },

  resolveEvent(optionId = null, expired = false) {
    const s = this.state;
    const ev = s.pendingEvent;
    if (!ev) return null;
    const d = ev.data || {};
    const fin = this.finance || computeFinance(s, this.simTime);
    let chosen = optionId && ev.options.some((o) => o.id === optionId) ? optionId : (ev.expireOption || ev.options[ev.options.length - 1].id);
    let opt = ev.options.find((o) => o.id === chosen) || ev.options[ev.options.length - 1];
    const lines = [];
    let tone = 'info', sound = 'tick';
    if (opt.cost && !this.canPay(opt.cost)) {
      const fb = ev.options.find((o) => o.id === ev.expireOption) || ev.options.find((o) => !o.cost) || ev.options[ev.options.length - 1];
      lines.push(`You could not cover the $${opt.cost.toLocaleString()} cost.`);
      chosen = fb.id; opt = fb;
    }

    if (ev.type === 'rival_attack') {
      const dist = s.districts.find((x) => x.id === d.districtId);
      if (chosen === 'defend') {
        const avail = s.employees.filter((e) => isEmployeeAvailable(e, this.simTime));
        if (!avail.length) {
          if (dist) { dist.player = clamp(dist.player - 6, 0, 100); dist.rival = clamp(dist.rival + 6, 0, 100); }
          lines.push('No crew is available to defend the block. The rival crew takes the corner.');
          tone = 'danger'; sound = 'alert';
        } else {
          const fighters = avail.slice().sort((a, b) => (b.combat || 0) - (a.combat || 0)).slice(0, 4);
          const odds = this.rivalDefenseOdds(d.districtId, !!ev.joined);
          const chance = odds.chance;
          if (Math.random() < chance) {
            if (dist) { dist.player = clamp(dist.player + 6, 0, 100); dist.rival = clamp(dist.rival - 5, 0, 100); }
            s.rep.feared = clamp(s.rep.feared + (ev.joined ? 4 : 3), 0, 100);
            s.influence += 2; this.addHeat(4);
            s.stats.defendsWon = (s.stats.defendsWon || 0) + 1;
            if (dist && dist.rivalId) { const rv = s.rivals.find((r) => r.id === dist.rivalId); if (rv) rv.grudge = clamp((rv.grudge || 0) + 10, 0, 100); }
            this.runtime.cheerUntil = this.simTime + 2.6;
            // Repairs after the fight: guards, paint and broken glass. Paid from cash, then bank.
            const bill = odds.repair;
            let left = bill;
            const fromCash = Math.min(Math.max(0, s.cash), left); s.cash -= fromCash; left -= fromCash;
            if (left > 0) { const fromBank = Math.min(Math.max(0, s.bank), left); s.bank -= fromBank; left -= fromBank; }
            const paid = bill - left;
            if (s.dayStats) s.dayStats.spent += paid;
            lines.push(`Your crew holds ${dist ? dist.name : 'the block'}. The rival crew backs off.`);
            lines.push(`Control +6 · rival -5 · feared +${ev.joined ? 4 : 3} · influence +2 · heat +4.`);
            lines.push(left > 0
              ? `Repair bill ${money(bill)}: paid ${money(paid)}. ${money(left)} stays unpaid, so the crew patches the damage with spare parts.`
              : `Repair bill ${money(bill)} paid from cash and bank.`);
            if (ev.joined) lines.push('You stood on the front line with the crew. Word of it spreads through the district.');
            tone = 'good'; sound = 'good';
          } else {
            if (dist) { dist.player = clamp(dist.player - 8, 0, 100); dist.rival = clamp(dist.rival + 5, 0, 100); }
            s.rep.feared = clamp(s.rep.feared - 2, 0, 100);
            const hurt = pick(fighters);
            hurt.injuredUntil = this.simTime + hurtDuration(s, randRange(60, 100));
            // A lost fight wrecks one station for a while.
            const stations = s.items.filter((it) => { const df = CATALOG_BY_ID[it.type]; return df && df.income > 0 && it.active !== false && (it.level || 0) === 0; });
            const victim = stations.length ? pick(stations) : null;
            let damageLine = '';
            if (victim) {
              const vdef = CATALOG_BY_ID[victim.type];
              const secs = Math.round(randRange(90, 150));
              victim.damagedUntil = this.simTime + secs;
              damageLine = ` ${vdef.name} was wrecked in the fight and produces nothing for ${secs}s.`;
            }
            this.refreshEmployeeVisibility(); this.autoAssign(false);
            lines.push(`Your crew is pushed out of ${dist ? dist.name : 'the block'}.`);
            lines.push(`${hurt.name} was hurt in the fight and is laying low. Control -8 · rival +5.${damageLine}`);
            tone = 'danger'; sound = 'alert';
          }
        }
      } else if (chosen === 'pay_them_off') {
        if (this.payMoney(d.payCost)) {
          if (dist) {
            dist.player = clamp(dist.player - 3, 0, 100); dist.rival = clamp(dist.rival + 2, 0, 100);
            const rv = s.rivals.find((r) => r.id === dist.rivalId); if (rv) rv.grudge = clamp((rv.grudge || 0) - 8, 0, 100);
          }
          lines.push('You send the rival boss a fat envelope. He calls his crew off and drinks to your health.');
          lines.push(`Paid $${d.payCost.toLocaleString()} · control -3 · rival +2 · grudge -8.`);
          tone = 'info'; sound = 'cash';
        } else { chosen = 'ignore'; }
      }
      if (chosen === 'ignore') {
        if (dist) { dist.player = clamp(dist.player - 6, 0, 100); dist.rival = clamp(dist.rival + 6, 0, 100); }
        s.rep.respected = clamp(s.rep.respected - 2, 0, 100);
        lines.push('You do nothing. The rival crew paints over your marks and moves their own tables in.');
        lines.push('Control -6 · rival +6 · respected -2.');
        tone = 'warn';
      }
    } else if (ev.type === 'crackdown') {
      if (chosen === 'lay_low') {
        s.demandBoost = -0.5; s.demandBoostUntil = this.simTime + 90;
        this.addHeat(-10);
        lines.push('You dim the lights and send the crew home early. Patrol cars roll past without stopping.');
        lines.push('Business at 50% for 90s · heat -10.'); tone = 'good'; sound = 'good';
      } else if (chosen === 'bribe_cops') {
        this.payMoney(d.payCost);
        if (Math.random() < 0.62) {
          this.addHeat(-6); s.stats.bribes = (s.stats.bribes || 0) + 1;
          this.nextPoliceAt = Math.max(this.nextPoliceAt || 0, this.simTime + 60);
          lines.push('The overtime account fills up and the extra patrols drift to other streets.');
          lines.push(`Paid $${d.payCost.toLocaleString()} · heat -6 · patrols back off for 60s.`); tone = 'good'; sound = 'cash';
        } else {
          this.addHeat(6);
          lines.push('The money disappears into the precinct fund and the patrols double down.');
          lines.push(`Paid $${d.payCost.toLocaleString()} · heat +6.`); tone = 'danger'; sound = 'alert';
        }
      } else {
        this.addHeat(4);
        this.nextPoliceAt = Math.min(this.nextPoliceAt || 9999, this.simTime + 14);
        lines.push('You keep the warehouse running at full speed while patrol cars circle the block.');
        lines.push('Heat +4 · an enforcement team may arrive sooner.'); tone = 'warn';
      }
    } else if (ev.type === 'opportunity') {
      if (chosen === 'invest') {
        this.payMoney(d.investCost);
        if (Math.random() < 0.68) {
          const payout = Math.round(d.investCost * 1.8);
          this.credit(payout);
          s.demandBoost = Math.max(s.demandBoost || 0, 0.3); s.demandBoostUntil = Math.max(s.demandBoostUntil || 0, this.simTime + 90);
          lines.push('The shipment sells out in a day. The broker pays you without being asked twice.');
          lines.push(`Returned $${payout.toLocaleString()} (profit $${(payout - d.investCost).toLocaleString()}) · demand +30% for 90s.`); tone = 'good'; sound = 'cash';
        } else {
          lines.push('The broker vanishes with your money. The lock-up was empty all along.');
          lines.push(`Lost $${d.investCost.toLocaleString()}.`); tone = 'danger'; sound = 'alert';
        }
      } else if (chosen === 'tip') {
        s.influence += 3; s.rep.connected = clamp(s.rep.connected + 2, 0, 100);
        lines.push('You pass the broker\'s name to a council contact. He owes you a small favor now.');
        lines.push('Influence +3 · connected +2.'); tone = 'good'; sound = 'influence';
      } else {
        lines.push('You let the broker walk. Some deals are too smooth.');
      }
    } else if (ev.type === 'finder') {
      if (chosen === 'buy') {
        this.payMoney(d.lotCost);
        const parts = [];
        for (const l of d.lot) { s.stock[l.key] = Math.min(500, (s.stock[l.key] || 0) + l.qty); parts.push(`${l.qty} ${STOCK_META[l.key].name.toLowerCase()}`); }
        lines.push('Your crew loads the crate into the van before anyone asks questions.');
        lines.push(`Paid $${d.lotCost.toLocaleString()} · stock added: ${parts.join(', ')}.`); tone = 'good'; sound = 'cash';
      } else if (chosen === 'report') {
        this.addHeat(-6); s.rep.respected = clamp(s.rep.respected + 1, 0, 100);
        lines.push('You make an anonymous call. The precinct is grateful for the easy win.');
        lines.push('Heat -6 · respected +1.'); tone = 'good'; sound = 'good';
      } else {
        lines.push('You leave the crate where it is.');
      }
    } else if (ev.type === 'demand_surge') {
      if (chosen === 'push') {
        s.demandBoost = 0.4; s.demandBoostUntil = this.simTime + 150; this.addHeat(4);
        lines.push('Your contacts spread the word across three districts. The tables are busy all night.');
        lines.push('Income +40% for 150s · heat +4.'); tone = 'good'; sound = 'cash';
      } else {
        s.demandBoost = 0.15; s.demandBoostUntil = this.simTime + 100;
        lines.push('You serve the regulars only and keep a low profile.');
        lines.push('Income +15% for 100s · no extra heat.'); tone = 'info';
      }
    } else if (ev.type === 'recruiter') {
      if (chosen === 'hire') {
        this.payMoney(d.hireCost);
        const e = makeEmployee({
          spec: d.spec, quality: 10 + (fin.bonuses.hireQuality || 0), loyalty: 58, morale: 66, salary: undefined,
          efficiency: randInt(60, 78), combat: randInt(44, 64), joinedDay: this.day,
        });
        s.employees.push(e);
        s.stats.employeesHired = (s.stats.employeesHired || 0) + 1;
        this.syncEmployeeActors(); this.autoAssign(false);
        lines.push(`${e.name} (${e.spec}) signed the papers and walked straight into the warehouse.`);
        lines.push(`Paid $${d.hireCost.toLocaleString()} signing fee · new crew member added.`); tone = 'good'; sound = 'hire';
      } else {
        lines.push('You tell the recruiter there is no room right now.');
      }
    } else if (ev.type === 'loyal_crew') {
      if (chosen === 'bonus') {
        this.payMoney(d.bonusCost);
        for (const e of s.employees) { e.morale = clamp(e.morale + 8, 0, 100); e.loyalty = clamp(e.loyalty + 6, 0, 100); }
        lines.push('You hand out envelopes of cash. The mood in the warehouse lifts at once.');
        lines.push(`Paid $${d.bonusCost.toLocaleString()} · every employee: +8 morale, +6 loyalty.`); tone = 'good'; sound = 'cash';
      } else if (chosen === 'speech') {
        for (const e of s.employees) { e.morale = clamp(e.morale + 3, 0, 100); e.loyalty = clamp(e.loyalty + 2, 0, 100); }
        s.rep.respected = clamp(s.rep.respected + 1, 0, 100);
        lines.push('You climb onto a crate and tell them where the organization is going. They nod.');
        lines.push('Every employee: +3 morale, +2 loyalty · respected +1.'); tone = 'info';
      } else {
        for (const e of s.employees) { e.morale = clamp(e.morale - 5, 0, 100); e.loyalty = clamp(e.loyalty - 3, 0, 100); }
        lines.push('You tell them the pay is the thanks. Nobody looks happy as they walk back.');
        lines.push('Every employee: -5 morale, -3 loyalty.'); tone = 'warn';
      }
    } else if (ev.type === 'reporter') {
      if (chosen === 'pay_off') {
        this.payMoney(d.payCost); this.addHeat(-5); s.rep.flashy = clamp(s.rep.flashy + 3, 0, 100);
        lines.push('The reporter leaves with an envelope and a sudden interest in local sports.');
        lines.push(`Paid $${d.payCost.toLocaleString()} · heat -5 · flashy +3.`); tone = 'good'; sound = 'cash';
      } else if (chosen === 'threaten') {
        s.rep.feared = clamp(s.rep.feared + 3, 0, 100); this.addHeat(3);
        if (Math.random() < 0.3) {
          this.addHeat(8); s.rep.flashy = clamp(s.rep.flashy + 2, 0, 100);
          lines.push('The reporter refuses to be scared and publishes the story with a photo of your gate.');
          lines.push('Feared +3 · heat +11 total · flashy +2.'); tone = 'danger'; sound = 'alert';
        } else {
          lines.push('Two of your people visit the newsroom. The story quietly disappears.');
          lines.push('Feared +3 · heat +3.'); tone = 'warn';
        }
      } else {
        if (Math.random() < 0.35) {
          this.addHeat(7); s.rep.flashy = clamp(s.rep.flashy + 2, 0, 100);
          lines.push('The story runs on the morning page. Detectives start asking sharper questions.');
          lines.push('Heat +7 · flashy +2.'); tone = 'danger'; sound = 'alert';
        } else {
          lines.push('The reporter loses interest and the story never runs.');
        }
      }
    } else if (ev.type === 'charity') {
      if (chosen === 'donate') {
        this.payMoney(d.donateCost);
        s.rep.respected = clamp(s.rep.respected + 6, 0, 100); this.addHeat(-3);
        for (const e of s.employees) e.loyalty = clamp(e.loyalty + 2, 0, 100);
        lines.push('The youth club reopens with your name on a new scoreboard. The neighbourhood notices.');
        lines.push(`Donated $${d.donateCost.toLocaleString()} · respected +6 · heat -3.`); tone = 'good'; sound = 'good';
      } else {
        lines.push('You close the door and get back to work.');
      }
    } else if (ev.type === 'shakedown') {
      if (chosen === 'pay') {
        this.payMoney(d.payCost); this.addHeat(-6);
        lines.push('The sergeant pockets the envelope and waves his patrols away from your corners.');
        lines.push(`Paid $${d.payCost.toLocaleString()} · heat -6.`); tone = 'good'; sound = 'cash';
      } else if (chosen === 'stock') {
        let units = 0;
        for (const k of Object.keys(s.stock)) {
          const lose = Math.floor((s.stock[k] || 0) * (d.stockPct || 0.3));
          if (lose > 0) { s.stock[k] = Math.max(0, (s.stock[k] || 0) - lose); units += lose; }
        }
        this.addHeat(-4);
        lines.push('Two officers drive off with crates from your store room and do not write a receipt.');
        lines.push(`Handed over ${units} units of stored goods · heat -4.`); tone = 'info'; sound = 'cash';
      } else {
        const fine = d.fineCost || 0;
        let left = fine;
        const c = Math.min(Math.max(0, s.cash), left); s.cash -= c; left -= c;
        if (left > 0) { const b = Math.min(Math.max(0, s.bank), left); s.bank -= b; left -= b; }
        const paid = fine - left;
        if (s.dayStats && paid > 0) s.dayStats.spent += paid;
        this.addHeat(5);
        lines.push('You tell the sergeant there is no protection money today. He writes a ticket instead.');
        lines.push(`Fine $${paid.toLocaleString()} paid${left > 0 ? ` ($${left.toLocaleString()} unpaid)` : ''} · heat +5.`); tone = 'danger'; sound = 'alert';
      }
    }

    s.pendingEvent = null;
    this.finance = computeFinance(s, this.simTime);
    for (const ln of lines) this.addLog(ln, tone === 'danger' ? 'danger' : tone === 'good' ? 'money' : 'event');
    if (expired && !optionId) this.addLog(`Event expired: ${ev.title}.`, 'info');
    this.toast(lines[0] || `${ev.title} resolved.`, tone === 'danger' ? 'danger' : tone === 'good' ? 'good' : 'info');
    this.emit('sound', sound);
    this.emit('state:major');
    return { lines, tone };
  },

  // =========================================================================
  // Vehicles
  // =========================================================================
  findParkSpot() {
    const taken = this.state.vehicles.map((v) => ({ x: v.x, z: v.z }));
    for (let i = 0; i < 48; i++) {
      const x = 5 + (i % 6) * 3.1;
      const z = 21.5 + Math.floor(i / 6) * 4.4;
      if (!taken.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6)) return { x, z };
    }
    return { x: 11, z: 27 };
  },

  buyVehicle(type) {
    const s = this.state;
    const def = VEHICLE_BY_ID[type];
    if (!def || !(def.price > 0)) { this.toast('That vehicle is not for sale at the dealership.', 'info'); return false; }
    if (!this.payMoney(def.price)) { this.toast(`Not enough money. ${def.name} costs $${def.price.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    const spot = this.findParkSpot();
    const v = { id: uid('veh'), type, color: def.color, x: spot.x, z: spot.z, rot: 0, upgrades: { engine: 0, turbo: 0, tires: 0, armor: 0 } };
    s.vehicles.push(v);
    this.syncVehicleViews();
    this.addLog(`Bought ${def.name} for $${def.price.toLocaleString()}. Parked in the yard.`, 'money');
    this.toast(`${def.name} delivered to the yard.`, 'success');
    this.emit('sound', 'cash');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  summonVehicle(id) {
    const s = this.state;
    const v = s.vehicles.find((x) => x.id === id);
    if (!v) return false;
    const def = VEHICLE_BY_ID[v.type];
    if (this.player.inVehicle === id) this.exitVehicle();
    const otherAtDock = s.vehicles.filter((x) => x.id !== id && x.z > 15 && x.z < 20 && Math.abs(x.x) < 8).length;
    v.x = clamp(-5 + otherAtDock * 3.1, -7, 7); v.z = 17.4; v.rot = 0; v.speed = 0;
    this.syncVehicleViews();
    const view = this.vehicleViews.get(id);
    if (view) { view.group.position.set(v.x, 0, v.z); view.group.rotation.y = 0; }
    this.toast(`${def ? def.name : 'Vehicle'} parked at the loading dock. Switch to EXPLORE and press F to drive.`, 'info');
    this.emit('sound', 'engine');
    this.emit('state:major');
    return true;
  },

  driveVehicle(id) {
    const s = this.state;
    const v = s.vehicles.find((x) => x.id === id);
    if (!v) return false;
    if (s.pendingEnforcement) { this.toast('Deal with the police first.', 'warn'); return false; }
    if (s.jailUntil > this.simTime) { this.toast('You are in custody and cannot drive right now.', 'warn'); return false; }
    if (this.mode !== 'explore') this.setMode('explore');
    if (this.placing) this.cancelPlacement(true);
    if (this.player.inVehicle && this.player.inVehicle !== id) this.exitVehicle();
    this.syncVehicleViews();
    if (this.player.inVehicle !== id) {
      v.x = 3.2; v.z = 16.6; v.rot = 0; v.speed = 0;
      const view = this.vehicleViews.get(id);
      if (view) { view.group.position.set(v.x, 0, v.z); view.group.rotation.y = 0; }
      this.enterVehicle(id);
    }
    this.emit('state:major');
    return true;
  },

  paintVehicle(id, hex) {
    const s = this.state;
    const v = s.vehicles.find((x) => x.id === id);
    if (!v) return false;
    if (v.color === hex) return false;
    const cost = 3000;
    if (!this.payMoney(cost)) { this.toast(`A full respray costs $${cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    const wasDriving = this.player.inVehicle === id;
    if (wasDriving) this.exitVehicle();
    v.color = hex;
    this.syncVehicleViews();
    if (wasDriving) this.enterVehicle(id);
    const def = VEHICLE_BY_ID[v.type];
    this.addLog(`Resprayed the ${def ? def.name : 'vehicle'} for $${cost.toLocaleString()}.`, 'money');
    this.toast('New paint job applied.', 'success');
    this.emit('sound', 'cash');
    this.emit('state:major');
    return true;
  },

  upgradeVehicle(id, key) {
    const s = this.state;
    const v = s.vehicles.find((x) => x.id === id);
    const def = VEHICLE_UPGRADES.find((u) => u.id === key);
    if (!v || !def) return false;
    if (!v.upgrades) v.upgrades = {};
    const lvl = v.upgrades[key] || 0;
    if (lvl >= MAX_UPGRADE_LEVEL) { this.toast(`${def.name} is already at maximum level.`, 'info'); return false; }
    const cost = def.baseCost * (lvl + 1);
    if (!this.payMoney(cost)) { this.toast(`${def.name} level ${lvl + 1} costs $${cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    v.upgrades[key] = lvl + 1;
    this.addLog(`Installed ${def.name} level ${lvl + 1} for $${cost.toLocaleString()}.`, 'money');
    this.toast(`${def.name} upgraded to level ${lvl + 1}.`, 'success');
    this.emit('sound', 'upgrade');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  sellVehicle(id) {
    const s = this.state;
    const v = s.vehicles.find((x) => x.id === id);
    if (!v) return false;
    const def = VEHICLE_BY_ID[v.type];
    if (v.type === 'starter' && s.vehicles.length === 1) { this.toast('You cannot sell your only starter sedan.', 'warn'); return false; }
    const val = Math.round((def ? def.price : 0) * 0.45 + Object.values(v.upgrades || {}).reduce((a, b) => a + b, 0) * 800);
    if (this.player.inVehicle === id) this.exitVehicle();
    s.vehicles = s.vehicles.filter((x) => x.id !== id);
    this.syncVehicleViews();
    this.credit(val);
    this.addLog(`Sold ${def ? def.name : 'vehicle'} for $${val.toLocaleString()}.`, 'money');
    this.toast(`Sold for $${val.toLocaleString()}.`, 'success');
    this.emit('sound', 'cash');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  // =========================================================================
  // City travel + territory
  // =========================================================================
  travelDistrict(districtId) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    if (!d) return false;
    if (s.jailUntil > this.simTime) { this.toast('You are in custody and cannot travel.', 'warn'); return false; }
    if (s.pendingEnforcement) { this.toast('Deal with the police first.', 'warn'); return false; }
    if (this.mode !== 'explore') this.setMode('explore');
    if (this.placing) this.cancelPlacement(true);
    const px = d.travel.x, pz = d.travel.z;
    if (this.player.inVehicle) {
      const view = this.vehicleViews.get(this.player.inVehicle);
      if (view) {
        view.data.x = px + 1.5; view.data.z = pz + 3.2; view.data.rot = 0; view.data.speed = 0;
        view.group.position.set(view.data.x, 0, view.data.z); view.group.rotation.y = 0;
        this.exp.yaw = Math.PI; this.exp.target.set(view.data.x, 1.45, view.data.z);
      }
    } else {
      this.player.pos.set(px, 0, clamp(pz - 2.2, -30, 220));
      if (!this.collidesWorld(this.player.pos.x, this.player.pos.z, 0.42) === false) this.player.pos.set(px, 0, pz);
      this.player.group.position.copy(this.player.pos);
      this.player.heading = 0; this.player.speed = 0;
      this.exp.yaw = Math.PI + 0.15; this.exp.target.set(this.player.pos.x, 1.55, this.player.pos.z);
    }
    this.lastDragTime = -100;
    if (this.runtime.streetCrew) this.clearRivalStreetCrew();
    this.updateCamera(0, true);
    this.toast(`Arrived at ${d.name}.${d.id !== 'underground' ? ' Look for the rival marker and crew on the street. Press E near them to push their turf.' : ''}`, 'info');
    this.emit('state:major');
    return true;
  },

  pushTerritory(districtId) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    if (!d || d.id === 'underground') return false;
    if (s.jailUntil > this.simTime) { this.toast('You are in custody.', 'warn'); return false; }
    if (s.pendingEnforcement || (s.inspection && !s.inspection.opened)) { this.toast('The police are at the warehouse. Handle that first.', 'warn'); return false; }
    const cd = 20 - (this.simTime - (d.lastPushAt ?? -999));
    if (cd > 0) { this.toast(`The streets in ${d.name} need ${Math.ceil(cd)}s to cool down.`, 'info'); return false; }
    const cost = 1000 + s.tier * 400;
    if (!this.canPay(cost)) { this.toast(`A turf push costs $${cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    const avail = s.employees.filter((e) => isEmployeeAvailable(e, this.simTime));
    if (!avail.length) { this.toast('No crew is available to push for territory.', 'warn'); return false; }
    this.payMoney(cost);
    d.lastPushAt = this.simTime;
    const crew = avail.slice().sort((a, b) => (b.combat || 0) - (a.combat || 0)).slice(0, 4);
    const power = crew.reduce((a, e) => a + (e.combat || 30) + (e.efficiency || 30) * 0.35 + (e.rank || 0) * 6 + (e.trait === 'tough' ? 10 : 0), 0) / crew.length;
    const strength = districtRivalStrength(s, d, this.simTime);
    const chance = clamp(0.36 + power / 220 + (s.rep.feared || 0) / 320 - (d.rival / 320) * strength - d.player / 500, 0.15, 0.9);
    const rv = s.rivals.find((r) => r.id === d.rivalId);
    let ok = false;
    if (Math.random() < chance) {
      const gain = randInt(5, 9);
      d.player = clamp(d.player + gain, 0, 100);
      d.rival = clamp(d.rival - randInt(3, 6), 0, 100);
      if (rv) rv.grudge = clamp((rv.grudge || 0) + 6, 0, 100);
      this.addHeat(5); s.rep.feared = clamp(s.rep.feared + 1, 0, 100);
      this.addLog(`Turf push in ${d.name} succeeded: control +${gain}% (now ${Math.round(d.player)}%). Heat +5.`, 'gold');
      this.toast(`Turf push succeeded in ${d.name}! Control +${gain}%.`, 'success');
      this.emit('sound', 'good'); ok = true;
    } else {
      d.player = clamp(d.player - 3, 0, 100); d.rival = clamp(d.rival + 2, 0, 100);
      this.addHeat(7);
      if (rv) rv.grudge = clamp((rv.grudge || 0) + 3, 0, 100);
      const hurt = pick(crew);
      hurt.injuredUntil = this.simTime + hurtDuration(s, randRange(45, 80));
      this.refreshEmployeeVisibility(); this.autoAssign(false);
      this.addLog(`Turf push in ${d.name} failed. ${hurt.name} was hurt and is laying low. Heat +7.`, 'danger');
      this.toast(`Turf push failed. ${hurt.name} got hurt.`, 'danger');
      this.emit('sound', 'alert');
    }
    if (this.runtime.streetCrew && this.runtime.streetCrew.districtId === districtId) this.clearRivalStreetCrew();
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return ok;
  },

  // =========================================================================
  // Getaway fleet, shelves, street actions and in-person defence
  // =========================================================================
  upgradeFleet() {
    const s = this.state;
    const level = s.fleetLevel || 0;
    if (level >= FLEET_MAX_LEVEL) { this.toast(`Your getaway fleet is at full size (${FLEET_UPGRADES.length} cars).`, 'info'); return false; }
    const cost = fleetUpgradeCost(s);
    if (cost === null || !this.canPay(cost)) { this.toast(`The next getaway car costs ${money(cost || 0)}. Not enough money.`, 'error'); this.emit('sound', 'error'); return false; }
    this.payMoney(cost);
    s.fleetLevel = level + 1;
    this.addLog(`Getaway fleet upgraded: ${fleetSlots(s)} cars can run heists at the same time.`, 'good');
    this.toast(`Getaway fleet upgraded: ${fleetSlots(s)} cars can now run heists together.`, 'success');
    this.emit('sound', 'upgrade');
    this.emit('state:major');
    return true;
  },

  // The player carries one crate of stock from the stores to a station shelf.
  restockStation(uid) {
    const s = this.state;
    const it = s.items.find((x) => x.uid === uid);
    const def = it ? CATALOG_BY_ID[it.type] : null;
    if (!it || !def) return false;
    const key = STATION_STOCK[it.type];
    if (!key) { this.toast(`${def.name} does not keep a customer shelf.`, 'info'); return false; }
    if ((it.level || 0) !== 0) { this.toast(`${def.name} is on the upper floor. Customers only shop on the ground floor.`, 'info'); return false; }
    const cap = shelfCap(it, s.storeLevel || 0);
    if ((it.shelf || 0) >= cap) { this.toast(`The shelf at ${def.name} is full (${it.shelf || 0}/${cap}).`, 'info'); return false; }
    if (it.active === false) { this.toast(`${def.name} is paused. Resume it first.`, 'warn'); return false; }
    if ((s.stock[key] || 0) < 1) { this.toast(`No ${STOCK_META[key].name.toLowerCase()} in stock. Let a station produce more, or buy a crate when one is offered.`, 'info'); this.emit('sound', 'error'); return false; }
    if (!this.shelfAdd(it)) return false;
    s.tutorial.stock = true;
    this.player.carryPoseUntil = this.time + 1.0;
    this.emit('sound', 'place');
    this.toast(`Carried 1 ${STOCK_META[key].name.toLowerCase()} to ${def.name}. Shelf ${it.shelf}/${cap}.`, 'success');
    this.finance = computeFinance(s, this.simTime);
    if (this.selectedId) this.emit('selection', this.selectedItemInfo());
    this.emit('state:major');
    return true;
  },

  rivalTruceCost(districtId) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    if (!d) return 0;
    return Math.round((1500 + s.tier * 500) * (d.strength || 1));
  },

  // Pay a rival crew to leave a district for a while.
  payRivalOff(districtId) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    if (!d || d.id === 'underground') return false;
    if ((d.rival || 0) < 4) { this.toast(`No rival crew is left to pay off in ${d.name}.`, 'info'); return false; }
    const cd = 30 - (this.simTime - (d.lastTruceAt ?? -999));
    if (cd > 0) { this.toast(`The rival crew in ${d.name} will talk again in ${Math.ceil(cd)}s.`, 'info'); return false; }
    const cost = this.rivalTruceCost(districtId);
    if (!this.canPay(cost)) { this.toast(`A truce in ${d.name} costs ${money(cost)}.`, 'error'); this.emit('sound', 'error'); return false; }
    this.payMoney(cost);
    d.lastTruceAt = this.simTime;
    const back = 3 + Math.round((d.strength || 1) * 2);
    d.rival = clamp(d.rival - back, 0, 100);
    d.player = clamp(d.player + 2, 0, 100);
    const rv = s.rivals.find((r) => r.id === d.rivalId);
    if (rv) { rv.relation = clamp((rv.relation || 0) + 4, -100, 100); rv.grudge = clamp((rv.grudge || 0) - 10, 0, 100); }
    this.addLog(`Paid ${money(cost)} to the rival crew in ${d.name}. They pull back: rival -${back}, control +2, grudge -10.`, 'gold');
    this.toast(`Truce in ${d.name}: rival -${back}, control +2.`, 'success');
    this.emit('sound', 'cash');
    if (this.runtime.streetCrew && this.runtime.streetCrew.districtId === districtId) this.clearRivalStreetCrew();
    this.emit('state:major');
    return true;
  },

  // Call the police on a rival crew. Connected reputation raises the chance they act.
  callPoliceOnRival(districtId) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    if (!d || d.id === 'underground') return false;
    if (s.jailUntil > this.simTime) { this.toast('You are in custody and cannot make calls.', 'warn'); return false; }
    const cd = 45 - (this.simTime - (d.lastCopCallAt ?? -999));
    if (cd > 0) { this.toast(`The precinct is still busy with ${d.name} for ${Math.ceil(cd)}s.`, 'info'); return false; }
    if ((d.rival || 0) < 4) { this.toast(`No rival crew is left in ${d.name} to report.`, 'info'); return false; }
    d.lastCopCallAt = this.simTime;
    const chance = clamp(0.6 + (s.rep.connected || 0) * 0.003, 0.55, 0.92);
    if (Math.random() < chance) {
      d.rival = clamp(d.rival - 6, 0, 100);
      d.player = clamp(d.player + 3, 0, 100);
      const rv = s.rivals.find((r) => r.id === d.rivalId);
      if (rv) rv.grudge = clamp((rv.grudge || 0) + 8, 0, 100);
      this.addHeat(-2);
      s.rep.respected = clamp(s.rep.respected - 1, 0, 100);
      this.addLog(`An anonymous tip brings a patrol to ${d.name}. The rival crew scatters: rival -6, control +3, grudge +8, heat -2, respected -1.`, 'gold');
      this.toast(`Patrol moved on the rival crew in ${d.name}. Rival -6, control +3.`, 'success');
      if (this.runtime.streetCrew && this.runtime.streetCrew.districtId === districtId) this.clearRivalStreetCrew();
      this.emit('sound', 'good');
    } else {
      s.rep.respected = clamp(s.rep.respected - 1, 0, 100);
      this.addLog(`You call in a tip about the rival crew in ${d.name}, but the patrol never shows. Respected -1.`, 'warn');
      this.toast('The patrol never showed up. Word got back to the block.', 'warn');
      this.emit('sound', 'tick');
    }
    this.emit('state:major');
    return true;
  },

  // Talk to a person on the street and try to sign them as a recruit candidate.
  tryStreetRecruit() {
    const s = this.state;
    if (this.mode !== 'explore' || this.player.inVehicle) return false;
    if (s.jailUntil > this.simTime) return false;
    const near = this.nearestStreetPed ? this.nearestStreetPed(3.2) : null;
    if (!near) { this.toast('Walk up to a person on the street first.', 'info'); return false; }
    const cd = 8 - (this.simTime - (this.runtime.lastRecruitAt ?? -999));
    if (cd > 0) { this.toast(`Give people ${Math.ceil(cd)}s before your next offer.`, 'info'); return false; }
    this.runtime.lastRecruitAt = this.simTime;
    near.ped.char.setMode('talk'); near.ped.char.update(0.05, this.time);
    const chance = clamp(0.5 + (s.rep.respected || 0) * 0.004 + (s.rep.feared || 0) * 0.002, 0.35, 0.9);
    if (Math.random() < chance) {
      const c = makeCandidate(2 + (s.tier || 0) * 2, s.tier || 0);
      let note = 'Check GANG → RECRUIT CANDIDATES.';
      if (s.candidates.length < candidateSlots(s)) s.candidates.push(c);
      else {
        const worst = s.candidates.reduce((a, b) => ((b.efficiency + b.combat + b.loyalty) < (a.efficiency + a.combat + a.loyalty) ? b : a));
        if ((c.efficiency + c.combat + c.loyalty) > (worst.efficiency + worst.combat + worst.loyalty)) {
          s.candidates[s.candidates.indexOf(worst)] = c;
          note = 'They replace the weakest name on your list.';
        } else {
          this.toast(`${c.name} is not better than your current candidates. Try another person.`, 'info');
          return false;
        }
      }
      this.addLog(`Street talk: ${c.name} (${c.spec}) wants a job. Signing fee ${money(c.cost)}.`, 'hire');
      this.toast(`${c.name} (${c.spec}) wants in. ${note}`, 'success');
      this.emit('sound', 'hire');
      this.emit('state:major');
      return true;
    }
    this.toast('They do not want trouble tonight. Try someone else.', 'info');
    this.emit('sound', 'tick');
    return false;
  },

  // "Defend now": go to the block in person and lead the fight (+15 defence power).
  joinDefense() {
    const s = this.state;
    const ev = s.pendingEvent;
    if (!ev || ev.type !== 'rival_attack') { this.toast('No rival crew is at a block right now.', 'info'); return false; }
    if (ev.joined) { this.toast('You are already at the block with the crew.', 'info'); return false; }
    if (s.jailUntil > this.simTime) { this.toast('You are in custody and cannot join the fight.', 'warn'); return false; }
    if (s.pendingEnforcement) { this.toast('Deal with the police first.', 'warn'); return false; }
    if (this.player.inVehicle) this.exitVehicle();
    const d = s.districts.find((x) => x.id === (ev.data && ev.data.districtId));
    if (!d) return false;
    ev.joined = true;
    this.travelDistrict(d.id);
    const odds = this.rivalDefenseOdds(d.id, true);
    const dv = ev.options.find((o) => o.id === 'defend');
    if (dv) dv.desc = rivalDefendDesc(odds);
    this.addLog(`You head to ${d.name} to lead the defence in person. Hold chance is now ${Math.round(odds.chance * 100)}%.`, 'event');
    this.toast(`You join the crew at ${d.name}. Hold chance ${Math.round(odds.chance * 100)}%. Press E near the rival crew to fight now.`, 'info');
    this.emit('sound', 'mode');
    this.emit('state:major');
    return true;
  },

  // =========================================================================
  // Bank + gear
  // =========================================================================
  deposit(amount) {
    const s = this.state;
    amount = Math.floor(Math.min(Number(amount) || 0, Math.max(0, s.cash)));
    if (amount <= 0) return false;
    s.cash -= amount; s.bank += amount;
    this.toast(`Deposited $${amount.toLocaleString()} into the bank.`, 'success');
    this.emit('sound', 'cash');
    this.emit('state:major');
    return true;
  },

  withdraw(amount) {
    const s = this.state;
    amount = Math.floor(Math.min(Number(amount) || 0, Math.max(0, s.bank)));
    if (amount <= 0) return false;
    s.bank -= amount; s.cash += amount;
    this.toast(`Withdrew $${amount.toLocaleString()} from the bank.`, 'success');
    this.emit('sound', 'cash');
    this.emit('state:major');
    return true;
  },

  buyGear(key, qty = 1) {
    const s = this.state;
    const g = GEAR[key];
    if (!g) return false;
    qty = Math.max(1, Math.min(20, Math.floor(qty)));
    const cost = g.cost * qty;
    if (!this.payMoney(cost)) { this.toast(`Not enough money. ${qty}× ${g.name} costs $${cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    s.gear[key] = (s.gear[key] || 0) + qty;
    this.addLog(`Bought ${qty}× ${g.name} for $${cost.toLocaleString()}.`, 'money');
    this.toast(`${qty}× ${g.name} added to inventory.`, 'success');
    this.emit('sound', 'cash');
    this.emit('state:major');
    return true;
  },

  // =========================================================================
  // Expansions + prestige
  // =========================================================================
  buyExpansion(id) {
    const s = this.state;
    const def = EXPANSIONS.find((e) => e.id === id);
    if (!def) return false;
    if (s.expansions.includes(id)) { this.toast(`${def.name} is already built.`, 'info'); return false; }
    if ((def.reqTier || 0) > s.tier) { this.toast(`${def.name} requires the ${PRESTIGE_TIERS[def.reqTier].name} prestige tier.`, 'warn'); return false; }
    if (!this.payMoney(def.cost)) { this.toast(`Not enough money. ${def.name} costs $${def.cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    s.expansions.push(id);
    s.tutorial.expand = true;
    this.rebuildWarehouseShell();
    this.cam.radius = warehouseViewRadius(s);
    this.autoAssign(false);
    this.addLog(`Warehouse expanded: ${def.name} built for $${def.cost.toLocaleString()}.`, 'build');
    this.toast(`${def.name} added to the warehouse.`, 'success');
    this.emit('sound', 'upgrade');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  // Real estate: move into the next bigger warehouse. Placed objects come along.
  buyEstate(id) {
    const s = this.state;
    const cur = estateIndex(s);
    const idx = ESTATES.findIndex((e) => e.id === id);
    if (idx < 0) return false;
    const def = ESTATES[idx];
    if (idx <= cur) { this.toast(`You already own the ${ESTATES[cur].name}.`, 'info'); return false; }
    if (idx !== cur + 1) { this.toast(`Buy the ${ESTATES[cur + 1].name} first. Real estate moves up one step at a time.`, 'warn'); return false; }
    if ((def.reqTier || 0) > s.tier) { this.toast(`${def.name} requires the ${PRESTIGE_TIERS[def.reqTier].name} prestige tier.`, 'warn'); return false; }
    if (!this.payMoney(def.cost)) { this.toast(`Not enough money. ${def.name} costs $${def.cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    s.estate = idx;
    s.tutorial.expand = true;
    this.rebuildWarehouseShell();
    const c = this.centerOfWarehouse();
    this.cam.target.set(c.x, 0.9, c.z + 0.4);
    this.cam.radius = warehouseViewRadius(s);
    this.autoAssign(false);
    this.updateSelectionRing();
    this.addLog(`Real estate: moved into the ${def.name} for $${def.cost.toLocaleString()}. New floor: ${def.halfW * 2} × ${def.depth + 15} m.`, 'build');
    this.toast(`${def.name} is yours. Bigger floor space unlocked. Your objects came with you.`, 'success');
    this.emit('sound', 'upgrade');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  // Real estate: add the next story above the current top floor (up to 6 stories).
  buyFloor() {
    const s = this.state;
    const stories = warehouseFloors(s);
    if (stories >= MAX_FLOORS) { this.toast(`The warehouse already has all ${MAX_FLOORS} stories.`, 'info'); return false; }
    const plan = FLOOR_PLANS.find((p) => p.floor === stories + 1);
    if (!plan) return false;
    if ((plan.reqTier || 0) > s.tier) { this.toast(`Floor ${plan.floor} requires the ${PRESTIGE_TIERS[plan.reqTier].name} prestige tier.`, 'warn'); return false; }
    if (!this.payMoney(plan.cost)) { this.toast(`Not enough money. Floor ${plan.floor} costs $${plan.cost.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return false; }
    s.floors = plan.floor;
    s.tutorial.expand = true;
    this.rebuildWarehouseShell();
    this.autoAssign(false);
    this.updateSelectionRing();
    const hasAccess = s.items.some((it) => { const d = CATALOG_BY_ID[it.type]; return d && d.levelAccess; });
    this.addLog(`Real estate: floor ${plan.floor} built for $${plan.cost.toLocaleString()}. The warehouse now has ${s.floors} stories.`, 'build');
    this.toast(`Floor ${plan.floor} is built. Press L while placing an object to pick a floor.${hasAccess ? '' : ' Place a Staircase or Elevator so crew can use upper floors.'}`, 'success');
    this.emit('sound', 'upgrade');
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    return true;
  },

  doPrestige() {
    const s = this.state;
    const fin = this.finance || computeFinance(s, this.simTime);
    const nextIdx = s.tier + 1;
    const next = PRESTIGE_TIERS[nextIdx];
    if (!nextIdx || !next) { this.toast('You already hold the highest prestige tier: Underworld Legend.', 'info'); return false; }
    const gain = fin.gain;
    const pool = (s.prestigePoints || 0) + gain;
    if (pool < next.pp) { this.toast(`You need ${next.pp} prestige points for ${next.name}. This run would give ${gain} (total ${pool}).`, 'warn'); return false; }
    if (this.player.inVehicle) this.exitVehicle();
    if (this.placing) this.cancelPlacement(true);
    if (this.mode !== 'build') this.setMode('build');
    for (const o of (this.runtime.gate || [])) this.scene.remove(o.char.group);
    this.runtime.gate = [];
    const oldOfficials = s.officials, oldRep = { ...s.rep }, lifetime = s.stats.lifetimeEarned || 0, settings = { ...s.settings };
    const fresh = createInitialState(QUALITY_PRESETS[this.qualityKey] ? this.qualityKey : 'high');
    fresh.tier = nextIdx;
    fresh.contracts = makeContracts(fresh);
    fresh.prestigePoints = pool - next.pp;
    fresh.officials = oldOfficials;
    fresh.rep = oldRep;
    fresh.settings = settings;
    fresh.cash = next.startCash;
    fresh.stats = { ...fresh.stats, lifetimeEarned: lifetime };
    fresh.tutorial = { ...fresh.tutorial, dismissed: true };
    fresh.welcomeSeen = true;
    fresh.savedAt = Date.now();
    this.state = fresh;
    this.simTime = 0; this.day = 1; this.clockMin = 16 * 60;
    this.weather = 'clear'; this.weatherUntil = 180;
    this.nextPoliceAt = 85; this.nextEventAt = 40;
    this.offlineSummary = null; this.lastEnforcementResult = null;
    this.runtime.lastEventType = null; this.runtime.forceRaid = false;
    this.selectedId = null; this.cancelPlacement(true);
    this.finance = computeFinance(fresh, 0);
    this.syncAllWorld();
    this.addLog(`PRESTIGE ${nextIdx + 1}: ${next.name}. Starting cash $${next.startCash.toLocaleString()} · income ×${next.mult} · crew efficiency ×${next.eff}. New rooms, ranks and jobs are open.`, 'gold');
    this.toast(`Prestige! You are now a ${next.name}.`, 'good');
    this.emit('sound', 'prestige');
    this.emit('state:major');
    this.saveGame(true, true);
    return true;
  },

  // =========================================================================
  // Save / load / import / export
  // =========================================================================
  saveGame(silent = false, sync = false) {
    try {
      const s = this.state;
      s.savedAt = Date.now(); s.elapsed = this.simTime; s.clock = this.clockMin; s.day = this.day;
      s.nextPoliceAt = this.nextPoliceAt || s.nextPoliceAt;
      localStorage.setItem(SAVE_KEY, JSON.stringify(s));
      if (!silent && !sync) { this.toast('Game saved.', 'success'); this.emit('sound', 'click'); }
      this.savedOnce = true;
      this.emit('saved', { at: s.savedAt, silent: !!(silent || sync) });
      return true;
    } catch (err) {
      console.warn('Save failed', err);
      if (!silent && !sync) this.toast('Could not save: local storage is full or blocked.', 'error');
      return false;
    }
  },

  loadGameFromRaw(raw) {
    const fresh = normalizeState(raw, QUALITY_PRESETS[this.qualityKey] ? this.qualityKey : 'high');
    if (this.placing) this.cancelPlacement(true);
    if (this.player.inVehicle) this.exitVehicle();
    if (this.mode !== 'build') this.setMode('build');
    this.state = fresh;
    this.simTime = fresh.elapsed || 0; this.day = fresh.day || 1; this.clockMin = fresh.clock ?? 16 * 60;
    this.weather = 'clear'; this.weatherUntil = this.simTime + 180;
    for (const o of (this.runtime.gate || [])) this.scene.remove(o.char.group);
    for (const o of (this.runtime.rivalThugs || [])) this.scene.remove(o.char.group);
    if (this.clearHeistCars) this.clearHeistCars();
    if (this.clearRivalStreetCrew) this.clearRivalStreetCrew();
    if (this.clearCustomers) this.clearCustomers();
    this.runtime.gate = []; this.runtime.rivalThugs = []; this.runtime.defendThreat = null; this.runtime.forceRaid = false; this.runtime.lastEventType = null; this.runtime.cheerUntil = 0; this.runtime.custTimer = 6; this.runtime.lastTip = null;
    this.runtime.lastRecruitAt = -999; this.runtime.lastAngryAt = -999; this.runtime.turfAcc = 0;
    this.selectedId = null;
    this.offlineSummary = null;
    this.finance = computeFinance(this.state, this.simTime);
    this.applyOfflineProgress();
    this.syncAllWorld();
    this.finance = computeFinance(this.state, this.simTime);
    const savedPoliceAt = raw && Number.isFinite(raw.nextPoliceAt) ? raw.nextPoliceAt : null;
    this.nextPoliceAt = Math.max(savedPoliceAt !== null ? savedPoliceAt : (this.nextPoliceAt || 0), this.simTime + 20);
    this.updateSelectionRing();
    this.emit('state:major');
    if (this.offlineSummary) this.emit('offline', this.offlineSummary);
    if (this.state.activeHeists.some((h) => !h.resolved)) this.emit('heist:resume');
    if (this.state.pendingEnforcement) this.emit('enforcement:open', this.state.pendingEnforcement);
    return true;
  },

  newGame() {
    try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ }
    const fresh = createInitialState(QUALITY_PRESETS[this.qualityKey] ? this.qualityKey : 'high');
    fresh.savedAt = Date.now();
    this.loadGameFromRaw(fresh);
    this.simTime = 0; this.clockMin = 16 * 60; this.day = 1; this.offlineSummary = null;
    this.nextPoliceAt = 70; this.nextEventAt = 24;
    this.weather = 'clear'; this.weatherUntil = 180;
    this.saveGame(true, true);
    this.addLog('New empire started.','gold');
    this.toast('New game started. Good luck, boss.','success');
    this.emit('state:major');
    return true;
  },

  // Backup slots (3 local saves, separate from the autosave) + clean demo reset
  slotKey(n = 1) { return `${SAVE_KEY}-slot-${clamp(Math.round(Number(n)) || 1, 1, SAVE_SLOT_COUNT)}`; },

  slotInfo(n = 1) {
    try {
      const raw = localStorage.getItem(this.slotKey(n));
      if (!raw) return null;
      const o = JSON.parse(raw);
      return { slot: clamp(Math.round(Number(n)) || 1, 1, SAVE_SLOT_COUNT), savedAt: o.savedAt || 0, cash: o.cash || 0, tier: o.tier || 0, day: o.day || 1, employees: (o.employees || []).length, items: (o.items || []).length };
    } catch (err) { return null; }
  },

  saveSlot(n = 1) {
    const slot = clamp(Math.round(Number(n)) || 1, 1, SAVE_SLOT_COUNT);
    try {
      const s = this.state;
      s.savedAt = Date.now(); s.elapsed = this.simTime; s.clock = this.clockMin; s.day = this.day;
      s.nextPoliceAt = this.nextPoliceAt || s.nextPoliceAt;
      localStorage.setItem(this.slotKey(slot), JSON.stringify(s));
      this.toast(`Backup slot ${slot} saved.`, 'success'); this.emit('sound', 'click'); this.emit('settings');
      return true;
    } catch (err) { this.toast('Could not save the backup slot: storage is full or blocked.', 'error'); return false; }
  },

  loadSlot(n = 1) {
    const slot = clamp(Math.round(Number(n)) || 1, 1, SAVE_SLOT_COUNT);
    try {
      const raw = localStorage.getItem(this.slotKey(slot));
      if (!raw) { this.toast(`Backup slot ${slot} is empty.`, 'info'); return false; }
      const data = JSON.parse(raw); data.savedAt = Date.now();
      this.loadGameFromRaw(data); this.saveGame(true, true);
      this.toast(`Backup slot ${slot} loaded.`, 'success'); this.emit('settings'); this.emit('state:major');
      return true;
    } catch (err) { this.toast('Backup slot could not be loaded.', 'error'); return false; }
  },

  resetDemo() {
    const quality = QUALITY_PRESETS[this.qualityKey] ? this.qualityKey : 'high';
    const s = createInitialState(quality);
    const it = (type, x, z, rot = 0, level = 0) => ({ uid: uid('it'), type, x, y: 0, z, rot, level, levelUp: 1, active: true, style: 0 });
    s.items[0] = { ...s.items[0], x: -15.4, y: 0, z: -11.3, rot: 0, level: 0, levelUp: 1, active: true };
    s.items.push(
      it('pistol_table', -3, 6, 1),
      it('heist_room', -8, -4),
      it('loft_deck', 9, -9),
      it('staircase', 5, -9),
      it('pistol_table', 9, -9, 0, 1),
      it('ammo_storage', 12, 4),
    );
    const tables = s.items.filter((i) => i.type === 'pistol_table');
    const nico = s.employees[0];
    nico.assignedTo = tables[0].uid;
    const theo = makeEmployee({ name: 'Theo Moss', spec: 'Weapons', efficiency: 58, combat: 46, loyalty: 66, morale: 72, salary: 96 });
    theo.look = { ...theo.look, clothing: '#2a303c', shirt: '#d8cbb0', accent: '#c9a24a', hairStyle: 2, beard: false, glasses: false, hat: 'none' };
    theo.assignedTo = tables[1].uid;
    s.employees.push(theo);
    s.cash = 37300; s.bank = 0; s.heat = 4; s.wanted = 0; s.influence = 10; s.tier = 0; s.prestigePoints = 0; s.day = 1; s.elapsed = 0;
    s.gear = { ...s.gear, masks: 1, lockpicks: 1 };
    s.welcomeSeen = true;
    s.tutorial = { station: true, staffed: true, stock: true, hire: true, heist: true, bribe: true, expand: true, dismissed: true };
    s.training = 0; s.fleetLevel = 0; s.safehouseLevel = 0; s.storeLevel = 0;
    s.dayStats = freshDayStats(); s.goals = { claimed: [] }; s.lastReport = null; s.contracts = makeContracts(s);
    for (const r of s.rivals) r.grudge = 0;
    for (const d of s.districts) { d.sabotageUntil = 0; d.lastSabotageAt = -999; }
    s.nextEventAt = 110; s.nextPoliceAt = 90;
    s.pendingEvent = {
      id: uid('ev'), type: 'rival_attack', title: 'Iron Serpents move on Industrial District', icon: '⚔', tone: 'danger',
      text: '“Rust” Koval’s crew is pushing into Industrial District and tearing down your tags. Your control is 14% against their 62%.',
      expireOption: 'ignore', expiresAt: 75, data: { districtId: 'industrial', rivalId: 'serpents', payCost: 5000 },
      options: [
        { id: 'defend', label: 'Send the crew to hold the block', desc: 'Your available crew fights back. Combat, fear and turf decide the result. Win: +6 control, rival -5, +2 influence, heat +4. Lose: -8 control, rival +5, one crew member hurt.', tone: 'danger' },
        { id: 'pay_them_off', label: 'Buy a truce', cost: 5000, desc: 'Pay $5,000 · control -3 · rival +2. Nobody gets hurt.', tone: 'gold' },
        { id: 'ignore', label: 'Let them have the corner', desc: 'Do nothing · control -6 · rival +6 · respected -2.', tone: 'neutral' },
      ],
    };
    s.activeHeists = []; s.lastHeistResult = null; s.pendingEnforcement = null; s.inspection = null; s.pendingCourt = null;
    s.jailUntil = 0; s.jailReason = ''; s.shutdownUntil = 0; s.protectionUntil = 0; s.warningUntil = 0; s.investigationDelayUntil = 0; s.courtFavor = 0;
    s.vehicles[0].x = 7.5; s.vehicles[0].z = 23;
    s.log = [
      { text: 'You take the keys to a warehouse in the Industrial District.', kind: 'info', t: 0 },
      { text: 'Nico Vale and Theo Moss run the tables. A rival crew is at the gate.', kind: 'warn', t: 0 },
    ];
    s.savedAt = Date.now();
    this.loadGameFromRaw(s);
    this.simTime = 0; this.clockMin = 16 * 60; this.day = 1; this.offlineSummary = null;
    this.nextPoliceAt = 90; this.nextEventAt = 110;
    // Show the real hold odds on the demo rival event.
    const ev0 = this.state.pendingEvent;
    if (ev0 && ev0.type === 'rival_attack') {
      const odds = this.rivalDefenseOdds(ev0.data && ev0.data.districtId, false);
      const defendOpt = ev0.options.find((o) => o.id === 'defend');
      if (defendOpt) defendOpt.desc = rivalDefendDesc(odds);
    }
    this.saveGame(true, true);
    this.addLog('Demo state restored. Clean warehouse, two crew and a rival crew at the gate.', 'info');
    this.toast('Demo state restored.', 'info');
    this.emit('state:major');
    return true;
  },

  exportSave() {
    this.saveGame(true, true);
    try { return localStorage.getItem(SAVE_KEY) || JSON.stringify(this.state); } catch (err) { return JSON.stringify(this.state); }
  },

  importSave(text) {
    try {
      const raw = JSON.parse(text);
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || !Array.isArray(raw.employees)) throw new Error('bad save');
      raw.savedAt = Date.now();
      this.loadGameFromRaw(raw);
      this.saveGame(true, true);
      this.addLog('Save file imported.','info');
      this.toast('Save imported successfully.','success');
      return true;
    } catch (err) {
      this.toast('Import failed: that file is not a valid save.','error');
      this.emit('sound', 'error');
      return false;
    }
  },

  // =========================================================================
  // Layouts (save / load full warehouse layouts)
  // =========================================================================
  getLayouts() {
    try {
      const raw = localStorage.getItem(LAYOUTS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (err) { return []; }
  },

  writeLayouts(arr) {
    try { localStorage.setItem(LAYOUTS_KEY, JSON.stringify(arr.slice(0, 14))); return true; } catch (err) { return false; }
  },

  saveLayout(name) {
    const s = this.state;
    const arr = this.getLayouts();
    const layout = {
      id: uid('layout'), name: ((name || '').trim() || `Layout ${arr.length + 1}`).slice(0, 32), savedAt: Date.now(), tier: s.tier,
      expansions: [...s.expansions], estate: estateIndex(s), floors: warehouseFloors(s), items: JSON.parse(JSON.stringify(s.items)),
    };
    arr.unshift(layout);
    if (!this.writeLayouts(arr)) { this.toast('Could not save layout: storage is full.','error'); return null; }
    this.addLog(`Layout saved: "${layout.name}" (${layout.items.length} objects).`,'build');
    this.toast(`Layout "${layout.name}" saved.`,'success');
    this.emit('sound', 'click');
    this.emit('state:major');
    return layout;
  },

  deleteLayout(id) {
    const arr = this.getLayouts().filter((l) => l.id !== id);
    this.writeLayouts(arr);
    this.emit('state:major');
    return true;
  },

  layoutPreview(layout) {
    const s = this.state;
    let buy = 0; const locked = [];
    const refund = s.items.reduce((a, it) => { const d = CATALOG_BY_ID[it.type]; return a + (d ? itemSellValue(d, it.levelUp || 1) : 0); }, 0);
    for (const it of layout.items || []) {
      const d = CATALOG_BY_ID[it.type];
      if (!d) continue;
      if (!itemUnlocked(d, s)) { if (!locked.includes(d.name)) locked.push(d.name); }
      buy += d.price;
    }
    const missingExp = (layout.expansions || []).filter((id) => !s.expansions.includes(id));
    const missingEstate = (layout.estate || 0) > estateIndex(s);
    const missingFloors = (layout.floors || 1) > warehouseFloors(s);
    const net = buy - refund;
    return { count: (layout.items || []).length, buy, refund, net, locked, missingExp, missingEstate, missingFloors, ok: locked.length === 0 && missingExp.length === 0 && !missingEstate && !missingFloors && this.canPay(Math.max(0, net)) };
  },

  applyLayout(id) {
    const s = this.state;
    const layout = this.getLayouts().find((l) => l.id === id);
    if (!layout) return false;
    const pv = this.layoutPreview(layout);
    if (pv.missingExp.length) {
      const names = pv.missingExp.map((x) => { const e = EXPANSIONS.find((ex) => ex.id === x); return e ? e.name : x; });
      this.toast(`Buy the missing expansions first: ${names.join(', ')}.`, 'warn'); return false;
    }
    if (pv.missingEstate) { this.toast('This layout needs a bigger warehouse. Buy the warehouse upgrade in Real Estate first.', 'warn'); return false; }
    if (pv.missingFloors) { this.toast(`This layout needs ${layout.floors} stories. Build the missing floors in Real Estate first.`, 'warn'); return false; }
    if (pv.locked.length) { this.toast(`Locked at your prestige tier: ${pv.locked.slice(0, 2).join(', ')}.`, 'warn'); return false; }
    if (!this.canPay(Math.max(0, pv.net))) { this.toast(`Loading "${layout.name}" needs $${Math.max(0, pv.net).toLocaleString()} after selling the current layout.`, 'error'); this.emit('sound', 'error'); return false; }
    if (s.pendingEnforcement) { this.toast('Deal with the police before rebuilding the warehouse.', 'warn'); return false; }
    if (this.player.inVehicle) this.exitVehicle();
    if (this.placing) this.cancelPlacement(true);
    this.selectedId = null; this.deselect();
    const items = (layout.items || []).map((it) => ({ ...it, uid: uid('it'), active: it.active !== false, levelUp: it.levelUp || 1 }));
    s.items = items;
    for (const e of s.employees) e.assignedTo = null;
    const net = pv.buy - pv.refund;
    // Current objects are sold for the refund and the saved layout is bought at full price:
    // the total wealth change is -(buy - refund) = -net.
    if (net > 0) this.payMoney(net); else if (net < 0) s.cash += -net;
    this.rebuildAllItems();
    this.autoAssign(false);
    this.refreshEmployeeVisibility();
    this.finance = computeFinance(s, this.simTime);
    this.addLog(`Layout "${layout.name}" loaded: ${items.length} objects. Net cost $${Math.max(0, net).toLocaleString()}${net < 0 ? ` (refund $${(-net).toLocaleString()})` : ''}.`, 'build');
    this.toast(`Layout "${layout.name}" is now in the warehouse.`, 'success');
    this.emit('sound', 'place');
    this.emit('state:major');
    return true;
  },

  // =========================================================================
  // Misc
  // =========================================================================
  resetCamera() {
    if (this.mode === 'build') {
      const c = this.centerOfWarehouse();
      this.cam.target.set(c.x, 0.9, c.z + 0.4);
      this.cam.yaw = -0.62; this.cam.pitch = 0.96;
      this.cam.radius = warehouseViewRadius(this.state);
    } else {
      this.exp.yaw = Math.PI + 0.2; this.exp.pitch = 0.36;
      this.exp.radius = this.player.inVehicle ? 9.6 : 7.2;
      this.lastDragTime = -100;
    }
    this.updateCamera(0, true);
  },

  changeQuality(q) {
    if (!QUALITY_PRESETS[q]) return false;
    const s = this.state;
    s.settings.quality = q; this.qualityKey = q; this.quality = QUALITY_PRESETS[q];
    try {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio));
      this.renderer.shadowMap.enabled = !!this.quality.shadows;
      if (this.world && this.world.atmo && this.world.atmo.sun) this.world.atmo.sun.castShadow = !!this.quality.shadows;
    } catch (err) { /* ignore */ }
    this.autoTuned = false;
    this.saveGame(true, true);
    this.toast(`Graphics preset: ${q.toUpperCase()}. Some effects apply fully after reload.`, 'info');
    this.emit('state:major');
    return true;
  },
};
