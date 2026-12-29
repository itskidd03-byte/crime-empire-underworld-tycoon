import * as THREE from 'three';
import {
  CATALOG, CATALOG_BY_ID, EXPANSIONS, QUALITY_PRESETS, SAVE_KEY, LAYOUT_KEY, LOFT_Y,
  VEHICLE_BY_ID, clamp, uid, fmtTime, pick, randRange,
} from './data.js';
import { initAssets, MAT, TEX } from './assets.js';
import { createWorld, WEATHER_INFO } from './world.js';
import { buildCity } from './city.js';
import {
  makeItemModel, Character, randomLook, playerLook, makeVehicle, B, CY, SP, OCTA, flatMat, plate,
} from './models.js';
import { createInitialState, normalizeState, makeEmployee, makeCandidate } from './state.js';
import {
  warehouseBounds, placementConflicts, footprint, itemBaseY, obbOverlap, isUniqueOwned,
  itemUnlocked, computeFinance, wantedInfo, wantedLevel, heistChance, heistRoomPlaced,
  isEmployeeAvailable, onAnyDeck, heatGainMult, floorY, warehouseFloors, warehouseViewRadius,
} from './logic.js';
import { simMethods } from './sim.js';
import { actionMethods } from './actions.js';

const UP = new THREE.Vector3(0, 1, 0);

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.listeners = {};
    this.mode = 'build';
    this.selectedId = null;
    this.placing = null;
    this.ghost = null;
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x4ee6c0, transparent: true, opacity: 0.58, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.itemMeshes = new Map();
    this.employeeActors = new Map();
    this.vehicleViews = new Map();
    this.keys = new Set();
    this.touchInput = { x: 0, y: 0, run: false };
    this.padMove = { x: 0, y: 0 };
    this.padPrev = [];
    this.ptr = { down: false, id: null, button: 0, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: 0, pan: false, type: 'mouse', downTime: 0 };
    this.touches = new Map();
    this.pinch = { active: false, dist: 0, cx: 0, cy: 0 };
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this._plane = new THREE.Plane(UP, 0);
    this._v3 = new THREE.Vector3();
    this._v2 = new THREE.Vector2();

    // ---- load / create state before choosing renderer quality ----
    const rawSaved = this.readSavedRaw();
    const isTouch = (typeof window !== 'undefined') && (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
    const ua = (typeof navigator !== 'undefined') ? navigator.userAgent : '';
    const mobile = isTouch && /Android|iPhone|iPad|Mobile/i.test(ua);
    const autoQuality = mobile ? 'medium' : 'high';
    const savedQuality = rawSaved && rawSaved.settings && rawSaved.settings.quality;
    const qKey = (savedQuality && QUALITY_PRESETS[savedQuality]) ? savedQuality : autoQuality;
    this.state = rawSaved ? normalizeState(rawSaved, qKey) : createInitialState(qKey);
    if (!QUALITY_PRESETS[this.state.settings.quality]) this.state.settings.quality = autoQuality;
    this.qualityKey = this.state.settings.quality;
    this.quality = QUALITY_PRESETS[this.qualityKey];
    this.isTouch = isTouch;
    this.mobile = mobile;

    this.simTime = this.state.elapsed || 0;
    this.clockMin = this.state.clock ?? 16 * 60;
    this.day = this.state.day || 1;
    this.time = 0;
    this.weather = 'clear';
    this.weatherUntil = this.simTime + randRange(130, 240);
    this.pendingCinematic = null;
    this.offlineSummary = null;
    this.lastFrame = 0;
    this.fpsAvg = 60; this.lowFpsTime = 0; this.autoTuned = false;
    this.hudSpeed = 0; this.hudVehicle = null; this.nearVehicle = null;
    this.vehiclePassenger = null; this.vehicleDriver = null;
    this.cityChaseCooldown = 0; this.lastDragTime = -100; this.dragCooldown = 0;
    this.finance = computeFinance(this.state, this.simTime);
    this.runtime = {
      peds: [], traffic: [], police: [], policeCars: [], gate: [], rain: null, lastRivalAttack: -999,
      stockAcc: 0, raiseAcc: 0, rivalAcc: 0, betrayalAcc: 0, createdAt: 0,
    };
    this.player = {
      pos: new THREE.Vector3(0, 0, 8), heading: 0, speed: 0, inVehicle: null, char: null, group: null,
    };
    this.cam = { target: new THREE.Vector3(0, 0.9, -0.5), yaw: -0.62, pitch: 0.96, radius: 52 };
    this.exp = { yaw: Math.PI + 0.22, pitch: 0.36, radius: 7.2, target: new THREE.Vector3(0, 1.4, 8) };
    this.selRing = null;
    this.savedOnce = false;
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------
  on(evt, fn) {
    if (!this.listeners[evt]) this.listeners[evt] = [];
    this.listeners[evt].push(fn);
    return () => { this.listeners[evt] = (this.listeners[evt] || []).filter((f) => f !== fn); };
  }
  emit(evt, data) {
    const arr = this.listeners[evt];
    if (arr) for (const fn of [...arr]) { try { fn(data); } catch (err) { console.error('[listener ' + evt + ']', err); } }
    const any = this.listeners['*'];
    if (any) for (const fn of [...any]) { try { fn(evt, data); } catch (err) { console.error(err); } }
  }
  toast(text, kind = 'info') { this.emit('toast', { text, kind }); }
  addLog(text, kind = 'info') {
    const entry = { text, kind, t: this.simTime, day: this.day };
    this.state.log.unshift(entry);
    if (this.state.log.length > 50) this.state.log.length = 50;
    this.emit('log', entry);
  }

  readSavedRaw() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) { console.warn('Could not read save', err); return null; }
  }

  // -------------------------------------------------------------------------
  // Init
  // -------------------------------------------------------------------------
  async init() {
    const q = this.quality;
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: q.label !== 'Low', powerPreference: 'high-performance', alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.shadowMap.enabled = !!q.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;
    initAssets(renderer);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 760);
    this.world = createWorld(this.scene, renderer, q);
    this.city = buildCity();
    this.scene.add(this.city.group);

    this.itemRoot = new THREE.Group(); this.itemRoot.name = 'Items'; this.scene.add(this.itemRoot);
    this.actorRoot = new THREE.Group(); this.actorRoot.name = 'Actors'; this.scene.add(this.actorRoot);
    this.employeeRoot = new THREE.Group(); this.employeeRoot.name = 'Employees'; this.scene.add(this.employeeRoot);
    this.vehicleRoot = new THREE.Group(); this.vehicleRoot.name = 'Vehicles'; this.scene.add(this.vehicleRoot);
    this.fxRoot = new THREE.Group(); this.fxRoot.name = 'FX'; this.scene.add(this.fxRoot);
    this.ghostRoot = new THREE.Group(); this.scene.add(this.ghostRoot);

    this.setupActors();
    this.applyOfflineProgress();
    this.syncAllWorld();
    this.bindInput();
    this.world.applyAtmosphere({ hour: this.clockMin / 60, weather: this.weather, city: this.city });
    this.updateCamera(0, true);

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('beforeunload', () => { this.saveGame(false, true); });
    return this;
  }

  afterUI() {
    // tell the UI about any offline report and unresolved heists
    if (this.offlineSummary) this.emit('offline', this.offlineSummary);
    if (this.state.activeHeists.some((h) => !h.resolved)) this.emit('heist:resume');
    if (this.state.pendingEnforcement) this.emit('enforcement:open', this.state.pendingEnforcement);
  }

  run() {
    this.lastFrame = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      const raw = Math.min(0.1, Math.max(0.0001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      const dt = Math.min(0.05, raw);
      this.time += dt;
      try {
        this.update(dt, raw);
      } catch (err) {
        console.error('Game update error', err);
        this._errCount = (this._errCount || 0) + 1;
        if (this._errCount < 4) this.toast('Runtime error: ' + (err.message || err), 'error');
      }
    };
    requestAnimationFrame(loop);
  }

  onResize() {
    if (!this.renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  // -------------------------------------------------------------------------
  // Actor + world factory
  // -------------------------------------------------------------------------
  setupActors() {
    // player character
    const pchar = new Character({ look: playerLook(), player: true, rankIndex: 5, detail: 'high' });
    this.player.char = pchar; this.player.group = pchar.group;
    this.player.group.position.copy(this.player.pos);
    this.scene.add(this.player.group);
    this.setupCityActors();
  }

  rebuildWarehouseShell() {
    const b = warehouseBounds(this.state);
    this.world.rebuildShell(b, warehouseFloors(this.state));
    this.buildBounds = b;
  }

  centerOfWarehouse() {
    const b = warehouseBounds(this.state);
    return new THREE.Vector3((b.xMin + b.xMax) / 2, 0, (b.zMin + b.zMax) / 2);
  }

  syncAllWorld() {
    this.simTime = this.state.elapsed || this.simTime;
    this.day = this.state.day || this.day;
    this.clockMin = this.state.clock ?? this.clockMin;
    this.rebuildWarehouseShell();
    this.rebuildAllItems();
    this.syncEmployeeActors(true);
    this.syncVehicleViews(true);
    // reset player to warehouse floor
    this.state.activeVehicleId = null;
    this.player.inVehicle = null;
    this.player.pos.set(0, 0, 8.5); this.player.heading = 0;
    if (this.player.group) { this.player.group.visible = true; this.player.group.position.copy(this.player.pos); this.player.group.rotation.y = 0; }
    this.player.char.setMode('idle');
    this.vehicleDriver = null; this.vehiclePassenger = null;
    const c = this.centerOfWarehouse();
    this.cam.target.set(c.x, 0.9, c.z + 0.4);
    this.cam.radius = warehouseViewRadius(this.state);
    this.refreshEmployeeVisibility();
    this.finance = computeFinance(this.state, this.simTime);
    this.updateSelectionRing();
  }

  // -------------------------------------------------------------------------
  // Item mesh syncing
  // -------------------------------------------------------------------------
  rebuildAllItems() {
    for (const entry of this.itemMeshes.values()) {
      this.itemRoot.remove(entry.group);
      entry.group.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    }
    this.itemMeshes.clear();
    for (const item of this.state.items) this.addItemMesh(item);
  }

  addItemMesh(item) {
    const def = CATALOG_BY_ID[item.type];
    if (!def) return null;
    const group = makeItemModel(def);
    group.userData.itemUid = item.uid;
    this.itemRoot.add(group);
    const entry = { group, def, item, pips: null, lastLevel: 0 };
    this.itemMeshes.set(item.uid, entry);
    this.applyItemTransform(entry);
    this.applyItemPips(entry);
    return entry;
  }

  applyItemTransform(entry) {
    const { group, def, item } = entry;
    if (def.platform) group.position.set(item.x, 0, item.z);
    else group.position.set(item.x, itemBaseY(item, def), item.z);
    group.rotation.y = item.rot || 0;
    group.visible = true;
  }

  applyItemPips(entry) {
    if (entry.pips) { entry.group.remove(entry.pips); entry.pips = null; }
    const lvl = entry.item.levelUp || 1;
    if (lvl <= 1) return;
    const g = new THREE.Group();
    for (let i = 0; i < lvl - 1; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), MAT.goldGlow);
      const { def } = entry;
      const topY = def.platform ? LOFT_Y + (def.h || 0.3) + 0.55 : (def.h || 1.5) + 0.32;
      m.position.set(-(def.w / 2) + 0.4 + i * 0.3, topY, (def.d / 2) - 0.3);
      m.rotation.y = Math.PI / 4; m.castShadow = false;
      g.add(m);
    }
    entry.group.add(g); entry.pips = g; entry.lastLevel = lvl;
  }

  refreshItemVisual(uid) {
    const entry = this.itemMeshes.get(uid);
    if (!entry) return;
    const item = this.state.items.find((it) => it.uid === uid);
    if (!item) return;
    entry.item = item;
    this.applyItemTransform(entry);
    this.applyItemPips(entry);
  }

  removeItemMesh(uid) {
    const entry = this.itemMeshes.get(uid);
    if (!entry) return;
    this.itemRoot.remove(entry.group);
    entry.group.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    this.itemMeshes.delete(uid);
  }

  // -------------------------------------------------------------------------
  // Employee actors
  // -------------------------------------------------------------------------
  makeEmployeeActor(e) {
    const char = new Character({ look: e.look || randomLook(), rankIndex: e.rank || 0, detail: 'high' });
    const pos = new THREE.Vector3(randRange(-4, 4), 0, randRange(10.5, 13));
    char.group.position.copy(pos);
    char.setMode('idle');
    this.employeeRoot.add(char.group);
    return {
      id: e.id, char, pos, level: 0, state: 'idle', target: null, wait: 0, timer: randRange(0, 3),
      haul: null, carried: false, mode: 'idle', rank: e.rank || 0, transit: null, heistId: null,
      lastSeenAvailable: true,
    };
  }

  syncEmployeeActors(force = false) {
    const ids = new Set(this.state.employees.map((e) => e.id));
    for (const [id, actor] of this.employeeActors) {
      if (!ids.has(id)) {
        this.employeeRoot.remove(actor.char.group);
        this.employeeActors.delete(id);
      }
    }
    for (const e of this.state.employees) {
      let actor = this.employeeActors.get(e.id);
      if (!actor || force || actor.rank !== (e.rank || 0)) {
        if (actor) this.employeeRoot.remove(actor.char.group);
        actor = this.makeEmployeeActor(e);
        this.employeeActors.set(e.id, actor);
      }
    }
  }

  refreshEmployeeVisibility() {
    for (const e of this.state.employees) {
      const actor = this.employeeActors.get(e.id);
      if (!actor) continue;
      const unavailable = !!e.heistId || (e.injuredUntil || 0) > this.simTime || (e.detainedUntil || 0) > this.simTime;
      const onHeistStage = actor.state === 'heistOut' || actor.state === 'heistGone';
      if (unavailable) {
        if (!onHeistStage) {
          actor.char.group.visible = false;
          actor.state = 'away'; actor.carried = false; actor.transit = null;
        }
      } else if (actor.state === 'heistGone' || actor.state === 'heistBack') {
        // Returning from a heist. Wait for the getaway car; do not reset.
      } else if (!actor.lastSeenAvailable || actor.state === 'away') {
        if (actor.state === 'away') {
          actor.pos.set(randRange(-4, 4), 0, randRange(10.5, 12.5));
          actor.level = 0; actor.transit = null;
        }
        actor.char.group.visible = true;
        actor.state = 'idle'; actor.timer = randRange(0.2, 1.2);
      }
      actor.lastSeenAvailable = !unavailable;
    }
  }

  // -------------------------------------------------------------------------
  // Vehicle views
  // -------------------------------------------------------------------------
  syncVehicleViews(force = false) {
    const ids = new Set(this.state.vehicles.map((v) => v.id));
    for (const [id, view] of this.vehicleViews) {
      if (!ids.has(id)) {
        this.vehicleRoot.remove(view.group);
        this.vehicleViews.delete(id);
      }
    }
    for (const v of this.state.vehicles) {
      let view = this.vehicleViews.get(v.id);
      if (!view || force || view.color !== v.color) {
        if (view) this.vehicleRoot.remove(view.group);
        const def = VEHICLE_BY_ID[v.type] || VEHICLE_BY_ID.starter;
        const { group, spins, steers } = makeVehicle(def, v.color);
        group.position.set(v.x, 0, v.z); group.rotation.y = v.rot || 0;
        this.vehicleRoot.add(group);
        view = { group, spins, steers, def, data: v, color: v.color };
        this.vehicleViews.set(v.id, view);
      }
      view.data = v;
      view.group.position.set(v.x, 0, v.z);
      view.group.rotation.y = v.rot || 0;
    }
  }

  // -------------------------------------------------------------------------
  // Selection + ghost helpers
  // -------------------------------------------------------------------------
  ensureSelectionRing() {
    if (this.selRing) return;
    const g = new THREE.Group();
    const mat = flatMat('#f0c15a');
    const mk = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), mat); m.position.set(x, 0, z); g.add(m); return m; };
    g.userData.edges = [mk(1, 0.09, 0, 0), mk(1, 0.09, 0, 0), mk(0.09, 1, 0, 0), mk(0.09, 1, 0, 0)];
    g.userData.mat = mat;
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.28), mat);
      g.add(c); g.userData['corner' + i] = c;
    }
    g.visible = false; this.scene.add(g); this.selRing = g;
  }

  updateSelectionRing() {
    this.ensureSelectionRing();
    const item = this.state.items.find((it) => it.uid === this.selectedId);
    if (!item || this.mode !== 'build') { this.selRing.visible = false; return; }
    const def = CATALOG_BY_ID[item.type];
    if (!def) { this.selRing.visible = false; return; }
    const g = this.selRing, pad = 0.24, w = def.w + pad, d = def.d + pad;
    const y = def.platform ? LOFT_Y + 0.1 : floorY(item.level) + 0.045;
    g.position.set(item.x, y, item.z); g.rotation.y = item.rot || 0;
    const [e0, e1, e2, e3] = g.userData.edges;
    e0.scale.set(w, 1, 1); e0.position.set(0, 0, d / 2);
    e1.scale.set(w, 1, 1); e1.position.set(0, 0, -d / 2);
    e2.scale.set(1, 1, d); e2.position.set(w / 2, 0, 0);
    e3.scale.set(1, 1, d); e3.position.set(-w / 2, 0, 0);
    g.userData.corner0.position.set(w / 2, 0.005, d / 2);
    g.userData.corner1.position.set(-w / 2, 0.005, d / 2);
    g.userData.corner2.position.set(w / 2, 0.005, -d / 2);
    g.userData.corner3.position.set(-w / 2, 0.005, -d / 2);
    g.visible = true;
    g.userData.mat = g.userData.mat;
  }

  selectItem(id) {
    if (this.placing) return;
    this.selectedId = id;
    this.updateSelectionRing();
    this.emit('selection', id ? this.selectedItemInfo() : null);
  }

  deselect() {
    if (this.selectedId) { this.selectedId = null; this.updateSelectionRing(); this.emit('selection', null); }
  }

  selectedItemInfo() {
    const item = this.state.items.find((it) => it.uid === this.selectedId);
    if (!item) return null;
    const def = CATALOG_BY_ID[item.type];
    if (!def) return null;
    const staff = this.state.employees.filter((e) => e.assignedTo === item.uid);
    const finRow = this.finance.breakdown.find((b) => b.uid === item.uid);
    return { item, def, staff, row: finRow || null, incomeMult: this.finance.incomeMult };
  }

  pickItemAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const targets = this.itemRoot.children.concat(this.world && this.world.slabs ? this.world.slabs : []);
    const hits = this.ray.intersectObjects(targets, true);
    for (const hit of hits) {
      let o = hit.object;
      // A floor deck hides anything below it.
      if (o && o.userData && o.userData.slab) return null;
      while (o && !o.userData.itemUid) o = o.parent;
      if (o && o.userData.itemUid) return o.userData.itemUid;
      return null;
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Placement system (signature mechanic)
  // -------------------------------------------------------------------------
  startPlacement(type, existingUid = null) {
    const def = CATALOG_BY_ID[type];
    if (!def) return;
    if (this.mode !== 'build') this.setMode('build', true);
    const existing = existingUid ? this.state.items.find((it) => it.uid === existingUid) : null;
    if (existingUid && !existing) return;
    if (!existing) {
      if (!itemUnlocked(def, this.state)) { this.toast(`${def.name} unlocks at prestige tier ${def.tier + 1}.`, 'warn'); this.emit('sound', 'error'); return; }
      if (isUniqueOwned(this.state, type)) { this.toast('You already own this room. Pick it up to move it.', 'warn'); return; }
      if (this.state.cash < def.price) { this.toast(`Not enough cash. ${def.name} costs $${def.price.toLocaleString()}.`, 'error'); this.emit('sound', 'error'); return; }
    }
    this.cancelPlacement(true);
    this.deselect();
    const preset = existing || null;
    const grid = 1.0;
    let x = preset ? preset.x : Math.round(this.cam.target.x / grid) * grid;
    let z = preset ? preset.z : Math.round(this.cam.target.z / grid) * grid;
    let rot = preset ? (preset.rot || 0) : 0;
    let y = preset ? (preset.y || 0) : (def.elev || 0);
    let level = preset ? (preset.level || 0) : 0;
    // center of view is a good initial hint for new items
    if (!preset) { x = Math.round(this.cam.target.x); z = Math.round(this.cam.target.z); }
    const group = makeItemModel(def);
    group.traverse((o) => {
      if (o.isMesh) {
        o.material = this.ghostMat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 8;
      }
    });
    group.visible = true;
    this.ghostRoot.add(group);
    // hologram footprint plane/outline
    const outMat = new THREE.LineBasicMaterial({ color: 0x4ee6c0, transparent: true, opacity: 0.9 });
    const hw = def.w / 2 + 0.1, hd = def.d / 2 + 0.1;
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-hw, 0, -hd), new THREE.Vector3(hw, 0, -hd), new THREE.Vector3(hw, 0, hd),
      new THREE.Vector3(-hw, 0, hd), new THREE.Vector3(-hw, 0, -hd),
    ]);
    const outline = new THREE.Line(geo, outMat);
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(def.w + 0.2, def.d + 0.2), new THREE.MeshBasicMaterial({ color: 0x4ee6c0, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    fill.rotation.x = -Math.PI / 2;
    const marker = new THREE.Group(); marker.add(outline); marker.add(fill); this.ghostRoot.add(marker);
    this.ghost = { group, outline, fill, outlineMat: outMat, marker, def };
    this.placing = {
      type, def, existingUid: existingUid || null, isNew: !existingUid,
      x, z, rot, y, level, valid: false, conflicts: null, reasons: [], overlap: false, cost: existingUid ? 0 : def.price,
      grid,
    };
    if (existing) {
      const entry = this.itemMeshes.get(existingUid);
      if (entry) entry.group.visible = false;
    }
    this.emit('placement', this.placing);
    this.updateGhostAt(x, z);
  }

  cancelPlacement(silent = false) {
    if (!this.placing) return;
    if (this.placing.existingUid) {
      const entry = this.itemMeshes.get(this.placing.existingUid);
      if (entry) entry.group.visible = true;
    }
    if (this.ghost) {
      this.ghostRoot.remove(this.ghost.group); this.ghostRoot.remove(this.ghost.marker);
      this.ghost.group.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
      this.ghost.outline.geometry.dispose(); this.ghost.outlineMat.dispose();
      if (this.ghost.fill.geometry) this.ghost.fill.geometry.dispose();
      if (this.ghost.fill.material) this.ghost.fill.material.dispose();
      this.ghost = null;
    }
    this.placing = null;
    if (!silent) this.emit('placement', null);
  }

  snapToOtherItems(x, z, def, rot, existingUid) {
    const ex = footprint(def, rot).ex, ez = footprint(def, rot).ez;
    let best = { x, z, dx: 0.8, dz: 0.8 };
    for (const it of this.state.items) {
      if (it.uid === existingUid) continue;
      const od = CATALOG_BY_ID[it.type];
      if (!od || od.platform || od.noCollide || def.platform) continue;
      if ((it.level || 0) !== (this.placing.level || 0)) continue;
      const of = footprint(od, it.rot);
      const xOptions = [it.x - of.ex - ex - 0.03, it.x + of.ex + ex + 0.03];
      const zOptions = [it.z - of.ez - ez - 0.03, it.z + of.ez + ez + 0.03];
      if (Math.abs(z - it.z) < of.ez + ez + 0.35) {
        for (const ox of xOptions) { const d = Math.abs(x - ox); if (d < best.dx) best = { x: ox, z, dx: d, dz: best.dz }; }
      }
      if (Math.abs(x - it.x) < of.ex + ex + 0.35) {
        for (const oz of zOptions) { const d = Math.abs(z - oz); if (d < best.dz) best = { x: best.x, z: oz, dx: best.dx, dz: d }; }
      }
    }
    return best;
  }

  updateGhostAt(worldX, worldZ) {
    const pl = this.placing;
    if (!pl) return false;
    const def = pl.def;
    const s = this.state.settings;
    let x = worldX, z = worldZ;
    if (s.gridSnap) {
      const step = 1.0;
      x = Math.round(x / step) * step; z = Math.round(z / step) * step;
    } else if (s.snapObjects && !def.platform) {
      const snap = this.snapToOtherItems(x, z, def, pl.rot, pl.existingUid);
      x = snap.x; z = snap.z;
    }
    // clamp within the warehouse shell
    const b = warehouseBounds(this.state);
    const f = footprint(def, pl.rot);
    const minX = b.xMin + f.ex + 0.15, maxX = b.xMax - f.ex - 0.15;
    const minZ = b.zMin + f.ez + 0.15, maxZ = b.zMax - f.ez - 0.2;
    x = clamp(x, Math.min(minX, maxX), Math.max(minX, maxX));
    z = clamp(z, Math.min(minZ, maxZ), Math.max(minZ, maxZ));
    const cand = { uid: pl.existingUid, x, z, rot: pl.rot, level: pl.level, y: pl.y };
    const warnings = placementConflicts(this.state, cand, def, { ignoreCollision: true });
    const strict = placementConflicts(this.state, cand, def, { ignoreCollision: !!s.freePlacement });
    const affordable = !pl.isNew || this.state.cash >= def.price;
    pl.x = x; pl.z = z; pl.conflicts = strict; pl.overlap = strict.overlaps.length > 0;
    const reasons = [];
    if (warnings.bounds) reasons.push('Outside warehouse bounds');
    if (warnings.needDeck) reasons.push(pl.level === 1 ? 'Upper items need a Loft Deck beneath them, or build Floor 2 in Real Estate' : `Build Floor ${pl.level + 1} in Real Estate first`);
    if (warnings.outsideDeck) reasons.push('Build a Staircase or Elevator to use upper floors');
    if (strict.overlaps.length > 0) reasons.push(s.freePlacement ? 'Overlap warning' : 'Overlaps another object');
    if (!affordable) reasons.push('Not enough cash');
    pl.reasons = reasons;
    pl.valid = reasons.length === 0;
    // ghost pose + colour
    const baseY = def.platform ? 0 : floorY(pl.level) + pl.y;
    const g = this.ghost;
    g.group.position.set(x, baseY, z); g.group.rotation.y = pl.rot;
    const ringY = (def.platform ? LOFT_Y : floorY(pl.level)) + 0.04;
    g.marker.position.set(x, ringY, z); g.marker.rotation.y = pl.rot;
    const col = !pl.valid ? 0xff3349 : pl.overlap ? 0xffb13b : 0x4ee6c0;
    this.ghostMat.color.setHex(col);
    g.outlineMat.color.setHex(col); g.outlineMat.opacity = 0.95;
    g.fill.material.color.setHex(col);
    this.emit('placement', pl);
    return pl.valid;
  }

  moveGhostBy(dx, dz) {
    const pl = this.placing;
    if (!pl) return;
    const step = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 0.25 : 1.0;
    this.updateGhostAt(pl.x + dx * step, pl.z + dz * step);
  }

  rotateGhost(delta) {
    const pl = this.placing;
    if (!pl) return;
    pl.rot = (pl.rot + delta + Math.PI * 4) % (Math.PI * 2);
    this.updateGhostAt(pl.x, pl.z);
    this.emit('sound', 'tick');
  }

  adjustGhostHeight(delta) {
    const pl = this.placing;
    if (!pl) return;
    if (!pl.def.heightAdjust) { this.toast('This object sits on the floor. Only wall, decor and ceiling items can change height.', 'info'); return; }
    const maxY = pl.level > 0 ? 2.6 : 6.4 - (pl.def.h || 0.5);
    pl.y = clamp(Math.round((pl.y + delta) * 100) / 100, 0, maxY);
    this.updateGhostAt(pl.x, pl.z);
  }

  toggleGhostLevel() {
    const pl = this.placing;
    if (!pl) return;
    if (pl.def.platform || pl.def.levelAccess) { this.toast('Loft Decks and level access structures must sit on the ground level.', 'info'); return; }
    const stories = warehouseFloors(this.state);
    // A 1-story warehouse still offers the old UPPER (loft deck) mode.
    const top = Math.max(1, stories - 1);
    pl.level = ((pl.level || 0) + 1) % (top + 1);
    pl.y = Math.min(pl.y, pl.level > 0 ? 2.6 : pl.y);
    this.updateGhostAt(pl.x, pl.z);
    if (pl.level === 0) this.toast('Placing on GROUND floor.', 'info');
    else if (stories > 1) this.toast(`Placing on FLOOR ${pl.level + 1} of ${stories} (+${floorY(pl.level)} m).`, 'info');
    else this.toast('Placing on UPPER level (+4 m). Needs a Loft Deck and level access.', 'info');
  }

  updateGhostFromPointer(clientX, clientY) {
    const pl = this.placing;
    if (!pl) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const planeY = floorY(pl.level);
    this._plane.set(UP, -planeY);
    const hit = this.ray.ray.intersectPlane(this._plane, this._v3);
    if (!hit) return false;
    return this.updateGhostAt(this._v3.x, this._v3.z);
  }

  confirmPlacement() {
    const pl = this.placing;
    if (!pl) return false;
    this.updateGhostAt(pl.x, pl.z);
    if (!pl.valid) {
      this.toast(pl.reasons[0] || 'Cannot place here.', 'error');
      this.emit('sound', 'error');
      return false;
    }
    const def = pl.def;
    let item;
    if (pl.isNew) {
      if (this.state.cash < def.price) { this.toast('Not enough cash.', 'error'); return false; }
      this.state.cash -= def.price;
      item = {
        uid: uid('it'), type: pl.type, x: pl.x, y: pl.y, z: pl.z, rot: pl.rot, level: pl.level,
        levelUp: 1, active: true, style: 0,
      };
      this.state.items.push(item);
      this.addItemMesh(item);
      this.state.stats.itemsPlaced = (this.state.stats.itemsPlaced || 0) + 1;
      if (def.kind === 'station' || def.kind === 'room' || def.cat === 'other') this.state.tutorial.station = true;
      this.addLog(`Placed ${def.name} for $${def.price.toLocaleString()}.`, 'build');
      this.toast(`${def.name} placed.`, 'success');
      this.emit('sound', 'place');
    } else {
      item = this.state.items.find((it) => it.uid === pl.existingUid);
      if (!item) { this.cancelPlacement(); return false; }
      item.x = pl.x; item.z = pl.z; item.rot = pl.rot; item.y = pl.y; item.level = pl.level;
      this.cancelPlacement(true);
      this.refreshItemVisual(item.uid);
      this.toast(`${def.name} moved.`, 'success');
      // re-show & re-place ghost state cleanup done in cancelPlacement; ensure mesh is visible
      const entry = this.itemMeshes.get(item.uid); if (entry) entry.group.visible = true;
      this.addLog(`Moved ${def.name}.`, 'build');
      this.emit('sound', 'place');
    }
    // cleanup ghost without touching mesh
    this.cancelPlacement(true);
    this.autoAssign();
    this.selectedId = item.uid;
    this.finance = computeFinance(this.state, this.simTime);
    this.updateSelectionRing();
    this.emit('selection', this.selectedItemInfo());
    this.emit('state:major');
    if (this.state.tutorial.station && !this.state.tutorial.staffed) {
      const anyStaffed = this.state.items.some((it) => {
        const d = CATALOG_BY_ID[it.type];
        return d && d.staff > 0 && this.state.employees.some((e) => e.assignedTo === it.uid && isEmployeeAvailable(e, this.simTime));
      });
      if (anyStaffed) this.state.tutorial.staffed = true;
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Input: mouse, touch, keyboard, gamepad
  // -------------------------------------------------------------------------
  bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    c.addEventListener('pointermove', (e) => this.onPointerMove(e));
    c.addEventListener('pointerup', (e) => this.onPointerUp(e));
    c.addEventListener('pointercancel', (e) => this.onPointerCancel(e));
    c.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('blur', () => { this.keys.clear(); this.touchInput.x = 0; this.touchInput.y = 0; this.touchInput.run = false; this.ptr.down = false; });
    window.addEventListener('gamepadconnected', () => this.toast('Controller connected. Left stick: move / pan · Right stick: camera · Y: build mode · A: confirm.', 'info'));
  }

  isTypingTarget(e) {
    const t = e.target;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  setJoystick(x, y) { this.touchInput.x = x; this.touchInput.y = y; }
  setTouchRun(v) { this.touchInput.run = !!v; }

  startPinch() {
    const pts = [...this.touches.values()];
    if (pts.length < 2) return;
    this.pinch.active = true;
    this.pinch.dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    this.pinch.cx = (pts[0].x + pts[1].x) / 2; this.pinch.cy = (pts[0].y + pts[1].y) / 2;
    this.ptr.down = false;
  }

  onPinchMove() {
    const pts = [...this.touches.values()];
    if (pts.length < 2) return;
    const dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    const cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
    const factor = this.pinch.dist / dist;
    if (this.mode === 'build') {
      this.cam.radius = clamp(this.cam.radius * factor, 12, 95);
      this.panBuild(cx - this.pinch.cx, cy - this.pinch.cy);
    } else {
      this.exp.radius = clamp(this.exp.radius * factor, 3.4, 12.5);
      this.orbitExplore((cx - this.pinch.cx) * 0.55, (cy - this.pinch.cy) * 0.55);
    }
    this.pinch.dist = dist; this.pinch.cx = cx; this.pinch.cy = cy;
  }

  onPointerDown(e) {
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this.touches.size >= 2) { this.startPinch(); return; }
    }
    if (this.ptr.down) return;
    const button = e.pointerType === 'touch' ? 0 : e.button;
    this.ptr = {
      down: true, id: e.pointerId, button,
      startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY,
      moved: 0, pan: button === 1 || button === 2, type: e.pointerType || 'mouse', downTime: performance.now(),
    };
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  onPointerMove(e) {
    if (e.pointerType === 'touch') {
      if (this.touches.has(e.pointerId)) {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pinch.active && this.touches.size >= 2) { this.onPinchMove(); return; }
      }
    }
    if (!this.ptr.down) {
      if (this.mode === 'build' && this.placing && e.pointerType === 'mouse') this.updateGhostFromPointer(e.clientX, e.clientY);
      return;
    }
    if (e.pointerId !== this.ptr.id) return;
    const dx = e.clientX - this.ptr.lastX, dy = e.clientY - this.ptr.lastY;
    this.ptr.lastX = e.clientX; this.ptr.lastY = e.clientY;
    this.ptr.moved += Math.abs(dx) + Math.abs(dy);
    if (this.mode === 'build' && this.placing && this.ptr.type !== 'mouse') {
      this.updateGhostFromPointer(e.clientX, e.clientY);
      return;
    }
    if (this.ptr.moved > 4) {
      if (this.mode === 'build') {
        if (this.ptr.pan) this.panBuild(dx, dy);
        else if (!this.placing) this.orbitBuild(dx, dy);
      } else {
        this.orbitExplore(dx, dy);
      }
    }
  }

  onPointerUp(e) {
    if (e.pointerType === 'touch') {
      this.touches.delete(e.pointerId);
      if (this.touches.size < 2) this.pinch.active = false;
    }
    const p = this.ptr;
    const isThis = p.down && p.id === e.pointerId;
    const wasClick = isThis && p.moved < 8 && (performance.now() - p.downTime) < 700 && !this.pinch.active;
    if (isThis) { p.down = false; p.id = null; }
    try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (!wasClick || this.mode !== 'build') return;
    if (this.placing) {
      if (p.button === 2) { this.cancelPlacement(); return; }
      const ok = this.updateGhostFromPointer(e.clientX, e.clientY);
      if (ok) this.confirmPlacement(); else { this.toast((this.placing && this.placing.reasons[0]) || 'Cannot place here.', 'warn'); this.emit('sound', 'error'); }
    } else if (p.button === 0) {
      const uid = this.pickItemAt(e.clientX, e.clientY);
      if (uid) this.selectItem(uid); else this.deselect();
    } else if (p.button === 2) {
      this.deselect();
    }
  }

  onPointerCancel(e) {
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch.active = false;
    if (this.ptr.id === e.pointerId) { this.ptr.down = false; this.ptr.id = null; }
  }

  onWheel(e) {
    e.preventDefault();
    if (this.mode === 'build' && this.placing && e.shiftKey && this.placing.def.heightAdjust) {
      this.adjustGhostHeight(e.deltaY < 0 ? 0.25 : -0.25);
      return;
    }
    const k = e.deltaMode === 1 ? 28 : 1;
    if (this.mode === 'build') this.cam.radius = clamp(this.cam.radius + e.deltaY * k * 0.02, 12, 95);
    else this.exp.radius = clamp(this.exp.radius + e.deltaY * k * 0.006, 3.4, 12.5);
  }

  onKeyDown(e) {
    if (this.isTypingTarget(e)) return;
    this.keys.add(e.code);
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const first = !e.repeat;
    if (this.mode === 'build' && this.placing) {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        e.preventDefault();
        if (e.code === 'ArrowLeft') this.moveGhostBy(-1, 0);
        else if (e.code === 'ArrowRight') this.moveGhostBy(1, 0);
        else if (e.code === 'ArrowUp') this.moveGhostBy(0, -1);
        else if (e.code === 'ArrowDown') this.moveGhostBy(0, 1);
        return;
      }
      if (first) {
        switch (e.code) {
          case 'KeyR': this.rotateGhost(e.shiftKey ? -Math.PI / 12 : Math.PI / 12); return;
          case 'BracketLeft': case 'PageDown': this.adjustGhostHeight(-0.25); return;
          case 'BracketRight': case 'PageUp': this.adjustGhostHeight(0.25); return;
          case 'KeyL': this.toggleGhostLevel(); return;
          case 'Enter': this.confirmPlacement(); return;
          case 'KeyX': this.cancelPlacement(); return;
          case 'Escape': this.cancelPlacement(); this.emit('escape'); return;
        }
      }
      if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
      return;
    }
    if (!first) return;
    switch (e.code) {
      case 'Escape':
        if (this.selectedId) this.deselect();
        this.emit('escape');
        break;
      case 'KeyB': this.setMode(this.mode === 'build' ? 'explore' : 'build'); break;
      case 'KeyG': if (this.mode === 'build') this.toggleSetting('gridSnap'); break;
      case 'KeyH': if (this.mode === 'build') this.toggleSetting('freePlacement'); break;
      case 'KeyF': if (this.mode === 'explore') this.enterExitVehicle(); break;
      case 'KeyE': if (this.mode === 'explore') this.interact(); break;
      default: break;
    }
    if (this.mode === 'explore' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  }

  onKeyUp(e) { this.keys.delete(e.code); }

  pollGamepad(dt) {
    this.padMove.x = 0; this.padMove.y = 0; this.padRun = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    if (pads) for (const p of pads) if (p && p.connected) { pad = p; break; }
    if (!pad) { this.padPad = null; return; }
    if (this.padPad !== pad.index) { this.padPrev = []; this.padPad = pad.index; }
    const dz = (v) => Math.abs(v) < 0.17 ? 0 : v;
    const ax = dz(pad.axes[0] || 0), ay = dz(pad.axes[1] || 0), rx = dz(pad.axes[2] || 0), ry = dz(pad.axes[3] || 0);
    const pressed = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
    const just = (i) => pressed(i) && !this.padPrev[i];
    this.padRun = pressed(5) || pressed(7) || pressed(10);
    if (this.mode === 'explore') {
      this.padMove.x = ax; this.padMove.y = -ay;
      if (rx || ry) { this.exp.yaw -= rx * dt * 2.3 * (this.state.settings.sensitivity || 1); this.exp.pitch = clamp(this.exp.pitch + ry * dt * 1.6, 0.08, 1.25); this.lastDragTime = this.time; }
      if (just(0)) this.enterExitVehicle();
      if (just(1)) this.setMode('build');
      if (just(4)) this.exp.radius = clamp(this.exp.radius + 1.2, 3.4, 12.5);
      if (just(5)) this.exp.radius = clamp(this.exp.radius - 1.2, 3.4, 12.5);
    } else {
      if (Math.abs(ax) + Math.abs(ay) > 0.05) this.panBuild(ax * 420 * dt, -ay * 420 * dt);
      if (Math.abs(rx) + Math.abs(ry) > 0.05) this.orbitBuild(rx * dt * 190, ry * dt * 120);
      if (just(0)) { if (this.placing) this.confirmPlacement(); }
      if (just(1)) { if (this.placing) this.cancelPlacement(); else this.deselect(); }
      if (just(2)) this.rotateGhost(Math.PI / 12);
      if (just(3)) this.setMode('explore');
      if (just(4)) this.rotateGhost(-Math.PI / 12);
      if (just(5)) this.rotateGhost(Math.PI / 12);
      if (just(12)) this.adjustGhostHeight(0.25);
      if (just(13)) this.adjustGhostHeight(-0.25);
      if (just(9)) this.setMode('explore');
    }
    this.padPrev = pad.buttons.map((b) => !!b.pressed);
  }

  orbitBuild(dx, dy) {
    this.cam.yaw -= dx * 0.0052;
    this.cam.pitch = clamp(this.cam.pitch + dy * 0.0042, 0.38, 1.43);
  }

  panBuild(dx, dy) {
    const s = this.cam.radius * 0.00155 * (this.state.settings.sensitivity || 1);
    const rx = Math.cos(this.cam.yaw), rz = -Math.sin(this.cam.yaw);
    const fx = -Math.sin(this.cam.yaw), fz = -Math.cos(this.cam.yaw);
    const b = warehouseBounds(this.state);
    this.cam.target.x = clamp(this.cam.target.x - rx * dx * s + fx * dy * s * 0.85, b.xMin - 4, b.xMax + 4);
    this.cam.target.z = clamp(this.cam.target.z - rz * dx * s + fz * dy * s * 0.85, b.zMin - 4, 30);
  }

  orbitExplore(dx, dy) {
    const sens = this.state.settings.sensitivity || 1;
    this.exp.yaw -= dx * 0.0048 * sens;
    this.exp.pitch = clamp(this.exp.pitch + dy * 0.0036, 0.06, 1.25);
    this.lastDragTime = this.time;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    if (this.placing) this.cancelPlacement();
    if (mode === 'build') {
      if (this.player.inVehicle) this.exitVehicle();
      this.mode = 'build'; this.deselect(); this.selectedId = null;
      const c = this.centerOfWarehouse(); this.cam.target.set(c.x, 0.9, c.z + 0.4);
      this.exp.radius = 7.2;
      this.emit('mode', 'build');
      this.updateCamera(0, true);
    } else {
      this.mode = 'explore'; this.deselect(); this.selectedId = null;
      if (this.player.inVehicle) {
        const view = this.vehicleViews.get(this.player.inVehicle);
        if (view) { this.exp.yaw = (view.data.rot || 0) + Math.PI; this.exp.pitch = 0.34; this.exp.radius = 9.6; }
      } else {
        this.exp.yaw = Math.PI + 0.2; this.exp.pitch = 0.36; this.exp.radius = 7.2;
        this.exp.target.copy(this.player.pos).add(new THREE.Vector3(0, 1.4, 0));
      }
      this.lastDragTime = -100;
      this.emit('mode', 'explore');
      this.emit('sound', 'mode');
      this.updateCamera(0, true);
    }
  }

  toggleSetting(key) {
    if (!(key in this.state.settings)) return;
    this.state.settings[key] = !this.state.settings[key];
    this.emit('settings', this.state.settings);
    if (this.placing) this.updateGhostAt(this.placing.x, this.placing.z);
    if (key === 'gridSnap') this.toast(`Grid snapping ${this.state.settings.gridSnap ? 'ON' : 'OFF'}`, 'info');
    if (key === 'freePlacement') this.toast(`Free placement ${this.state.settings.freePlacement ? 'ON — overlaps allowed with warning' : 'OFF — collisions enforced'}`, 'info');
    this.emit('sound', 'tick');
  }

  // -------------------------------------------------------------------------
  // Frame update, camera, player + driving
  // -------------------------------------------------------------------------
  lerpAngle(a, b, t) {
    let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return a + d * t;
  }

  readMoveInput() {
    let x = 0, z = 0;
    if (this.mode === 'explore') {
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) z += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) z -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
      x += this.touchInput.x + this.padMove.x;
      z += this.touchInput.y + this.padMove.y;
    }
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchInput.run || this.padRun;
    return { mx: x, mz: z, run };
  }

  update(dt, raw) {
    this.pollGamepad(dt);
    this.tickSimulation(dt);
    const mv = this.readMoveInput();
    this.updatePlayer(dt, mv.mx, mv.mz, mv.run);
    this.updateCamera(dt);
    this.updateWeatherFX(dt);
    this.world.applyAtmosphere({ hour: (this.clockMin / 60) % 24, weather: this.weather, city: this.city });
    if (this.ghost && this.ghostMat) {
      this.ghostMat.opacity = 0.5 + Math.sin(this.time * 6.5) * 0.11;
      if (this.ghost.outlineMat) this.ghost.outlineMat.opacity = 0.7 + Math.sin(this.time * 5.2) * 0.25;
    }
    this.adaptQuality(raw);
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(dt, instant = false) {
    const cam = this.camera;
    if (!this._camTmp) { this._camTmp = new THREE.Vector3(); this._camTmp2 = new THREE.Vector3(); }
    if (this.mode === 'build') {
      const t = this.cam.target;
      const cp = Math.cos(this.cam.pitch), sp = Math.sin(this.cam.pitch);
      const desired = this._camTmp.set(
        t.x + Math.sin(this.cam.yaw) * cp * this.cam.radius,
        t.y + sp * this.cam.radius,
        t.z + Math.cos(this.cam.yaw) * cp * this.cam.radius
      );
      if (instant) cam.position.copy(desired); else cam.position.lerp(desired, 1 - Math.exp(-dt * 14));
      cam.lookAt(t.x, t.y, t.z);
      if (Math.abs(cam.fov - 46) > 0.05) { cam.fov = 46; cam.updateProjectionMatrix(); }
      return;
    }
    // explore / driving third-person camera
    if (this.player.inVehicle) {
      const view = this.vehicleViews.get(this.player.inVehicle);
      if (view) this._camTmp.set(view.data.x, 1.45, view.data.z);
      else this._camTmp.copy(this.exp.target);
    } else {
      this._camTmp.set(this.player.pos.x, 1.55, this.player.pos.z);
    }
    this.exp.target.lerp(this._camTmp, instant ? 1 : 1 - Math.exp(-dt * 11));
    const cp = Math.cos(this.exp.pitch), sp = Math.sin(this.exp.pitch);
    const desired = this._camTmp2.set(
      this.exp.target.x + Math.sin(this.exp.yaw) * cp * this.exp.radius,
      Math.max(0.55, this.exp.target.y + sp * this.exp.radius),
      this.exp.target.z + Math.cos(this.exp.yaw) * cp * this.exp.radius
    );
    if (instant) cam.position.copy(desired); else cam.position.lerp(desired, 1 - Math.exp(-dt * 10));
    cam.lookAt(this.exp.target.x, this.exp.target.y + 0.15, this.exp.target.z);
    const targetFov = this.player.inVehicle ? 50 + clamp(Math.abs(this.hudSpeed) / 34, 0, 1) * 8 : 47;
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
  }

  updatePlayer(dt, mx, mz, run) {
    const ch = this.player.char;
    if (this.mode !== 'explore') {
      // build mode: player idles; WASD pans, Q/E orbit, while not typing
      this.player.speed = 0;
      ch.setMode('idle'); ch.update(dt, this.time);
      const k = this.keys;
      let px = 0, pz = 0;
      if (k.has('KeyA')) px -= 1; if (k.has('KeyD')) px += 1; if (k.has('KeyW')) pz -= 1; if (k.has('KeyS')) pz += 1;
      if (px || pz) this.panBuild(px * 300 * dt, pz * 300 * dt);
      if (k.has('KeyQ')) this.cam.yaw += dt * 1.15;
      if (k.has('KeyE')) this.cam.yaw -= dt * 1.15;
      this.hudSpeed = 0; this.hudVehicle = null; this.nearVehicle = null;
      return;
    }
    if (this.player.inVehicle) { this.updateDriving(dt, mz, mx, run); return; }
    const locked = !!this.state.pendingEnforcement;
    const moveX = locked ? 0 : mx, moveZ = locked ? 0 : mz;
    const yaw = this.exp.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let dx = fx * moveZ + rx * moveX, dz = fz * moveZ + rz * moveX;
    const len = Math.hypot(dx, dz);
    if (len > 1) { dx /= len; dz /= len; }
    const moving = len > 0.04 && !locked;
    const sprint = run && moving;
    const targetSpeed = moving ? (sprint ? 6.1 : 3.55) : 0;
    this.player.speed += (targetSpeed - this.player.speed) * Math.min(1, dt * 12);
    if (moving) {
      const targetHeading = Math.atan2(dx, dz);
      this.player.heading = this.lerpAngle(this.player.heading, targetHeading, 1 - Math.exp(-dt * 13));
      const step = this.player.speed * dt;
      const nx = this.player.pos.x + dx * step, nz = this.player.pos.z + dz * step;
      if (!this.collidesWorld(nx, this.player.pos.z, 0.42) && Math.abs(nx) < 112) this.player.pos.x = nx;
      if (!this.collidesWorld(this.player.pos.x, nz, 0.42) && nz < 228 && nz > -42) this.player.pos.z = nz;
    }
    const carryPose = !moving && this.player.carryPoseUntil && this.time < this.player.carryPoseUntil;
    ch.setMode(moving ? (sprint ? 'run' : 'walk') : (carryPose ? 'carry' : 'idle'), this.player.speed || 1.6);
    ch.update(dt, this.time);
    this.player.group.position.copy(this.player.pos);
    this.player.group.rotation.y = this.player.heading;
    const near = this.nearestVehicle(3.3);
    this.nearVehicle = near ? near.view.def.name : null;
    this.hudSpeed = 0; this.hudVehicle = null;
  }

  collidesWorld(x, z, radius) {
    const b = warehouseBounds(this.state), T = 0.55, gh = 5;
    const rects = [
      [b.xMin - T, b.xMin + 0.05, b.zMin - T, b.zMax + T],
      [b.xMax - 0.05, b.xMax + T, b.zMin - T, b.zMax + T],
      [b.xMin - T, b.xMax + T, b.zMin - T, b.zMin + 0.05],
      [b.xMin - T, -gh, b.zMax - 0.05, b.zMax + T],
      [gh, b.xMax + T, b.zMax - 0.05, b.zMax + T],
      [-gh - 0.85, -gh + 0.05, b.zMax - 0.45, b.zMax + 0.72],
      [gh - 0.05, gh + 0.85, b.zMax - 0.45, b.zMax + 0.72],
    ];
    for (const r of rects) {
      if (x > r[0] - radius && x < r[1] + radius && z > r[2] - radius && z < r[3] + radius) return true;
    }
    const cols = this.city ? this.city.colliders : [];
    for (const c of cols) {
      if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) return true;
    }
    return false;
  }

  nearestVehicle(maxDist = 3.4) {
    let best = null;
    for (const view of this.vehicleViews.values()) {
      const d = view.data;
      const dist = Math.hypot(d.x - this.player.pos.x, d.z - this.player.pos.z);
      if (dist <= maxDist && (!best || dist < best.dist)) best = { view, dist };
    }
    return best;
  }

  // Player position on the street. While driving, the player rides in the vehicle.
  explorePos() {
    if (this.player.inVehicle) {
      const view = this.vehicleViews.get(this.player.inVehicle);
      if (view && view.data) return view.data;
    }
    return this.player.pos;
  }

  interact() {
    if (this.mode !== 'explore') return;
    if (this.player.inVehicle) return;
    const s = this.state;
    const crew = this.runtime.streetCrew;
    const pp = this.explorePos();
    if (crew && crew.thugs && crew.thugs.length && Math.hypot(pp.x - crew.center.x, pp.z - crew.center.z) < 5.2) {
      // A rival attack event in this district: fight the rival crew in person.
      const ev = s.pendingEvent;
      if (ev && ev.type === 'rival_attack' && ev.data && ev.data.districtId === crew.districtId) {
        if (!ev.joined) ev.joined = true;
        this.resolveEvent('defend');
      } else this.pushTerritory(crew.districtId);
      return;
    }
    // Carry one crate of stock to a station shelf.
    const spot = this.nearestShelfSpot ? this.nearestShelfSpot(3.8) : null;
    if (spot) { this.restockStation(spot.item.uid); return; }
    const near = this.nearestVehicle(3.4);
    if (near) { this.enterVehicle(near.view.data.id); return; }
    // Talk to a person on the street.
    if (this.nearestStreetPed && this.nearestStreetPed(3.2)) { this.tryStreetRecruit(); return; }
    this.toast('Nothing nearby. Look for a car, a shop or a person on the street.', 'info');
  }

  enterExitVehicle() {
    if (this.player.inVehicle) this.exitVehicle();
    else {
      const near = this.nearestVehicle(3.6);
      if (near) this.enterVehicle(near.view.data.id);
      else this.toast('No vehicle close enough. Walk to a car or summon one from the VEHICLES menu.', 'info');
    }
  }

  enterVehicle(id) {
    const view = this.vehicleViews.get(id);
    if (!view) return;
    const v = view.data;
    if (typeof v.speed !== 'number') v.speed = 0;
    this.player.inVehicle = id;
    this.state.activeVehicleId = id;
    this.player.group.visible = false;
    // stop any earlier vehicle
    for (const other of this.state.vehicles) if (other.id !== id) other.speed = 0;
    this.attachDriverFigure(view);
    this.exp.yaw = (v.rot || 0) + Math.PI; this.exp.pitch = 0.34; this.exp.radius = 9.6;
    this.lastDragTime = -100;
    this.exp.target.set(v.x, 1.45, v.z);
    this.emit('vehicle:change', id);
    this.toast(`Driving the ${view.def.name}. W/S accelerate · A/D steer · Space handbrake · F exit.`, 'info');
    this.emit('sound', 'engine');
  }

  makeSeatedChar(look, rankIndex, mode = 'drive', scale = 0.72) {
    const c = new Character({ look, detail: 'low', rankIndex: rankIndex || 0 });
    c.group.scale.setScalar(scale);
    c.setMode(mode); c.baseY = mode === 'drive' ? -0.36 : -0.36;
    c.update(0.016, this.time);
    return c;
  }

  attachDriverFigure(view) {
    this.removeVehicleFigures();
    const spec = view.group.userData.spec;
    const cabZ = spec ? spec.cabZ : -0.2;
    const dchar = this.makeSeatedChar(playerLook(), 5, 'drive', 0.72);
    const dw = new THREE.Group(); dw.position.set(-0.4, 0.22, cabZ + 0.1); dw.add(dchar.group); view.group.add(dw);
    this.vehicleDriver = { wrapper: dw, char: dchar, parent: view.group };
    const e = this.state.employees.find((x) => x.id === this.state.rideAlongId);
    if (e && isEmployeeAvailable(e, this.simTime) && this.employeeActors.has(e.id)) {
      const pchar = this.makeSeatedChar(e.look || randomLook(), e.rank || 0, 'drive', 0.7);
      const pw = new THREE.Group(); pw.position.set(0.42, 0.22, cabZ + 0.1); pw.add(pchar.group); view.group.add(pw);
      this.vehiclePassenger = { wrapper: pw, char: pchar, parent: view.group, empId: e.id };
      const actor = this.employeeActors.get(e.id);
      actor.char.group.visible = false; actor.state = 'passenger'; actor.carried = false;
    }
  }

  removeVehicleFigures() {
    for (const fig of [this.vehicleDriver, this.vehiclePassenger]) {
      if (fig && fig.parent) fig.parent.remove(fig.wrapper);
    }
    this.vehicleDriver = null; this.vehiclePassenger = null;
  }

  exitVehicle() {
    const id = this.player.inVehicle;
    if (!id) return;
    const view = this.vehicleViews.get(id);
    const v = view ? view.data : null;
    const passId = this.vehiclePassenger ? this.vehiclePassenger.empId : null;
    this.removeVehicleFigures();
    if (v) { v.speed = 0; const rot = v.rot || 0; const spec = view.group.userData.spec || { W: 1.9 }; const W = spec.W || 1.9;
      const rx = Math.cos(rot), rz = -Math.sin(rot);
      const candidates = [[v.x + rx * (W / 2 + 0.85), v.z + rz * (W / 2 + 0.85)], [v.x - rx * (W / 2 + 0.85), v.z - rz * (W / 2 + 0.85)], [v.x - Math.sin(rot) * 2.6, v.z - Math.cos(rot) * 2.6]];
      let spot = candidates[0];
      for (const c of candidates) if (!this.collidesWorld(c[0], c[1], 0.42)) { spot = c; break; }
      this.player.pos.set(spot[0], 0, spot[1]);
      this.player.heading = rot;
      this.player.speed = 0;
      if (passId) {
        const actor = this.employeeActors.get(passId);
        if (actor) {
          const p2 = candidates.find((c) => Math.hypot(c[0] - spot[0], c[1] - spot[1]) > 0.6) || spot;
          actor.pos.set(p2[0], 0, p2[1]); actor.level = 0; actor.char.group.visible = true; actor.state = 'idle'; actor.timer = 1.0;
          actor.char.group.position.copy(actor.pos);
        }
      }
    }
    this.player.inVehicle = null;
    this.state.activeVehicleId = null;
    this.player.group.visible = true;
    this.player.group.position.copy(this.player.pos);
    this.player.group.rotation.y = this.player.heading;
    this.player.char.setMode('idle');
    this.hudSpeed = 0; this.hudVehicle = null;
    this.exp.pitch = 0.36; this.exp.radius = 7.2;
    this.exp.target.set(this.player.pos.x, 1.55, this.player.pos.z);
    this.lastDragTime = -100;
    this.emit('vehicle:change', null);
  }

  updateDriving(dt, throttle, steer, run) {
    const id = this.player.inVehicle;
    const view = this.vehicleViews.get(id);
    if (!view) { this.exitVehicle(); return; }
    const v = view.data, def = view.def;
    const up = v.upgrades || {};
    const maxSpeed = def.speed * (1 + 0.1 * (up.engine || 0));
    const accel = def.accel * (1 + 0.08 * (up.engine || 0) + 0.12 * (up.turbo || 0));
    const handling = def.handling * (1 + 0.1 * (up.tires || 0));
    let speed = v.speed || 0;
    const braking = this.keys.has('Space');
    if (braking) {
      speed -= Math.sign(speed) * Math.min(Math.abs(speed), 26 * dt);
    } else if (throttle > 0.08) {
      speed += accel * throttle * dt * (1 - clamp(speed / maxSpeed, 0, 1) * 0.62);
    } else if (throttle < -0.08) {
      speed += throttle * accel * 0.62 * dt * (speed > 0 ? 1.5 : 1);
    } else {
      speed *= Math.exp(-1.15 * dt);
    }
    if (Math.abs(speed) < 0.04) speed = 0;
    speed = clamp(speed, -maxSpeed * 0.42, maxSpeed);
    const sp = Math.abs(speed);
    const steerAmt = steer * handling * dt * Math.sign(speed || 1) * clamp(sp / 9, 0.32, 1.28);
    if (sp > 0.2) v.rot = (v.rot || 0) + steerAmt;
    const hx = Math.sin(v.rot), hz = Math.cos(v.rot);
    const r = typeRadius(view.def);
    const nx = v.x + hx * speed * dt, nz = v.z + hz * speed * dt;
    if (!this.collidesWorld(nx, v.z, r) && Math.abs(nx) < 111) v.x = nx; else speed *= 0.35;
    if (!this.collidesWorld(v.x, nz, r) && nz < 226 && nz > -34) v.z = nz; else speed *= 0.35;
    v.speed = speed;
    view.group.position.set(v.x, 0, v.z);
    view.group.rotation.y = v.rot;
    const rW = view.group.userData.spec.r || 0.36;
    for (const s of view.spins) s.rotation.x += (speed / rW) * dt;
    for (const s of view.steers) s.rotation.y = steer * 0.42;
    this.hudSpeed = speed; this.hudVehicle = def.name;
    if (this.time - this.lastDragTime > 2.2) {
      this.exp.yaw = this.lerpAngle(this.exp.yaw, v.rot + Math.PI, 1 - Math.exp(-dt * 2.6));
      this.exp.pitch += (0.34 - this.exp.pitch) * Math.min(1, dt * 2);
      this.exp.radius += (9.8 - this.exp.radius) * Math.min(1, dt * 2);
    }
    if (this.vehicleDriver) { this.vehicleDriver.char.setMode('drive'); this.vehicleDriver.char.update(dt, this.time); }
    if (this.vehiclePassenger) { this.vehiclePassenger.char.setMode('drive'); this.vehiclePassenger.char.update(dt, this.time); }
    this.nearVehicle = null;
  }

  adaptQuality(raw) {
    if (this.autoTuned || this.qualityKey === 'low' || raw > 0.25) {
      if (raw <= 0.25) this.fpsAvg += (1 / Math.max(raw, 0.001) - this.fpsAvg) * 0.03;
      return;
    }
    this.fpsAvg += (1 / Math.max(raw, 0.001) - this.fpsAvg) * 0.035;
    if (this.fpsAvg < 33) this.lowFpsTime += raw; else this.lowFpsTime = Math.max(0, this.lowFpsTime - raw * 0.6);
    if (this.lowFpsTime > 5) {
      this.lowFpsTime = 0; this.autoTuned = true;
      const pr = this.renderer.getPixelRatio();
      if (pr > 1.0) {
        this.renderer.setPixelRatio(Math.max(0.8, pr - 0.4));
        this.toast('Graphics auto-tuned for smoother play.', 'info');
      } else if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = false; this.world.atmo.sun.castShadow = false;
        this.toast('Shadows disabled for smoother play.', 'info');
      } else if (this.qualityKey !== 'low') {
        this.changeQuality('low'); this.autoTuned = true;
      }
      // reduce rain particles on weak devices
      try { if (this.runtime.rain) this.runtime.rain.visible = false; } catch (err) { /* ignore */ }
    }
  }
}

function typeRadius(def) {
  const t = def.id;
  if (t === 'starter' || t === 'sedan' || t === 'sports') return 1.25;
  return 1.45;
}

Object.assign(Game.prototype, simMethods, actionMethods);
