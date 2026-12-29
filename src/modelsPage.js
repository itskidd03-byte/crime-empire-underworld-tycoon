import './modelsPage.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initAssets } from './assets.js';
import {
  makeItemModel, makeCardTableModel, Character, randomLook, playerLook, policeLook, guardLook,
  gunPistol, gunSmg, gunShotgun, gunRifle, gunLauncher,
} from './models.js';
import { CATALOG_BY_ID, money } from './data.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------------------
// Gallery catalog: tables, characters and weapons built by the same model code as the game
// ---------------------------------------------------------------------------
const TABLE_IDS = [
  'pistol_table', 'gilded_pistol_table', 'smg_table', 'shotgun_table', 'rifle_table',
  'heavy_table', 'legend_forge', 'ammo_storage', 'maintenance_bench', 'weapon_vault',
];

function tableEntry(id) {
  const def = CATALOG_BY_ID[id];
  return {
    id, code: def.code, name: def.name,
    tag: `TABLE · ${def.w.toFixed(1)} × ${def.d.toFixed(1)} M · ${def.kind.toUpperCase()}`,
    desc: def.desc,
    meta: `${money(def.price)} in game · +${money(def.income)}/min base · ${def.staff} staff · risk ${def.risk}/5`,
    build: () => makeItemModel(def),
  };
}

function weaponGroup(fn) {
  const g = new THREE.Group();
  fn(g, 0, 0, 0);
  return g;
}

function crewLook(seed, extra = {}) {
  return { ...randomLook(seed), ...extra };
}

function characterEntry(o) {
  return {
    id: o.id, code: o.code, name: o.name, tag: o.tag, desc: o.desc, meta: o.meta,
    build: () => {
      const ch = new Character({ look: o.look, detail: 'high', rankIndex: o.rankIndex || 0, player: !!o.player, badge: !!o.badge });
      ch.setMode(o.mode || 'idle');
      return { object: ch.group, tick: (dt, t) => ch.update(dt, t) };
    },
  };
}

const officerLook = { ...policeLook(), hat: 'police', badge: true };
const guardFixedLook = { ...guardLook(), hat: 'none', badge: true };

