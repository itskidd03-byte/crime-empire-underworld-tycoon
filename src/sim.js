import * as THREE from 'three';
import {
  CATALOG_BY_ID, STATION_STOCK, DAY_LENGTH, HEISTS, HEIST_DIFFICULTIES, GEAR, RANKS,
  VEHICLE_BY_ID, QUALITY_PRESETS, SAVE_KEY, DISTRICTS_BY_ID, RIVALS_BY_ID, FAVORS, GIFT_COST,
  VEHICLE_PAINTS, VEHICLE_UPGRADES, EXPANSIONS, PRESTIGE_TIERS, CUSTOMER_TYPES, TRAINING, pick, randInt, randRange, clamp, uid, fmtTime,
} from './data.js';
import { WEATHER_INFO } from './world.js';
import { makeVehicle, Character, randomLook, policeLook, guardLook, B, CY, SP, flatMat, plate } from './models.js';
import {
  computeFinance, warehouseBounds, isEmployeeAvailable, wantedLevel, wantedInfo, heatGainMult,
  heistChance, bestVehicleHeistBonus, heistRoomPlaced, footprint, placementConflicts, itemBaseY,
  employeeEffectiveEfficiency, bestCrewForRole, onAnyDeck, pointInDeck,
  shelfCap, heistEscapeChance, turfIncomePerMin, repairCost, findMission, hasPerk, hurtDuration, candidateSlots, districtRivalStrength,
} from './logic.js';
import { makeCandidate, makeContracts, freshDayStats } from './state.js';
export const HEIST_DISTRICTS = { jewelry: 'commercial', armored: 'industrial', mansion: 'wealthy', bank: 'downtown', gallery: 'entertainment', warehouse: 'industrial', casino: 'entertainment' };

// ---------------------------------------------------------------------------
// Small visual helpers: billboard bars and car lights
// ---------------------------------------------------------------------------
function makeBillboardBar(width = 1.4, height = 0.16, color = 0x4ee6c0) {
  const group = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.08, height + 0.08), new THREE.MeshBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.85, depthTest: false }));
  bg.renderOrder = 30;
  const geo = new THREE.PlaneGeometry(width, height); geo.translate(width / 2, 0, 0);
  const fillMat = new THREE.MeshBasicMaterial({ color, depthTest: false, toneMapped: false });
  const fill = new THREE.Mesh(geo, fillMat);
  fill.position.set(-width / 2, 0, 0.01); fill.renderOrder = 31;
  group.add(bg); group.add(fill);
  group.userData = { width, fill, fillMat };
  return group;
}
function setBillboardBar(bar, pct) {
  if (!bar) return;
  const p = clamp(pct, 0, 1);
  bar.userData.fill.scale.x = Math.max(0.001, p);
  bar.userData.fillMat.color.setHex(p > 0.5 ? 0x4ee6c0 : p > 0.25 ? 0xe8b552 : 0xe04863);
}
function disposeBillboardBar(bar) {
  if (!bar) return;
  bar.traverse((o) => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } });
}

// Headlights and flashing roof beacons for heist and police cars.
function addHeistCarFx(car) {
  const spec = car.userData.spec || {};
  const L = spec.L || 4.4, W = spec.W || 1.9;
  const roofY = (spec.topY || 0.95) + (spec.cabH || 0.45) + 0.2;
  const warm = new THREE.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  for (const sx of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), warm);
    head.position.set(sx * (W / 2 - 0.35), 0.74, L / 2 + 0.08);
    car.add(head);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.72, 4.2, 12, 1, true), beamMat);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(sx * (W / 2 - 0.35), 0.5, L / 2 + 2.2);
    car.add(beam);
  }
  const red = new THREE.MeshBasicMaterial({ color: 0xff3048, toneMapped: false });
  const blue = new THREE.MeshBasicMaterial({ color: 0x3f7dff, toneMapped: false });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.22), red); b1.position.set(-0.26, roofY, 0.1); car.add(b1);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.22), blue); b2.position.set(0.26, roofY, 0.1); car.add(b2);
  car.userData.beacons = [b1, b2];
}

// ---------------------------------------------------------------------------
// helpers for path following
// ---------------------------------------------------------------------------
export function pathData(path) {
  const pts = path.points;
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x, dz = pts[i + 1].z - pts[i].z;
    const len = Math.hypot(dx, dz);
    segs.push({ x0: pts[i].x, z0: pts[i].z, dx, dz, len, start: total });
    total += len;
  }
  return { pts, segs, total };
}

