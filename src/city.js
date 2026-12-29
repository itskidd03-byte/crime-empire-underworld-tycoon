import * as THREE from 'three';
import { MAT, textTexture } from './assets.js';
import {
  makeTower, makeHouse, makeMansion, makeIndustrial, makeShop, makeClub,
  makePoliceStation, makeCourthouse, makeGasStation, makeTree, makeStreetLight,
  makeTrafficLight, makeBench, makeDumpster,
} from './cityModels.js';
import { B, CY, SP, plate, flatMat } from './models.js';

// ---------------------------------------------------------------------------
// Vesper City layout. Road grid:
//   Avenue           z 34..46,  x -110..110
//   Main Street      x -5..5,   z 30..214
//   Side Streets     x -74..-66 and 66..74, z 46..214
//   Cross Streets    z 90..98, 146..154, 206..214
// ---------------------------------------------------------------------------

function tiled(baseMat, rx, ry) {
  const m = baseMat.clone();
  if (m.map) { m.map = baseMat.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(Math.max(0.1, rx), Math.max(0.1, ry)); }
  return m;
}

export function buildCity() {
  const group = new THREE.Group();
  group.name = 'VesperCity';
  const colliders = [];
  const lamps = [];
  const pedPaths = [];
  const trafficPaths = [];
  const landmarks = {};

  const roadMat = (w, d) => tiled(MAT.asphalt, w / 9, d / 9);
  const walkMat = (w, d) => tiled(MAT.sidewalk, w / 4, d / 4);
  const grassMat = (w, d) => tiled(MAT.grass, w / 7, d / 7);

  function road(x, z, w, d) {
    B(group, w, 0.05, d, roadMat(w, d), x, 0.026, z);
  }
  function walk(x, z, w, d, h = 0.16, mat = null) {
    B(group, w, h, d, mat || walkMat(w, d), x, h / 2, z);
  }
  function grass(x, z, w, d) {
    B(group, w, 0.16, d, grassMat(w, d), x, 0.08, z);
  }
  function dash(x, z, w, d, color = '#d9d5c8', ry = 0) {
    const m = B(group, w, 0.015, d, flatMat(color), x, 0.062, z, ry);
    return m;
  }
  function tree(x, z, kind = 'round', scale = 1) {
    const t = makeTree(kind); t.position.set(x, 0.16, z); t.scale.setScalar(scale); group.add(t); return t;
  }
  function light(x, z, ry = 0, color = '#ffd8a0') {
    const l = makeStreetLight(color); l.position.set(x, 0.16, z); l.rotation.y = ry; group.add(l);
    lamps.push(l.userData.lampMat); return l;
  }
  function place(model, x, z, opts = {}) {
    const { rot = 0, colW = 0, colD = 0, label = '', extras = [], y = 0.16 } = opts;
    model.position.set(x, y, z); model.rotation.y = rot; group.add(model);
    if (colW > 0 && colD > 0) addCollider(x, z, rot, colW, colD, label);
    for (const e of extras) addCollider(x, z, rot, e.w, e.d, e.label || label, e.dx || 0, e.dz || 0);
    return model;
  }
  function addCollider(cx, cz, rot, w, d, label, ox = 0, oz = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const wx = cx + ox * c + oz * s, wz = cz - ox * s + oz * c;
    const ew = Math.abs(c) * w + Math.abs(s) * d, ed = Math.abs(s) * w + Math.abs(c) * d;
    colliders.push({ minX: wx - ew / 2, maxX: wx + ew / 2, minZ: wz - ed / 2, maxZ: wz + ed / 2, label });
  }

  // ---------------- ground + roads ----------------
  const base = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ color: 0x151a17, roughness: 1 }));
  base.rotation.x = -Math.PI / 2; base.position.set(0, -0.03, 120); base.receiveShadow = true; group.add(base);

  road(0, 40, 230, 12);                  // avenue
  road(0, 122, 10, 186);                 // main street z 29..215
  road(-70, 130, 8, 170);                // west side street
  road(70, 130, 8, 170);                 // east side street
  road(0, 94, 230, 8);                   // cross streets
  road(0, 150, 230, 8);
  road(0, 210, 230, 8);

  // ---------------- sidewalk strips along roads ----------------
  for (const sx of [-1, 1]) {
    for (const [z0, z1] of [[50, 90], [98, 146], [154, 206]]) walk(sx * 7, (z0 + z1) / 2, 4, z1 - z0);
  }
  for (const z of [32, 48]) {
    for (const [x0, x1] of [[-110, -74], [-66, -5], [5, 66], [74, 110]]) walk((x0 + x1) / 2, z, x1 - x0, 4);
  }
  // ---------------- city blocks (raised slabs) ----------------
  const innerBlocks = [
    [-37.5, 70, 57, 40], [37.5, 70, 57, 40],
    [-37.5, 122, 57, 48], [37.5, 122, 57, 48],
    [-37.5, 180, 57, 52], [37.5, 180, 57, 52],
  ];
  for (const [x, z, w, d] of innerBlocks) walk(x, z, w, d);
  const outerBlocks = [
    [-89, 70, 30, 40, 'grass'], [89, 70, 30, 40, 'grass'],
    [-89, 122, 30, 48, 'grass'], [89, 122, 30, 48, 'grass'],
    [-89, 180, 30, 52, 'walk'], [89, 180, 30, 52, 'walk'],
  ];
  for (const [x, z, w, d, kind] of outerBlocks) {
    if (kind === 'grass') grass(x, z, w, d); else walk(x, z, w, d);
  }
  // corner sidewalk pads where blocks meet cross streets
  for (const x of [-66, 66]) for (const z of [90, 98, 146, 154, 206, 214]) {
    walk(x, z, 4, 4, 0.16);
  }

  // ---------------- lane markings ----------------
  const yellow = '#d3ad45', white = '#d6d3c8';
  for (let z = 52; z <= 202; z += 8) {
    if ((z > 86 && z < 101) || (z > 142 && z < 157)) continue;
    dash(0, z, 0.16, 3.4, yellow);
  }
  for (let x = -102; x <= 102; x += 8) {
    if ((x > -9 && x < 9) || (x > -78 && x < -62) || (x > 62 && x < 78)) continue;
    dash(x, 40, 3.4, 0.16, yellow);
    for (const z of [94, 150, 210]) dash(x, z, 3.4, 0.16, yellow);
  }
  for (const sx of [-1, 1]) for (let z = 52; z <= 202; z += 8) {
    if ((z > 86 && z < 101) || (z > 142 && z < 157) || (z > 202)) continue;
    dash(sx * 70, z, 0.16, 3.4, yellow);
  }
  // crosswalks at main intersections
  for (const z of [86.8, 101.2, 142.8, 157.2]) {
    for (let i = 0; i < 6; i++) dash(-4.2 + i * 1.68, z, 0.72, 2.6, white);
  }
  for (const x of [-7.4, 7.4]) {
    for (let i = 0; i < 5; i++) dash(x, 36.2 + i * 1.85, 2.8, 0.72, white);
  }
  // sidewalks on main street edges crossing corner gaps
  for (const sx of [-1, 1]) for (const zc of [94, 150]) walk(sx * 7, zc - 5.6, 4, 1.4, 0.16);

  // ---------------- city entrance arch ----------------
  for (const sx of [-1, 1]) {
    B(group, 0.45, 7.2, 0.45, MAT.darkSteel, sx * 6.9, 3.6, 48.7);
    B(group, 0.75, 0.4, 0.75, MAT.gold, sx * 6.9, 0.2, 48.7);
    B(group, 0.75, 0.3, 0.75, MAT.gold, sx * 6.9, 7.25, 48.7);
  }
  B(group, 14.6, 1.6, 0.34, MAT.black, 0, 6.8, 48.7);
  B(group, 14.8, 0.1, 0.4, MAT.crimsonBright, 0, 7.64, 48.7);
  plate(group, 'VESPER CITY', 0, 6.85, 48.88, 6.6, 1.25, { sub: 'INDUSTRIAL DISTRICT', size: 64, bg: '#0f1217', fg: '#f0c15a', border: '#c92f4a' });

  // ---------------- INDUSTRIAL (z 50..90 inner) ----------------
  place(makeIndustrial({ w: 20, d: 13, h: 7.5, label: 'KOVAL FREIGHT', accent: '#e0b84f', seed: 1 }), -49, 65, { colW: 20.6, colD: 13.8, label: 'Koval Freight' });
  place(makeIndustrial({ w: 15, d: 11, h: 6.4, label: 'DOCKSIDE DEPOT', accent: '#8fb3d9', seed: 2 }), -24, 61.5, { colW: 15.6, colD: 11.8, label: 'Dockside Depot' });
  place(makeShop({ w: 11, d: 9, h: 4.8, label: 'RUSTY WRENCH', color: '#4c4b46', awning: '#b06a2f', accent: '#f0c15a', seed: 3, billboard: false }), -25, 79, { colW: 11.4, colD: 9.4, label: 'Rusty Wrench Garage' });
  place(makeIndustrial({ w: 9, d: 8, h: 5, label: 'PARTS', accent: '#c9a250', seed: 4 }), -58, 80.5, { colW: 9.4, colD: 8.6, label: 'Parts Depot' });

  // gas station + east industrial
  place(makeGasStation(), 21, 57, { colW: 1, colD: 1, label: 'Fuel Stop', extras: [{ dx: 7.5, dz: -2, w: 5.6, d: 4.4, label: 'Fuel Stop Shop' }, { dx: -2.2, dz: 0, w: 0.9, d: 0.8 }, { dx: 2.2, dz: 0, w: 0.9, d: 0.8 }] });
  place(makeIndustrial({ w: 17, d: 12, h: 6.8, label: 'IRON SERPENT GARAGE', accent: '#6fa8e6', seed: 6 }), 48, 64, { colW: 17.6, colD: 12.8, label: 'Iron Serpent Garage' });
  place(makeShop({ w: 12, d: 9, h: 5.2, label: 'TIRES & TOWING', color: '#2f3a4a', awning: '#3a6ea5', accent: '#e6e2d8', seed: 7, billboard: false }), 47, 81.5, { colW: 12.4, colD: 9.4, label: 'Tires & Towing' });
  for (const [x, z, k, s] of [[-12, 56, 'round', 1], [-12, 86, 'pine', 0.9], [34, 87, 'round', 0.9], [62, 53, 'pine', 1], [-62, 53, 'round', 1]]) tree(x, z, k, s);

  // ---------------- DOWNTOWN (z 98..146 inner) ----------------
  landmarks.courthouse = { x: 42, z: 112 };
  place(makeCourthouse(), 42, 112, { colW: 20.6, colD: 15.6, label: 'Vesper City Courthouse', extras: [{ dz: 11.6, dx: 0, w: 12.5, d: 8.0, label: 'Courthouse Steps' }] });
  place(makeTower({ w: 15, d: 14, h: 44, seed: 11, base: '#2c3746', cols: 7, rows: 12, label: 'AUREL HOLDINGS', labelColor: '#f4d58b', accent: '#c9a250', style: 'gold' }), -51, 112, { colW: 16.4, colD: 15.4, label: 'Aurel Holdings Tower' });
  place(makeTower({ w: 14, d: 13, h: 31, seed: 12, base: '#4a3a35', cols: 6, rows: 9, label: 'VESPER EXCHANGE', labelColor: '#ffd27a', accent: '#d8a743' }), -51, 136, { colW: 15.4, colD: 14.4, label: 'Vesper Exchange' });
  place(makeTower({ w: 14, d: 15, h: 52, seed: 13, base: '#253343', cols: 7, rows: 14, label: 'NOCTURNE TOWER', labelColor: '#8eeeff', accent: '#2b9dbb', style: 'neon' }), -27, 112, { colW: 15.4, colD: 16.4, label: 'Nocturne Tower' });
  place(makeTower({ w: 13, d: 13, h: 37, seed: 14, base: '#3d3b4a', cols: 6, rows: 10, label: 'MERIDIAN BANK', labelColor: '#e8b552', accent: '#b88a5f' }), -27, 136, { colW: 14.4, colD: 14.4, label: 'Meridian Bank' });
  place(makeTower({ w: 12, d: 13, h: 34, seed: 15, base: '#37312c', cols: 6, rows: 10, label: 'HOTEL VESPER', labelColor: '#ffd27a', accent: '#a67f36', style: 'gold' }), 17.5, 109, { colW: 13.4, colD: 14.4, label: 'Hotel Vesper' });
  place(makeTower({ w: 15, d: 13, h: 41, seed: 16, base: '#26313d', cols: 7, rows: 11, label: 'GILDED TRUST', labelColor: '#f4d58b', accent: '#c9a250', style: 'gold' }), 19.5, 134.5, { colW: 16.4, colD: 14.4, label: 'Gilded Trust Tower' });
  place(makeTower({ w: 13, d: 12, h: 28, seed: 17, base: '#3f343a', cols: 6, rows: 8, label: 'THE LEDGER', labelColor: '#ff7df0', accent: '#c834b8', style: 'neon' }), 45.5, 136.5, { colW: 14.4, colD: 13.4, label: 'The Ledger' });
  for (const [x, z] of [[-38, 103], [-38, 142], [-9.5, 101], [60, 103], [60, 142], [10, 143]]) tree(x, z, 'round', 0.9);
  for (const [x, z] of [[-40, 124], [8, 122]]) { // planters in the gaps
    B(group, 4.0, 0.5, 1.4, MAT.concrete, x, 0.42, z); B(group, 3.6, 0.4, 1.2, MAT.greenLeafDark, x, 0.86, z);
  }

  // ---------------- COMMERCIAL (z 154..206 inner) ----------------
  landmarks.police = { x: -46, z: 166 };
  place(makePoliceStation(), -46, 166, { colW: 15.8, colD: 13.8, label: 'Vesper City Police', extras: [{ dz: 8.9, dx: 0, w: 6.5, d: 3.2, label: 'Police Steps' }] });
  place(makeShop({ w: 11, d: 9, h: 5, label: 'PAWN & LOAN', color: '#57362c', awning: '#b52236', accent: '#f0c15a', seed: 21 }), -24, 163.5, { colW: 11.4, colD: 9.4, label: 'Pawn & Loan' });
  place(makeShop({ w: 12, d: 9, h: 5.6, label: 'LIQUOR • LOTTO', color: '#3a3f36', awning: '#3e7d54', accent: '#e9d79a', seed: 22, billboard: false }), -25, 187, { colW: 12.4, colD: 9.4, label: 'Liquor & Lotto' });
  place(makeShop({ w: 13, d: 9, h: 5.4, label: 'GOLDEN NOODLE', color: '#5b2c2c', awning: '#d19b32', accent: '#ffe2a0', seed: 23, billboard: false }), -48, 188, { colW: 13.4, colD: 9.4, label: 'Golden Noodle' });
  place(makeShop({ w: 13, d: 10, h: 6.2, label: 'VESPER MARKET', color: '#3c4855', awning: '#2d6fa5', accent: '#f0c15a', seed: 24 }), 22, 164, { colW: 13.6, colD: 10.6, label: 'Vesper Market' });
  place(makeShop({ w: 16, d: 10, h: 6.8, label: 'HARDWARE & HOME', color: '#5a4634', awning: '#a5542c', accent: '#f2d086', seed: 25 }), 46, 164, { colW: 16.6, colD: 10.6, label: 'Hardware & Home' });
  place(makeShop({ w: 13, d: 10, h: 5.8, label: 'FINE CUTS', color: '#3a2c2c', awning: '#8a2434', accent: '#e9d79a', seed: 26, billboard: false }), 22, 188, { colW: 13.4, colD: 10.6, label: 'Fine Cuts' });
  place(makeShop({ w: 17, d: 11, h: 7.2, label: 'VESPER GRAND MALL', color: '#3a3a4c', awning: '#6d3fa0', accent: '#c9b6ff', seed: 27 }), 46, 187, { colW: 17.6, colD: 11.6, label: 'Vesper Grand Mall' });
  for (const [x, z, k] of [[-60, 160, 'round'], [-36, 200, 'round'], [11, 200, 'pine'], [61, 178, 'round'], [33, 175, 'round']]) tree(x, z, k, 0.95);

  // ---------------- RESIDENTIAL (outer west, z 50..146) ----------------
  const houseCols = ['#8c7b67', '#7a8894', '#9a8062', '#6f7f72', '#8a6f7a', '#9b927e', '#76808b', '#85735d'];
  const roofCols = ['#5a3329', '#3e3a44', '#4a2b25', '#3e4038', '#5b2f3a', '#4a3a2e'];
  let hi = 0;
  for (const zc of [56, 66, 76, 85, 104, 114, 124, 134, 142]) {
    if (zc > 140) continue;
    const house = makeHouse({ w: 7, d: 6.6, h: 3.6 + (hi % 3) * 0.3, wall: houseCols[hi % houseCols.length], roof: roofCols[hi % roofCols.length], seed: hi + 1 });
    place(house, -90, zc + (hi % 2) * 0.4, { rot: Math.PI / 2, colW: 7.2, colD: 6.8, label: 'Residence' });
    hi++;
  }
  for (const [x, z] of [[-79, 58], [-79, 82], [-79, 108], [-79, 138]]) tree(x, z, hi++ % 3 ? 'round' : 'pine', 0.85);

  // ---------------- WEALTHY HILLS (outer east, z 50..146) ----------------
  place(makeMansion({ w: 14, d: 11, h: 6.4, seed: 31 }), 95, 70, { rot: -Math.PI / 2, colW: 25, colD: 11.6, label: 'Wealthy Hills Mansion' });
  place(makeMansion({ w: 14, d: 11, h: 6.8, seed: 32 }), 95, 119, { rot: -Math.PI / 2, colW: 25, colD: 11.6, label: 'Wealthy Hills Mansion' });
  for (const [x, z, s] of [[80, 54, 1.05], [81, 82, 1.15], [81, 100, 1], [81, 142, 1.1], [104, 92, 1.0], [79, 60, 0.9]]) tree(x, z, 'palm', s);

  // ---------------- ENTERTAINMENT STRIP (outer lower blocks) ----------------
  place(makeClub({ w: 13, d: 11, h: 8.8, label: 'NEON PALACE', color: '#1a1524', neon: '#ff3fa8', neon2: '#36d6ee', seed: 41 }), -89, 172, { rot: Math.PI / 2, colW: 13.6, colD: 11.6, label: 'Neon Palace' });
  place(makeClub({ w: 13, d: 11, h: 7.6, label: 'BLACK LOTUS', color: '#141a20', neon: '#36d6ee', neon2: '#f0c15a', seed: 42 }), -89, 194, { rot: Math.PI / 2, colW: 13.6, colD: 11.6, label: 'Black Lotus Club' });
  place(makeClub({ w: 13, d: 11, h: 9.4, label: 'GILDED CAGE', color: '#1c1612', neon: '#f0c15a', neon2: '#ff5a6e', seed: 43 }), 89, 172, { rot: -Math.PI / 2, colW: 13.6, colD: 11.6, label: 'Gilded Cage Club' });
  place(makeClub({ w: 13, d: 11, h: 8.2, label: 'CRIMSON ROOM', color: '#1f1016', neon: '#ff3858', neon2: '#c9a250', seed: 44 }), 89, 194, { rot: -Math.PI / 2, colW: 13.6, colD: 11.6, label: 'Crimson Room' });

  // ---------------- street furniture, lights, traffic signals ----------------
  for (const sx of [-1, 1]) {
    for (const z of [54, 72, 100, 118, 136, 158, 176, 194]) light(sx * 8.5, z, sx > 0 ? Math.PI : 0, '#ffd8a0');
  }
  for (const x of [-96, -62, -30, 30, 62, 96]) light(x, 47.8, Math.PI / 2, '#ffd8a0');
  for (const x of [-96, -62, 62, 96]) light(x, 32.2, -Math.PI / 2, '#bcd8ff');
  for (const [x, z] of [[-6, 88.5], [6, 99.5], [-6, 144.5], [6, 155.5], [-6, 199.5], [6, 207], [64.5, 36], [-64.5, 44]]) {
    const tl = makeTrafficLight(); tl.position.set(x, 0.16, z); tl.rotation.y = (x < 0 && z < 90) ? 0 : (z < 90 ? Math.PI : (x > 0 ? Math.PI : 0)); group.add(tl);
  }
  for (const [x, z, r] of [[-60, 49, 0], [30, 49, 0], [60, 31.2, Math.PI], [-40, 31.2, Math.PI], [-63.2, 70, Math.PI / 2], [63.2, 120, -Math.PI / 2], [63.2, 180, -Math.PI / 2]]) {
    const b = makeBench(); b.position.set(x, 0.16, z); b.rotation.y = r; group.add(b);
  }
  for (const [x, z, r] of [[-57, 86, 0.2], [56, 87, -0.1], [-57, 143, 0.1], [58, 201, 0.1], [-62, 202, 0], [84, 92, 0.2], [-82, 150, 0.1]]) {
    const d = makeDumpster(); d.position.set(x, 0.16, z); d.rotation.y = r; group.add(d);
  }
  for (let i = 0; i < 10; i++) tree(-58 + i * 12.5, 49.2, i % 3 === 0 ? 'pine' : 'round', 0.78);

  // ---------------- navigation paths ----------------
  pedPaths.push(
    { points: [{ x: -7, z: 51 }, { x: -7, z: 205 }], pingpong: true },
    { points: [{ x: 7, z: 51 }, { x: 7, z: 205 }], pingpong: true },
    { points: [{ x: -62, z: 48.5 }, { x: 62, z: 48.5 }], pingpong: true },
    { points: [{ x: -61, z: 47.2 }, { x: 20, z: 47.2 }], pingpong: true },
  );
  // traffic: straight lane loops (wrap at road ends)
  trafficPaths.push(
    { axis: 'z', lane: 2.3, from: 50, to: 204, dir: 1, speed: 8.5 },
    { axis: 'z', lane: -2.3, from: 204, to: 50, dir: -1, speed: 9.5 },
    { axis: 'z', lane: 2.3, from: 52, to: 202, dir: 1, speed: 10.5 },
    { axis: 'x', lane: 37.7, from: -106, to: 106, dir: 1, speed: 11 },
    { axis: 'x', lane: 42.3, from: 106, to: -106, dir: -1, speed: 10 },
    { axis: 'x', lane: 37.7, from: -104, to: 104, dir: 1, speed: 9.4 },
    { axis: 'x', lane: 92.2, from: -106, to: 106, dir: 1, speed: 11.5 },
    { axis: 'x', lane: 95.8, from: 106, to: -106, dir: -1, speed: 10.5 },
    { axis: 'x', lane: 148.2, from: -106, to: 106, dir: 1, speed: 10 },
    { axis: 'x', lane: 151.8, from: 106, to: -106, dir: -1, speed: 11 },
    { axis: 'z', lane: 68.3, from: 50, to: 204, dir: 1, speed: 8 },
    { axis: 'z', lane: 71.7, from: 204, to: 50, dir: -1, speed: 8.8 },
    { axis: 'z', lane: -68.3, from: 50, to: 204, dir: 1, speed: 9.2 },
    { axis: 'z', lane: -71.7, from: 204, to: 50, dir: -1, speed: 8.4 },
  );
  const policePaths = [
    { points: [{ x: -6.6, z: 54 }, { x: -6.6, z: 202 }], pingpong: true },
    { points: [{ x: 47, z: 48.4 }, { x: -52, z: 48.4 }], pingpong: true },
    { points: [{ x: 6.6, z: 56 }, { x: 6.6, z: 140 }], pingpong: true },
    { axis: 'z', lane: 2.3, from: 198, to: 54, dir: -1, speed: 12, police: true },
    { axis: 'x', lane: 42.3, from: 102, to: -102, dir: -1, speed: 12, police: true },
  ];

  return { group, colliders, lamps, pedPaths, trafficPaths, policePaths, landmarks };
}