const CATEGORIES = [
  {
    id: 'tables', label: 'TABLES', glyph: '▦',
    items: [
      ...TABLE_IDS.map(tableEntry),
      {
        id: 'card_table', code: 'CRD', name: 'Card Table',
        tag: 'TABLE · ROUND · GREEN FELT',
        desc: 'Green-felt gaming table with poker chips and playing cards. It sits inside the Underground Gambling Room and the casino floors.',
        meta: 'Fictional gambling furniture · decor inside casino rooms',
        build: () => makeCardTableModel(),
      },
    ],
  },
  {
    id: 'characters', label: 'CHARACTERS', glyph: '☰',
    items: [
      characterEntry({ id: 'boss', code: 'BOSS', name: 'The Boss', tag: 'CHARACTER · PLAYER · FEDORA & GOLD TRIM', desc: 'The player character. Black fedora, crimson shirt, gold trim and a long coat.', meta: 'Rank 6 look · walks, drives and fights in Vesper City.', look: playerLook(), rankIndex: 5, player: true }),
      characterEntry({ id: 'recruit', code: 'RCT', name: 'Recruit', tag: 'CHARACTER · CREW · RANK 1', desc: 'A new crew member in plain street clothes. Every gang starts here.', meta: 'Walks the warehouse, hauls stock and works tables.', look: crewLook(11), rankIndex: 0 }),
      characterEntry({ id: 'associate', code: 'ASC', name: 'Associate', tag: 'CHARACTER · CREW · RANK 2', desc: 'A trusted associate in a dark beanie and work jacket.', meta: 'Second crew rank · better stats and better pay.', look: crewLook(23, { hat: 'beanie' }), rankIndex: 1 }),
      characterEntry({ id: 'soldier', code: 'SLD', name: 'Soldier', tag: 'CHARACTER · CREW · RANK 3', desc: 'A made soldier with gold shoulder trim.', meta: 'Third crew rank · stronger in a fight.', look: crewLook(41), rankIndex: 2 }),
      characterEntry({ id: 'enforcer', code: 'ENF', name: 'Enforcer', tag: 'CHARACTER · CREW · RANK 4', desc: 'A hard enforcer with beard, glasses and gold epaulettes.', meta: 'Fourth crew rank · a heavy hitter for heists and defense.', look: crewLook(59, { beard: true, glasses: true }), rankIndex: 3 }),
      characterEntry({ id: 'captain', code: 'CPT', name: 'Captain', tag: 'CHARACTER · CREW · RANK 6', desc: 'A captain in a black fedora with a full gold-trimmed coat.', meta: 'Sixth crew rank · near the top of the organisation.', look: crewLook(83, { hat: 'fedora' }), rankIndex: 5 }),
      characterEntry({ id: 'officer', code: 'PD', name: 'Police Officer', tag: 'CHARACTER · VESPER CITY POLICE', desc: 'A patrol officer with cap, badge and navy uniform. Shows up when heat gets too high.', meta: 'Appears in police stops, inspections and raids in the city.', look: officerLook, rankIndex: 1, badge: true, mode: 'guard' }),
      characterEntry({ id: 'guard', code: 'GRD', name: 'Guard', tag: 'CHARACTER · WAREHOUSE SECURITY', desc: 'Warehouse security in a dark uniform with a gold badge and a watchful stance.', meta: 'Stands at the Guard Post and defends against rivals.', look: guardFixedLook, rankIndex: 0, badge: true, mode: 'guard' }),
    ],
  },
  {
    id: 'weapons', label: 'WEAPONS', glyph: '⚔',
    items: [
      { id: 'pistol', code: 'PST', name: 'Fictional Pistol', tag: 'WEAPON · SIDEARM', desc: 'Brushed-steel slide, black grip, gold trigger guard. On the Pistol Display Table and the Gilded Pistol Table.', meta: 'Fictional prop · display model', build: () => weaponGroup(gunPistol) },
      { id: 'smg', code: 'SMG', name: 'Fictional SMG', tag: 'WEAPON · COMPACT AUTOMATIC', desc: 'Compact rapid-fire prop with a folded wire stock and a long magazine. Three sit on every SMG Display Table.', meta: 'Fictional prop · display model', build: () => weaponGroup(gunSmg) },
      { id: 'shotgun', code: 'SHG', name: 'Fictional Shotgun', tag: 'WEAPON · PUMP ACTION', desc: 'Wood stock and twin dark-steel tubes. On every Shotgun Display Table.', meta: 'Fictional prop · display model', build: () => weaponGroup(gunShotgun) },
      { id: 'rifle', code: 'RFL', name: 'Fictional Rifle', tag: 'WEAPON · LONG GUN', desc: 'Long gunmetal rifle with gold sights and an adjustable stock. On every Rifle Display Table.', meta: 'Fictional prop · display model', build: () => weaponGroup(gunRifle) },
      { id: 'launcher', code: 'HVY', name: 'Fictional Heavy Launcher', tag: 'WEAPON · HEAVY ORDNANCE', desc: 'Fictional shoulder tube with muzzle and breech rings, a hazard band and a gold sight. On the Heavy Weapons Display table.', meta: 'Fictional prop · display model', build: () => weaponGroup(gunLauncher) },
    ],
  },
];

const ALL = new Map();
for (const cat of CATEGORIES) {
  cat.items.forEach((it) => { it.cat = cat.id; ALL.set(`${cat.id}/${it.id}`, it); });
}

// ---------------------------------------------------------------------------
// Three.js viewer
// ---------------------------------------------------------------------------
const canvas = $('viewer-canvas');
const stageEl = $('vstage');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
} catch (err) {
  const el = $('ferr');
  el.textContent = 'Could not start 3D on this device: ' + (err && err.message ? err.message : String(err));
  el.classList.remove('hidden');
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
initAssets(renderer);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#07080b');
scene.fog = new THREE.Fog('#07080b', 20, 40);

// Same room environment the game uses, so gunmetal and gold reflect light the same way.
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.8;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

// Lights: cool ambience, warm key with shadows, crimson and gold rims.
scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x1a130e, 1.05));
const keyLight = new THREE.DirectionalLight(0xfff0d8, 2.8);
keyLight.position.set(4.5, 8, 6.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 26;
keyLight.shadow.camera.left = -4.5;
keyLight.shadow.camera.right = 4.5;
keyLight.shadow.camera.top = 5;
keyLight.shadow.camera.bottom = -4.5;
keyLight.shadow.bias = -0.0006;
scene.add(keyLight);
const rimCrimson = new THREE.PointLight(0xff3b55, 70, 32, 2);
rimCrimson.position.set(-5, 3.4, -4.5);
scene.add(rimCrimson);
const rimGold = new THREE.PointLight(0xffc46a, 55, 32, 2);
rimGold.position.set(5.5, 2.6, -5);
scene.add(rimGold);
const fillLight = new THREE.DirectionalLight(0x86a8e8, 0.5);
fillLight.position.set(-5, 4, 6);
scene.add(fillLight);
// front fill so dark gunmetal weapons stay readable against the dark stage
const frontFill = new THREE.DirectionalLight(0xfff4e6, 0.85);
frontFill.position.set(-1.5, 3.5, 8);
scene.add(frontFill);

// Stage: round display platform on a dark floor.
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(34, 64),
  new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.94, metalness: 0.06 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.17;
floor.receiveShadow = true;
scene.add(floor);

const disc = new THREE.Mesh(
  new THREE.CylinderGeometry(2.85, 3.02, 0.16, 72),
  new THREE.MeshStandardMaterial({ color: 0x151a23, roughness: 0.6, metalness: 0.42 })
);
disc.position.y = -0.08;
disc.receiveShadow = true;
disc.castShadow = true;
scene.add(disc);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(2.9, 0.024, 8, 110),
  new THREE.MeshBasicMaterial({ color: 0xe8b552, toneMapped: false })
);
ring.rotation.x = Math.PI / 2;
ring.position.y = 0.006;
scene.add(ring);