export function samplePath(pd, s) {
  s = clamp(s, 0, pd.total);
  for (const sg of pd.segs) {
    if (s <= sg.start + sg.len || sg === pd.segs[pd.segs.length - 1]) {
      const t = sg.len > 0 ? clamp((s - sg.start) / sg.len, 0, 1) : 0;
      return { x: sg.x0 + sg.dx * t, z: sg.z0 + sg.dz * t, heading: Math.atan2(sg.dx, sg.dz) };
    }
  }
  const p = pd.pts[0];
  return { x: p.x, z: p.z, heading: 0 };
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const WALK_LOOKS_CACHE = [];
function cityPedLook() {
  const look = randomLook();
  look.hat = Math.random() < 0.18 ? 'beanie' : 'none';
  return look;
}

export const simMethods = {
  // =========================================================================
  // Offline progression
  // =========================================================================
  applyOfflineProgress() {
    const s = this.state;
    const savedAt = s.savedAt || Date.now();
    const away = clamp((Date.now() - savedAt) / 1000, 0, 8 * 3600);
    if (away < 2) return;
    const fin = computeFinance(s, this.simTime);
    const rate = 0.72;
    const gross = fin.grossPerMin * (away / 60) * rate;
    const wages = fin.wagesPerMin * (away / 60);
    const overhead = fin.overheadPerMin * (away / 60);
    const net = gross - wages - overhead;
    s.cash += net;
    if (s.cash < 0) { const pull = Math.min(s.bank, -s.cash + 50); s.bank -= pull; s.cash += pull; }
    s.stats.lifetimeEarned += gross; s.stats.runEarned += gross;
    // Turf income while away, capped at 2 hours.
    const turfPay = Math.round((fin.turfIncome || 0) * (Math.min(away, 7200) / 60));
    if (turfPay > 0) {
      s.cash += turfPay;
      s.stats.lifetimeEarned += turfPay; s.stats.runEarned += turfPay;
      s.stats.turfEarned = (s.stats.turfEarned || 0) + turfPay;
    }
    // clock + days
    const totalMin = this.clockMin + away * (1440 / DAY_LENGTH);
    const days = Math.floor(totalMin / 1440);
    this.clockMin = totalMin % 1440;
    for (let i = 0; i < Math.min(days, 120); i++) {
      s.bank += s.bank * 0.015;
      s.influence += (fin.bonuses.influencePerDay || 0);
    }
    if (days > 0) {
      this.day += days; s.day = this.day; s.stats.days = this.day;
      for (let i = 0; i < Math.min(days, 4); i++) {
        const c = makeCandidate(fin.bonuses.hireQuality || 0, s.tier);
        if (s.candidates.length < candidateSlots(s)) s.candidates.push(c);
        else {
          const idx = s.candidates.findIndex((x) => x.efficiency < c.efficiency - 6);
          if (idx >= 0) s.candidates[idx] = c;
        }
      }
      // The board and the day's books restart after the days that passed offline.
      this.rollContracts();
      s.dayStats = freshDayStats();
    }
    this.simTime += away; s.elapsed = this.simTime;
    // heat: business activity partly offset by natural decay
    const heatGain = fin.heatPerMin / 60 * away * 0.45;
    s.heat = clamp(s.heat + heatGain - 0.006 * away, 0, 150);
    s.wanted = wantedLevel(s.heat);
    // rivals expand slowly
    const ticks = Math.min(20, Math.floor(away / 30));
    for (let i = 0; i < ticks; i++) this.offlineRivalTick();
    // finish heists that ended while away
    const resolved = [];
    const now = Date.now();
    for (const h of [...s.activeHeists]) {
      if (!h.resolved && h.endsAt <= now) {
        const res = this.resolveHeist(h, true);
        if (res) resolved.push(res);
      }
    }
    if (s.drive && s.drive.endsAt <= now) this.completeDrive(true);
    this.offlineSummary = { away, gross, wages, overhead, net, days, heists: resolved, cash: s.cash, gain: fin.gain, turfPay };
    if (away >= 20) {
      const sign = net >= 0 ? '+' : '-';
      this.addLog(`While you were away (${fmtTime(away)}): net ${sign}$${Math.abs(Math.round(net)).toLocaleString()}${turfPay ? ` · turf +$${turfPay.toLocaleString()}` : ''}${resolved.length ? ` · ${resolved.length} heist result${resolved.length > 1 ? 's' : ''}` : ''}.`, net >= 0 ? 'money' : 'warn');
    }
  },

  offlineRivalTick() {
    for (const d of this.state.districts) {
      if (d.id === 'underground' || d.rival >= 88) continue;
      d.rival = clamp(d.rival + 1.3, 0, 100);
      d.player = clamp(d.player - 0.3, 0, 100);
    }
  },

  // =========================================================================
  // City street actors
  // =========================================================================
  setupCityActors() {
    const q = this.quality;
    const rt = this.runtime;
    // ---- rain ----
    const count = Math.max(200, q.rain);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { pos[i * 3] = randRange(-35, 35); pos[i * 3 + 1] = randRange(0, 26); pos[i * 3 + 2] = randRange(-35, 35); }
    const rgeo = new THREE.BufferGeometry();
    rgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rmat = new THREE.PointsMaterial({ color: 0xb7d4f0, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false });
    const rain = new THREE.Points(rgeo, rmat);
    rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 15;
    this.scene.add(rain);
    rt.rain = rain;

    // ---- pedestrians ----
    const pedPaths = this.city.pedPaths.map((p) => ({ ...p, pd: pathData(p) }));
    rt.pedPaths = pedPaths;
    for (let i = 0; i < q.pedestrians; i++) {
      const path = pedPaths[i % pedPaths.length];
      const sAt = randRange(0, path.pd.total);
      const look = cityPedLook();
      look.clothing = pick(['#2a2f38', '#3f3a4a', '#4b3a2e', '#263c3b', '#5a3a3a', '#35393f', '#61523a']);
      look.pants = pick(['#191c22', '#242830', '#2c2a2a', '#1c2630']);
      const char = new Character({ look, detail: 'low' });
      const p = samplePath(path.pd, sAt);
      char.group.position.set(p.x, 0.16, p.z);
      this.scene.add(char.group);
      rt.peds.push({ char, path, s: sAt, dir: Math.random() < 0.5 ? 1 : -1, speed: randRange(1.0, 1.65), pause: randRange(0, 2), phase: Math.random() * 10 });
    }

    // ---- traffic ----
    const carTypes = ['sedan', 'pickup', 'suv', 'van', 'sedan', 'muscle', 'sports'];
    const carCols = ['#3b424c', '#6b1b22', '#2c3f5c', '#c7c2b5', '#3c4f3d', '#25282e', '#7a623c', '#4a3a55'];
    const paths = this.city.trafficPaths;
    for (let i = 0; i < q.traffic; i++) {
      const path = paths[i % paths.length];
      const def = { ...VEHICLE_BY_ID[carTypes[i % carTypes.length]], id: carTypes[i % carTypes.length] };
      if (path.axis === 'x') def.id = ['sedan', 'suv', 'pickup', 'van', 'sports', 'muscle'][i % 6];
      else def.id = ['sedan', 'pickup', 'suv', 'van', 'muscle', 'sports'][i % 6];
      const baseDef = VEHICLE_BY_ID[def.id];
      if (!baseDef) continue;
      const { group, spins, steers } = makeVehicle(baseDef, carCols[i % carCols.length]);
      group.traverse((o) => { if (o.isMesh) { o.castShadow = false; } });
      this.scene.add(group);
      rt.traffic.push({ view: { group, spins, steers, def: baseDef }, path, s: Math.random(), speed: (path.speed || 9) / Math.abs(path.to - path.from), axisSpeed: (path.speed || 9), baseSpeed: (path.speed || 9) });
    }

    // ---- police patrols ----
    const copLooks = [policeLook(), policeLook(), policeLook()];
    const copPaths = this.city.policePaths.filter((p) => p.points).map((p) => ({ ...p, pd: pathData(p) }));
    rt.copPaths = copPaths;
    for (let i = 0; i < 3; i++) {
      const path = copPaths[i % copPaths.length];
      const sAt = randRange(path.pd.total * 0.15, path.pd.total * 0.85);
      const char = new Character({ look: copLooks[i], detail: 'low', badge: true, rankIndex: 1 });
      const p = samplePath(path.pd, sAt);
      char.group.position.set(p.x, 0.16, p.z);
      this.scene.add(char.group);
      rt.police.push({ char, path, s: sAt, dir: Math.random() < 0.5 ? 1 : -1, speed: randRange(1.25, 1.7), state: 'patrol', cooldown: 0, pos: new THREE.Vector3(p.x, 0.16, p.z), wait: 0 });
    }
    // police cars
    const copCarPaths = this.city.policePaths.filter((p) => p.axis);
    for (let i = 0; i < copCarPaths.length; i++) {
      const def = VEHICLE_BY_ID.suv;
      const { group, spins, steers } = makeVehicle(def, '#e8e6e0', { police: true });
      group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      this.scene.add(group);
      rt.policeCars.push({ view: { group, spins, steers, def }, path: copCarPaths[i], s: Math.random(), lights: group.userData.lights || [], tip: this.city.landmarks.police || { x: -46, z: 166 } });
    }
  },

  updateWeatherFX(dt) {
    const rain = this.runtime.rain;
    if (!rain) return;
    const wet = this.weather === 'rain' || this.weather === 'storm';
    rain.visible = wet;
    if (!wet) return;
    const arr = rain.geometry.attributes.position.array;
    const cx = this.camera.position.x, cz = this.camera.position.z;
    const sp = this.weather === 'storm' ? 34 : 24;
    const wind = this.weather === 'storm' ? 7 : 2.5;
    rain.material.opacity = this.weather === 'storm' ? 0.62 : 0.45;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= sp * dt;
      arr[i] += wind * dt;
      if (arr[i + 1] < 0.1) {
        arr[i] = cx + randRange(-32, 32);
        arr[i + 1] = randRange(15, 28);
        arr[i + 2] = cz + randRange(-32, 32);
      }
      // keep drops near camera
      if (Math.abs(arr[i] - cx) > 45) arr[i] = cx + randRange(-32, 32);
      if (Math.abs(arr[i + 2] - cz) > 45) arr[i + 2] = cz + randRange(-32, 32);
    }
    rain.geometry.attributes.position.needsUpdate = true;
  },

  updateCityAmbient(dt) {
    const rt = this.runtime, time = this.time;
    // pedestrians
    for (const p of rt.peds) {
      if (p.pause > 0) {
        p.pause -= dt; p.char.setMode('idle'); p.char.update(dt, time + p.phase);
      } else {
        p.s += p.dir * p.speed * dt;
        if (p.s >= p.path.pd.total) { p.s = p.path.pd.total; p.dir = -1; }
        if (p.s <= 0) { p.s = 0; p.dir = 1; }
        const q = samplePath(p.path.pd, p.s);
        p.char.group.position.set(q.x, 0.16, q.z);
        p.char.group.rotation.y = q.heading + (p.dir < 0 ? Math.PI : 0);
        p.char.setMode('walk', p.speed); p.char.update(dt, time + p.phase);
        if (Math.random() < dt * 0.025) p.pause = randRange(1.5, 4);
      }
    }
    // traffic
    for (const c of rt.traffic) {
      const path = c.path;
      c.s += (c.axisSpeed / Math.abs(path.to - path.from)) * dt;
      if (c.s > 1) c.s -= 1;
      const coord = path.from + (path.to - path.from) * c.s;
      const g = c.view.group;
      if (path.axis === 'x') {
        g.position.set(coord, 0.02, path.lane);
        g.rotation.y = path.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        g.position.set(path.lane, 0.02, coord);
        g.rotation.y = path.dir > 0 ? 0 : Math.PI;
      }
      for (const s of c.view.spins) s.rotation.x += (c.axisSpeed / 0.36) * dt;
    }
    // police officers
    const wanted = wantedLevel(this.state.heat);
    const playerCity = this.mode === 'explore' && !this.player.inVehicle && this.player.pos.z > 30;
    for (const cop of rt.police) {
      if (cop.cooldown > 0) cop.cooldown -= dt;
      const ppos = this.player.pos;
      const distToPlayer = Math.hypot(cop.pos.x - ppos.x, cop.pos.z - ppos.z);
      if (cop.state === 'chase') {
        if (wanted < 2 || !playerCity || distToPlayer > 46 || this.state.pendingEnforcement) {
          cop.state = 'patrol'; cop.wait = 1.2;
        } else {
          const dx = ppos.x - cop.pos.x, dz = ppos.z - cop.pos.z, len = Math.hypot(dx, dz) || 1;
          const sp = 4.7;
          cop.pos.x += (dx / len) * sp * dt; cop.pos.z += (dz / len) * sp * dt;
          cop.char.group.position.copy(cop.pos);
          cop.char.group.rotation.y = Math.atan2(dx, dz);
          cop.char.setMode('run', sp); cop.char.update(dt, time);
          if (distToPlayer < 2.1 && cop.cooldown <= 0 && !this.state.pendingEnforcement) {
            cop.cooldown = 12; cop.state = 'patrol'; cop.wait = 2.5;
            this.openEnforcement('stop', { officerName: 'Patrol Officer' });
          }
          continue;
        }
      }
      // patrol / return to beat
      if (cop.state === 'return' || cop.state === 'patrol') {
        if (wanted >= 2 && playerCity && distToPlayer < 28 && !this.state.pendingEnforcement) {
          cop.state = 'chase'; continue;
        }
        cop.s += cop.dir * cop.speed * dt;
        if (cop.s >= cop.path.pd.total) { cop.s = cop.path.pd.total; cop.dir = -1; }
        if (cop.s <= 0) { cop.s = 0; cop.dir = 1; }
        const q = samplePath(cop.path.pd, cop.s);
        if (cop.state === 'return') {
          const dx = q.x - cop.pos.x, dz = q.z - cop.pos.z, len = Math.hypot(dx, dz);
          if (len < 0.35) { cop.state = 'patrol'; }
          else { cop.pos.x += (dx / len) * Math.min(len, 3.4 * dt); cop.pos.z += (dz / len) * Math.min(len, 3.4 * dt); }
        } else { cop.pos.x = q.x; cop.pos.z = q.z; }
        cop.char.group.position.copy(cop.pos);
        const h = (cop.state === 'return') ? Math.atan2(q.x - cop.pos.x, q.z - cop.pos.z) : q.heading + (cop.dir < 0 ? Math.PI : 0);
        cop.char.group.rotation.y = h;
        cop.char.setMode('walk', 1.5); cop.char.update(dt, time);
      }
    }
    // police cars + flashing lights
    for (const pc of rt.policeCars) {
      const path = pc.path;
      pc.s += ((path.speed || 11) / Math.abs(path.to - path.from)) * dt;
      if (pc.s > 1) pc.s -= 1;
      const coord = path.from + (path.to - path.from) * pc.s;
      const g = pc.view.group;
      if (path.axis === 'x') { g.position.set(coord, 0.02, path.lane); g.rotation.y = path.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { g.position.set(path.lane, 0.02, coord); g.rotation.y = path.dir > 0 ? 0 : Math.PI; }
      for (const s of pc.view.spins) s.rotation.x += ((path.speed || 11) / 0.4) * dt;
      const flash = Math.floor(time * 9) % 2 === 0;
      if (pc.lights[0]) pc.lights[0].visible = flash;
      if (pc.lights[1]) pc.lights[1].visible = !flash;
    }
  },

  // =========================================================================
  // Clock, weather, finance
  // =========================================================================
  updateClockTick(dt) {
    this.simTime += dt;
    this.state.elapsed = this.simTime;
    this.clockMin += dt * (1440 / DAY_LENGTH);
    if (this.clockMin >= 1440) {
      this.clockMin -= 1440;
      this.day += 1; this.state.day = this.day; this.state.stats.days = this.day;
      this.onNewDay();
    }
    // weather
    if (this.simTime >= (this.weatherUntil || 0)) {
      const opts = ['clear', 'clear', 'overcast', 'overcast', 'rain', 'rain', 'fog', 'storm'];
      let next = pick(opts);
      if (next === this.weather) next = pick(opts);
      this.weather = next;
      this.weatherUntil = this.simTime + randRange(95, 190);
      this.addLog(`Weather turns ${WEATHER_INFO[next].label.toLowerCase()} over Vesper City.`, 'info');
    }
  },

  onNewDay() {
    const s = this.state;
    const fin = this.finance || computeFinance(s, this.simTime);
    // Daily report: cash in, cash out, turf, customers and heists for the day that just ended.
    const ds = s.dayStats || freshDayStats();
    const report = {
      day: Math.max(1, this.day - 1), earned: Math.round(ds.earned || 0), spent: Math.round(ds.spent || 0), turf: Math.round(ds.turf || 0),
      customers: ds.customers || 0, heistsWon: ds.heistsWon || 0, heistsFailed: ds.heistsFailed || 0,
      cash: Math.round(s.cash), bank: Math.round(s.bank),
    };
    s.lastReport = report;
    s.dayStats = freshDayStats();
    this.rollContracts();
    // bank interest
    const interest = s.bank * 0.015;
    if (interest > 0) { s.bank += interest; this.addLog(`Bank interest paid: +$${Math.round(interest).toLocaleString()}.`, 'money'); }
    // passive influence from prestige rooms
    const allies = s.officials.filter((o) => o.recruited).length;
    const inf = (fin.bonuses.influencePerDay || 0) + allies;
    if (inf > 0) { s.influence += inf; this.addLog(`Political access produced +${inf} influence${allies ? ` (${allies} from loyal allies)` : ''}.`, 'influence'); }
    // refresh one recruit candidate (or fill a new safehouse opening)
    if (s.candidates.length < candidateSlots(s)) {
      s.candidates.push(makeCandidate(fin.bonuses.hireQuality || 0, s.tier));
    } else if (s.candidates.length) {
      const worst = s.candidates.reduce((a, b) => ((b.efficiency + b.combat + b.loyalty) < (a.efficiency + a.combat + a.loyalty) ? b : a));
      const c = makeCandidate(fin.bonuses.hireQuality || 0, s.tier);
      if ((c.efficiency + c.combat + c.loyalty) > (worst.efficiency + worst.combat + worst.loyalty)) {
        s.candidates[s.candidates.indexOf(worst)] = c;
      }
    }
    this.addLog(`Day ${this.day} begins in Vesper City.`, 'info');
    this.emit('state:major');
    this.emit('dayreport', report);
  },

  // New day on the contract board. A contract still out with a crew stays on the board.
  rollContracts() {
    const s = this.state;
    const active = new Set((s.activeHeists || []).filter((h) => !h.resolved).map((h) => h.missionId));
    const keep = (s.contracts || []).filter((c) => active.has(c.id));
    const fresh = makeContracts(s).slice(0, Math.max(0, 3 - keep.length));
    s.contracts = [...keep, ...fresh];
  },

  updateFinanceTick(dt) {
    const s = this.state;
    this.fAcc = (this.fAcc || 0) + dt;
    // heat decay + wanted sync every frame-ish
    s.heat = clamp(s.heat - 0.006 * dt, 0, 150);
    const newWanted = wantedLevel(s.heat);
    if (newWanted !== s.wanted) {
      const old = s.wanted; s.wanted = newWanted;
      if (newWanted > old) {
        this.addLog(`WANTED LEVEL ${newWanted}: ${wantedInfo(s.heat).label}.`, 'warn');
        this.toast(`Wanted level ${newWanted} — ${wantedInfo(s.heat).label}`, 'warn');
        this.emit('sound', 'alert');
      } else if (newWanted < old) {
        this.addLog(`Heat falls. Wanted level is now ${newWanted} (${wantedInfo(s.heat).label}).`, 'info');
      }
    }
    if (this.fAcc < 0.2) return;
    const dtF = this.fAcc; this.fAcc = 0;
    const fin = computeFinance(s, this.simTime);
    this.finance = fin;
    const gross = fin.grossPerMin / 60 * dtF;
    const expenses = (fin.wagesPerMin + fin.overheadPerMin) / 60 * dtF;
    s.cash += gross - expenses;
    s.stats.lifetimeEarned += gross; s.stats.runEarned += gross;
    if (s.dayStats) { if (gross > 0) s.dayStats.earned += gross; if (expenses > 0) s.dayStats.spent += expenses; }
    if (s.cash < 0 && s.bank > 0) {
      const pull = Math.min(s.bank, -s.cash + 100);
      s.bank -= pull; s.cash += pull;
    }
    // business heat from operations
    s.heat = clamp(s.heat + (fin.heatPerMin / 60 * dtF) * 0.85, 0, 150);
    // accumulate representative stock
    this.runtime.stockAcc = (this.runtime.stockAcc || 0) + dtF;
    if (this.runtime.stockAcc >= 7) {
      this.runtime.stockAcc = 0;
      for (const row of fin.breakdown) {
        if (!row.operating || row.income <= 0) continue;
        const key = STATION_STOCK[row.type];
        if (!key) continue;
        const add = 1 + (row.level - 1) * 0.25;
        s.stock[key] = Math.min(500, (s.stock[key] || 0) + add);
      }
    }
    // Turf income: controlled districts pay cash once a minute.
    this.runtime.turfAcc = (this.runtime.turfAcc || 0) + dtF;
    if (this.runtime.turfAcc >= 60) {
      this.runtime.turfAcc -= 60;
      const pay = turfIncomePerMin(s);
      if (pay > 0) {
        s.cash += pay; s.stats.lifetimeEarned = (s.stats.lifetimeEarned || 0) + pay; s.stats.runEarned = (s.stats.runEarned || 0) + pay;
        s.stats.turfEarned = (s.stats.turfEarned || 0) + pay;
        if (s.dayStats) { s.dayStats.earned += pay; s.dayStats.turf += pay; }
        this.addLog(`Turf income: +$${pay.toLocaleString()} from districts under your control.`, 'money');
        this.emit('sound', 'cash');
      }
    }
    // auto-assign keeps stations staffed as employees recover/return
    this.autoAssign(false);
    // release from custody
    if (s.jailUntil && this.simTime >= s.jailUntil) {
      s.jailUntil = 0; s.jailReason = '';
      this.addLog('You are released from custody. The crew kept things running.', 'good');
      this.toast('Released from custody. Back to business.', 'good');
      this.emit('state:major');
    }
    // expired drives / pending court
    if (s.drive && Date.now() >= s.drive.endsAt) this.completeDrive(false);
    if (s.pendingCourt && !s.pendingEnforcement && this.simTime >= s.pendingCourt.at) {
      const c = s.pendingCourt; s.pendingCourt = null;
      this.openEnforcement('court', c);
    }
  },

  // =========================================================================
  // Main simulation tick
  // =========================================================================
  tickSimulation(dt) {
    const s = this.state;
    this.updateClockTick(dt);
    this.updateFinanceTick(dt);
    this.updateActorAI(dt);
    this.updateCityAmbient(dt);
    this.updateGateOfficers(dt);
    this.updateRivalThugs(dt);
    this.updateHeistCars(dt);
    this.updateRivalStreetCrew(dt);
    this.updateCustomers(dt);
    const threat = this.defendThreat();
    if (threat !== (this.runtime.defendThreat || null)) {
      this.runtime.defendThreat = threat;
      if (threat === 'police') {
        this.addLog('Crew drops their tools and takes position at the gate — police on site.', 'danger');
        this.toast('Crew moves to defend the gate!', 'warn'); this.emit('sound', 'alert');
      } else if (threat === 'rivals') {
        this.addLog('Crew arms up and lines the gate — a rival crew is outside.', 'danger');
        this.toast('Crew moves to defend the gate!', 'warn'); this.emit('sound', 'alert');
      } else if (s.employees.length) {
        this.addLog('Threat is over. Crew returns to work.', 'info');
      }
    }
    this.checkPoliceSchedule(dt);
    this.checkOfficialUnlocks();
    // active heists resolve on wall-clock time
    if (s.activeHeists.length) {
      const now = Date.now();
      for (const h of [...s.activeHeists]) {
        if (!h.resolved && now >= h.endsAt) { this.resolveHeist(h, false); }
      }
    }
    // events
    if (s.pendingEvent) {
      if (this.simTime > s.pendingEvent.expiresAt) this.resolveEvent(null, true);
    } else if (this.simTime >= s.nextEventAt) {
      const ok = this.triggerEvent();
      s.nextEventAt = this.simTime + (ok ? randRange(38, 62) : 14);
    }
    // rivals expand
    this.updateRivals(dt);
    // crew loyalty / betrayal checks
    this.updateCrewMood(dt);
    // keep autoclock in sync for UI
    s.clock = this.clockMin; s.day = this.day;
  },

  updateRivals(dt) {
    const s = this.state;
    for (const r of s.rivals) {
      if (r.lastMoveAt === undefined) r.lastMoveAt = 0;
      if (this.simTime - r.lastMoveAt < 30) continue;
      r.lastMoveAt = this.simTime;
      const owned = s.districts.filter((d) => d.rivalId === r.id);
      if (!owned.length) continue;
      // pick the district where the rival is most contested or weakest
      const target = owned.slice().sort((a, b) => (b.player - a.player) + (a.rival - b.rival) * 0.3 + (Math.random() - 0.5) * 20)[0];
      const gain = randInt(1, 3);
      target.rival = clamp(target.rival + gain, 0, 100);
      target.player = clamp(target.player - gain * 0.25, 0, 100);
      const avg = owned.reduce((a, d) => a + d.rival, 0) / owned.length;
      r.power = clamp(Math.round(28 + avg * 0.75 + s.tier * 1.2 + r.aggression * 8), 20, 99);
      // Grudge makes a rival boss more likely to move on your turf.
      const grudge = r.grudge || 0;
      if (target.rival >= 82 - grudge * 0.2 && !s.pendingEvent && this.simTime - (this.runtime.lastRivalAttack || -999) > 75 && Math.random() < 0.3 + r.aggression * 0.3 + grudge * 0.003) {
        this.runtime.lastRivalAttack = this.simTime;
        this.triggerEvent('rival_attack', { districtId: target.id });
      }
    }
  },

  updateCrewMood(dt) {
    this.runtime.betrayAcc = (this.runtime.betrayAcc || 0) + dt;
    if (this.runtime.betrayAcc < 1) return;
    this.runtime.betrayAcc = 0;
    const s = this.state;
    for (const e of [...s.employees]) {
      if (!isEmployeeAvailable(e, this.simTime)) continue;
      const lowLoyalty = e.loyalty < 26, lowMorale = e.morale < 22;
      if (!lowLoyalty && !lowMorale) continue;
      const chance = (lowLoyalty ? 0.012 : 0.004) + (lowMorale ? 0.006 : 0);
      if (Math.random() < chance) {
        const steal = Math.round(Math.min(s.cash + s.bank * 0.2, randRange(1200, 6500)) * (s.cash > 0 ? 1 : 0));
        if (s.cash >= steal) s.cash -= steal; else if (s.cash > 0) s.cash = 0;
        s.heat = clamp(s.heat + 9, 0, 150);
        s.rep.respected = clamp(s.rep.respected - 2, 0, 100);
        this.addLog(`${e.name} betrayed you, stole $${steal.toLocaleString()} and tipped off the police.`, 'danger');
        this.toast(`${e.name} betrayed the crew!`, 'danger');
        this.emit('sound', 'alert');
        this.removeEmployeeInternal(e.id);
        break;
      }
    }
  },

  checkOfficialUnlocks() {
    const unlocked = [];
    for (const o of this.state.officials) {
      if (!o.known && o.tier > 0 && this.state.tier >= o.tier + 1) {
        o.known = true; o.relationship = Math.max(o.relationship, 10); unlocked.push(o);
      }
    }
    if (unlocked.length) {
      for (const o of unlocked) this.addLog(`${o.name} (${o.role}) is now open to a conversation.`, 'influence');
      this.emit('state:major');
    }
  },

  // =========================================================================
  // Employee NPC AI (walk, work, haul, talk, follow level access)
  // =========================================================================
  nearestLevelAccess(x, z) {
    let best = null, bd = 1e9;
    for (const it of this.state.items) {
      const d = CATALOG_BY_ID[it.type];
      if (!d || !d.levelAccess) continue;
      const dist = Math.hypot(it.x - x, it.z - z);
      if (dist < bd) { bd = dist; best = it; }
    }
    return best;
  },

  accessAnchor(item) {
    const def = CATALOG_BY_ID[item.type];
    const rot = item.rot || 0;
    const off = (def.d || 1.6) / 2 + 0.7;
    const b = warehouseBounds(this.state);
    return { x: clamp(item.x + Math.sin(rot) * off, b.xMin + 0.6, b.xMax - 0.6), z: clamp(item.z + Math.cos(rot) * off, b.zMin + 0.6, b.zMax - 0.8) };
  },

  workAnchor(itemUid, def, employeeId) {
    const item = this.state.items.find((it) => it.uid === itemUid);
    if (!item) return null;
    const rot = item.rot || 0;
    const assigned = this.state.employees.filter((e) => e.assignedTo === itemUid);
    const idx = Math.max(0, assigned.findIndex((e) => e.id === employeeId));
    const total = Math.max(1, def.staff || 1);
    const lx = total > 1 ? (idx - (total - 1) / 2) * Math.min(1.35, def.w * 0.28) : 0;
    const lz = def.d / 2 + (def.kind === 'room' ? 0.95 : 0.78);
    const b = warehouseBounds(this.state);
    const x = item.x + lx * Math.cos(rot) + lz * Math.sin(rot);
    const z = item.z - lx * Math.sin(rot) + lz * Math.cos(rot);
    return { x: clamp(x, b.xMin + 0.5, b.xMax - 0.5), z: clamp(z, b.zMin + 0.5, b.zMax - 0.7), level: item.level || 0, item };
  },

  storageAnchor(itemUid) {
    const item = this.state.items.find((it) => it.uid === itemUid);
    if (!item) return null;
    const def = CATALOG_BY_ID[item.type];
    return this.workAnchor(itemUid, { ...def, staff: 1, d: def.d + 0.25 }, '__storage__');
  },

  walkActorStep(actor, tx, tz, speed, dt, mode, time) {
    const dx = tx - actor.pos.x, dz = tz - actor.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const step = Math.min(d, speed * dt);
    actor.pos.x += (dx / d) * step; actor.pos.z += (dz / d) * step;
    actor.pos.y = actor.level === 1 ? 4.0 : 0;
    actor.char.group.position.copy(actor.pos);
    actor.char.group.rotation.y = Math.atan2(dx, dz);
    actor.char.setMode(mode, speed);
    actor.char.update(dt, time);
  },

  stepActor(actor, tx, tz, targetLevel, speed, dt, mode, time) {
    if (actor.transit) {
      const tr = actor.transit; tr.t -= dt;
      const k = clamp(1 - tr.t / tr.dur, 0, 1);
      actor.pos.y = tr.fromY + (tr.toY - tr.fromY) * k;
      actor.char.group.position.copy(actor.pos);
      actor.char.setMode('idle'); actor.char.update(dt, time);
      if (tr.t <= 0) { actor.level = tr.toLevel; actor.pos.y = actor.level === 1 ? 4.0 : 0; actor.transit = null; }
      return false;
    }
    if ((actor.level || 0) !== (targetLevel || 0)) {
      const access = this.nearestLevelAccess(actor.pos.x, actor.pos.z);
      if (!access) return false;
      const a = this.accessAnchor(access);
      if (Math.hypot(a.x - actor.pos.x, a.z - actor.pos.z) > 0.55) {
        this.walkActorStep(actor, a.x, a.z, speed, dt, mode === 'carry' ? 'carry' : 'walk', time);
        return false;
      }
      actor.transit = { t: 0.85, dur: 0.85, fromLevel: actor.level || 0, toLevel: targetLevel, fromY: actor.level === 1 ? 4.0 : 0, toY: targetLevel === 1 ? 4.0 : 0.01 };
      actor.char.setMode('idle'); actor.char.group.position.copy(actor.pos);
      return false;
    }
    const dx = tx - actor.pos.x, dz = tz - actor.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.16) {
      actor.pos.x = tx; actor.pos.z = tz; actor.pos.y = (actor.level || 0) === 1 ? 4.0 : 0;
      actor.char.group.position.copy(actor.pos);
      return true;
    }
    this.walkActorStep(actor, tx, tz, speed, dt, mode, time);
    return false;
  },

  updateActorAI(dt) {
    const s = this.state, time = this.time;
    this.refreshEmployeeVisibility();
    const b = warehouseBounds(s);
    // cache a storage target
    let storage = null;
    for (const it of s.items) {
      const d = CATALOG_BY_ID[it.type];
      if (d && d.storage && (it.level || 0) === 0) { storage = it; break; }
    }
    for (const e of s.employees) {
      const actor = this.employeeActors.get(e.id);
      if (!actor || !actor.char.group.visible) continue;
      if (actor.state === 'passenger') { continue; }
      // Heist departure: run to the getaway car at the dock, then get in
      if (actor.state === 'heistOut') {
        const idx = Math.max(0, s.employees.findIndex((x) => x.id === e.id));
        const dockX = -4.4 + (idx % 4) * 0.85, dockZ = 16.2;
        if ((actor.level || 0) === 1) { this.stepActor(actor, actor.pos.x, actor.pos.z, 0, 2.6, dt, 'run', time); continue; }
        let tx = dockX, tz = dockZ;
        if (actor.pos.z < 13.5) { tx = clamp(actor.pos.x * 0.3, -3.6, 3.6); tz = 13.9; }
        const arrived = this.stepActor(actor, tx, tz, 0, 2.6, dt, 'run', time);
        if (arrived && tx === dockX) { actor.state = 'heistGone'; actor.char.group.visible = false; actor.carried = false; actor.haul = null; }
        continue;
      }
      if (actor.state === 'heistGone') { actor.char.group.visible = false; continue; }
      const eff = employeeEffectiveEfficiency(e, s, this.finance);
      const baseSpeed = clamp(0.9 + eff / 85, 1.05, 2.25);
      // Defend the warehouse: every available crew member runs to the gate line
      if (this.defendThreat()) {
        if (!actor.defending) { actor.defending = true; actor.carried = false; actor.haul = null; actor.wait = 0; }
        const idx = Math.max(0, s.employees.findIndex((x) => x.id === e.id));
        const sx = clamp(-4 + (idx % 5) * 2, b.xMin + 1.4, b.xMax - 1.4);
        const sz = Math.min(b.zMax - 1.6, 12.8 + Math.floor(idx / 5) * 1.2);
        const far = (actor.level || 0) === 1 || Math.hypot(sx - actor.pos.x, sz - actor.pos.z) > 0.3;
        if (far) { this.stepActor(actor, sx, sz, 0, baseSpeed * 1.55, dt, 'run', time); continue; }
        actor.pos.x = sx; actor.pos.z = sz; actor.pos.y = 0;
        actor.char.group.position.copy(actor.pos); actor.char.group.rotation.y = 0;
        actor.char.setMode('defend', 1.2); actor.char.update(dt, time);
        actor.state = 'defending';
        continue;
      }
      if (actor.defending) { actor.defending = false; actor.state = 'toWork'; actor.wait = 0; actor.carried = false; actor.haul = null; }
      if (this.runtime.cheerUntil && this.simTime < this.runtime.cheerUntil && (actor.level || 0) === 0) {
        actor.char.setMode('cheer'); actor.char.update(dt, time); continue;
      }
      const item = e.assignedTo ? s.items.find((it) => it.uid === e.assignedTo) : null;
      const def = item ? CATALOG_BY_ID[item.type] : null;
      const canWork = !!(item && def && def.staff > 0 && (item.level || 0) === 0 || (item && def && def.staff > 0 && this.nearestLevelAccess(item.x, item.z)));
      if (!item || !def || def.staff <= 0 || item.active === false || !canWork) {
        // idle wander
        if (actor.state !== 'idle' && actor.state !== 'roaming') {
          actor.state = 'idle'; actor.timer = randRange(0.5, 2.5); actor.carried = false;
        }
        actor.workUid = null;
        if (actor.transit) { this.stepActor(actor, actor.pos.x, actor.pos.z, actor.level, baseSpeed, dt, 'walk', time); continue; }
        if (actor.level === 1) { this.stepActor(actor, actor.pos.x, actor.pos.z, 0, baseSpeed, dt, 'walk', time); continue; }
        if (actor.state === 'roaming' && actor.dest) {
          const arrived = this.stepActor(actor, actor.dest.x, actor.dest.z, 0, 1.28, dt, 'walk', time);
          if (arrived) { actor.state = 'idle'; actor.timer = randRange(2.5, 7); }
        } else {
          actor.timer -= dt;
          let mate = false;
          for (const [oid, other] of this.employeeActors) {
            if (oid === e.id || !other.char.group.visible) continue;
            if ((other.level || 0) !== (actor.level || 0)) continue;
            if (Math.hypot(other.pos.x - actor.pos.x, other.pos.z - actor.pos.z) < 2.3) { mate = true; break; }
          }
          actor.char.setMode(mate ? 'talk' : 'idle'); actor.char.update(dt, time);
          if (actor.timer <= 0) {
            actor.dest = { x: randRange(b.xMin + 1.3, b.xMax - 1.3), z: randRange(b.zMin + 1.3, b.zMax - 1.8) };
            actor.state = 'roaming';
          }
        }
        continue;
      }
      // Crew member just came back from a job: walk in through the gate carrying loot (or empty handed), then work
      if (actor.state === 'heistBack') {
        const a = this.workAnchor(item.uid, def, e.id);
        if (a) {
          const mode = actor.carried ? 'carry' : 'walk';
          const walkSpeed = baseSpeed * (actor.carried ? 0.86 : 1.05);
          if ((actor.level || 0) === 0 && actor.pos.z > 13.45) {
            this.stepActor(actor, clamp(actor.pos.x * 0.3, -3.6, 3.6), 13.4, 0, walkSpeed, dt, mode, time);
            continue;
          }
          const arrived = this.stepActor(actor, a.x, a.z, a.level || 0, walkSpeed, dt, mode, time);
          if (arrived) { actor.carried = false; actor.haul = null; actor.workUid = item.uid; actor.state = 'toWork'; actor.wait = 0; }
          continue;
        }
        actor.state = 'toWork'; actor.carried = false;
      }
      // assigned to a real workstation
      if (actor.workUid !== item.uid) {
        actor.workUid = item.uid; actor.state = 'toWork'; actor.carried = false; actor.haul = null; actor.wait = 0;
      }
      if (actor.transit) { this.stepActor(actor, actor.pos.x, actor.pos.z, actor.level, baseSpeed, dt, 'walk', time); continue; }
      if (actor.state === 'toWork') {
        const a = this.workAnchor(item.uid, def, e.id);
        if (!a) { actor.state = 'idle'; continue; }
        const arrived = this.stepActor(actor, a.x, a.z, a.level, baseSpeed, dt, 'walk', time);
        if (arrived) {
          actor.state = 'working'; actor.wait = randRange(7, 11); actor.level = a.level; actor.pos.y = a.level === 1 ? 4.0 : 0;
          actor.char.group.position.copy(actor.pos);
          actor.char.group.rotation.y = Math.atan2(item.x - actor.pos.x, item.z - actor.pos.z);
          e.status = 'working';
        }
      } else if (actor.state === 'working') {
        actor.char.setMode('work'); actor.char.update(dt, time);
        actor.wait -= dt;
        if (actor.wait <= 0) {
          if (!def.storage) {
            // Carry finished stock to a storage item when one exists, otherwise to the dispatch spot by the gate.
            const target = (storage && storage.uid !== item.uid) ? this.storageAnchor(storage.uid) : null;
            if (target) {
              actor.haul = { uid: storage.uid, x: target.x, z: target.z, level: 0, bringBack: true };
              actor.carried = true; actor.state = 'toStorage';
            } else {
              const gx = clamp(-3.2 + (e.name.charCodeAt(0) + e.name.length) % 7, b.xMin + 1.6, b.xMax - 1.6);
              actor.haul = { uid: null, x: gx, z: b.zMax - 2.2, level: 0, bringBack: false };
              actor.carried = true; actor.state = 'toStorage';
            }
          } else {
            actor.wait = randRange(8, 14);
          }
        }
      } else if (actor.state === 'toStorage' && actor.haul) {
        const h = actor.haul;
        const arrived = this.stepActor(actor, h.x, h.z, h.level, baseSpeed * 0.84, dt, 'carry', time);
        if (arrived) {
          actor.state = 'dropping'; actor.wait = 1.15;
          actor.char.group.rotation.y = Math.atan2(item.x - actor.pos.x, item.z - actor.pos.z);
        }
      } else if (actor.state === 'dropping') {
        actor.char.setMode('work'); actor.char.update(dt, time);
        actor.wait -= dt;
        if (actor.wait <= 0) {
          const h = actor.haul;
          if (h && h.bringBack) {
            // Pick up a supply crate at storage and carry it back to the workstation.
            const back = this.workAnchor(item.uid, def, e.id);
            if (back) {
              actor.haul = { uid: item.uid, x: back.x, z: back.z, level: back.level || 0, station: true };
              actor.carried = true; actor.state = 'fromStorage';
              actor.char.group.rotation.y = Math.atan2(back.x - actor.pos.x, back.z - actor.pos.z);
              continue;
            }
          }
          actor.carried = false; actor.haul = null; actor.state = 'toWork';
        }
      } else if (actor.state === 'fromStorage' && actor.haul) {
        const h = actor.haul;
        const arrived = this.stepActor(actor, h.x, h.z, h.level, baseSpeed * 0.86, dt, 'carry', time);
        if (arrived) {
          actor.state = 'unloading'; actor.wait = 1.0;
          actor.char.group.rotation.y = Math.atan2(item.x - actor.pos.x, item.z - actor.pos.z);
        }
      } else if (actor.state === 'unloading') {
        actor.char.setMode('work'); actor.char.update(dt, time);
        actor.wait -= dt;
        if (actor.wait <= 0) {
          // Put one crate on the station shelf for customers.
          this.shelfAdd(item);
          actor.carried = false; actor.haul = null; actor.state = 'working'; actor.wait = randRange(8, 13);
          actor.char.group.rotation.y = Math.atan2(item.x - actor.pos.x, item.z - actor.pos.z);
        }
      } else {
        actor.state = 'toWork';
      }
    }
  },

  // =========================================================================
  // Police AI: inspections, raids, street stops
  // =========================================================================
  checkPoliceSchedule() {
    const s = this.state;
    if (this.simTime >= (this.nextPoliceAt || 20)) {
      if (s.pendingEnforcement || (s.inspection && !s.inspection.opened) || s.jailUntil > this.simTime) {
        this.nextPoliceAt = this.simTime + 6; return;
      }
      if (this.runtime.forceRaid) {
        this.runtime.forceRaid = false;
        this.startInspection('raid');
        return;
      }
      const warned = wantedLevel(s.heat);
      if (warned <= 0) { this.nextPoliceAt = this.simTime + randRange(28, 46); return; }
      if (s.protectionUntil > this.simTime) { this.nextPoliceAt = this.simTime + 18; return; }
      if (s.investigationDelayUntil > this.simTime) { this.nextPoliceAt = this.simTime + 16; return; }
      const raid = warned >= 4 || (warned === 3 && Math.random() < 0.4);
      this.startInspection(raid ? 'raid' : 'inspection');
    }
  },

  startInspection(kind) {
    const s = this.state;
    if (s.pendingEnforcement || (s.inspection && !s.inspection.opened)) return;
    if (s.protectionUntil > this.simTime) { this.nextPoliceAt = this.simTime + 20; return; }
    const b = warehouseBounds(s);
    const stations = s.items.filter((it) => {
      const d = CATALOG_BY_ID[it.type];
      return d && d.staff > 0 && d.income > 0 && it.active !== false;
    }).sort((x, y) => (CATALOG_BY_ID[y.type].risk || 0) - (CATALOG_BY_ID[x.type].risk || 0));
    const target = stations[0] || null;
    let fp = { x: 0, z: 10.4 };
    if (target) {
      const def = CATALOG_BY_ID[target.type];
      const a = this.workAnchor(target.uid, { ...def, staff: 1 }, '__cop__');
      if (a) fp = { x: clamp(a.x, b.xMin + 1.5, b.xMax - 1.5), z: clamp(a.z - 0.9, b.zMin + 2.0, b.zMax - 2.2) };
    }
    const defenders = this.defendPower();
    if (defenders.crew > 0 && target) fp = { x: 0, z: 13.6 };
    const n = 1 + Math.min(2, Math.max(0, wantedLevel(s.heat) - 2));
    const officers = [];
    for (let i = 0; i < n; i++) {
      const look = policeLook();
      const char = new Character({ look, detail: 'low', rankIndex: 1, badge: true });
      const px = randRange(-2.2, 2.2), pz = randRange(16.8, 19.2);
      char.group.position.set(px, 0.16, pz);
      this.scene.add(char.group);
      officers.push({ char, pos: new THREE.Vector3(px, 0.16, pz), stage: 0, idx: i, state: 'enter', speed: 2.05, leaveX: (i - 1) * 1.1 });
    }
    this.runtime.gate = officers;
    s.inspection = {
      kind, startedAt: this.simTime, targetUid: target ? target.uid : null, targetType: target ? target.type : null,
      officers: n, deadline: this.simTime + 28, finalPoint: fp, opened: false, defenders: defenders.crew,
    };
    const label = kind === 'raid' ? 'raid' : 'inspection';
    this.addLog(`A police ${label} team is approaching the warehouse.${defenders.crew > 0 ? ' Your crew takes position at the gate to hold them there.' : ''}`, 'warn');
    this.toast(`Police ${label} team at the gate!`, 'warn');
    this.emit('sound', 'siren');
    this.emit('state:major');
  },

  dismissGateOfficers() {
    const officers = this.runtime.gate || [];
    for (const o of officers) { o.state = 'leaving'; o.leaveX = (o.idx - 1) * 1.2; }
  },

  updateGateOfficers(dt) {
    const s = this.state;
    const officers = this.runtime.gate || [];
    if (s.inspection && !s.inspection.opened && s.protectionUntil > this.simTime) {
      this.addLog('Your political protection turned the police team away at the gate.', 'influence');
      this.toast('Political protection: the police team withdraws.', 'good');
      this.dismissGateOfficers();
      s.inspection = null;
      return;
    }
    for (const o of officers) {
      if (o.state === 'leaving') {
        const dx = (o.leaveX ?? 0) - o.pos.x, dz = 19.2 - o.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.3 || o.pos.z > 18.8) { o.done = true; continue; }
        const st = Math.min(d, 2.8 * dt);
        o.pos.x += (dx / d) * st; o.pos.z += (dz / d) * st;
        o.char.group.position.copy(o.pos); o.char.group.rotation.y = Math.atan2(dx, dz);
        o.char.setMode('run', 2.8); o.char.update(dt, this.time);
        continue;
      }
      const insp = s.inspection;
      if (!insp) { o.state = 'leaving'; continue; }
      if (insp.opened || s.pendingEnforcement) {
        o.char.setMode('idle'); o.char.update(dt, this.time);
        continue;
      }
      let tx, tz;
      if (o.stage === 0) { tx = (o.idx - 1) * 0.95; tz = 10.3; }
      else { tx = insp.finalPoint.x + (o.idx - 1) * 0.75; tz = insp.finalPoint.z; }
      const dx = tx - o.pos.x, dz = tz - o.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.12) {
        const st = Math.min(d, o.speed * dt);
        o.pos.x += (dx / d) * st; o.pos.z += (dz / d) * st;
        o.char.group.position.copy(o.pos); o.char.group.rotation.y = Math.atan2(dx, dz);
        o.char.setMode('walk', o.speed); o.char.update(dt, this.time);
      } else {
        o.char.setMode('idle'); o.char.update(dt, this.time);
        if (o.stage === 0) o.stage = 1;
      }
    }
    if (officers.length) this.runtime.gate = officers.filter((o) => !o.done);
    else if (this.runtime.gate && this.runtime.gate.length === 0) this.runtime.gate = [];
    const insp = s.inspection;
    if (insp && !insp.opened) {
      let allThere = officers.length > 0;
      for (const o of officers) {
        if (o.done || o.state === 'leaving') continue;
        const tx = insp.finalPoint.x + (o.idx - 1) * 0.75, tz = insp.finalPoint.z;
        if (!(o.stage === 1 && Math.hypot(o.pos.x - tx, o.pos.z - tz) < 0.5)) allThere = false;
      }
      if (this.simTime >= insp.deadline || allThere) {
        insp.opened = true;
        this.openEnforcement(insp.kind, { targetUid: insp.targetUid, targetType: insp.targetType, officers: insp.officers });
      }
    }
  },

  // What threat is at the warehouse right now: police inspection/raid or a rival crew event.
  defendThreat() {
    const s = this.state;
    if (s.pendingEnforcement && (s.pendingEnforcement.kind === 'inspection' || s.pendingEnforcement.kind === 'raid')) return 'police';
    if (s.inspection && !s.inspection.opened) return 'police';
    if (s.pendingEvent && s.pendingEvent.type === 'rival_attack') return 'rivals';
    return null;
  },

  // Rival thugs that stand outside the gate while a rival attack event is open.
  spawnRivalThugs() {
    const thugs = [];
    for (let i = 0; i < 2; i++) {
      const look = randomLook();
      look.clothing = i === 0 ? '#4a141c' : '#3a2a12'; look.shirt = '#14161b'; look.accent = '#c8102e';
      const char = new Character({ look, rankIndex: 2, detail: 'low' });
      const x = i === 0 ? -1.7 : 1.7, z = i === 0 ? 17.1 : 17.6;
      char.group.position.set(x, 0.02, z); char.group.rotation.y = Math.PI;
      char.setMode('defend', 1.2); char.update(0.016, this.time);
      this.scene.add(char.group);
      thugs.push({ char, pos: new THREE.Vector3(x, 0.02, z), x, z, idx: i, state: 'stand' });
    }
    this.runtime.rivalThugs = thugs;
  },

  updateRivalThugs(dt) {
    const s = this.state;
    let thugs = this.runtime.rivalThugs || (this.runtime.rivalThugs = []);
    const active = !!(s.pendingEvent && s.pendingEvent.type === 'rival_attack') && (s.jailUntil || 0) <= this.simTime;
    if (active && !thugs.length) { this.spawnRivalThugs(); thugs = this.runtime.rivalThugs; }
    if (!thugs.length) return;
    for (const th of thugs) {
      if (th.state === 'stand') {
        if (!active) { th.state = 'leaving'; th.leaveX = th.x + (th.idx === 0 ? -1.6 : 1.6); }
        else { th.pos.y = 0.02; th.char.setMode('defend', 1.2); th.char.update(dt, this.time); }
      } else {
        const tx = th.leaveX ?? th.x, tz = 24;
        const dx = tx - th.pos.x, dz = tz - th.pos.z, d = Math.hypot(dx, dz) || 1;
        const st = Math.min(d, 2.6 * dt);
        th.pos.x += (dx / d) * st; th.pos.z += (dz / d) * st;
        th.char.group.position.copy(th.pos); th.char.group.rotation.y = Math.atan2(dx, dz);
        th.char.setMode('run', 2.6); th.char.update(dt, this.time);
        if (th.pos.z >= 23.6 || d < 0.3) th.done = true;
      }
    }
    for (const th of thugs) if (th.done) this.scene.remove(th.char.group);
    this.runtime.rivalThugs = thugs.filter((t) => !t.done);
  },

  // Crew + security strength used for defending the warehouse.
  defendPower() {
    const s = this.state;
    const avail = s.employees.filter((e) => isEmployeeAvailable(e, this.simTime));
    if (!avail.length) return { crew: 0, power: 0, crewPower: 0, security: 0, training: 0 };
    const training = (s.training || 0) * TRAINING.perCrew;
    const crewP = avail.reduce((a, e) => a + (e.combat || 30) + (e.efficiency || 30) * 0.3 + (e.spec === 'Security' ? 12 : 0) + (e.rank || 0) * 6 + (e.trait === 'tough' ? 10 : 0), 0) / avail.length + training;
    let security = 0;
    for (const it of s.items) {
      const d = CATALOG_BY_ID[it.type];
      const def = d && d.bonus ? (d.bonus.defense || 0) : 0;
      if (def <= 0 || it.active === false) continue;
      if (it.type === 'guard_post') {
        const staffed = s.employees.some((e) => e.assignedTo === it.uid && isEmployeeAvailable(e, this.simTime));
        security += def * (staffed ? 1 : 0.4);
      } else security += def;
    }
    const power = crewP + security;
    return { crew: avail.length, crewPower: Math.round(crewP), security: Math.round(security), power: Math.round(power), training };
  },

  // Fastest car in the garage is used as the getaway car for heists.
  getawayCarDef() {
    const s = this.state;
    let best = null, bs = -1;
    for (const v of (s.vehicles || [])) {
      const d = VEHICLE_BY_ID[v.type];
      if (!d) continue;
      const sp = d.speed * (1 + 0.1 * ((v.upgrades && v.upgrades.engine) || 0));
      if (sp > bs) { bs = sp; best = { def: d, color: v.color || '#23262d', id: v.id, engine: (v.upgrades && v.upgrades.engine) || 0, armor: (v.upgrades && v.upgrades.armor) || 0 }; }
    }
    return best || { def: VEHICLE_BY_ID.van || VEHICLE_BY_ID.starter, color: '#23262d', id: null, engine: 0, armor: 0 };
  },

  // Rival crew strength in a district changes how hard they are to push out or defend against.
  rivalDefenseOdds(districtId, joined = false) {
    const s = this.state;
    const d = s.districts.find((x) => x.id === districtId);
    const dp = this.defendPower();
    const rv = d ? s.rivals.find((r) => r.id === d.rivalId) : null;
    // Grudge makes the rival stronger; sabotage lowers their strength by 30% while active.
    const strength = districtRivalStrength(s, d, this.simTime);
    const bonus = joined ? 15 : 0;
    const chance = clamp(0.38 + (dp.power + bonus) / 230 + (s.rep.feared || 0) / 320 - ((rv ? rv.power : 50) * 0.002 * strength), 0.15, 0.92);
    return { chance, dp, rv, d, strength, bonus, repair: repairCost(s, strength) };
  },

  // Shelf stock helpers. Customers buy from the shelf; crew and the player carry stock to refill it.
  shelfAdd(item) {
    const key = STATION_STOCK[item.type];
    if (!key || (item.level || 0) !== 0) return 0;
    const s = this.state, cap = shelfCap(item, s.storeLevel || 0);
    if ((item.shelf || 0) >= cap || (s.stock[key] || 0) < 1) return 0;
    s.stock[key] -= 1; item.shelf = (item.shelf || 0) + 1;
    return 1;
  },
  shelfTake(item) {
    if (!item || (item.shelf || 0) < 1) return false;
    item.shelf -= 1;
    return true;
  },
  nearestShelfSpot(maxDist = 3.8) {
    const s = this.state, pp = this.explorePos();
    let best = null, bd = maxDist;
    for (const it of s.items) {
      if ((it.level || 0) !== 0) continue;
      const key = STATION_STOCK[it.type]; if (!key || it.active === false) continue;
      const cap = shelfCap(it, s.storeLevel || 0);
      if ((it.shelf || 0) >= cap || (s.stock[key] || 0) < 1) continue;
      const def = CATALOG_BY_ID[it.type];
      const a = this.workAnchor(it.uid, { ...def, staff: 1 }, '__shelf__');
      const dist = a ? Math.hypot(a.x - pp.x, a.z - pp.z) : Math.hypot(it.x - pp.x, it.z - pp.z);
      if (dist < bd) { bd = dist; best = { item: it, def, key, cap, dist }; }
    }
    return best;
  },
  nearestStreetPed(maxDist = 3.2) {
    const pp = this.explorePos();
    let best = null, bd = maxDist;
    for (const p of (this.runtime.peds || [])) {
      const g = p.char && p.char.group; if (!g || !g.visible) continue;
      if (g.position.y > 1.2) continue;
      const dist = Math.hypot(g.position.x - pp.x, g.position.z - pp.z);
      if (dist < bd) { bd = dist; best = { ped: p, dist }; }
    }
    return best;
  },
  removeHeistTrip(t) {
    t.done = true;
    if (t.car) this.scene.remove(t.car);
    if (t.police) this.scene.remove(t.police);
    if (t.bar) { this.scene.remove(t.bar); disposeBillboardBar(t.bar); t.bar = null; }
  },
  // Police chase result when the getaway car reaches the dock.
  finishChase(t) {
    if (!t.chase) return;
    const s = this.state;
    if (t.caught) {
      // Car armor cuts the loss by 5% per level (max 15%); the Industrial perk cuts it 30% more.
      const g = this.getawayCarDef();
      const armorCut = Math.min(0.15, (g.armor || 0) * 0.05);
      const fine = Math.round((t.reward || 0) * 0.15 * (1 - armorCut) * (hasPerk(s, 'industrial') ? 0.7 : 1));
      let left = fine;
      const c = Math.min(Math.max(0, s.cash), left); s.cash -= c; left -= c;
      if (left > 0) { const b = Math.min(Math.max(0, s.bank), left); s.bank -= b; left -= b; }
      if (s.dayStats) s.dayStats.spent += fine;
      this.addHeat(6);
      for (const id of t.crewIds) { const e = s.employees.find((x) => x.id === id); if (e) e.morale = clamp(e.morale - 3, 0, 100); }
      s.stats.chasesLost = (s.stats.chasesLost || 0) + 1;
      if (fine > 0) {
        this.addLog(`The patrol seized $${fine.toLocaleString()} from the getaway car after a chase. Heat +6.`, 'danger');
        this.toast(`Police chase: lost $${fine.toLocaleString()} · heat +6. A faster car escapes more often; car armor and the Garage Row perk cut the loss.`, 'danger');
      } else {
        this.addLog('A patrol car caught the getaway car after a failed job. Nothing was seized. Heat +6.', 'danger');
        this.toast('Police chase: the patrol caught the car, but the crew had nothing to lose. Heat +6.', 'danger');
      }
      this.emit('sound', 'alert');
    } else {
      s.stats.chasesEscaped = (s.stats.chasesEscaped || 0) + 1;
      s.rep.feared = clamp(s.rep.feared + 1, 0, 100);
      this.addLog('The getaway driver lost the patrol car in traffic. Feared +1.', 'heist');
      this.toast('Police chase: the crew got away!', 'good');
      this.emit('sound', 'cheer');
    }
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
  },

  // =========================================================================
  // Heist departure / return cars and crew movement
  // =========================================================================
  spawnHeistCar(phase, crewIds = [], opts = {}) {
    const g = this.getawayCarDef();
    const built = makeVehicle(g.def, g.color || '#23262d');
    const car = built.group || built;
    addHeistCarFx(car);
    const going = phase === 'out';
    // Park cars side by side at the loading dock when several heists run together.
    const dockIdx = (this.runtime.heistTrips || []).filter((t) => !t.done && t.phase === phase).length % 3;
    const x = -2.4 + dockIdx * 2.2;
    const z = going ? 17.4 : 58;
    car.position.set(x, 0, z);
    car.rotation.y = going ? 0 : Math.PI;
    this.scene.add(car);
    const trip = {
      car, phase, crewIds: [...crewIds], state: going ? 'wait' : 'return', t: 0, x, loot: !!opts.loot,
      heistId: opts.heistId || null, reward: opts.reward || 0, bar: null, police: null, chase: !!opts.chase, chaseChance: opts.chaseChance || 0, escaped: false, caught: false,
    };
    // Small timer bar above the car.
    const bar = makeBillboardBar(1.5, 0.17);
    bar.position.set(x, going ? 3.0 : 2.7, z);
    this.scene.add(bar);
    trip.bar = bar;
    // Police chase on the way home.
    if (!going && opts.chase) {
      const pdef = VEHICLE_BY_ID.sedan;
      const pbuilt = makeVehicle({ ...pdef }, '#18243b', { police: true });
      const pcar = pbuilt.group || pbuilt;
      addHeistCarFx(pcar);
      pcar.position.set(x, 0, 66);
      pcar.rotation.y = Math.PI;
      this.scene.add(pcar);
      trip.police = pcar;
      trip.escaped = Math.random() < trip.chaseChance;
    }
    this.runtime.heistTrips = this.runtime.heistTrips || [];
    this.runtime.heistTrips.push(trip);
    return trip;
  },

  // Remove heist cars. Give crewIds to remove only the trips of those crew; leave other heists alone.
  clearHeistCars(crewIds = null) {
    const keep = [];
    for (const t of (this.runtime.heistTrips || [])) {
      const kill = !crewIds || t.crewIds.some((id) => crewIds.includes(id));
      if (kill) this.removeHeistTrip(t); else keep.push(t);
    }
    this.runtime.heistTrips = keep;
  },

  resetHeistActor(id, loot, ids = []) {
    const e = this.state.employees.find((x) => x.id === id);
    const actor = this.employeeActors.get(id);
    if (!e || !actor) return;
    const idx = Math.max(0, ids.indexOf(id));
    actor.pos.set(-3.6 + idx * 1.0, 0, 16.2);
    actor.level = 0; actor.pos.y = 0; actor.transit = null; actor.defending = false; actor.workUid = null; actor.haul = null;
    actor.carried = !!loot;
    actor.char.group.position.copy(actor.pos); actor.char.group.rotation.y = Math.PI;
    actor.char.setMode(loot ? 'carry' : 'walk', 1.5);
    const hurt = (e.injuredUntil || 0) > this.simTime || (e.detainedUntil || 0) > this.simTime;
    actor.state = hurt ? 'away' : 'heistBack';
    actor.char.group.visible = !hurt;
    actor.lastSeenAvailable = false;
  },

  updateHeistCars(dt) {
    const trips = this.runtime.heistTrips || [];
    if (!trips.length) return;
    const cam = this.camera;
    const bl = (car) => {
      const b = car && car.userData.beacons;
      if (!b) return;
      const k = Math.sin(this.time * 14) > 0;
      b[0].visible = k; b[1].visible = !k;
    };
    for (const t of trips) {
      if (t.done) continue;
      t.t += dt;
      bl(t.car);
      if (t.bar) t.bar.quaternion.copy(cam.quaternion);
      if (t.phase === 'out') {
        const h = t.heistId ? this.state.activeHeists.find((x) => x.id === t.heistId) : null;
        const pct = h ? (Date.now() - h.startedAt) / Math.max(1, h.endsAt - h.startedAt) : t.t / 16;
        setBillboardBar(t.bar, pct);
        if (t.state === 'wait') {
          const allOut = t.crewIds.every((id) => { const a = this.employeeActors.get(id); return !a || a.state === 'heistGone' || (a.char && !a.char.group.visible); });
          if (allOut || t.t > 8) {
            if (t.t > 8) for (const id of t.crewIds) { const a = this.employeeActors.get(id); if (a && a.state === 'heistOut') { a.state = 'heistGone'; a.char.group.visible = false; } }
            t.state = 'leave'; t.t = 0;
          }
        } else if (t.state === 'leave') {
          t.car.position.z += 15 * dt;
          if (t.bar) t.bar.position.z = t.car.position.z;
          if (t.car.position.z > 64) this.removeHeistTrip(t);
        }
      } else {
        // Return trip: the getaway car drives home. A patrol car may chase it.
        const carSpeed = t.police ? (t.escaped ? 19 : 14.5) : 16;
        t.car.position.z -= carSpeed * dt;
        if (t.bar) { t.bar.position.z = t.car.position.z; setBillboardBar(t.bar, 1); }
        if (t.police) {
          bl(t.police);
          const pSpeed = t.caught ? carSpeed : (t.escaped ? 15.2 : 19.5);
          t.police.position.z -= pSpeed * dt;
          if (!t.caught && t.police.position.z <= t.car.position.z + 1.3) {
            t.caught = true;
            this.addLog('A patrol car caught the getaway car on the avenue.', 'danger');
            this.toast('Police chase: the patrol is on the getaway car!', 'danger');
            this.emit('sound', 'siren');
          }
        }
        if (t.car.position.z <= 17.3) {
          t.car.position.z = 17.3;
          this.removeHeistTrip(t);
          for (const id of t.crewIds) this.resetHeistActor(id, t.loot, t.crewIds);
          this.addLog('The getaway car is back. Crew returns to the warehouse.', 'heist');
          this.finishChase(t);
        }
      }
    }
    this.runtime.heistTrips = trips.filter((t) => !t.done);
  },

  // =========================================================================
  // Rival street crews: 3D rival presence and turf marker in each district
  // =========================================================================
  updateRivalStreetCrew(dt) {
    const s = this.state;
    const pp = this.explorePos();
    const px = pp.x, pz = pp.z;
    let best = null, bd = 1e9;
    if (this.mode === 'explore' && pz > 40) {
      for (const d of s.districts) {
        if (d.id === 'underground') continue;
        const dist = Math.hypot(d.travel.x - px, d.travel.z - pz);
        if (dist < 38 && dist < bd) { bd = dist; best = d; }
      }
    }
    const cur = this.runtime.streetCrew;
    if (!best) { if (cur) this.clearRivalStreetCrew(); return; }
    const owned = best.player >= 60 && best.player >= best.rival;
    const key = `${best.id}:${owned ? 'own' : 'rival'}:${Math.floor(best.player / 10)}:${owned ? 0 : Math.floor(best.rival / 12)}`;
    if (cur && cur.key === key) {
      for (const th of cur.thugs) {
        if (th.char.mode !== 'guard') th.char.setMode('guard', 1);
        th.char.update(dt, this.time);
      }
      if (cur.marker) cur.marker.rotation.y += dt * 0.8;
      if (cur.beacon) cur.beacon.material.opacity = 0.22 + Math.sin(this.time * 2.4) * 0.1;
      return;
    }
    this.clearRivalStreetCrew();
    const rivalDef = best.rivalId ? RIVALS_BY_ID[best.rivalId] : null;
    const color = owned || !rivalDef ? '#e8b552' : rivalDef.color;
    const cx = best.travel.x, cz = best.travel.z + 4.2;
    const marker = new THREE.Group();
    marker.position.set(cx, 0.02, cz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.1, 8, 44), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.07; marker.add(ring);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 7.5, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    beacon.position.y = 3.75; marker.add(beacon);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshBasicMaterial({ color }));
    cap.position.y = 7.9; cap.rotation.y = Math.PI / 4; marker.add(cap);
    this.scene.add(marker);
    const thugs = [];
    const strength = best.strength || 1;
    if (!owned && rivalDef) {
      // Strong districts put more rival crew on the street.
      const n = strength >= 1.3 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const look = randomLook();
        look.clothing = color; look.accent = color; look.shirt = '#15171c'; look.hat = i === 0 ? 'cap' : 'none';
        const ch = new Character({ look, rankIndex: 2, detail: 'low' });
        const x = cx + (i - (n - 1) / 2) * 1.05, z = cz + (i % 2 === 0 ? 0.25 : -0.2);
        ch.group.position.set(x, 0.02, z); ch.group.rotation.y = Math.PI;
        ch.setMode('guard', 1); ch.update(0.016, this.time);
        this.scene.add(ch.group);
        thugs.push({ char: ch, x, z, idx: i });
      }
    }
    this.runtime.streetCrew = { key, districtId: best.id, owned, center: { x: cx, z: cz }, marker, beacon, thugs, strength, rivalName: rivalDef ? rivalDef.name : '' };
  },

  clearRivalStreetCrew() {
    const cur = this.runtime.streetCrew;
    if (!cur) return;
    if (cur.marker) {
      this.scene.remove(cur.marker);
      cur.marker.traverse((o) => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } });
    }
    for (const th of cur.thugs || []) this.scene.remove(th.char.group);
    this.runtime.streetCrew = null;
  },

  // =========================================================================
  // Customers: walk to a staffed business, pay a tip, walk out
  // =========================================================================
  updateCustomers(dt) {
    const s = this.state;
    const custs = this.runtime.customers || (this.runtime.customers = []);
    const cam = this.camera;
    this.runtime.custTimer = (this.runtime.custTimer ?? 5) - dt;
    // Only open stations with something on the shelf get customers.
    const stations = s.items.filter((it) => {
      const d = CATALOG_BY_ID[it.type];
      return d && d.staff > 0 && d.income > 0 && it.active !== false && (it.level || 0) === 0 && (it.shelf || 0) > 0 &&
        s.employees.some((e) => e.assignedTo === it.uid && isEmployeeAvailable(e, this.simTime));
    });
    if (this.runtime.custTimer <= 0) {
      // Time of day and weather change foot traffic: evenings are busy, rain keeps people indoors.
      const hour = (this.clockMin / 60) % 24;
      const evening = hour >= 17 && hour < 23;
      const lateNight = hour >= 23 || hour < 6;
      const wet = this.weather === 'rain' || this.weather === 'storm';
      let wait = evening ? randRange(5, 9) : lateNight ? randRange(11, 18) : randRange(8, 15);
      if (wet) wait *= 1.35;
      this.runtime.custTimer = wait;
      const maxCust = wet ? 2 : evening ? 4 : 3;
      if (stations.length && custs.length < maxCust && !s.pendingEnforcement && !s.inspection && (s.shutdownUntil || 0) <= this.simTime && (s.jailUntil || 0) <= this.simTime && this.simTime > 4) {
        const st = pick(stations), d = CATALOG_BY_ID[st.type];
        // Pick the customer type by weight. VIPs only show up from prestige tier 2.
        const roll = Math.random();
        let type = 'regular', acc = 0;
        for (const [k, def] of Object.entries(CUSTOMER_TYPES)) {
          if ((s.tier || 0) < (def.minTier || 0)) continue;
          acc += def.weight;
          if (roll <= acc) { type = k; break; }
        }
        const cd = CUSTOMER_TYPES[type] || CUSTOMER_TYPES.regular;
        const look = randomLook();
        if (type === 'rich') { look.clothing = '#2b2314'; look.accent = '#e8b552'; look.shirt = '#efe6d0'; look.hat = 'none'; }
        else if (type === 'vip') { look.clothing = '#3a1230'; look.accent = '#ffd76a'; look.shirt = '#1a141c'; look.hat = 'fedora'; }
        const a = this.workAnchor(st.uid, { ...d, staff: 1 }, '__cust__');
        const ch = new Character({ look, rankIndex: type === 'vip' ? 2 : 0, detail: 'low' });
        const gx = randRange(-2.4, 2.4);
        ch.group.position.set(gx, 0.02, 17.2); ch.group.rotation.y = Math.PI;
        ch.setMode('walk', 1.55); ch.update(0.016, this.time);
        this.scene.add(ch.group);
        const bx = a ? a.x + 1.15 : st.x + 1.2, bz = a ? a.z + 0.4 : st.z + 1.8;
        // Patience: enough to walk in and shop, plus a short buffer. Rich and VIP guests wait less.
        const walkTime = (4.0 + Math.hypot(bx - clamp(gx, -3.6, 3.6), bz - 13.2)) / 1.55;
        const patienceMax = Math.max(8, (walkTime + cd.shopWait + cd.buffer) * (1 + 0.15 * (s.storeLevel || 0)));
        const baseTip = 18 + s.tier * 8 + randInt(0, 20);
        // Smooth Talker crew and the Commercial perk raise the tip on every sale.
        const smooth = s.employees.some((e) => e.assignedTo === st.uid && isEmployeeAvailable(e, this.simTime) && e.trait === 'smooth');
        const tipBase = baseTip * (smooth ? 1.15 : 1) * (hasPerk(s, 'commercial') ? 1.25 : 1);
        const bar = makeBillboardBar(0.9, 0.11);
        bar.position.set(gx, 2.0, 17.2);
        this.scene.add(bar);
        custs.push({
          char: ch, pos: new THREE.Vector3(gx, 0.02, 17.2), stage: 'gate', t: 0, tx: bx, tz: bz, uid: st.uid, gx,
          tip: Math.round(tipBase * cd.tipMult), baseTip, type, typeName: cd.name, shopWait: cd.shopWait,
          patience: patienceMax, patienceMax, bar, slot: 0, qx: bx, qz: bz, paid: false,
        });
        if (type !== 'regular') this.addLog(`A ${cd.name.toLowerCase()} customer is heading to your ${d.name}.`, 'info');
      }
    }
    if (!custs.length) return;
    // Walk a customer to a point. Returns true when the point is reached.
    const moveTo = (c, tx, tz, arrive) => {
      const dx = tx - c.pos.x, dz = tz - c.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d <= arrive) return true;
      const st = Math.min(d, 1.55 * dt);
      c.pos.x += (dx / d) * st; c.pos.z += (dz / d) * st;
      c.char.group.position.copy(c.pos); c.char.group.rotation.y = Math.atan2(dx, dz);
      c.char.setMode('walk', 1.55); c.char.update(dt, this.time);
      return false;
    };
    const leaveAngry = (c) => {
      if (c.stage === 'outGate' || c.stage === 'out') return;
      c.stage = 'outGate'; c.angry = true;
      if (c.bar) c.bar.visible = false;
      if (this.simTime - (this.runtime.lastAngryAt ?? -999) > 12) {
        this.runtime.lastAngryAt = this.simTime;
        this.addLog('A customer got tired of waiting and left without paying.', 'info');
        this.toast('A customer left without a tip. Carry more stock to the shelf.', 'warn');
      }
    };
    for (const c of custs) {
      if (c.done) continue;
      // Patience runs down while the customer walks in or waits at an empty shelf.
      const waiting = c.stage !== 'outGate' && c.stage !== 'out';
      if (waiting) c.patience -= dt;
      if (c.bar) {
        c.bar.visible = waiting;
        c.bar.position.set(c.pos.x, 2.0, c.pos.z);
        c.bar.quaternion.copy(cam.quaternion);
        setBillboardBar(c.bar, c.patience / c.patienceMax);
      }
      if (waiting && c.patience <= 0) { leaveAngry(c); }
      if (c.stage === 'gate') {
        // Enter through the gate opening, then walk to the station.
        if (moveTo(c, clamp(c.gx, -3.6, 3.6), 13.2, 0.22)) c.stage = 'in';
      } else if (c.stage === 'in') {
        if (moveTo(c, c.tx, c.tz, 0.25)) {
          // Join the queue line at the shop door.
          // Count only customers who already stand in line or shop, so every guest takes a free spot.
          const busy = custs.filter((o) => o !== c && o.uid === c.uid && (o.stage === 'shop' || o.stage === 'queue')).length;
          c.slot = Math.min(2, busy);
          c.qx = c.tx + c.slot * 0.85; c.qz = c.tz - c.slot * 0.1;
          c.stage = 'queue';
          this.ensureQueueLine(c.uid, c.tx, c.tz);
        }
      } else if (c.stage === 'queue') {
        if (moveTo(c, c.qx, c.qz, 0.18)) {
          c.stage = 'shop'; c.t = c.shopWait;
          const stItem = s.items.find((it) => it.uid === c.uid);
          if (stItem) c.char.group.rotation.y = Math.atan2(stItem.x - c.pos.x, stItem.z - c.pos.z);
        }
      } else if (c.stage === 'shop') {
        const stItem = s.items.find((it) => it.uid === c.uid);
        const stDef = stItem ? CATALOG_BY_ID[stItem.type] : null;
        const stillOpen = !!(stItem && stDef && stDef.staff > 0 && stItem.active !== false && (stItem.level || 0) === 0 &&
          s.employees.some((e) => e.assignedTo === stItem.uid && isEmployeeAvailable(e, this.simTime)));
        if (!stillOpen) {
          leaveAngry(c);
        } else if ((stItem.shelf || 0) >= 1) {
          // Shelf has stock: the customer shops, pays and takes one unit.
          c.t -= dt; c.char.setMode('talk'); c.char.update(dt, this.time);
          if (c.t <= 0) {
            if (this.shelfTake(stItem)) {
              c.paid = true; c.stage = 'outGate';
              s.cash += c.tip; s.stats.lifetimeEarned = (s.stats.lifetimeEarned || 0) + c.tip; s.stats.runEarned = (s.stats.runEarned || 0) + c.tip;
              s.stats.customers = (s.stats.customers || 0) + 1;
              s.stats['customers_' + c.type] = (s.stats['customers_' + c.type] || 0) + 1;
              if (s.dayStats) { s.dayStats.earned += c.tip; s.dayStats.customers += 1; }
              this.runtime.lastTip = { amount: c.tip, at: this.simTime, type: c.type };
              this.emit('sound', 'tip');
              if (c.type === 'vip') this.toast(`VIP customer paid a $${c.tip.toLocaleString()} tip!`, 'good');
            } else c.t = c.shopWait * 0.5;
          }
        } else {
          // Empty shelf: wait for stock. Patience keeps falling.
          c.char.setMode('idle'); c.char.update(dt, this.time);
        }
      } else if (c.stage === 'outGate') {
        // Leave through the gate opening.
        if (moveTo(c, clamp(c.gx, -3.6, 3.6), 14.4, 0.22)) c.stage = 'out';
      } else if (c.stage === 'out') {
        if (moveTo(c, c.gx, 18.2, 0.3)) {
          c.done = true; this.scene.remove(c.char.group);
          if (c.bar) { this.scene.remove(c.bar); disposeBillboardBar(c.bar); c.bar = null; }
        }
      }
    }
    if (custs.some((c) => c.done)) this.runtime.customers = custs.filter((c) => !c.done);
  },

  // Painted queue line with standing spots at a shop door.
  ensureQueueLine(uid, bx, bz) {
    this.runtime.queueLines = this.runtime.queueLines || {};
    if (this.runtime.queueLines[uid]) return;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xe8b552, transparent: true, opacity: 0.72, depthWrite: false });
    const line = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 0.07), mat);
    line.position.set(bx + 0.85, 0.045, bz + 0.42); g.add(line);
    for (let i = 0; i < 3; i++) {
      const spot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.34), mat);
      spot.position.set(bx + i * 0.85, 0.04, bz - 0.38); g.add(spot);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.07), mat);
      foot.position.set(bx + i * 0.85, 0.045, bz + 0.72); g.add(foot);
    }
    this.scene.add(g);
    this.runtime.queueLines[uid] = g;
  },
  clearQueueLines() {
    for (const k of Object.keys(this.runtime.queueLines || {})) {
      const g = this.runtime.queueLines[k];
      this.scene.remove(g);
      g.traverse((o) => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } });
    }
    this.runtime.queueLines = {};
  },

  clearCustomers() {
    for (const c of (this.runtime.customers || [])) {
      this.scene.remove(c.char.group);
      if (c.bar) { this.scene.remove(c.bar); disposeBillboardBar(c.bar); }
    }
    this.runtime.customers = [];
    this.clearQueueLines();
  },

  addHeat(amount) {
    const s = this.state;
    if (amount > 0) amount *= heatGainMult(s);
    s.heat = clamp(s.heat + amount, 0, 150);
    s.wanted = wantedLevel(s.heat);
  },

  startShutdown(seconds, reason) {
    const s = this.state;
    s.shutdownUntil = Math.max(s.shutdownUntil || 0, this.simTime + seconds);
    s.shutdownReason = reason || 'Police shutdown';
    this.addLog(`Warehouse sealed by police for ${Math.round(seconds)}s: ${s.shutdownReason}.`, 'danger');
  },

  openEnforcement(kind, meta = {}) {
    const s = this.state;
    if (s.pendingEnforcement) return;
    const e = this.buildEnforcement(kind, meta);
    if (!e) return;
    s.pendingEnforcement = e;
    this.addLog(e.log, 'warn');
    this.emit('sound', 'alert');
    this.emit('state:major');
  },

  buildEnforcement(kind, meta = {}) {
    const s = this.state;
    const fin = this.finance || computeFinance(s, this.simTime);
    const w = wantedLevel(s.heat);
    const judge = s.officials.find((o) => o.id === 'thorne');
    const pros = s.officials.find((o) => o.id === 'marrow');
    const cap = s.officials.find((o) => o.id === 'hale');
    const relJudge = clamp((judge ? judge.relationship : 0) / 100, 0, 1);
    const relPros = clamp((pros ? pros.relationship : 0) / 100, 0, 1);
    const warning = s.warningUntil > this.simTime;
    let fineMult = warning ? 0.75 : 1;
    if (hasPerk(s, 'downtown')) fineMult *= 0.8; // Legal Row perk
    const cashTotal = Math.max(0, s.cash) + Math.max(0, s.bank);
    const reduction = clamp(fin.raidReduction || 0, 0, 0.8);

    const defense = this.defendPower();
    const raidFollow = clamp(0.65 - defense.power / 500, 0.2, 0.65);

    if (kind === 'inspection') {
      const targetItem = meta.targetUid ? s.items.find((i) => i.uid === meta.targetUid) : null;
      const targetDef = targetItem ? CATALOG_BY_ID[targetItem.type] : null;
      const targetName = targetDef ? targetDef.name : 'the warehouse';
      const coopFine = Math.round((600 + w * 500 + s.tier * 350 + ((targetDef && targetDef.risk) || 0) * 110) * fineMult);
      const bribeCost = Math.round(clamp(1200 + w * 850 + s.tier * 350 + ((targetDef && targetDef.price) || 0) * 0.06, 1000, 20000));
      const lawyerCost = 2800 + s.tier * 700;
      return {
        kind, title: 'Warehouse Inspection', icon: '◎', code: 'INSPECTION',
        text: defense.crew > 0 ? `Police officers arrive to inspect ${targetName}. Your crew blocks the gate line and faces them down. They demand to ask questions about what you keep behind these walls.` : `Police officers have entered the warehouse to inspect ${targetName}. They want to ask questions about what you keep behind these walls.`,
        log: `Police arrived to inspect ${targetName}.`,
        options: [
          { id: 'cooperate', label: 'Let them inspect', cost: 0, desc: `Pay the fine of $${coopFine.toLocaleString()} · heat +5 · no shutdown. The inspection ends quickly.`, tone: 'neutral' },
          { id: 'bribe', label: 'Pay them off', cost: bribeCost, payNow: true, desc: `Hand the lead officer $${bribeCost.toLocaleString()} · 68% chance they leave · if refused, pay the full fine and heat +9.`, tone: 'gold' },
          { id: 'lawyer', label: 'Call the lawyer', cost: lawyerCost, payNow: true, desc: `Pay $${lawyerCost.toLocaleString()} · fine cut to 20% · heat -4 · the officer leaves after a short argument.`, tone: 'blue' },
          { id: 'refuse', label: 'Turn them away', cost: 0, desc: warning ? 'Refuse entry. Heat +9 · senior officers are already watching, so a raid is less likely to follow.' : `Refuse entry. Heat +12 · ${Math.round(raidFollow * 100)}% chance they return with a raid.${defense.power > 0 ? ` Crew and security defence ${defense.power} lowers the risk.` : ' Build a guard post or hire crew to lower the risk.'}`, tone: 'danger' },
        ],
        meta: { ...meta, coopFine, bribeCost, lawyerCost, raidFollow },
      };
    }

    if (kind === 'raid') {
      const assetFine = clamp(cashTotal * 0.06, 1500, 32000) + w * 700 + s.tier * 500;
      const coopFine = Math.round(assetFine * fineMult * (1 - reduction));
      const coopShutdown = Math.round((70 + w * 10) * (1 - reduction * 0.5));
      const shutChance = clamp(0.55 - reduction, 0.05, 0.9);
      const bribeCost = Math.round(clamp(coopFine * 0.6 + 1200, 2000, 22000));
      const lawyerCost = 4500 + s.tier * 900;
      const resistFine = Math.round(assetFine * 1.1 * fineMult);
      const resistChance = clamp(0.35 + defense.power / 320, 0.35, 0.8);
      return {
        kind, title: 'Police Raid', icon: '⛨', code: 'RAID',
        text: 'Officers with a warrant are searching every table, crate and vault. This is a full enforcement raid on your empire.',
        log: 'A police raid has begun on the warehouse.',
        options: [
          { id: 'cooperate', label: 'Cooperate fully', cost: 0, desc: `Pay $${coopFine.toLocaleString()} · lose 45% of stored goods · heat -8 · ${Math.round(shutChance * 100)}% chance the warehouse is sealed for ${coopShutdown}s.`, tone: 'neutral' },
          { id: 'bribe', label: 'Pay off the captain', cost: bribeCost, payNow: true, desc: `Pay $${bribeCost.toLocaleString()} · ${Math.round(clamp(0.58 + (cap && cap.recruited ? 0.06 : 0) + (cap ? cap.relationship : 0) * 0.001, 0, 0.9) * 100)}% chance the raid is called off. If refused: money lost, pay half the fine, lose 30% of goods, heat +9.`, tone: 'gold' },
          { id: 'lawyer', label: 'Lawyer counters the warrant', cost: lawyerCost, payNow: true, desc: `Pay $${lawyerCost.toLocaleString()} + $${Math.round(coopFine * 0.25).toLocaleString()} · lose only 15% of goods · no shutdown · heat -6.`, tone: 'blue' },
          { id: 'resist', label: 'Resist the raid', cost: 0, desc: `${Math.round(resistChance * 100)}% chance the raid collapses (no fine, lose 20% of goods, heat +8). Otherwise: heat +20, fine $${resistFine.toLocaleString()}, lose 55% of goods, 55% shutdown ${Math.round(90 + w * 12)}s, 30% chance an employee is arrested and a court case follows.${defense.power > 0 ? ` Crew and security defence ${defense.power} raises the chance.` : ' Build a guard post or hire crew to raise the chance.'}`, tone: 'danger' },
        ],
        meta: { ...meta, coopFine, coopShutdown, shutChance, bribeCost, lawyerCost, resistFine, resistChance, w },
      };
    }

    if (kind === 'stop') {
      const fine = Math.round((350 + w * 300 + s.tier * 150) * fineMult);
      const bribeCost = 700 + w * 450 + s.tier * 150;
      return {
        kind, title: 'Street Stop', icon: '◉', code: 'STOP',
        text: 'A patrol officer steps into your path, flashlight raised. They think they recognise you from a wanted notice.',
        log: 'A patrol officer stopped you in the city.',
        options: [
          { id: 'comply', label: 'Show ID and stay calm', cost: 0, desc: `Pay the on-the-spot fine of $${fine.toLocaleString()} · heat -3.`, tone: 'neutral' },
          { id: 'talk', label: 'Talk your way out', cost: 0, desc: '55% chance the officer buys your story (heat -2) · otherwise pay the fine and heat +5.', tone: 'blue' },
          { id: 'bribe', label: 'Slip them cash', cost: bribeCost, payNow: true, desc: `Offer $${bribeCost.toLocaleString()} · 65% chance they forget your face · if refused: pay the fine and heat +9.`, tone: 'gold' },
          { id: 'flee', label: 'Run for the alleys', cost: 0, desc: `45% chance to escape (heat +4) · otherwise heat +14, fine $${Math.round(fine * 1.5).toLocaleString()} and 22% chance of detention.`, tone: 'danger' },
        ],
        meta: { ...meta, fine, bribeCost, w },
      };
    }

    if (kind === 'court') {
      const sev = meta.severity || 0;
      const fineBase = Math.round((1800 * (1 + sev * 0.9) + w * 800 + s.tier * 600) * (warning ? 0.85 : 1) * (hasPerk(s, 'downtown') ? 0.8 : 1));
      const settle = Math.round(fineBase * clamp(1 - relJudge * 0.28 - relPros * 0.22 - (cap && cap.recruited ? 0.08 : 0), 0.3, 1));
      const winChance = clamp(0.3 + relJudge * 0.3 + relPros * 0.25 - sev * 0.08 + (meta.lawyer ? 0.08 : 0), 0.06, 0.74);
      const jailBase = Math.round(36 + sev * 26 + w * 7 + s.tier * 3);
      const jailContest = Math.round(jailBase * clamp(1 - relJudge * 0.3 - relPros * 0.2, 0.35, 1));
      const bribeCost = Math.round(2600 + sev * 1800 + w * 600 + s.tier * 400);
      const bribeChance = clamp(0.34 + relJudge * 0.42 + relPros * 0.28 + (judge && judge.recruited ? 0.08 : 0) + (s.courtFavor > 0 ? 0.06 : 0), 0.2, 0.93);
      const fineContest = Math.round(fineBase * 0.3);
      return {
        kind, title: 'Court Hearing', icon: '§', code: 'COURT',
        text: `Case: ${meta.reason || 'Criminal charges'}. The prosecutor reads the charges while the judge watches you over thin glasses.`,
        log: `Court hearing opened: ${meta.reason || 'criminal charges'}.`,
        options: [
          { id: 'settle', label: 'Pay the settlement', cost: 0, desc: `Pay $${settle.toLocaleString()} · case closed · no jail time · heat -12.`, tone: 'neutral' },
          { id: 'contest', label: 'Contest the charges', cost: 0, desc: `${Math.round((1 - winChance) * 100)}% risk of ${jailContest}s jail + $${fineContest.toLocaleString()} fine · ${Math.round(winChance * 100)}% chance of acquittal (heat -18). ${s.courtFavor > 0 ? 'Your court favor adds +16% and is used up.' : 'No court favor available.'}`, tone: 'blue' },
          { id: 'bribe_court', label: 'Buy the verdict', cost: bribeCost, payNow: true, desc: `Send $${bribeCost.toLocaleString()} to the judge's chamber · ${Math.round(bribeChance * 100)}% chance the case is dismissed (heat -20) · if it fails: ${jailContest}s jail and $${fineContest.toLocaleString()} fine.`, tone: 'gold' },
        ],
        meta: { ...meta, settle, bribeCost, jailContest, winChance, bribeChance, fineContest },
      };
    }
    return null;
  },

  applyJail(seconds, reason) {
    const s = this.state;
    seconds = Math.max(8, Math.round(seconds));
    s.jailUntil = Math.max(s.jailUntil || 0, this.simTime + seconds);
    s.jailReason = reason || 'In custody';
    if (this.player.inVehicle) this.exitVehicle();
    if (this.mode === 'explore') this.setMode('build');
    this.addLog(`You are held for ${seconds}s: ${s.jailReason}.`, 'danger');
    this.emit('state:major');
  },

  // =========================================================================
  // Enforcement resolution
  // =========================================================================
  resolveEnforcement(optionId) {
    const s = this.state;
    const e = s.pendingEnforcement;
    if (!e) return;
    const meta = e.meta || {}, kind = e.kind;
    const fin = this.finance || computeFinance(s, this.simTime);
    const lines = [];
    let tone = 'info', sound = 'cash';
    const pay = (amt) => {
      amt = Math.round(amt || 0);
      if (amt <= 0) return 0;
      // A bill never pushes cash below zero. Any unpaid part is waived.
      const avail = Math.max(0, s.cash) + Math.max(0, s.bank);
      const paid = Math.min(amt, Math.round(avail));
      let left = paid;
      const c = Math.min(Math.max(0, s.cash), left); s.cash -= c; left -= c;
      if (left > 0) { const b = Math.min(Math.max(0, s.bank), left); s.bank -= b; left -= b; }
      if (s.dayStats) s.dayStats.spent += paid;
      return paid;
    };
    // Pay a bill and return the text for how much was paid.
    const payTxt = (amt) => {
      const full = Math.round(amt || 0), paid = pay(full);
      return paid >= full ? `$${full.toLocaleString()}` : `$${paid.toLocaleString()} of $${full.toLocaleString()}`;
    };
    const loseStock = (pct) => { for (const k of Object.keys(s.stock)) s.stock[k] = Math.max(0, Math.floor((s.stock[k] || 0) * (1 - pct))); };
    const cap = s.officials.find((o) => o.id === 'hale');
    const vega = s.officials.find((o) => o.id === 'vega');
    const thorne = s.officials.find((o) => o.id === 'thorne');
    const reduction = clamp(fin.raidReduction || 0, 0, 0.8);
    const w = wantedLevel(s.heat);

    if (kind === 'inspection') {
      if (optionId === 'bribe') {
        const bribeTxt = payTxt(meta.bribeCost);
        const chance = 0.68 + (cap && cap.recruited ? 0.05 : 0);
        if (Math.random() < chance) {
          this.addHeat(-3); s.stats.bribes++; s.tutorial.bribe = true;
          if (vega) vega.relationship = clamp(vega.relationship + 3, 0, 100);
          lines.push('The officer pockets the envelope and signs off on a clean inspection.');
          lines.push('Heat -3. The team walks back out through the loading gate.'); tone = 'good'; sound = 'cash';
        } else {
          const fineTxt = payTxt(meta.coopFine); this.addHeat(9);
          if (vega) vega.relationship = clamp(vega.relationship - 4, 0, 100);
          lines.push('The officer refuses the envelope and writes you up for attempted bribery.');
          lines.push(`Bribe ${bribeTxt} lost · fine ${fineTxt} paid · heat +9.`); tone = 'danger'; sound = 'alert';
        }
      } else if (optionId === 'lawyer') {
        if (this.canPay(meta.lawyerCost)) {
          const lawTxt = payTxt(meta.lawyerCost), redTxt = payTxt(Math.round(meta.coopFine * 0.2)); this.addHeat(-4);
          lines.push('Your lawyer arrives in ten minutes flat and finds three problems with the paperwork.');
          lines.push(`Lawyer ${lawTxt} + reduced fine ${redTxt} · heat -4.`); tone = 'good';
        } else {
          const fineTxt = payTxt(meta.coopFine); this.addHeat(5);
          lines.push(`You could not reach a lawyer in time. Fine ${fineTxt} paid · heat +5.`); tone = 'warn'; sound = 'alert';
        }
      } else if (optionId === 'refuse') {
        const warned = s.warningUntil > this.simTime;
        this.addHeat(warned ? 9 : 12);
        lines.push('You stand in the doorway and tell them to come back with a warrant. Your crew lines up behind you.');
        lines.push(`Heat +${warned ? 9 : 12}. The officers leave slowly, memorising every face.`);
        if (!warned) {
          const follow = meta.raidFollow ?? 0.65;
          if (Math.random() < follow) {
            this.runtime.forceRaid = true;
            this.nextPoliceAt = Math.min(this.nextPoliceAt || 9999, this.simTime + 14);
            lines.push('They will return with a raid team very soon.');
          } else {
            lines.push('Your crew holds the gate line. No raid team is called.');
            this.runtime.cheerUntil = this.simTime + 2.4;
          }
        }
        tone = 'warn'; sound = 'alert';
      } else {
        const coopTxt = payTxt(meta.coopFine); this.addHeat(5); s.stats.raidsSurvived = (s.stats.raidsSurvived || 0) + 0;
        lines.push('You let the officers walk through every aisle. They take photos and leave a fine.');
        lines.push(`Fine ${coopTxt} paid · heat +5. No shutdown.`); tone = 'info';
      }
      s.inspection = null;
      this.dismissGateOfficers();
    } else if (kind === 'raid') {
      if (optionId === 'bribe') {
        const bribeTxt = payTxt(meta.bribeCost);
        const chance = clamp(0.58 + (cap && cap.recruited ? 0.06 : 0) + (cap ? cap.relationship : 0) * 0.001, 0, 0.9);
        if (Math.random() < chance) {
          this.addHeat(-4); s.stats.bribes++; s.tutorial.bribe = true;
          if (cap) cap.relationship = clamp(cap.relationship + 4, 0, 100);
          lines.push('A quiet word from the captain turns the raid team around at the gate.');
          lines.push(`Paid ${bribeTxt} · heat -4 · no goods lost.`); tone = 'good'; sound = 'cash';
        } else {
          const halfTxt = payTxt(Math.round(meta.coopFine * 0.5)); loseStock(0.3); this.addHeat(9);
          if (cap) cap.relationship = clamp(cap.relationship - 4, 0, 100);
          lines.push('The captain takes the money, then lets the team search anyway.');
          lines.push(`Lost ${bribeTxt} and ${halfTxt} · 30% of stored goods seized · heat +9.`); tone = 'danger'; sound = 'alert';
        }
      } else if (optionId === 'lawyer') {
        if (this.canPay(meta.lawyerCost)) {
          const lawTxt = payTxt(meta.lawyerCost), qTxt = payTxt(Math.round(meta.coopFine * 0.25)); loseStock(0.15); this.addHeat(-6);
          lines.push('Your lawyer tears the warrant apart on a technicality and keeps the search brief.');
          lines.push(`Lawyer ${lawTxt} + fine ${qTxt} · 15% of goods lost · no shutdown · heat -6.`); tone = 'good';
        } else {
          pay(meta.coopFine); loseStock(0.45); this.addHeat(-8);
          if (Math.random() < meta.shutChance) this.startShutdown(meta.coopShutdown, 'Raid shutdown');
          lines.push('No lawyer is available. The raid runs its full course.'); tone = 'danger'; sound = 'alert';
        }
      } else if (optionId === 'resist') {
        const resistChance = meta.resistChance ?? 0.35;
        if (Math.random() < resistChance) {
          loseStock(0.2); this.addHeat(8); s.stats.raidsSurvived = (s.stats.raidsSurvived || 0) + 1;
          s.rep.feared = clamp(s.rep.feared + 2, 0, 100);
          this.runtime.cheerUntil = this.simTime + 2.6;
          lines.push('Your crew floods the aisles and forces the raid team into a chaotic retreat.');
          lines.push('The raid collapses. 20% of stored goods lost · heat +8 · no fine.'); tone = 'good'; sound = 'good';
        } else {
          const resistTxt = payTxt(meta.resistFine); loseStock(0.55); this.addHeat(20);
          s.rep.feared = clamp(s.rep.feared + 1, 0, 100);
          lines.push('The raid team overwhelms your crew and takes control of the floor.');
          lines.push(`Fine ${resistTxt} · 55% of stored goods seized · heat +20.`);
          if (Math.random() < 0.55) {
            const secs = Math.round(90 + w * 12);
            this.startShutdown(secs, 'Armed resistance');
            lines.push(`The warehouse is sealed for ${secs}s.`);
          }
          const avail = s.employees.filter((emp) => isEmployeeAvailable(emp, this.simTime));
          if (avail.length && Math.random() < 0.3) {
            const emp = pick(avail);
            emp.detainedUntil = this.simTime + randRange(120, 200); emp.assignedTo = null;
            lines.push(`${emp.name} was arrested at the scene and is held by police.`);
          }
          s.pendingCourt = { reason: 'Armed resistance during a police raid', severity: 1 + (w >= 4 ? 1 : 0), at: this.simTime + 45, lawyer: true };
          lines.push('A court date is set in 45 seconds.');
          tone = 'danger'; sound = 'alert';
        }
      } else {
        const coopTxt = payTxt(meta.coopFine); loseStock(0.45); this.addHeat(-8); s.stats.raidsSurvived = (s.stats.raidsSurvived || 0) + 1;
        lines.push('You let the raid run its course and keep your hands visible.');
        lines.push(`Fine ${coopTxt} paid · 45% of stored goods seized · heat -8.`);
        if (Math.random() < meta.shutChance) {
          this.startShutdown(meta.coopShutdown, 'Raid shutdown');
          lines.push(`The warehouse is sealed for ${meta.coopShutdown}s.`); tone = 'warn'; sound = 'alert';
        } else { lines.push('The inspectors leave without sealing the warehouse.'); tone = 'warn'; }
      }
      s.inspection = null; this.dismissGateOfficers();
    } else if (kind === 'stop') {
      if (optionId === 'bribe') {
        const bribeTxt = payTxt(meta.bribeCost);
        const chance = 0.65 + (vega ? clamp(vega.relationship / 100, 0, 1) * 0.08 : 0);
        if (Math.random() < chance) {
          this.addHeat(-2); s.stats.bribes++; s.tutorial.bribe = true;
          if (vega) vega.relationship = clamp(vega.relationship + 2, 0, 100);
          lines.push('The officer counts the bills without looking up and waves you on.');
          lines.push(`Paid ${bribeTxt} · heat -2.`); tone = 'good'; sound = 'cash';
        } else {
          const fineTxt = payTxt(meta.fine); this.addHeat(9);
          if (vega) vega.relationship = clamp(vega.relationship - 3, 0, 100);
          lines.push('The officer writes you up for bribery and adds the fine on top.');
          lines.push(`Fine ${fineTxt} paid · heat +9.`); tone = 'danger'; sound = 'alert';
        }
      } else if (optionId === 'talk') {
        const chance = clamp(0.55 + s.rep.respected * 0.0015 + s.rep.connected * 0.001, 0.3, 0.8);
        if (Math.random() < chance) {
          this.addHeat(-2);
          lines.push('You keep your hands out of your pockets and tell a very calm story.');
          lines.push('The officer buys it and walks away. Heat -2.'); tone = 'good';
        } else {
          const fineTxt = payTxt(meta.fine); this.addHeat(5);
          lines.push('The officer does not believe a word of it and writes a ticket.');
          lines.push(`Fine ${fineTxt} paid · heat +5.`); tone = 'warn';
        }
      } else if (optionId === 'flee') {
        if (Math.random() < 0.45) {
          this.addHeat(4);
          lines.push('You duck through a delivery yard and lose the flashlight in the dark.');
          lines.push('Escaped · heat +4.'); tone = 'good'; sound = 'good';
        } else {
          const fleeTxt = payTxt(Math.round(meta.fine * 1.5)); this.addHeat(14);
          lines.push('Two more patrol cars cut off the alley before you reach the corner.');
          lines.push(`Caught · heat +14 · fine ${fleeTxt} paid.`);
          if (Math.random() < 0.22) {
            this.applyJail(70, 'Detained at the precinct');
            lines.push('You are held at the precinct for 70s.');
          }
          tone = 'danger'; sound = 'alert';
        }
      } else {
        const fineTxt = payTxt(meta.fine); this.addHeat(-3);
        lines.push('You hand over your ID and answer every question in a flat voice.');
        lines.push(`Fine ${fineTxt} paid · heat -3.`); tone = 'info';
      }
    } else if (kind === 'court') {
      if (optionId === 'contest') {
        let win = meta.winChance || 0;
        if (s.courtFavor > 0) {
          s.courtFavor -= 1;
          win += 0.16;
          lines.push('You call in a Court Favor. The judge owes you one.');
        }
        if (Math.random() < clamp(win, 0, 0.97)) {
          this.addHeat(-18); s.rep.respected = clamp(s.rep.respected + 2, 0, 100);
          lines.push('Your lawyer finds the hole in the case and the judge dismisses the charges.');
          lines.push('Acquitted · heat -18 · no fine.'); tone = 'good'; sound = 'good';
          s.stats.raidsSurvived = (s.stats.raidsSurvived || 0) + 1;
        } else {
          const fineTxt = payTxt(meta.fineContest); this.applyJail(meta.jailContest, 'Court sentence'); this.addHeat(4);
          lines.push('The jury returns in under an hour. The judge gives you the full sentence.');
          lines.push(`Jailed for ${meta.jailContest}s · fine ${fineTxt} paid · heat +4.`); tone = 'danger'; sound = 'alert';
        }
      } else if (optionId === 'bribe_court') {
        const bribeTxt = payTxt(meta.bribeCost);
        if (Math.random() < meta.bribeChance) {
          this.addHeat(-20); s.stats.bribes++; s.tutorial.bribe = true;
          if (thorne) thorne.relationship = clamp(thorne.relationship + 5, 0, 100);
          s.rep.connected = clamp(s.rep.connected + 2, 0, 100);
          lines.push('The judge calls a recess, then returns and strikes the case from the record.');
          lines.push(`Paid ${bribeTxt} · case dismissed · heat -20.`); tone = 'good'; sound = 'cash';
        } else {
          const fineTxt = payTxt(meta.fineContest); this.applyJail(meta.jailContest, 'Court sentence'); this.addHeat(6);
          if (thorne) { thorne.relationship = clamp(thorne.relationship - 6, 0, 100); thorne.suspicion = clamp(thorne.suspicion + 10, 0, 100); }
          lines.push('The judge is insulted by the offer and throws the book at you.');
          lines.push(`Jailed for ${meta.jailContest}s · fine ${fineTxt} paid · heat +6.`); tone = 'danger'; sound = 'alert';
        }
      } else {
        const settleTxt = payTxt(meta.settle); this.addHeat(-12);
        if (thorne) thorne.relationship = clamp(thorne.relationship + 1, 0, 100);
        lines.push('You pay the settlement before the hearing begins. The clerk stamps the file closed.');
        lines.push(`Paid ${settleTxt} · no jail time · heat -12.`); tone = 'info'; sound = 'cash';
      }
      s.pendingCourt = null;
    } else {
      if (meta.coopFine !== undefined) { const fineTxt = payTxt(meta.coopFine); lines.push(`Fine ${fineTxt} paid.`); }
    }

    s.pendingEnforcement = null;
    this.nextPoliceAt = this.simTime + (kind === 'court' ? randRange(55, 85) : randRange(42, 72));
    this.autoAssign(false); this.refreshEmployeeVisibility();
    this.finance = computeFinance(s, this.simTime);
    s.stats.raidsSurvived = s.stats.raidsSurvived || 0;
    for (const ln of lines) this.addLog(ln, tone === 'danger' ? 'danger' : tone === 'good' ? 'money' : 'warn');
    this.addLog(`${e.title} resolved.`, 'info');
    this.lastEnforcementResult = { kind, title: e.title, lines, tone };
    this.toast(lines[0] || `${e.title} resolved.`, tone === 'danger' ? 'danger' : tone === 'good' ? 'good' : 'info');
    this.emit('enforcement:result', this.lastEnforcementResult);
    this.emit('sound', sound);
    this.emit('state:major');
  },

  // =========================================================================
  // Heist resolution (wall-clock based; runs in sim and while offline)
  // =========================================================================
  resolveHeist(h, silent = false) {
    const s = this.state;
    const mission = findMission(s, h.missionId);
    if (!mission) {
      // The job is gone (for example a removed contract). Release the crew so they are not stuck.
      for (const id of (h.crewIds || [])) { const e = s.employees.find((x) => x.id === id); if (e) e.heistId = null; }
      s.activeHeists = s.activeHeists.filter((x) => x.id !== h.id);
      this.refreshEmployeeVisibility(); this.autoAssign(false);
      return null;
    }
    const diff = HEIST_DIFFICULTIES.find((d) => d.id === h.diffId) || HEIST_DIFFICULTIES[1];
    const crew = (h.crewIds || []).map((id) => s.employees.find((e) => e.id === id)).filter(Boolean);
    const names = crew.map((e) => e.name);
    const chance = clamp((h.chance ?? 50) / 100, 0.04, 0.95);
    const roll = Math.random();
    const districtId = h.districtId || HEIST_DISTRICTS[mission.id] || 'commercial';
    const target = s.districts.find((d) => d.id === districtId);
    const lo = mission.reward[0], hi = mission.reward[1];
    const xpGain = Math.round(18 + mission.security * 7 + mission.tier * 9 + (diff.id === 'loud' ? 4 : 0));
    const pay = (amt) => {
      amt = Math.round(amt || 0); if (amt <= 0) return 0;
      // A failed job never pushes cash below zero. Any unpaid part is waived.
      const avail = Math.max(0, s.cash) + Math.max(0, s.bank);
      const paid = Math.min(amt, Math.round(avail));
      let left = paid;
      const c = Math.min(Math.max(0, s.cash), left); s.cash -= c; left -= c;
      if (left > 0) { const b = Math.min(Math.max(0, s.bank), left); s.bank -= b; left -= b; }
      return paid;
    };
    let result = 'fail', reward = 0, loss = 0, heat = 0;
    const lines = [], caught = [], hurt = [], rankUps = [];
    let tone = 'info';

    if (roll < chance) {
      result = 'success';
      reward = Math.round(randRange(lo, hi) * diff.rewardMult * (1 + clamp(s.rep.feared, 0, 100) / 100 * 0.08) * (hasPerk(s, 'wealthy') ? 1.08 : 1));
      s.cash += reward;
      s.stats.lifetimeEarned += reward; s.stats.runEarned += reward; s.stats.heistsWon++;
      if (s.dayStats) { s.dayStats.earned += reward; s.dayStats.heistsWon += 1; }
      heat = mission.heat * diff.heatMult * 0.9;
      this.addHeat(heat);
      s.rep.feared = clamp(s.rep.feared + 2 + (diff.id === 'loud' ? 2 : 0), 0, 100);
      s.rep.respected = clamp(s.rep.respected + 1, 0, 100);
      if (target) {
        target.player = clamp(target.player + 5 + (diff.id === 'loud' ? 3 : 1), 0, 100);
        target.rival = clamp(target.rival - 2, 0, 100);
        const trv = target.rivalId ? s.rivals.find((r) => r.id === target.rivalId) : null;
        if (trv) trv.grudge = clamp((trv.grudge || 0) + 8, 0, 100);
      }
      for (const e of crew) {
        e.xp = (e.xp || 0) + Math.round(xpGain * (e.trait === 'learner' ? 1.25 : 1));
        e.loyalty = clamp(e.loyalty + randInt(2, 5), 0, 100);
        e.morale = clamp(e.morale + randInt(4, 8), 0, 100);
        while (e.xp >= 100 && (e.rank || 0) < 7) {
          e.xp -= 100; e.rank = (e.rank || 0) + 1;
          e.salary = Math.round(e.salary * 1.14);
          rankUps.push(`${e.name} earned a promotion to ${RANKS[e.rank].name}.`);
        }
        e.xp = clamp(e.xp, 0, 100);
      }
      lines.push(`${mission.name} was a clean success.`);
      lines.push(`The crew brought back +$${reward.toLocaleString()} · heat +${Math.round(heat)}.`);
      for (const r of rankUps) lines.push(r);
      tone = 'good';
    } else if (roll < chance + 0.10) {
      result = 'partial';
      reward = Math.round(randRange(lo, hi) * diff.rewardMult * 0.38 * (hasPerk(s, 'wealthy') ? 1.08 : 1));
      s.cash += reward;
      s.stats.lifetimeEarned += reward; s.stats.runEarned += reward; s.stats.heistsWon++;
      if (s.dayStats) { s.dayStats.earned += reward; s.dayStats.heistsWon += 1; }
      heat = mission.heat * diff.heatMult * 0.75;
      this.addHeat(heat);
      s.rep.feared = clamp(s.rep.feared + 1, 0, 100);
      if (target) {
        target.player = clamp(target.player + 2, 0, 100);
        const trv = target.rivalId ? s.rivals.find((r) => r.id === target.rivalId) : null;
        if (trv) trv.grudge = clamp((trv.grudge || 0) + 3, 0, 100);
      }
      for (const e of crew) {
        e.xp = clamp((e.xp || 0) + Math.round(xpGain * 0.5 * (e.trait === 'learner' ? 1.25 : 1)), 0, 100);
        e.loyalty = clamp(e.loyalty - 1, 0, 100);
        e.morale = clamp(e.morale - 2, 0, 100);
        if (Math.random() < 0.3) {
          e.injuredUntil = this.simTime + hurtDuration(s, randRange(45, 85));
          hurt.push(e.name);
        }
      }
      lines.push(`${mission.name} went sideways. The crew escaped with only part of the take.`);
      lines.push(`Partial payout +$${reward.toLocaleString()} · heat +${Math.round(heat)}.`);
      if (hurt.length) lines.push(`${hurt.join(', ')} took a knock and is laying low for a while.`);
      tone = 'warn';
    } else {
      result = 'fail';
      loss = Math.round(clamp(randRange(lo, hi) * 0.07 * diff.costMult + 450 + mission.tier * 550, 600, 18000));
      const paidLoss = pay(loss);
      const unpaidLoss = loss - paidLoss;
      if (s.dayStats) { s.dayStats.spent += paidLoss; s.dayStats.heistsFailed += 1; }
      heat = mission.heat * diff.heatMult * 1.35 + 4;
      this.addHeat(heat);
      s.stats.heistsFailed++;
      s.rep.feared = clamp(s.rep.feared - 2, 0, 100);
      s.rep.respected = clamp(s.rep.respected - 1, 0, 100);
      if (target) target.player = clamp(target.player - 2, 0, 100);
      const catchChance = clamp(0.26 + mission.security * 0.05 + (diff.id === 'loud' ? 0.08 : 0), 0.1, 0.7);
      for (const e of crew) {
        e.xp = clamp((e.xp || 0) + Math.round(xpGain * 0.35 * (e.trait === 'learner' ? 1.25 : 1)), 0, 100);
        e.loyalty = clamp(e.loyalty - randInt(1, 3), 0, 100);
        e.morale = clamp(e.morale - randInt(4, 8), 0, 100);
        if (Math.random() < catchChance) {
          e.injuredUntil = this.simTime + hurtDuration(s, randRange(110, 200));
          caught.push(e.name);
        }
      }
      lines.push(`${mission.name} failed. The crew barely got out.`);
      lines.push(`Legal fees and lost equipment cost $${paidLoss.toLocaleString()}${unpaidLoss > 0 ? ` ($${unpaidLoss.toLocaleString()} unpaid)` : ''} · heat +${Math.round(heat)}.`);
      if (caught.length) {
        lines.push(`Picked up by police: ${caught.join(', ')}. They are laying low for a while.`);
        this.addHeat(caught.length * 4);
      }
      tone = 'danger';
    }

    for (const e of crew) { e.heistId = null; e.assignedTo = null; }
    // Consequences: loud jobs bring police attention sooner; arrested crew go to court.
    if (result !== 'fail') {
      const soon = this.simTime + (diff.id === 'loud' ? randRange(14, 22) : randRange(24, 36));
      this.nextPoliceAt = Math.min(this.nextPoliceAt || 9999, soon);
      lines.push('The job made noise. Police attention rises and the next patrol check comes sooner.');
    } else if (caught.length && !s.pendingCourt) {
      s.pendingCourt = { reason: `Arrested crew from the failed ${mission.name} job`, severity: caught.length >= 2 ? 2 : 1, at: this.simTime + 40, lawyer: false };
      lines.push('A court date is set in 40 seconds for the arrested crew.');
    }
    // Visible return: a getaway car drives back to the dock, then crew walks in with the loot.
    const ids = [...new Set([...(h.crewIds || []), ...crew.map((e) => e.id)])];
    const loot = result !== 'fail';
    this.clearHeistCars(ids);
    if (silent) {
      for (const id of ids) this.resetHeistActor(id, loot, ids);
    } else {
      for (const id of ids) {
        const actor = this.employeeActors.get(id);
        if (actor) { actor.state = 'heistGone'; actor.char.group.visible = false; actor.carried = false; actor.haul = null; actor.transit = null; actor.defending = false; }
      }
      // The getaway car drives home. A patrol car may chase it: fast cars get away more often.
      this.spawnHeistCar('return', ids, { loot, reward: result === 'fail' ? 0 : reward, chase: true, chaseChance: heistEscapeChance(s, diff, h.crewIds || []) });
    }
    // A contract is used up when its crew comes back. The board refills on the next day.
    if (mission.templateId) s.contracts = (s.contracts || []).filter((c) => c.id !== mission.id);
    h.resolved = true;
    h.result = { result, reward, loss, names, caught, at: Date.now() };
    s.activeHeists = s.activeHeists.filter((x) => x.id !== h.id);
    const out = {
      result, missionId: mission.id, missionName: mission.name, diffName: diff.name,
      reward, loss, heat: Math.round(heat), names, caught, hurt, lines, at: Date.now(), code: mission.code, color: mission.color,
    };
    s.lastHeistResult = out;
    this.refreshEmployeeVisibility();
    this.autoAssign(false);
    this.finance = computeFinance(s, this.simTime);
    this.emit('state:major');
    if (!silent) {
      for (const ln of lines) this.addLog(ln, result === 'fail' ? 'danger' : result === 'partial' ? 'warn' : 'money');
      const tag = result === 'success' ? 'SUCCESS' : result === 'partial' ? 'PARTIAL' : 'FAILED';
      this.toast(`${mission.name}: ${tag}${reward ? ` +$${reward.toLocaleString()}` : ''}${loss ? ` -$${loss.toLocaleString()}` : ''}`, tone === 'danger' ? 'danger' : tone === 'good' ? 'good' : 'warn');
      this.emit('sound', result === 'fail' ? 'heistFail' : 'heistWin');
      this.emit('heist:result', out);
    }
    return out;
  },
};