const ring2 = new THREE.Mesh(
  new THREE.TorusGeometry(2.5, 0.012, 8, 96),
  new THREE.MeshBasicMaterial({ color: 0x7a1c2b, toneMapped: false })
);
ring2.rotation.x = Math.PI / 2;
ring2.position.y = 0.004;
scene.add(ring2);

const FIT = 2.7;      // largest model dimension after normalising
const BASE_Y = 0.02;  // model base height above the platform
const VIEW_R = 1.68;  // bounding sphere radius used for the camera fit
const _b = new THREE.Box3();

const view = {
  spin: 0, spinTarget: 0, pitch: 0.3, pitchTarget: 0.3, zoom: 1, zoomTarget: 1, dist: 6,
  dragging: false, lastInteract: -10,
};
let current = null;
let time = 0;
let lastFrame = performance.now();

function visibleBounds(root) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    _b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(_b);
  });
  return box;
}

function showEntry(entry) {
  if (current) {
    scene.remove(current.turntable);
    current.turntable.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    current = null;
  }
  let built;
  try {
    built = entry.build();
  } catch (err) {
    console.error('Model build failed:', err);
    const el = $('ferr');
    el.textContent = `Could not build ${entry.name}: ${err && err.message ? err.message : err}`;
    el.classList.remove('hidden');
    return;
  }
  const object = built.isObject3D ? built : built.object;
  const tick = built && !built.isObject3D && built.tick ? built.tick : null;

  const box = visibleBounds(object);
  if (box.isEmpty()) {
    console.error('Model has no meshes:', entry.id);
    return;
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = FIT / maxDim;

  object.position.sub(center);
  const pivot = new THREE.Group();
  pivot.add(object);
  pivot.scale.setScalar(scale);
  pivot.position.y = BASE_Y + (size.y * scale) / 2;

  const turntable = new THREE.Group();
  turntable.add(pivot);
  scene.add(turntable);

  current = { entry, turntable, pivot, tick, focusY: pivot.position.y };
  view.spin = 0;
  view.spinTarget = 0;
  view.lastInteract = time - 3; // start turning right away
}

function fitDistance(aspect) {
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanH = tanV * Math.max(0.2, aspect);
  return Math.max(VIEW_R / tanV, VIEW_R / tanH) * 1.06;
}

function resize() {
  const W = Math.max(1, stageEl.clientWidth);
  const H = Math.max(1, stageEl.clientHeight);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  view.dist = fitDistance(camera.aspect);
}
if (window.ResizeObserver) new ResizeObserver(resize).observe(stageEl);
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
resize();

// Pointer controls: drag to spin, drag up/down to tilt, wheel or pinch to zoom.
const pointers = new Map();
let pinch = null;

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: view.zoomTarget };
    view.dragging = false;
    canvas.classList.remove('dragging');
  } else if (pointers.size === 1) {
    view.dragging = true;
    canvas.classList.add('dragging');
  }
  view.lastInteract = time;
  e.preventDefault();
});

canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    view.zoomTarget = clamp(pinch.zoom * (pinch.dist / d), 0.55, 1.7);
  } else if (pointers.size === 1 && view.dragging) {
    view.spinTarget += dx * 0.011;
    view.pitchTarget = clamp(view.pitchTarget + dy * 0.006, -0.1, 1.0);
  }
  view.lastInteract = time;
});

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) {
    view.dragging = false;
    canvas.classList.remove('dragging');
  }
  view.lastInteract = time;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('lostpointercapture', (e) => { if (pointers.has(e.pointerId)) endPointer(e); });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  view.zoomTarget = clamp(view.zoomTarget * (e.deltaY > 0 ? 1.09 : 1 / 1.09), 0.55, 1.7);
  view.lastInteract = time;
}, { passive: false });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - lastFrame) / 1000));
  lastFrame = now;
  time += dt;

  const s = 1 - Math.exp(-dt * 11);
  if (!view.dragging && pointers.size === 0 && time - view.lastInteract > 2.4) view.spinTarget += dt * 0.42;
  view.spin += (view.spinTarget - view.spin) * s;
  view.pitch += (view.pitchTarget - view.pitch) * s;
  view.zoom += (view.zoomTarget - view.zoom) * s;

  if (current) {
    current.turntable.rotation.y = view.spin;
    if (current.tick) current.tick(dt, time);
  }
  const ty = current ? current.focusY : 1.2;
  const d = view.dist * view.zoom;
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  camera.position.set(0, ty + sp * d, cp * d);
  camera.lookAt(0, ty, 0);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Page UI: tabs, model list, info bar
// ---------------------------------------------------------------------------
const state = { cat: CATEGORIES[0].id, entry: null };

function renderTabs() {
  const tabs = $('vtabs');
  tabs.innerHTML = '';
  for (const cat of CATEGORIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vtab' + (cat.id === state.cat ? ' on' : '');
    b.dataset.cat = cat.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', cat.id === state.cat ? 'true' : 'false');
    b.innerHTML = `<b>${cat.glyph}</b><span>${cat.label}</span><small>${cat.items.length}</small>`;
    b.addEventListener('click', () => selectCategory(cat.id));
    tabs.appendChild(b);
  }
}

function renderList() {
  const cat = CATEGORIES.find((c) => c.id === state.cat);
  const list = $('vlist');
  list.innerHTML = '';
  for (const it of cat.items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vchip' + (state.entry === it ? ' on' : '');
    b.dataset.item = it.id;
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', state.entry === it ? 'true' : 'false');
    const sub = it.tag.split(' · ').slice(1).join(' · ');
    b.innerHTML = `<span class="vcode">${it.code}</span><span class="vname">${it.name}<span class="vsub">${sub}</span></span>`;
    b.addEventListener('click', () => selectItem(it));
    list.appendChild(b);
  }
  const on = list.querySelector('.vchip.on');
  if (on && on.scrollIntoView) {
    try { on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (err) { /* ignore */ }
  }
}

function renderInfo(entry) {
  $('vtag').textContent = entry.tag;
  $('vname').textContent = entry.name;
  $('vdesc').textContent = entry.desc;
  $('vmeta').textContent = entry.meta;
  const info = $('vinfo');
  info.classList.remove('flash');
  void info.offsetWidth;
  info.classList.add('flash');
}

function setHash() {
  if (!state.entry) return;
  try { history.replaceState(null, '', `#${state.entry.cat}/${state.entry.id}`); } catch (err) { /* ignore */ }
}

function selectItem(entry) {
  if (!entry) return;
  state.cat = entry.cat;
  state.entry = entry;
  renderTabs();
  renderList();
  renderInfo(entry);
  showEntry(entry);
  setHash();
}

function selectCategory(catId) {
  const cat = CATEGORIES.find((c) => c.id === catId);
  if (!cat) return;
  state.cat = cat.id;
  selectItem(cat.items[0]);
}

function step(dir) {
  const cat = CATEGORIES.find((c) => c.id === state.cat);
  const i = state.entry ? cat.items.indexOf(state.entry) : 0;
  selectItem(cat.items[(i + dir + cat.items.length) % cat.items.length]);
}

$('vprev').addEventListener('click', () => step(-1));
$('vnext').addEventListener('click', () => step(1));
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
});

// The Android APK lives next to the web build on GitHub Pages; show download buttons only when it is there and not inside the installed app.
const isNativeApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
if (!isNativeApp) {
  fetch('./crime-empire-underworld-tycoon.apk', { method: 'HEAD' })
    .then((r) => { if (r.ok && !/text\/html/i.test(r.headers.get('content-type') || '')) document.body.classList.add('has-apk'); })
    .catch(() => {});
}

function entryFromHash() {
  const m = /^#([a-z]+)\/([a-z0-9_]+)$/i.exec(location.hash || '');
  return m ? ALL.get(`${m[1].toLowerCase()}/${m[2]}`) : null;
}

window.addEventListener('hashchange', () => {
  const entry = entryFromHash();
  if (entry && entry !== state.entry) selectItem(entry);
});

selectItem(entryFromHash() || CATEGORIES[0].items[0]);
requestAnimationFrame((now) => { lastFrame = now; requestAnimationFrame(frame); });
