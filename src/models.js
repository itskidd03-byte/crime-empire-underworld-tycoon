import * as THREE from 'three';
import { LOFT_Y } from './data.js';
import { MAT, TEX, textTexture, screenTexture, noteTexture, facadeMaterial } from './assets.js';

// ---------------------------------------------------------------------------
// Low-level model helpers
// ---------------------------------------------------------------------------

export function B(g, w, h, d, mat, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m;
}

export function CY(g, rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 14, rx = 0, rz = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}

export function SP(g, r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ws = 12, hs = 9) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
}

export function ICO(g, r, mat, x = 0, y = 0, z = 0, detail = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
}

export function OCTA(g, r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
}

export function TORUS(g, r, tube, mat, x = 0, y = 0, z = 0, rx = Math.PI / 2, ry = 0, rz = 0, arc = Math.PI * 2) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 20, arc), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}

export function CONE(g, r, h, mat, x = 0, y = 0, z = 0, seg = 12, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}

export function TUBE(g, r, len, mat, x, y, z, rx = Math.PI / 2, ry = 0, rz = 0) {
  return CY(g, r, r, len, mat, x, y, z, 10, rx, ry, rz);
}

export function LINE(g, pts, mat, x = 0, y = 0, z = 0) {
  const geo = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
  const line = new THREE.Line(geo, mat); line.position.set(x, y, z); g.add(line); return line;
}

const basicMatCache = new Map();
export function flatMat(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (basicMatCache.has(key)) return basicMatCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, ...opts });
  basicMatCache.set(key, m); return m;
}

export function texMat(tex, opts = {}) {
  return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide, ...opts });
}

export function plane(g, tex, w, h, x, y, z, opts = {}) {
  const { rx = 0, ry = 0, rz = 0, color = 0xffffff, transparent = false, opacity = 1 } = opts;
  const mat = tex ? new THREE.MeshBasicMaterial({ map: tex, color, toneMapped: false, side: THREE.DoubleSide, transparent, opacity })
    : new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide, transparent, opacity });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}

export function plate(g, text, x, y, z, w = 1.0, h = 0.26, opts = {}) {
  const { bg = '#111419', fg = '#f0c15a', border = '#d8a743', ry = 0, sub = '', size = 70, frame = true } = opts;
  if (frame) B(g, w + 0.05, h + 0.05, 0.04, MAT.darkSteel, x, y, z - 0.02, ry);
  const m = plane(g, textTexture(text, { bg, fg, border, w: 512, h: 128, size, sub }), w, h, x, y, z + 0.006, { ry });
  return m;
}

export function screenPanel(g, kind, seed, w, h, x, y, z, ry = 0, rx = 0) {
  B(g, w + 0.1, h + 0.1, 0.08, MAT.black, x, y, z - 0.05, ry);
  const p = plane(g, screenTexture(kind, seed), w, h, x, y, z + 0.002, { ry, rx });
  p.rotation.order = 'YXZ';
  return p;
}

export function finishItem(g) {
  g.traverse((o) => {
    if (o.isMesh) {
      o.geometry.computeBoundingSphere();
      const r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 0;
      o.castShadow = r > 0.22 && !o.material.transparent;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// Shared mini models
// ---------------------------------------------------------------------------

export function gunPistol(g, x, y, z, ry = 0, s = 1, slideMat = MAT.brushed) {
  const u = new THREE.Group(); u.position.set(x, y, z); u.rotation.y = ry; u.scale.setScalar(s); g.add(u);
  B(u, 0.26, 0.075, 0.09, slideMat, 0, 0.09, 0.03);
  B(u, 0.1, 0.2, 0.065, MAT.black, -0.08, -0.04, -0.05, 0).rotation.x = -0.28;
  B(u, 0.035, 0.035, 0.17, MAT.darkSteel, 0.14, 0.09, 0.12);
  B(u, 0.05, 0.11, 0.055, MAT.darkSteel, 0.0, -0.03, -0.02);
  TORUS(u, 0.06, 0.012, MAT.darkSteel, 0.01, 0.045, -0.015, 0, 1.57, 0, Math.PI * 1.3);
  return u;
}

export function gunRifle(g, x, y, z, ry = 0, s = 1, bodyMat = MAT.darkSteel, accent = MAT.gold) {
  const u = new THREE.Group(); u.position.set(x, y, z); u.rotation.y = ry; u.scale.setScalar(s); g.add(u);
  B(u, 0.7, 0.085, 0.075, bodyMat, 0.02, 0.1, 0);
  B(u, 0.23, 0.14, 0.065, MAT.black, -0.45, 0.06, 0);
  B(u, 0.24, 0.12, 0.07, MAT.black, 0.5, 0.08, 0);
  TUBE(u, 0.028, 0.42, MAT.darkSteel, 0.83, 0.11, 0);
  B(u, 0.09, 0.22, 0.075, MAT.gunmetal, 0.06, -0.04, 0).rotation.x = 0.16;
  B(u, 0.11, 0.18, 0.07, MAT.black, -0.14, -0.03, 0);
  TUBE(u, 0.034, 0.38, MAT.gunmetal, 0.04, 0.19, 0);
  B(u, 0.03, 0.04, 0.03, accent, -0.03, 0.235, 0);
  B(u, 0.03, 0.04, 0.03, accent, 0.13, 0.235, 0);
  return u;
}

export function gunShotgun(g, x, y, z, ry = 0, s = 1) {
  const u = new THREE.Group(); u.position.set(x, y, z); u.rotation.y = ry; u.scale.setScalar(s); g.add(u);
  B(u, 0.26, 0.15, 0.075, MAT.wood, -0.4, 0.05, 0);
  B(u, 0.25, 0.13, 0.08, MAT.wood, 0.02, 0.08, 0);
  TUBE(u, 0.032, 0.72, MAT.darkSteel, 0.5, 0.13, 0);
  TUBE(u, 0.026, 0.52, MAT.gunmetal, 0.42, 0.07, 0);
  B(u, 0.18, 0.07, 0.085, MAT.wood, 0.44, 0.07, 0);
  B(u, 0.06, 0.15, 0.06, MAT.wood, -0.14, -0.04, 0).rotation.x = 0.3;
  return u;
}

export function gunSmg(g, x, y, z, ry = 0, s = 1) {
  const u = new THREE.Group(); u.position.set(x, y, z); u.rotation.y = ry; u.scale.setScalar(s); g.add(u);
  B(u, 0.46, 0.14, 0.08, MAT.gunmetal, 0, 0.1, 0);
  B(u, 0.3, 0.06, 0.06, MAT.darkSteel, 0.32, 0.12, 0);
  TUBE(u, 0.026, 0.2, MAT.darkSteel, 0.5, 0.12, 0);
  B(u, 0.07, 0.28, 0.06, MAT.darkSteel, 0.06, -0.09, 0);
  B(u, 0.07, 0.17, 0.06, MAT.black, -0.17, -0.05, 0).rotation.x = 0.25;
  B(u, 0.04, 0.04, 0.32, MAT.darkSteel, -0.3, 0.1, -0.12);
  B(u, 0.04, 0.04, 0.32, MAT.darkSteel, -0.19, 0.1, -0.12);
  B(u, 0.035, 0.14, 0.04, MAT.darkSteel, -0.3, 0.04, -0.27);
  return u;
}

export function gunLauncher(g, x, y, z, ry = 0, s = 1) {
  const u = new THREE.Group(); u.position.set(x, y, z); u.rotation.y = ry; u.scale.setScalar(s); g.add(u);
  // firing tube with muzzle and breech rings
  CY(u, 0.13, 0.15, 1.9, flatMat('#384334'), 0, 0, 0, 16, 0, Math.PI / 2);
  CY(u, 0.16, 0.16, 0.22, MAT.darkSteel, 0.93, 0, 0, 16, 0, Math.PI / 2);
  CY(u, 0.19, 0.19, 0.14, MAT.darkSteel, -0.87, 0, 0, 16, 0, Math.PI / 2);
  // top rail, sight block and gold sight
  B(u, 0.9, 0.12, 0.14, MAT.darkSteel, 0.05, 0.16, 0);
  B(u, 0.26, 0.09, 0.1, MAT.brushed, 0.36, 0.26, 0);
  B(u, 0.06, 0.12, 0.06, MAT.gold, 0.36, 0.34, 0);
  // grip and trigger housing
  B(u, 0.22, 0.28, 0.18, MAT.gunmetal, -0.2, -0.2, 0);
  B(u, 0.1, 0.2, 0.1, MAT.black, -0.28, -0.36, 0).rotation.x = 0.25;
  // hazard band near the muzzle
  CY(u, 0.165, 0.165, 0.1, MAT.hazard, 0.55, 0, 0, 16, 0, Math.PI / 2);
  return u;
}

function cashStack(g, x, y, z, n = 3, s = 1) {
  for (let i = 0; i < n; i++) {
    B(g, 0.46 * s, 0.055 * s, 0.24 * s, MAT.paper, x + (i % 2) * 0.03, y + i * 0.06 * s, z + (i % 2) * 0.015, (i - 1) * 0.08);
    B(g, 0.1 * s, 0.064 * s, 0.25 * s, MAT.goldDark, x + (i % 2) * 0.03, y + i * 0.06 * s, z + (i % 2) * 0.015, (i - 1) * 0.08);
  }
}

function boxStack(g, x, y, z, mat = MAT.wood, count = 3, s = 1) {
  for (let i = 0; i < count; i++) {
    const bx = x + (i % 2 ? 0.4 : -0.1) * s * (i === 0 ? 0 : 1), by = y + 0.22 * s + i * 0.42 * s, bz = z + (i % 2 ? 0.1 : -0.12) * s;
    B(g, 0.62 * s, 0.42 * s, 0.52 * s, mat, bx, by, bz, (i * 0.3) % 1);
    B(g, 0.64 * s, 0.04 * s, 0.1 * s, MAT.darkSteel, bx, by, bz, (i * 0.3) % 1);
  }
}

function smallPlant(g, x, y, z, s = 1) {
  CY(g, 0.22 * s, 0.17 * s, 0.34 * s, MAT.terracotta, x, y + 0.17 * s, z, 10);
  CY(g, 0.19 * s, 0.19 * s, 0.03 * s, MAT.soil, x, y + 0.345 * s, z, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const leaf = ICO(g, 0.19 * s, i % 2 ? MAT.greenLeaf : MAT.greenLeafLight, x + Math.cos(a) * 0.16 * s, y + (0.65 + (i % 2) * 0.17) * s, z + Math.sin(a) * 0.16 * s, 0, 0.55, 1.5, 0.38);
    leaf.rotation.z = Math.cos(a) * 0.55; leaf.rotation.x = -Math.sin(a) * 0.55;
  }
  ICO(g, 0.24 * s, MAT.greenLeaf, x, y + 0.78 * s, z, 0, 0.8, 1.1, 0.8);
}

function officeChair(g, x, z, ry = 0, mat = MAT.black) {
  const u = new THREE.Group(); u.position.set(x, 0, z); u.rotation.y = ry; g.add(u);
  CY(u, 0.05, 0.05, 0.4, MAT.darkSteel, 0, 0.2, 0, 8);
  CY(u, 0.32, 0.34, 0.06, MAT.darkSteel, 0, 0.04, 0, 10);
  B(u, 0.58, 0.12, 0.56, mat, 0, 0.48, 0);
  const back = B(u, 0.58, 0.72, 0.12, mat, 0, 0.9, -0.26); back.rotation.x = -0.12;
  B(u, 0.08, 0.06, 0.42, MAT.darkSteel, 0.33, 0.64, 0);
  B(u, 0.08, 0.06, 0.42, MAT.darkSteel, -0.33, 0.64, 0);
  return u;
}

function cardTable(g, x, z, mat = MAT.greenLeafDark, rim = MAT.wood, r = 1.15) {
  CY(g, r, r * 0.92, 0.14, mat, x, 0.84, z, 24);
  TORUS(g, r, 0.09, rim, x, 0.84, z);
  CY(g, 0.22, 0.34, 0.78, MAT.wood, x, 0.4, z, 12);
  CY(g, 0.52, 0.58, 0.08, MAT.darkSteel, x, 0.05, z, 14);
  // chips & cards
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4;
    CY(g, 0.07, 0.07, 0.035, i % 2 ? MAT.crimsonBright : MAT.paper, x + Math.cos(a) * 0.55, 0.94, z + Math.sin(a) * 0.55, 12);
    B(g, 0.12, 0.012, 0.18, MAT.paper, x + Math.cos(a + 0.5) * 0.62, 0.92, z + Math.sin(a + 0.5) * 0.62, a);
  }
}

export function makeCardTableModel() {
  const g = new THREE.Group();
  cardTable(g, 0, 0, MAT.greenLeafDark, MAT.wood, 1.15);
  finishItem(g);
  return g;
}

function barStool(g, x, z) {
  CY(g, 0.2, 0.22, 0.07, MAT.crimson, x, 0.68, z, 12);
  CY(g, 0.035, 0.045, 0.66, MAT.brushed, x, 0.34, z, 8);
  CY(g, 0.2, 0.23, 0.03, MAT.darkSteel, x, 0.03, z, 12);
}

function roomShell(g, w, d, h, opts = {}) {
  const { wall = MAT.darkWall, floor = MAT.concrete, accent = MAT.gold, sideLow = 1.1, backTrim = true } = opts;
  B(g, w, 0.1, d, floor, 0, 0.05, 0);
  B(g, w, h, 0.22, wall, 0, h / 2, -d / 2 + 0.11);
  B(g, w, 0.16, 0.3, accent, 0, h + 0.02, -d / 2 + 0.11);
  B(g, w * 0.96, 0.05, 0.26, accent, 0, 0.14, -d / 2 + 0.13);
  // stepped side walls (cutaway for the camera)
  const sideMat = wall;
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.11);
    B(g, 0.22, h * 0.7, d * 0.42, sideMat, x, h * 0.35, -d / 2 + d * 0.21);
    B(g, 0.22, sideLow, d * 0.58, sideMat, x, sideLow / 2, d / 2 - d * 0.29);
    B(g, 0.28, 0.1, d * 0.42, accent, x, h * 0.7 + 0.03, -d / 2 + d * 0.21);
    B(g, 0.28, 0.08, d * 0.58, accent, x, sideLow + 0.03, d / 2 - d * 0.29);
    B(g, 0.32, 0.32, 0.32, accent, x, h * 0.7, -d / 2 + d * 0.42);
  }
  if (backTrim) {
    B(g, 0.36, h + 0.2, 0.36, accent, -w / 2 + 0.18, h / 2, -d / 2 + 0.18);
    B(g, 0.36, h + 0.2, 0.36, accent, w / 2 - 0.18, h / 2, -d / 2 + 0.18);
  }
}

// ---------------------------------------------------------------------------
// FURNITURE / DECOR
// ---------------------------------------------------------------------------

function buildCrateStack(g) {
  B(g, 1.5, 0.12, 1.5, MAT.wood, 0, 0.06, 0);
  B(g, 1.3, 1.1, 1.3, MAT.woodLight, 0, 0.67, 0, 0.04);
  for (const s of [-1, 1]) {
    B(g, 0.12, 1.14, 1.36, MAT.wood, s * 0.52, 0.67, 0, 0.04);
    B(g, 1.36, 1.14, 0.12, MAT.wood, 0, 0.67, s * 0.52, 0.04);
    B(g, 1.36, 0.12, 1.36, MAT.wood, 0, 0.2 + (s > 0 ? 0.95 : 0), 0, 0.04);
  }
  B(g, 0.8, 0.62, 0.74, MAT.wood, 0.28, 1.55, -0.12, -0.25);
  B(g, 0.84, 0.07, 0.78, MAT.darkSteel, 0.28, 1.86, -0.12, -0.25);
  plate(g, 'FRAGILE', 0.05, 0.78, 0.663, 0.55, 0.16, { bg: '#c9a250', fg: '#1b1b1b', border: '#1b1b1b', frame: false });
}

function buildMetalShelf(g) {
  for (const x of [-1.1, 1.1]) for (const z of [-0.34, 0.34]) B(g, 0.09, 2.4, 0.09, MAT.steel, x, 1.2, z);
  for (const y of [0.18, 0.82, 1.46, 2.08]) B(g, 2.3, 0.07, 0.8, MAT.gunmetal, 0, y, 0);
  B(g, 2.3, 0.05, 0.07, MAT.steel, 0, 2.38, -0.36);
  B(g, 2.3, 0.05, 0.07, MAT.steel, 0, 2.38, 0.36);
  B(g, 0.5, 0.42, 0.5, MAT.woodLight, -0.65, 0.42, 0);
  B(g, 0.42, 0.35, 0.5, MAT.crimson, 0.35, 0.39, 0);
  B(g, 0.55, 0.5, 0.46, MAT.gunmetal, 0.6, 1.07, 0);
  B(g, 0.5, 0.32, 0.5, MAT.wood, -0.5, 0.98, 0.05, 0.2);
  B(g, 0.6, 0.42, 0.5, MAT.darkSteel, -0.3, 1.7, 0);
  B(g, 0.36, 0.3, 0.4, MAT.crimson, 0.55, 1.65, 0);
  B(g, 0.46, 0.3, 0.46, MAT.woodLight, -0.55, 2.27, 0);
  plate(g, 'STOCK', 0.4, 2.18, 0.365, 0.55, 0.15, { frame: false, bg: '#1a1d22', fg: '#c9c2b2' });
}

function buildOfficeDesk(g) {
  B(g, 2.1, 0.1, 1.0, MAT.mahogany, 0, 0.84, 0);
  B(g, 0.12, 0.8, 0.9, MAT.mahogany, -0.92, 0.42, 0);
  B(g, 0.5, 0.72, 0.84, MAT.darkSteel, 0.65, 0.38, 0);
  for (let i = 0; i < 3; i++) B(g, 0.4, 0.03, 0.02, MAT.brushed, 0.65, 0.22 + i * 0.22, 0.43);
  B(g, 0.72, 0.44, 0.06, MAT.black, -0.28, 1.16, -0.18);
  B(g, 0.64, 0.36, 0.02, flatMat('#163b45'), -0.28, 1.16, -0.14);
  B(g, 0.26, 0.035, 0.2, MAT.darkSteel, -0.28, 0.92, 0.05);
  CY(g, 0.11, 0.16, 0.04, MAT.darkSteel, 0.55, 0.9, -0.18, 12);
  B(g, 0.03, 0.36, 0.03, MAT.brushed, 0.55, 1.1, -0.18);
  CONE(g, 0.18, 0.22, MAT.goldGlow, 0.55, 1.36, -0.18, 12);
  B(g, 0.55, 0.04, 0.36, MAT.paper, 0.25, 0.91, 0.15, 0.08);
  CY(g, 0.055, 0.06, 0.16, MAT.crimson, -0.7, 0.98, 0.22, 10);
  officeChair(g, 0, 0.95, Math.PI, MAT.crimson);
}

function buildSofa(g) {
  B(g, 2.7, 0.38, 1.05, MAT.black, 0, 0.32, 0);
  B(g, 2.6, 0.28, 0.9, flatMat('#6e1423'), 0, 0.66, 0.06);
  B(g, 2.8, 0.95, 0.28, flatMat('#6e1423'), 0, 0.82, -0.46);
  for (const s of [-1, 1]) {
    B(g, 0.22, 0.72, 1.1, flatMat('#6e1423'), s * 1.35, 0.56, 0);
    for (const q of [-1, 1]) CY(g, 0.07, 0.05, 0.16, MAT.gold, s * 1.22, 0.08, q * 0.42, 8);
  }
  B(g, 0.9, 0.5, 0.18, flatMat('#8e1d2e'), -0.65, 0.95, -0.25);
  B(g, 0.9, 0.5, 0.18, flatMat('#8e1d2e'), 0.65, 0.95, -0.25);
  B(g, 0.6, 0.46, 0.16, MAT.goldDark, 0.15, 0.92, -0.18, 0.14);
}

function buildLoungeChair(g) {
  B(g, 1.05, 0.34, 0.95, MAT.black, 0, 0.3, 0);
  B(g, 0.95, 0.24, 0.82, flatMat('#70202e'), 0, 0.6, 0.06);
  B(g, 1.1, 0.85, 0.24, flatMat('#70202e'), 0, 0.8, -0.42);
  for (const s of [-1, 1]) {
    B(g, 0.18, 0.64, 0.95, flatMat('#70202e'), s * 0.52, 0.54, 0);
    for (const q of [-1, 1]) CY(g, 0.06, 0.045, 0.14, MAT.gold, s * 0.42, 0.07, q * 0.36, 8);
  }
}

function buildPlant(g) {
  CY(g, 0.36, 0.27, 0.55, MAT.darkSteel, 0, 0.275, 0, 12);
  CY(g, 0.3, 0.3, 0.04, MAT.soil, 0, 0.56, 0, 12);
  CY(g, 0.06, 0.09, 1.0, MAT.wood, 0, 1.08, 0, 8);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const y = 1.25 + (i % 3) * 0.2;
    const leaf = ICO(g, 0.34, i % 2 ? MAT.greenLeaf : MAT.greenLeafLight, Math.cos(a) * 0.36, y, Math.sin(a) * 0.36, 0, 0.45, 1.7, 0.32);
    leaf.rotation.z = Math.cos(a) * 0.75; leaf.rotation.x = -Math.sin(a) * 0.75;
  }
  ICO(g, 0.28, MAT.greenLeafDark, 0, 1.85, 0, 0, 0.8, 1.2, 0.8);
}

function buildFloorLamp(g) {
  CY(g, 0.26, 0.3, 0.06, MAT.darkSteel, 0, 0.03, 0, 12);
  CY(g, 0.035, 0.05, 1.95, MAT.brushed, 0, 1.0, 0, 8);
  CONE(g, 0.28, 0.38, MAT.gunmetal, 0, 2.02, 0, 12, Math.PI);
  CONE(g, 0.25, 0.04, MAT.goldGlow, 0, 1.82, 0, 12, 0);
  TORUS(g, 0.29, 0.025, MAT.gold, 0, 1.84, 0);
}

function buildBarCounter(g) {
  B(g, 3.4, 1.0, 0.7, MAT.mahogany, 0, 0.5, 0.1);
  B(g, 3.6, 0.1, 0.9, MAT.marble, 0, 1.05, 0.1);
  B(g, 3.46, 0.08, 0.02, MAT.gold, 0, 0.96, 0.46);
  for (let i = 0; i < 6; i++) B(g, 0.03, 0.78, 0.02, MAT.woodLight, -1.35 + i * 0.54, 0.5, 0.455);
  B(g, 3.2, 0.07, 0.34, MAT.darkSteel, 0, 0.72, -0.4);
  B(g, 3.1, 0.05, 0.3, MAT.gunmetal, 0, 1.35, -0.42);
  for (let i = 0; i < 9; i++) {
    const col = [MAT.greenLeafLight, MAT.goldDark, MAT.crimsonBright, MAT.brushed, MAT.warmGlow][i % 5];
    CY(g, 0.045, 0.055, 0.26 + (i % 3) * 0.05, col, -1.25 + i * 0.3, 1.52 + (i % 3) * 0.02, -0.42, 8);
    CY(g, 0.018, 0.022, 0.1, MAT.brushed, -1.25 + i * 0.3, 1.7, -0.42, 6);
  }
  barStool(g, -1.05, 1.0); barStool(g, 0, 1.0); barStool(g, 1.05, 1.0);
  // colourful bottles on the counter
  CY(g, 0.055, 0.065, 0.22, MAT.greenLeafLight, -0.9, 1.21, 0.2, 8);
  CY(g, 0.05, 0.06, 0.24, MAT.crimsonBright, 0.7, 1.22, 0.2, 8);
}

function buildRug(g) {
  B(g, 3.2, 0.025, 2.2, flatMat('#6b1120'), 0, 0.018, 0);
  B(g, 2.8, 0.03, 1.8, flatMat('#8e1a2f'), 0, 0.022, 0);
  B(g, 2.3, 0.034, 1.3, flatMat('#5a0d19'), 0, 0.026, 0);
  for (const s of [-1, 1]) {
    B(g, 3.24, 0.03, 0.06, MAT.gold, 0, 0.024, s * 1.02);
    B(g, 0.06, 0.03, 2.24, MAT.gold, s * 1.56, 0.024, 0);
  }
}

function buildSafe(g) {
  B(g, 1.25, 1.5, 1.2, MAT.darkSteel, 0, 0.83, 0);
  B(g, 1.32, 0.1, 1.26, MAT.gunmetal, 0, 1.62, 0);
  B(g, 1.05, 1.25, 0.08, MAT.gunmetal, 0, 0.86, 0.62);
  B(g, 0.72, 0.92, 0.06, MAT.steel, 0, 0.86, 0.68);
  CY(g, 0.17, 0.17, 0.08, MAT.gold, 0, 0.92, 0.74, 16, Math.PI / 2);
  B(g, 0.36, 0.06, 0.08, MAT.brushed, 0, 0.92, 0.78);
  B(g, 0.08, 0.36, 0.08, MAT.brushed, 0, 0.92, 0.78);
  B(g, 0.22, 0.3, 0.05, MAT.black, 0.3, 1.35, 0.69);
  B(g, 0.16, 0.05, 0.055, MAT.greenGlow, 0.3, 1.42, 0.7);
  for (let i = 0; i < 3; i++) CY(g, 0.035, 0.035, 0.05, MAT.gold, 0.22 + (i % 2) * 0.14, 1.31 + Math.floor(i / 2) * 0.12, 0.72, 8, Math.PI / 2);
  for (const s of [-1, 1]) B(g, 0.2, 0.22, 1.26, MAT.steel, s * 0.55, 0.12, 0);
}

function buildStatue(g, gold = false) {
  const mat = gold ? MAT.gold : MAT.marble;
  B(g, 0.9, 0.2, 0.9, MAT.darkSteel, 0, 0.1, 0);
  B(g, 0.72, 0.78, 0.72, gold ? MAT.goldDark : MAT.gunmetal, 0, 0.58, 0);
  B(g, 0.88, 0.1, 0.88, gold ? MAT.gold : MAT.marble, 0, 1.0, 0);
  if (gold) {
    // stylised gold panther
    B(g, 0.34, 0.4, 1.0, mat, 0, 1.42, 0.05);
    B(g, 0.36, 0.52, 0.4, mat, 0, 1.72, 0.38).rotation.x = 0.3;
    B(g, 0.32, 0.34, 0.42, mat, 0, 2.01, 0.62);
    B(g, 0.26, 0.2, 0.24, mat, 0, 1.94, 0.88);
    for (const s of [-1, 1]) {
      CONE(g, 0.07, 0.16, mat, s * 0.13, 2.21, 0.56, 4);
      B(g, 0.1, 0.65, 0.12, mat, s * 0.16, 1.2, 0.36);
      B(g, 0.1, 0.65, 0.12, mat, s * 0.16, 1.2, -0.3);
    }
    TORUS(g, 0.3, 0.04, mat, 0, 1.55, -0.52, 0.5, 0, 0, Math.PI);
  } else {
    B(g, 0.48, 0.5, 0.32, mat, 0, 1.32, 0);
    SP(g, 0.27, mat, 0, 1.82, 0, 0.92, 1.05, 0.9, 10, 8);
    B(g, 0.12, 0.14, 0.2, mat, 0, 1.84, 0.22);
    B(g, 0.3, 0.12, 0.1, mat, 0, 1.64, 0.14);
    for (const s of [-1, 1]) {
      B(g, 0.16, 0.36, 0.22, mat, s * 0.31, 1.36, 0.02);
      B(g, 0.2, 0.1, 0.3, mat, s * 0.24, 1.1, 0.02);
    }
  }
}

function buildTVScreen(g) {
  B(g, 2.4, 1.4, 0.12, MAT.black, 0, 0, 0);
  B(g, 2.28, 1.28, 0.04, flatMat('#0a1016'), 0, 0, 0.07);
  const s = plane(g, screenTexture('data', 12), 2.2, 1.2, 0, 0, 0.095);
  B(g, 0.1, 0.2, 0.14, MAT.darkSteel, -0.9, -0.76, 0);
  B(g, 0.1, 0.2, 0.14, MAT.darkSteel, 0.9, -0.76, 0);
  B(g, 2.44, 0.05, 0.2, MAT.crimson, 0, -0.73, 0);
  return s;
}

function buildNeonSign(g, def) {
  const text = def.id === 'red_neon_emblem' ? 'CRIME EMPIRE' : 'UNDERWORLD';
  B(g, def.w, 0.08, 0.08, MAT.darkSteel, 0, 0.66, 0);
  B(g, def.w * 0.92, 0.05, 0.05, MAT.darkSteel, 0, 0.48, 0);
  const col = def.id === 'red_neon_emblem' ? '#ff3653' : '#ffcf6a';
  const border = def.id === 'red_neon_emblem' ? '#ff3653' : '#e8b552';
  plane(g, textTexture(text, { transparent: true, bg: 'rgba(0,0,0,0)', fg: col, border, w: 768, h: 220, size: def.id === 'red_neon_emblem' ? 86 : 74 }), def.w * 1.02, def.h * 1.35, 0, 0.05, 0.05, { transparent: true });
  // backing glow tube
  B(g, def.w * 0.96, 0.04, 0.04, flatMat(col), 0, -0.38, 0.02);
  B(g, def.w * 0.96, 0.04, 0.04, flatMat(col), 0, 0.46, 0.02);
}

function buildCeilingLamp(g) {
  CY(g, 0.03, 0.03, 0.6, MAT.darkSteel, 0, -0.35, 0, 6);
  CONE(g, 0.72, 0.45, MAT.gunmetal, 0, -0.42, 0, 20, Math.PI);
  CONE(g, 0.62, 0.16, flatMat('#ffe1a6'), 0, -0.58, 0, 20, Math.PI);
  TORUS(g, 0.25, 0.07, MAT.brushed, 0, 0.0, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.09;
    LINE(g, [[0, -0.25, 0], [Math.cos(a) * 0.6, 0.02, Math.sin(a) * 0.6]], new THREE.LineBasicMaterial({ color: 0x15171a }));
  }
}

function buildThrone(g) {
  B(g, 2.4, 0.3, 1.9, MAT.black, 0, 0.15, 0);
  B(g, 2.1, 0.12, 1.6, MAT.goldDark, 0, 0.36, 0);
  B(g, 1.7, 0.9, 1.4, flatMat('#5e0e1c'), 0, 0.8, 0.05);
  B(g, 2.0, 2.6, 0.34, MAT.black, 0, 1.9, -0.78);
  B(g, 1.72, 2.2, 0.12, flatMat('#6e1122'), 0, 1.86, -0.58);
  B(g, 2.16, 0.14, 0.46, MAT.gold, 0, 3.22, -0.74);
  for (const s of [-1, 1]) {
    B(g, 0.34, 1.25, 1.5, MAT.black, s * 1.02, 0.9, 0.05);
    B(g, 0.38, 0.16, 1.56, MAT.gold, s * 1.02, 1.56, 0.05);
    B(g, 0.28, 0.86, 0.28, MAT.gold, s * 1.2, 1.25, 0.86);
    OPAL: CONE(g, 0.16, 0.42, MAT.gold, s * 0.86, 3.48, -0.74, 5);
  }
  for (let i = 0; i < 5; i++) OPACITY_LABEL: B(g, 0.12, 0.75, 0.06, MAT.gold, -0.5 + i * 0.25, 2.42, -0.5);
  // crown peak
  CONE(g, 0.34, 0.7, MAT.gold, 0, 3.72, -0.74, 4);
  SP(g, 0.16, MAT.crimsonGlow, 0, 3.6, -0.42);
}

// ---------------------------------------------------------------------------
// STRUCTURE + SECURITY
// ---------------------------------------------------------------------------

function wallPanel(g, mat, w = 3.0, h = 3.2, d = 0.3, opts = {}) {
  const { trim = MAT.darkSteel, accent = null, bands = 2 } = opts;
  B(g, w, h, d, mat, 0, h / 2, 0);
  B(g, w + 0.1, 0.2, d + 0.12, trim, 0, 0.1, 0);
  B(g, w + 0.1, 0.14, d + 0.12, accent || trim, 0, h - 0.07, 0);
  if (accent) {
    for (let i = 1; i <= bands; i++) B(g, w + 0.04, 0.05, d + 0.06, accent, 0, (h / (bands + 1)) * i, 0);
    for (const s of [-1, 1]) B(g, 0.14, h, d + 0.08, accent, s * (w / 2 - 0.02), h / 2, 0);
  }
  for (const s of [-1, 1]) for (const q of [0.35, h - 0.35]) {
    B(g, 0.06, 0.06, d + 0.06, MAT.brushed, s * (w / 2 - 0.16), q, 0);
  }
  return g;
}

function buildGlassPartition(g) {
  B(g, 3.0, 2.8, 0.06, MAT.glass, 0, 1.42, 0);
  for (const x of [-1.5, -0.5, 0.5, 1.5]) B(g, 0.1, 2.9, 0.14, MAT.darkSteel, x, 1.45, 0);
  B(g, 3.1, 0.12, 0.18, MAT.darkSteel, 0, 2.9, 0);
  B(g, 3.1, 0.12, 0.18, MAT.darkSteel, 0, 0.06, 0);
  B(g, 2.9, 0.06, 0.1, MAT.gold, 0, 2.86, 0);
  return g;
}

function buildWindowWall(g) {
  wallPanel(g, MAT.concrete, 3.0, 3.2, 0.26, { trim: MAT.darkSteel });
  for (const x of [-0.72, 0.72]) {
    B(g, 1.16, 1.5, 0.3, MAT.glassDark, x, 1.85, 0);
    B(g, 1.3, 0.1, 0.36, MAT.darkSteel, x, 1.05, 0);
    B(g, 1.3, 0.1, 0.36, MAT.darkSteel, x, 2.65, 0);
    for (const dx of [-0.62, 0.62]) B(g, 0.1, 1.72, 0.36, MAT.darkSteel, x + dx, 1.85, 0);
    B(g, 0.06, 1.5, 0.36, MAT.darkSteel, x, 1.85, 0);
    B(g, 1.16, 0.06, 0.36, MAT.darkSteel, x, 1.85, 0);
  }
  return g;
}

function buildGarageDoor(g) {
  B(g, 6.0, 4.6, 0.36, MAT.darkSteel, 0, 2.3, 0);
  for (let i = 0; i < 9; i++) B(g, 5.5, 0.4, 0.44, i % 2 ? MAT.gunmetalWall : MAT.gunmetal, 0, 0.35 + i * 0.46, 0.02);
  B(g, 6.2, 0.35, 0.5, MAT.hazard, 0, 4.65, 0.03);
  for (const s of [-1, 1]) {
    B(g, 0.34, 4.9, 0.5, MAT.steel, s * 2.92, 2.4, 0.02);
    B(g, 0.1, 0.5, 0.6, MAT.gold, s * 2.92, 2.5, 0.04);
  }
  B(g, 6.4, 0.2, 0.56, MAT.crimson, 0, 4.95, 0.02);
  for (let i = 0; i < 5; i++) B(g, 0.28, 0.12, 0.52, MAT.warmGlow, -2 + i * 1, 3.9, 0.2);
  return g;
}

function buildSecurityGate(g) {
  for (const s of [-1, 1]) {
    B(g, 0.42, 3.3, 0.55, MAT.steel, s * 1.9, 1.65, 0);
    B(g, 0.52, 0.2, 0.65, MAT.darkSteel, s * 1.9, 3.36, 0);
    B(g, 0.36, 0.36, 0.56, MAT.hazard, s * 1.9, 0.25, 0);
  }
  B(g, 3.8, 0.26, 0.34, MAT.steel, 0, 3.15, 0);
  for (let i = 0; i < 9; i++) B(g, 0.1, 2.85, 0.14, i % 3 === 0 ? MAT.gold : MAT.brushed, -1.55 + i * 0.39, 1.58, 0);
  B(g, 3.8, 0.1, 0.18, MAT.brushed, 0, 0.75, 0);
  B(g, 3.8, 0.1, 0.18, MAT.brushed, 0, 2.45, 0);
  SP(g, 0.15, MAT.redLight, 0, 3.44, 0.14);
  B(g, 0.26, 0.1, 0.12, MAT.black, 0, 3.3, 0);
  return g;
}

function buildPillar(g) {
  B(g, 0.8, 0.24, 0.8, MAT.darkSteel, 0, 0.12, 0);
  B(g, 0.6, 4.0, 0.6, MAT.gunmetal, 0, 2.16, 0);
  for (let i = 0; i < 6; i++) B(g, 0.7, 0.08, 0.7, MAT.steel, 0, 0.45 + i * 0.65, 0);
  B(g, 0.88, 0.2, 0.88, MAT.darkSteel, 0, 4.24, 0);
  for (const s of [-1, 1]) for (const q of [-1, 1]) B(g, 0.08, 4.0, 0.08, MAT.goldDark, s * 0.31, 2.16, q * 0.31);
  return g;
}

function buildStaircase(g) {
  // 12 steps climbing toward -z up to 4 m
  for (let i = 0; i < 12; i++) {
    const y = 0.18 + i * 0.33, z = 2.0 - i * 0.33;
    B(g, 2.0, 0.14, 0.38, MAT.gunmetal, 0, y, z);
    B(g, 2.02, 0.03, 0.08, MAT.hazard, 0, y + 0.075, z + 0.12);
  }
  B(g, 2.3, 0.16, 1.1, MAT.steel, 0, 4.02, -2.05);
  // stringers
  for (const s of [-1, 1]) {
    const str = B(g, 0.12, 0.28, 4.4, MAT.steel, s * 1.05, 2.0, 0);
    str.rotation.x = -0.785;
    // handrail
    const rail = CY(g, 0.045, 0.045, 4.5, MAT.brushed, s * 1.02, 3.05, 0, 8, Math.PI / 2 - 0.68);
    rail.position.set(s * 1.02, 2.95, 0); rail.rotation.set(-0.68, 0, 0);
    for (let i = 0; i < 5; i++) {
      const z = 1.6 - i * 0.82, base = 0.3 + (1.6 - z) * 0.9;
      B(g, 0.06, 1.0, 0.06, MAT.darkSteel, s * 1.02, base + 0.5, z);
    }
  }
  return g;
}

function buildElevator(g) {
  B(g, 2.2, 4.2, 0.3, MAT.steel, 0, 2.1, -1.0);
  for (const s of [-1, 1]) B(g, 0.34, 4.2, 2.0, MAT.steel, s * 0.93, 2.1, 0);
  B(g, 2.2, 0.34, 2.0, MAT.steel, 0, 4.05, 0);
  B(g, 1.45, 3.4, 0.16, MAT.gunmetal, 0, 1.82, 0.82);
  B(g, 0.05, 3.4, 0.2, MAT.darkSteel, 0, 1.82, 0.84);
  B(g, 0.32, 0.42, 0.1, MAT.black, 0.55, 1.5, 0.95);
  B(g, 0.22, 0.08, 0.08, MAT.greenGlow, 0.55, 1.58, 0.99);
  B(g, 0.1, 0.1, 0.1, MAT.redLight, 0.55, 1.45, 0.99);
  B(g, 2.1, 0.18, 0.26, MAT.hazard, 0, 4.26, 0.86);
  plate(g, 'FREIGHT LIFT', 0, 4.0, 0.9, 1.2, 0.24, { sub: 'UPPER LEVEL ACCESS', size: 58 });
  return g;
}

function buildLoftDeck(g, def) {
  const w = def.w, d = def.d, y = LOFT_Y;
  B(g, w, 0.24, d, MAT.steel, 0, y - 0.12, 0);
  B(g, w - 0.4, 0.04, d - 0.4, MAT.gunmetal, 0, y + 0.02, 0);
  for (let i = -4; i <= 4; i++) B(g, 0.05, 0.045, d - 0.5, MAT.darkSteel, i * 1.0, y + 0.045, 0);
  // hazard front lip
  B(g, w, 0.12, 0.12, MAT.hazard, 0, y - 0.02, d / 2 - 0.06);
  // railings (back + sides, open front middle for future access)
  const railH = 1.05;
  for (let i = 0; i <= 8; i++) {
    B(g, 0.07, railH, 0.07, MAT.darkSteel, -w / 2 + 0.15 + i * ((w - 0.3) / 8), y + railH / 2, -d / 2 + 0.12);
  }
  B(g, w - 0.2, 0.07, 0.07, MAT.brushed, 0, y + railH, -d / 2 + 0.12);
  B(g, w - 0.2, 0.05, 0.05, MAT.gunmetal, 0, y + railH * 0.55, -d / 2 + 0.12);
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 4; i++) B(g, 0.07, railH, 0.07, MAT.darkSteel, s * (w / 2 - 0.12), y + railH / 2, -d / 2 + 0.2 + i * ((d - 0.5) / 4));
    B(g, 0.07, 0.07, d - 0.2, MAT.brushed, s * (w / 2 - 0.12), y + railH, 0);
    B(g, 0.05, 0.05, d - 0.2, MAT.gunmetal, s * (w / 2 - 0.12), y + railH * 0.55, 0);
    B(g, 0.07, railH, 0.07, MAT.gold, s * (w / 2 - 0.12), y + railH / 2, d / 2 - 0.12);
  }
  // support columns
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(g, 0.22, y - 0.24, 0.22, MAT.steel, sx * (w / 2 - 0.35), (y - 0.24) / 2, sz * (d / 2 - 0.35));
    B(g, 0.4, 0.14, 0.4, MAT.darkSteel, sx * (w / 2 - 0.35), 0.07, sz * (d / 2 - 0.35));
  }
  plate(g, 'UPPER LOFT', 0, y - 0.3, d / 2 + 0.02, 1.3, 0.25, { sub: 'PRESS L TO PLACE ON UPPER', size: 56 });
  return g;
}

function buildFloorPad(g) {
  B(g, 4.0, 0.025, 3.0, flatMat('#6b1a28'), 0, 0.02, 0);
  B(g, 3.7, 0.032, 2.7, flatMat('#8a2434'), 0, 0.024, 0);
  for (const s of [-1, 1]) {
    B(g, 4.0, 0.036, 0.08, MAT.gold, 0, 0.028, s * 1.4);
    B(g, 0.08, 0.036, 3.0, MAT.gold, s * 1.92, 0.028, 0);
  }
  // stencil chevrons
  for (let i = -1; i <= 1; i++) {
    const a = B(g, 0.5, 0.04, 0.1, flatMat('#e8b552'), i * 0.9, 0.03, 0, 0.5);
    const b = B(g, 0.5, 0.04, 0.1, flatMat('#e8b552'), i * 0.9, 0.03, 0, -0.5);
  }
  return g;
}

function buildSecurityCamera(g) {
  B(g, 0.18, 0.34, 0.1, MAT.darkSteel, 0, 0.1, -0.1);
  B(g, 0.08, 0.08, 0.34, MAT.brushed, 0, 0.0, 0.05);
  const body = new THREE.Group(); body.position.set(0, -0.05, 0.2); body.rotation.x = 0.25; g.add(body);
  B(body, 0.24, 0.2, 0.5, MAT.white, 0, 0, 0);
  B(body, 0.26, 0.08, 0.54, MAT.darkSteel, 0, 0.12, 0);
  CY(body, 0.075, 0.085, 0.1, MAT.black, 0, 0, 0.28, 12, Math.PI / 2);
  CY(body, 0.052, 0.052, 0.105, flatMat('#1d3346'), 0, 0, 0.285, 12, Math.PI / 2);
  SP(body, 0.025, MAT.redLight, 0.08, 0.09, 0.18);
  return g;
}

function buildAlarmSystem(g) {
  B(g, 0.66, 0.86, 0.32, MAT.white, 0, 0, 0);
  B(g, 0.7, 0.08, 0.36, MAT.crimson, 0, 0.45, 0);
  B(g, 0.4, 0.28, 0.05, MAT.black, 0, 0.08, 0.165);
  B(g, 0.31, 0.18, 0.03, flatMat('#57e3a1'), 0, 0.08, 0.2);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) SP(g, 0.03, MAT.darkSteel, -0.1 + i * 0.1, -0.12 - j * 0.075, 0.2);
  B(g, 0.26, 0.18, 0.2, MAT.darkSteel, 0.06, 0.58, 0);
  SP(g, 0.12, MAT.redLight, 0.06, 0.8, 0);
  return g;
}

function buildGuardPost(g) {
  B(g, 2.0, 0.95, 0.8, MAT.gunmetal, 0, 0.5, 0.1);
  B(g, 2.2, 0.1, 0.96, MAT.darkSteel, 0, 1.02, 0.1);
  B(g, 2.0, 0.05, 0.05, MAT.crimson, 0, 0.92, 0.52);
  for (let i = 0; i < 3; i++) {
    B(g, 0.66, 0.42, 0.08, MAT.black, -0.68 + i * 0.68, 1.36, -0.2);
    B(g, 0.56, 0.32, 0.03, flatMat(i === 1 ? '#163b45' : '#2b3036'), -0.68 + i * 0.68, 1.36, -0.15);
  }
  B(g, 0.9, 0.32, 0.02, flatMat('#243e44'), 1.1, 1.64, 0.0, 0);
  B(g, 0.1, 0.6, 0.1, MAT.darkSteel, 0, 1.4, -0.18);
  SP(g, 0.14, MAT.blueLight, -0.74, 1.84, 0.0);
  const rail = new THREE.Group(); rail.position.set(-0.75, 0, 0.66); g.add(rail);
  B(rail, 0.08, 1.0, 0.08, MAT.steel, 0, 0.5, 0);
  B(rail, 0.08, 1.0, 0.08, MAT.steel, 1.5, 0.5, 0);
  B(rail, 1.6, 0.12, 0.12, MAT.hazard, 0.75, 0.95, 0);
  plate(g, 'SECURITY', 0.2, 0.5, 0.51, 0.75, 0.18, { bg: '#1a1d22', fg: '#e9e4d9', border: '#3a3f47', frame: false });
  return g;
}
// ---------------------------------------------------------------------------
// WEAPONS DEPARTMENT
// ---------------------------------------------------------------------------

function displayTableBase(g, def, opts = {}) {
  const { glassH = 0.56, open = false, topMat = MAT.darkSteel, padMat = MAT.black, trim = MAT.gold, label = '' } = opts;
  const w = def.w, d = def.d;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(g, 0.1, 0.84, 0.1, MAT.gunmetal, sx * (w / 2 - 0.18), 0.43, sz * (d / 2 - 0.16));
    B(g, 0.16, 0.05, 0.16, MAT.brushed, sx * (w / 2 - 0.18), 0.025, sz * (d / 2 - 0.16));
  }
  B(g, w - 0.24, 0.08, 0.08, MAT.gunmetal, 0, 0.25, -d / 2 + 0.16);
  B(g, 0.08, 0.08, d - 0.3, MAT.gunmetal, -w / 2 + 0.18, 0.25, 0);
  B(g, 0.08, 0.08, d - 0.3, MAT.gunmetal, w / 2 - 0.18, 0.25, 0);
  B(g, w, 0.12, d, topMat, 0, 0.87, 0);
  B(g, w - 0.24, 0.04, d - 0.22, padMat, 0, 0.945, 0);
  B(g, w + 0.04, 0.08, 0.07, trim, 0, 0.87, d / 2 - 0.04);
  B(g, w + 0.04, 0.05, 0.07, trim, 0, 0.87, -d / 2 + 0.04);
  if (!open) {
    const y0 = 0.97, xw = w - 0.36, zd = d - 0.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.055, glassH + 0.08, 0.055, trim, sx * xw / 2, y0 + glassH / 2, sz * zd / 2);
    B(g, xw + 0.08, 0.055, 0.055, trim, 0, y0 + glassH, zd / 2);
    B(g, xw + 0.08, 0.055, 0.055, trim, 0, y0 + glassH, -zd / 2);
    B(g, 0.055, 0.055, zd + 0.08, trim, xw / 2, y0 + glassH, 0);
    B(g, 0.055, 0.055, zd + 0.08, trim, -xw / 2, y0 + glassH, 0);
    B(g, xw, glassH, 0.03, MAT.glass, 0, y0 + glassH / 2, zd / 2);
    B(g, xw, glassH, 0.03, MAT.glass, 0, y0 + glassH / 2, -zd / 2);
    B(g, 0.03, glassH, zd, MAT.glass, xw / 2, y0 + glassH / 2, 0);
    B(g, 0.03, glassH, zd, MAT.glass, -xw / 2, y0 + glassH / 2, 0);
    B(g, xw, 0.03, zd, MAT.glass, 0, y0 + glassH + 0.025, 0);
    B(g, xw - 0.16, 0.08, 0.03, MAT.crimsonGlow, 0, y0 + 0.06, -zd / 2 + 0.05);
  }
  if (label) plate(g, label, 0, 0.87, d / 2 + 0.045, 1.05, 0.25, { sub: 'FICTIONAL GOODS', size: 64 });
  return 0.97;
}

function buildPistolTable(g, def) {
  const gilded = def.id === 'gilded_pistol_table';
  displayTableBase(g, def, {
    glassH: 0.6, topMat: gilded ? MAT.marble : MAT.darkSteel, padMat: gilded ? MAT.crimsonWall : MAT.black,
    trim: gilded ? MAT.gold : MAT.brushed, label: gilded ? 'GILDED' : 'PISTOL',
  });
  for (let i = -1; i <= 1; i++) {
    if (gilded) B(g, 0.38, 0.08, 0.3, MAT.crimson, i * 0.72, 1.0, 0);
    gunPistol(g, i * 0.72, gilded ? 1.05 : 0.98, 0.02, 0.15 * i, gilded ? 1.18 : 1.05, gilded ? MAT.gold : MAT.brushed);
    if (gilded) { CY(g, 0.06, 0.06, 0.02, MAT.gold, i * 0.72 - 0.34, 1.03, 0.22, 12); SP(g, 0.055, MAT.crimsonGlow, i * 0.72 - 0.34, 1.06, 0.22); }
  }
  if (gilded) {
    TORUS(g, 0.16, 0.03, MAT.gold, 0, 1.55, -0.4, 0, 0, 0, Math.PI);
    B(g, 0.12, 0.12, 0.12, MAT.gold, -def.w / 2 + 0.36, 1.63, 0);
    B(g, 0.12, 0.12, 0.12, MAT.gold, def.w / 2 - 0.36, 1.63, 0);
  }
  return g;
}

function buildSmgTable(g, def) {
  displayTableBase(g, def, { glassH: 0.58, trim: MAT.crimson, label: 'SMG' });
  gunSmg(g, -0.75, 0.98, 0, 0.15, 1.05);
  gunSmg(g, 0.2, 0.98, -0.12, -0.1, 1.1);
  gunSmg(g, 0.82, 0.98, 0.2, 0.06, 0.92);
  CY(g, 0.06, 0.07, 0.12, MAT.brushed, -0.25, 1.03, 0.38, 10);
  for (let i = 0; i < 3; i++) CY(g, 0.02, 0.02, 0.16, MAT.gold, 0.48 + i * 0.05, 1.05, 0.38, 8);
  return g;
}

function buildShotgunTable(g, def) {
  displayTableBase(g, def, { glassH: 0.58, trim: MAT.brushed, label: 'SHOTGUN' });
  gunShotgun(g, -0.7, 0.98, 0.12, 0.12, 1.05);
  gunShotgun(g, 0.25, 0.98, -0.14, -0.14, 1.08);
  B(g, 0.5, 0.12, 0.3, flatMat('#7a1f2d'), 0.86, 1.02, 0.28, 0.2);
  for (let i = 0; i < 5; i++) CY(g, 0.028, 0.028, 0.12, MAT.crimson, 0.72 + i * 0.075, 1.12, 0.28, 8);
  return g;
}

function buildRifleTable(g, def) {
  displayTableBase(g, def, { glassH: 0.62, topMat: MAT.gunmetal, trim: MAT.gold, label: 'RIFLE' });
  gunRifle(g, -0.55, 1.02, 0.15, 0.08, 1.02, MAT.gunmetal, MAT.gold);
  gunRifle(g, 0.42, 1.02, -0.16, -0.1, 1.0, MAT.darkSteel, MAT.crimsonBright);
  B(g, 0.34, 0.14, 0.34, flatMat('#27301f'), -1.05, 1.06, -0.28, 0.2);
  for (let i = 0; i < 4; i++) CY(g, 0.025, 0.025, 0.13, MAT.brushed, -1.17 + i * 0.08, 1.16, -0.28, 8);
  return g;
}
function buildHeavyTable(g, def) {
  const y = displayTableBase(g, def, { open: true, topMat: MAT.gunmetal, padMat: MAT.darkWall, trim: MAT.crimson, label: 'HEAVY' });
  // launcher tube on a rotating tripod, pointed across the table
  gunLauncher(g, -0.15, 1.22, 0);
  for (const s of [-1, 1]) {
    const leg = B(g, 0.07, 0.9, 0.07, MAT.darkSteel, -0.25 + s * 0.3, 0.7, 0.28);
    leg.rotation.x = 0.45; leg.rotation.z = -s * 0.42;
    const leg2 = B(g, 0.07, 0.9, 0.07, MAT.darkSteel, -0.25 + s * 0.3, 0.7, -0.28);
    leg2.rotation.x = -0.45; leg2.rotation.z = -s * 0.42;
  }
  // ammo crate beside the launcher
  B(g, 0.6, 0.42, 0.56, flatMat('#2e3a28'), 0.98, 1.19, 0.18, 0.15);
  B(g, 0.62, 0.07, 0.58, MAT.hazard, 0.98, 1.41, 0.18, 0.15);
  for (let i = 0; i < 3; i++) CY(g, 0.075, 0.075, 0.38, MAT.goldDark, -1.1, 1.16, 0.28 + i * 0.02, 10, 0, 0, 0.4 + i * 0.4);
  TORUS(g, 0.3, 0.025, MAT.hazard, -0.3, 0.45, 0, 0, 0, 0, Math.PI);
  return g;
}

function buildLegendForge(g, def) {
  // high-tier masterwork bench with gold gantry
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.16, 0.9, 0.16, MAT.black, sx * (def.w / 2 - 0.25), 0.45, sz * 0.65);
  B(g, def.w, 0.16, 1.5, MAT.black, 0, 0.92, 0);
  B(g, def.w - 0.2, 0.06, 1.3, MAT.marble, 0, 1.03, 0);
  B(g, def.w + 0.05, 0.1, 0.08, MAT.gold, 0, 0.92, 0.74);
  B(g, def.w - 0.1, 0.09, 0.07, MAT.goldGlow, 0, 1.01, -0.66);
  // gantry
  for (const s of [-1, 1]) {
    B(g, 0.15, 1.9, 0.15, MAT.black, s * (def.w / 2 - 0.2), 1.2, -0.68);
    B(g, 0.22, 0.12, 0.2, MAT.gold, s * (def.w / 2 - 0.2), 2.15, -0.68);
  }
  B(g, def.w - 0.2, 0.16, 0.2, MAT.black, 0, 2.17, -0.68);
  B(g, def.w - 0.3, 0.05, 0.09, MAT.goldGlow, 0, 2.07, -0.58);
  for (const s of [-1, 1]) {
    CONE(g, 0.2, 0.32, MAT.goldGlow, s * 1.0, 1.86, -0.36, 14, Math.PI);
    CY(g, 0.025, 0.025, 0.22, MAT.gold, s * 1.0, 2.04, -0.36, 8);
  }
  // pedestal + masterwork rifle
  B(g, 2.0, 0.2, 0.5, MAT.crimsonWall, 0, 1.16, 0.05);
  B(g, 2.06, 0.05, 0.56, MAT.gold, 0, 1.28, 0.05);
  gunRifle(g, 0, 1.32, 0.05, 0.04, 1.35, MAT.black, MAT.goldGlow);
  gunRifle(g, -0.15, 1.36, 0.05, 0.06, 1.0, MAT.gold, MAT.crimsonGlow).visible = false;
  // crest
  SP(g, 0.34, MAT.crimsonGlow, 0, 1.62, -0.54, 1, 1, 0.18);
  TORUS(g, 0.4, 0.045, MAT.gold, 0, 1.62, -0.52);
  OP: CONE(g, 0.16, 0.42, MAT.gold, -def.w / 2 + 0.48, 1.12, 0.56, 4);
  OP2: CONE(g, 0.12, 0.3, MAT.gold, def.w / 2 - 0.48, 1.08, -0.58, 4);
  plate(g, 'LEGEND FORGE', 0, 0.86, 0.77, 1.75, 0.3, { sub: 'UNDERWORLD LEGEND EXCLUSIVE', size: 58 });
  return g;
}

function buildAmmoStorage(g, def) {
  B(g, 2.2, 0.14, 1.0, MAT.wood, 0, 0.07, 0);
  const crate = (x, y, z, ry = 0) => {
    B(g, 0.92, 0.5, 0.62, flatMat('#3d4731'), x, y, z, ry);
    B(g, 0.94, 0.07, 0.64, MAT.hazard, x, y + 0.22, z, ry);
    B(g, 0.94, 0.05, 0.64, MAT.darkSteel, x, y - 0.16, z, ry);
    plate(g, 'AMMO', x, y + 0.03, z + 0.325, 0.42, 0.14, { frame: false, bg: '#2c3526', fg: '#e9d79a', border: '#2c3526', ry, size: 80 });
  };
  crate(-0.6, 0.4, -0.18, 0.04); crate(0.36, 0.4, -0.16, -0.05);
  crate(-0.55, 0.92, -0.18, -0.06); crate(0.34, 0.92, -0.12, 0.08); crate(-0.15, 1.43, -0.18, 0.02);
  // open crate with brass rounds
  B(g, 0.9, 0.16, 0.6, flatMat('#4a5438'), 0.55, 1.36, 0.3, 0.1);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) CY(g, 0.05, 0.05, 0.26, MAT.goldDark, 0.3 + i * 0.16, 1.52, 0.2 + j * 0.14, 8, 0, 0, 0.3);
  B(g, 2.3, 0.1, 1.05, MAT.darkSteel, 0, 0.08, 0);
  plate(g, 'AMMUNITION', 0, 0.82, 0.52, 1.5, 0.26, { sub: 'FICTIONAL TRAINING ROUNDS', size: 60 });
  return g;
}

function buildMaintenanceBench(g, def) {
  B(g, 2.6, 0.12, 1.05, MAT.wood, 0, 0.9, 0);
  B(g, 2.72, 0.06, 1.1, MAT.darkSteel, 0, 0.96, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.11, 0.86, 0.11, MAT.darkSteel, sx * 1.18, 0.43, sz * 0.42);
  B(g, 2.2, 0.06, 0.7, MAT.gunmetal, 0, 0.35, 0);
  B(g, 0.7, 0.5, 0.56, flatMat('#8e1d29'), 0.8, 0.62, 0.1);
  B(g, 0.72, 0.08, 0.58, MAT.darkSteel, 0.8, 0.84, 0.1);
  // pegboard
  B(g, 2.55, 1.15, 0.08, MAT.woodLight, 0, 1.72, -0.45);
  B(g, 2.65, 0.1, 0.14, MAT.darkSteel, 0, 2.32, -0.45);
  for (let i = 0; i < 5; i++) {
    B(g, 0.05, 0.48, 0.04, MAT.brushed, -0.95 + i * 0.42, 1.8, -0.39);
    B(g, 0.2, 0.07, 0.04, MAT.brushed, -0.95 + i * 0.42, 2.04, -0.38);
    if (i % 2 === 0) B(g, 0.2, 0.06, 0.04, MAT.brushed, -0.95 + i * 0.42, 1.55, -0.38);
    else TORUS(g, 0.12, 0.035, MAT.darkSteel, -0.95 + i * 0.42, 1.86, -0.38, 0, 0, 0, Math.PI * 1.3);
  }
  // rifle in cradle on bench
  gunRifle(g, -0.42, 0.98, 0.1, 0.06, 1.12, MAT.gunmetal, MAT.brushed);
  B(g, 0.12, 0.18, 0.34, MAT.darkSteel, -0.72, 1.04, 0.1);
  B(g, 0.12, 0.18, 0.34, MAT.darkSteel, -0.08, 1.04, 0.1);
  CY(g, 0.32, 0.32, 0.16, MAT.brushed, 0.62, 1.08, 0.28, 16);
  CY(g, 0.13, 0.13, 0.3, MAT.darkSteel, 0.62, 1.13, 0.28, 12);
  B(g, 0.07, 0.24, 0.07, MAT.steel, 0.62, 0.98, 0.46);
  for (let i = 0; i < 3; i++) CY(g, 0.045, 0.045, 0.2, MAT.goldDark, 0.25 + i * 0.1, 1.04, -0.2, 8, 0, 0, 1.2);
  B(g, 0.62, 0.36, 0.3, MAT.black, -1.08, 1.14, -0.2);
  B(g, 0.56, 0.28, 0.02, flatMat('#ffd27a'), -1.08, 1.16, -0.04);
  plate(g, 'ARMORER', 0, 0.88, 0.55, 1.15, 0.24, { bg: '#1a1d22', fg: '#e8b552', border: '#3a3f47', frame: false });
  return g;
}

function buildWeaponVault(g, def) {
  B(g, 2.75, 2.65, 1.85, MAT.darkSteel, 0, 1.42, -0.05);
  B(g, 2.9, 0.22, 1.98, MAT.gunmetal, 0, 2.82, -0.05);
  B(g, 2.9, 0.2, 1.98, MAT.brushed, 0, 0.14, -0.05);
  for (const s of [-1, 1]) {
    B(g, 0.12, 2.25, 0.1, MAT.gold, s * 0.92, 1.48, 0.92);
    B(g, 0.1, 2.15, 0.09, MAT.gunmetal, s * 1.08, 1.48, 0.9);
    B(g, 0.16, 0.24, 0.18, MAT.steel, s * 1.15, 0.3, 0.88);
  }
  B(g, 1.86, 2.05, 0.2, MAT.gunmetal, 0, 1.5, 0.9);
  CY(g, 0.78, 0.82, 0.16, MAT.steel, 0, 1.52, 1.02, 30, Math.PI / 2);
  CY(g, 0.66, 0.68, 0.19, MAT.darkSteel, 0, 1.52, 1.08, 30, Math.PI / 2);
  TORUS(g, 0.6, 0.06, MAT.gold, 0, 1.52, 1.16, 0, 0, 0);
  CY(g, 0.24, 0.24, 0.14, MAT.gunmetal, 0, 1.52, 1.2, 20, Math.PI / 2);
  B(g, 0.82, 0.13, 0.15, MAT.brushed, 0, 1.52, 1.25);
  B(g, 0.13, 0.82, 0.15, MAT.brushed, 0, 1.52, 1.25);
  SP(g, 0.13, MAT.gold, 0, 1.52, 1.31);
  B(g, 0.36, 0.5, 0.08, MAT.black, 0.68, 2.1, 1.0);
  B(g, 0.28, 0.16, 0.03, MAT.greenGlow, 0.68, 2.18, 1.05);
  for (let i = 0; i < 3; i++) SP(g, 0.045, i === 0 ? MAT.redLight : MAT.gold, 0.55 + i * 0.13, 2.0, 1.05);
  for (let i = 0; i < 3; i++) B(g, 0.08, 2.5, 0.04, MAT.brushed, -0.6 + i * 0.6, 1.46, -1.01);
  B(g, 0.55, 0.5, 0.55, flatMat('#3d4731'), 1.08, 3.08, 0.35, 0.2);
  glassCaseWeapons(g);
  plate(g, 'SECURE VAULT', 0, 2.8, 0.99, 1.5, 0.28, { sub: 'FICTIONAL INVENTORY', size: 58 });
  return g;
}

function glassCaseWeapons(g) {
  for (let i = 0; i < 2; i++) {
    const x = -0.3 + i * 0.65;
    gunRifle(g, x, 1.9, 0.95, 0.02, 0.55, MAT.brushed, MAT.gold);
  }
}
// ---------------------------------------------------------------------------
// PRODUCT BUSINESS (fictional resources only)
// ---------------------------------------------------------------------------

function buildGrowTable(g, def) {
  B(g, 2.6, 0.12, 1.3, MAT.darkSteel, 0, 0.82, 0);
  B(g, 2.52, 0.04, 1.2, MAT.gunmetal, 0, 0.9, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) B(g, 0.1, 0.8, 0.1, MAT.gunmetal, sx * 1.14, 0.4, sz * 0.48);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(g, 0.07, 2.0, 0.07, MAT.gunmetal, sx * 1.28, 1.0, sz * 0.58);
  }
  for (const sx of [-1, 1]) B(g, 0.07, 0.07, 1.22, MAT.gunmetal, sx * 1.28, 2.0, 0);
  B(g, 2.63, 0.08, 0.08, MAT.darkSteel, 0, 2.0, 0.58);
  B(g, 2.63, 0.08, 0.08, MAT.darkSteel, 0, 2.0, -0.58);
  // grow-light bars
  for (const z of [-0.36, 0, 0.36]) {
    B(g, 2.3, 0.06, 0.16, MAT.black, 0, 1.88, z);
    B(g, 2.2, 0.035, 0.09, flatMat(z === 0 ? '#ffd7ee' : '#e9ffcf'), 0, 1.84, z);
    for (const sx of [-1, 1]) B(g, 0.03, 0.16, 0.03, MAT.brushed, sx * 1.0, 1.93, z);
  }
  // plant pots and bushy fictional botanicals
  for (let i = 0; i < 4; i++) {
    const x = -0.88 + i * 0.59;
    B(g, 0.48, 0.46, 0.86, MAT.black, x, 0.68, 0.04);
    for (let j = 0; j < 4; j++) {
      const px = x - 0.16 + (j % 2) * 0.32, pz = -0.26 + Math.floor(j / 2) * 0.54;
      CY(g, 0.11, 0.08, 0.16, MAT.terracotta, px, 0.99, pz, 8);
      CY(g, 0.025, 0.035, 0.5, MAT.greenLeafDark, px, 1.25, pz, 6);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.26 + i;
        const leaf = ICO(g, 0.17, k % 2 ? MAT.greenLeaf : MAT.greenLeafLight, px + Math.cos(a) * 0.13, 1.42 + (k % 2) * 0.1, pz + Math.sin(a) * 0.13, 0, 0.5, 1.4, 0.26);
        leaf.rotation.z = Math.cos(a) * 0.8; leaf.rotation.x = -Math.sin(a) * 0.8;
      }
      ICO(g, 0.125, MAT.greenLeafLight, px, 1.62, pz, 0, 0.7, 1.15, 0.7);
    }
  }
  // extractor fan
  B(g, 0.44, 0.44, 0.16, MAT.gunmetal, 1.3, 1.55, -0.44, 0.3);
  CY(g, 0.17, 0.17, 0.18, MAT.black, 1.3, 1.55, -0.4, 14, Math.PI / 2);
  plate(g, 'BOTANICAL', 0, 0.82, 0.68, 1.2, 0.24, { bg: '#14231b', fg: '#a4e6a8', border: '#3f7f54', size: 64 });
  return g;
}

function buildPharmaStation(g, def) {
  B(g, 2.6, 0.12, 1.25, MAT.brushed, 0, 0.86, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.1, 0.84, 0.1, MAT.gunmetal, sx * 1.16, 0.42, sz * 0.46);
  B(g, 2.4, 0.08, 0.9, MAT.gunmetal, 0, 0.26, 0);
  // pill press
  B(g, 1.0, 0.62, 0.8, MAT.steel, -0.45, 1.25, -0.1);
  B(g, 0.9, 0.2, 0.7, MAT.gunmetal, -0.45, 1.66, -0.1);
  CY(g, 0.26, 0.4, 0.36, MAT.brushed, -0.45, 1.96, -0.1, 18);
  CY(g, 0.19, 0.19, 0.1, MAT.darkSteel, -0.45, 2.17, -0.1, 18);
  CY(g, 0.36, 0.36, 0.12, MAT.brushed, -0.45, 1.38, 0.34, 22, Math.PI / 2);
  B(g, 0.08, 0.5, 0.08, MAT.gold, -0.08, 1.38, 0.4);
  SP(g, 0.12, MAT.crimsonBright, -0.08, 1.64, 0.4);
  B(g, 0.48, 0.34, 0.06, MAT.black, -0.88, 1.48, 0.34);
  B(g, 0.4, 0.25, 0.03, flatMat('#5ff0c2'), -0.88, 1.48, 0.38);
  // conveyor tray of bottles
  B(g, 0.95, 0.08, 0.52, MAT.gunmetal, 0.62, 0.97, 0.1);
  for (let i = 0; i < 6; i++) {
    const bx = 0.24 + i * 0.145;
    CY(g, 0.06, 0.06, 0.22, MAT.goldDark, bx, 1.13, 0.08, 10);
    CY(g, 0.065, 0.065, 0.035, MAT.white, bx, 1.26, 0.08, 10);
  }
  CY(g, 0.17, 0.17, 0.36, MAT.white, 1.02, 1.15, -0.3, 14);
  CY(g, 0.18, 0.18, 0.06, MAT.crimson, 1.02, 1.36, -0.3, 14);
  for (let i = 0; i < 4; i++) CY(g, 0.055, 0.055, 0.2, i % 2 ? MAT.crimsonBright : MAT.goldGlow, 0.72 + i * 0.12, 1.04, -0.4, 10);
  plate(g, 'PHARMA', -0.1, 0.86, 0.66, 1.1, 0.24, { bg: '#12202a', fg: '#9bdcff', border: '#3d7b9d', size: 64 });
  return g;
}

function buildPowderPackager(g, def) {
  B(g, 2.8, 0.12, 1.3, MAT.gunmetal, 0, 0.86, 0);
  B(g, 2.9, 0.07, 1.38, MAT.brushed, 0, 0.94, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.12, 0.86, 0.12, MAT.darkSteel, sx * 1.24, 0.43, sz * 0.48);
  // filler hopper
  CONE(g, 0.42, 0.62, MAT.brushed, -0.75, 1.82, -0.15, 18);
  CY(g, 0.38, 0.38, 0.38, MAT.steel, -0.75, 2.3, -0.15, 18);
  CY(g, 0.44, 0.44, 0.07, MAT.gunmetal, -0.75, 2.52, -0.15, 18);
  B(g, 0.12, 0.72, 0.12, MAT.steel, -0.75, 1.35, -0.15);
  B(g, 0.56, 0.34, 0.36, MAT.darkSteel, -0.75, 1.16, 0.2);
  B(g, 0.2, 0.06, 0.04, flatMat('#57e3a1'), -0.86, 1.18, 0.39);
  // sealed packs in a tray
  B(g, 0.95, 0.1, 0.72, MAT.darkSteel, 0.22, 0.99, 0.14);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    B(g, 0.27, 0.1, 0.24, MAT.paper, 0.0 + i * 0.22 + (j ? 0.05 : 0), 1.1, 0.0 + j * 0.26, 0.08 * i - 0.06);
  }
  // heat sealer
  B(g, 0.8, 0.14, 0.5, MAT.steel, 0.95, 1.06, -0.2);
  B(g, 0.82, 0.06, 0.2, MAT.hazard, 0.95, 1.17, 0.02);
  B(g, 0.08, 0.3, 0.08, MAT.crimson, 1.24, 1.27, -0.2);
  // sealed boxes stacked at the back
  B(g, 0.62, 0.5, 0.56, flatMat('#d4d2cb'), 1.08, 1.18, -0.34, 0.12);
  B(g, 0.58, 0.46, 0.52, flatMat('#cfcdc6'), 1.1, 1.67, -0.36, -0.08);
  B(g, 0.9, 0.42, 0.7, MAT.wood, -0.1, 0.48, 0.68);
  plate(g, 'PACKAGING', 0.05, 0.87, 0.685, 1.45, 0.25, { sub: 'FICTIONAL PRODUCT', size: 58 });
  return g;
}

function buildProductRacks(g, def) {
  for (const x of [-1.15, 1.15]) for (const z of [-0.34, 0.34]) B(g, 0.1, 2.5, 0.1, MAT.steel, x, 1.25, z);
  for (const y of [0.16, 0.78, 1.42, 2.06]) B(g, 2.5, 0.08, 0.86, MAT.gunmetal, 0, y, 0);
  B(g, 2.5, 0.1, 0.1, MAT.steel, 0, 2.46, -0.38);
  B(g, 2.5, 0.1, 0.1, MAT.steel, 0, 2.46, 0.38);
  const cols = ['#c8b27a', '#d9d4c8', '#6e9a6e', '#c9a250', '#a85c3c'];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) {
    const m = flatMat(cols[(r * 3 + i) % cols.length]);
    B(g, 0.66, 0.46, 0.64, m, -0.75 + i * 0.75, 0.5 + r * 0.64, 0, (i - 1) * 0.08);
    B(g, 0.7, 0.07, 0.68, MAT.paper, -0.75 + i * 0.75, 0.5 + r * 0.64 + 0.22, 0, (i - 1) * 0.08);
  }
  plate(g, 'PRODUCT STORAGE', 0, 2.2, 0.44, 1.85, 0.24, { bg: '#1a1d22', fg: '#e8b552', border: '#3a3f47', frame: false });
  return g;
}

function buildDistributionDesk(g, def) {
  B(g, 2.6, 0.12, 1.2, MAT.mahogany, 0, 0.86, 0);
  B(g, 2.75, 0.06, 1.3, MAT.darkSteel, 0, 0.93, 0);
  for (const sx of [-1, 1]) B(g, 0.14, 0.86, 1.06, MAT.mahogany, sx * 1.14, 0.43, 0);
  B(g, 1.0, 0.72, 0.12, MAT.darkSteel, -0.3, 0.5, 0.46);
  B(g, 0.62, 0.42, 0.05, MAT.black, -0.8, 1.32, -0.14);
  B(g, 0.55, 0.34, 0.03, flatMat('#1e4a55'), -0.8, 1.32, -0.1);
  B(g, 0.52, 0.05, 0.26, MAT.darkSteel, -0.8, 1.02, 0.1);
  // phone + ledgers
  B(g, 0.3, 0.07, 0.22, MAT.black, 0.1, 1.01, 0.2, 0.2);
  B(g, 0.42, 0.05, 0.3, MAT.paper, 0.55, 0.985, 0.26, -0.12);
  B(g, 0.42, 0.05, 0.3, MAT.paper, 0.62, 1.03, 0.26, 0.06);
  CY(g, 0.09, 0.08, 0.2, MAT.crimson, 1.1, 1.06, -0.3, 10);
  B(g, 0.56, 0.4, 0.5, MAT.woodLight, 0.45, 1.17, -0.3, -0.12);
  B(g, 0.6, 0.07, 0.54, MAT.hazard, 0.45, 1.39, -0.3, -0.12);
  plate(g, 'DISTRIBUTION', 0.05, 0.86, 0.62, 1.45, 0.25, { bg: '#1a1d22', fg: '#e8b552', border: '#3a3f47', size: 58 });
  // hand truck
  const ht = new THREE.Group(); ht.position.set(1.3, 0, 0.2); ht.rotation.z = -0.08; g.add(ht);
  for (const s of [-1, 1]) B(ht, 0.05, 1.45, 0.05, MAT.brushed, s * 0.22, 0.75, 0);
  B(ht, 0.5, 0.05, 0.05, MAT.brushed, 0, 1.46, 0);
  B(ht, 0.5, 0.04, 0.34, MAT.darkSteel, 0, 0.08, 0.16);
  for (const s of [-1, 1]) CY(ht, 0.16, 0.16, 0.08, MAT.rubber, s * 0.26, 0.16, 0.02, 14, 0, Math.PI / 2);
  return g;
}

function buildSecureInventory(g, def) {
  const w = def.w, d = def.d, H = 2.8;
  B(g, w, 0.1, d, MAT.steel, 0, 0.05, 0);
  B(g, w - 0.3, 0.04, d - 0.3, MAT.gunmetal, 0, 0.12, 0);
  // corner posts + beams
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.12, H, 0.12, MAT.darkSteel, sx * (w / 2 - 0.1), H / 2 + 0.05, sz * (d / 2 - 0.1));
  for (const sz of [-1, 1]) { B(g, w, 0.12, 0.12, MAT.steel, 0, H, sz * (d / 2 - 0.1)); B(g, w, 0.12, 0.12, MAT.steel, 0, 0.18, sz * (d / 2 - 0.1)); }
  for (const sx of [-1, 1]) { B(g, 0.12, 0.12, d, MAT.steel, sx * (w / 2 - 0.1), H, 0); B(g, 0.12, 0.12, d, MAT.steel, sx * (w / 2 - 0.1), 0.18, 0); }
  // wire mesh walls
  const rod = (x, z) => B(g, 0.035, H - 0.2, 0.035, MAT.brushed, x, H / 2 + 0.08, z);
  for (let i = 1; i < 14; i++) { rod(-w / 2 + 0.1 + i * ((w - 0.2) / 14), -d / 2 + 0.1); rod(-w / 2 + 0.1 + i * ((w - 0.2) / 14), d / 2 - 0.1); }
  for (let i = 1; i < 10; i++) for (const sx of [-1, 1]) rod(sx * (w / 2 - 0.1), -d / 2 + 0.1 + i * ((d - 0.2) / 10));
  for (const y of [0.9, 1.6, 2.3]) {
    B(g, w - 0.1, 0.035, 0.035, MAT.brushed, 0, y, -d / 2 + 0.1);
    B(g, w - 0.1, 0.035, 0.035, MAT.brushed, 0, y, d / 2 - 0.1);
    for (const sx of [-1, 1]) B(g, 0.035, 0.035, d - 0.1, MAT.brushed, sx * (w / 2 - 0.1), y, 0);
  }
  // gate opening on the front, left side: padlocked door
  B(g, 1.25, 2.45, 0.1, flatMat('#2a2f36'), -0.9, 1.36, d / 2 - 0.04);
  for (let i = 0; i < 10; i++) B(g, 0.04, 2.4, 0.14, MAT.brushed, -1.45 + i * 0.12, 1.36, d / 2 - 0.02);
  B(g, 1.35, 0.1, 0.16, MAT.hazard, -0.9, 2.55, d / 2 - 0.02);
  B(g, 0.3, 0.38, 0.18, MAT.gold, -0.3, 1.3, d / 2 + 0.02);
  TORUS(g, 0.1, 0.035, MAT.brushed, -0.3, 1.58, d / 2 + 0.04, 0, 0, 0, Math.PI);
  // shelving inside
  for (const x of [-1.2, -0.2]) B(g, 0.9, 1.9, 0.7, MAT.gunmetal, x + 0.25, 1.0, -d / 2 + 0.7);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) {
    B(g, 0.62, 0.36, 0.54, flatMat(['#c9a250', '#d9d4c8', '#6e9a6e'][r]), -0.95 + i * 0.95, 0.5 + r * 0.62, -d / 2 + 0.72, 0.08);
  }
  B(g, 0.85, 0.9, 0.85, MAT.darkSteel, 1.05, 0.65, -0.5);
  CY(g, 0.3, 0.33, 0.12, MAT.brushed, 1.05, 1.1, -0.05, 18, Math.PI / 2);
  plate(g, 'SECURE INVENTORY', 0, 2.92, d / 2 + 0.01, 2.0, 0.28, { sub: 'CAGED STOCK', size: 56 });
  return g;
}
// ---------------------------------------------------------------------------
// OTHER BUSINESSES
// ---------------------------------------------------------------------------

function buildCounterfeitWorkshop(g, def) {
  B(g, 3.0, 0.12, 1.4, MAT.gunmetal, 0, 0.86, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.12, 0.86, 0.12, MAT.darkSteel, sx * 1.38, 0.43, sz * 0.52);
  B(g, 2.9, 0.08, 0.9, MAT.darkSteel, 0, 0.24, 0);
  // printing press
  B(g, 1.1, 0.9, 0.82, MAT.steel, -0.72, 1.36, -0.12);
  B(g, 1.2, 0.14, 0.94, MAT.darkSteel, -0.72, 1.86, -0.12);
  CY(g, 0.25, 0.25, 0.96, MAT.brushed, -0.72, 1.56, 0.1, 18, 0, Math.PI / 2);
  CY(g, 0.25, 0.25, 0.96, MAT.gunmetal, -0.72, 1.2, 0.1, 18, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) CY(g, 0.11, 0.11, 0.98, flatMat('#7a2630'), -0.72, 1.38, 0.1, 12, 0, Math.PI / 2);
  B(g, 0.5, 0.36, 0.08, MAT.black, -1.05, 1.5, 0.36);
  B(g, 0.2, 0.06, 0.04, MAT.greenGlow, -1.05, 1.58, 0.41);
  for (let i = 0; i < 3; i++) SP(g, 0.04, i === 0 ? MAT.redLight : MAT.gold, -1.16 + i * 0.11, 1.44, 0.41);
  // drying line with sheets
  B(g, 0.06, 1.6, 0.06, MAT.brushed, 0.98, 1.5, -0.56);
  B(g, 0.06, 1.6, 0.06, MAT.brushed, 0.98, 1.5, 0.56);
  CY(g, 0.02, 0.02, 1.14, MAT.brushed, 0.98, 2.26, 0, 8, Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    B(g, 0.04, 0.72, 0.36, flatMat('#93a98a'), 0.98, 1.9, -0.36 + i * 0.36, 0.12);
    B(g, 0.05, 0.2, 0.22, MAT.paper, 0.985, 2.02, -0.36 + i * 0.36, 0.12);
  }
  // stacks of finished notes
  cashStack(g, 0.2, 1.0, 0.46, 2, 0.8);
  B(g, 0.58, 0.5, 0.7, MAT.woodLight, 1.25, 1.17, 0.36, 0.1);
  B(g, 0.62, 0.07, 0.74, MAT.hazard, 1.25, 1.44, 0.36, 0.1);
  for (let i = 0; i < 4; i++) B(g, 0.5, 0.03, 0.62, MAT.paper, -0.85, 1.94 + i * 0.035, 0.62, 0.05);
  plate(g, 'COUNTERFEIT', 0.2, 0.86, 0.74, 1.6, 0.25, { bg: '#1a2318', fg: '#c9e09a', border: '#5a7345', size: 58 });
  return g;
}

function buildStolenGoodsDesk(g, def) {
  B(g, 2.6, 0.12, 1.25, MAT.wood, 0, 0.86, 0);
  B(g, 2.7, 0.06, 1.32, MAT.darkSteel, 0, 0.93, 0);
  for (const sx of [-1, 1]) B(g, 0.12, 0.86, 1.1, MAT.darkSteel, sx * 1.16, 0.43, 0);
  // laptop + phone
  B(g, 0.74, 0.46, 0.06, MAT.black, -0.65, 1.3, -0.2);
  B(g, 0.66, 0.38, 0.03, flatMat('#2a3f55'), -0.65, 1.3, -0.16);
  B(g, 0.6, 0.04, 0.34, MAT.darkSteel, -0.65, 1.01, 0.02);
  B(g, 0.3, 0.06, 0.2, MAT.black, 0.0, 1.0, 0.25, 0.25);
  // register
  B(g, 0.56, 0.44, 0.5, MAT.gunmetal, 1.05, 1.2, -0.28, -0.08);
  B(g, 0.46, 0.16, 0.4, MAT.darkSteel, 1.05, 1.48, -0.28, -0.08);
  B(g, 0.34, 0.1, 0.03, MAT.greenGlow, 1.02, 1.4, 0.0, -0.08);
  // display tray with 'watches'
  B(g, 0.8, 0.1, 0.44, MAT.crimsonWall, 0.35, 1.02, 0.18, 0.06);
  for (let i = 0; i < 3; i++) {
    CY(g, 0.07, 0.07, 0.03, i === 1 ? MAT.gold : MAT.brushed, 0.12 + i * 0.23, 1.09, 0.18, 12);
    TORUS(g, 0.085, 0.022, MAT.darkSteel, 0.12 + i * 0.23, 1.1, 0.18, Math.PI / 2, 0, 0);
  }
  // open crate with question marks
  B(g, 0.62, 0.42, 0.52, MAT.woodLight, -1.0, 1.13, 0.42, 0.2);
  B(g, 0.8, 0.08, 0.7, MAT.wood, 0.95, 0.86, 0.65, -0.12);
  B(g, 0.4, 0.28, 0.34, MAT.woodLight, 0.95, 1.07, 0.65, 0.2);
  plate(g, '???', 0.95, 1.1, 0.84, 0.34, 0.2, { bg: '#c9a250', fg: '#1b1b1b', border: '#1b1b1b', frame: false, ry: 0.2, size: 84 });
  plate(g, 'STOLEN GOODS', 0.05, 0.86, 0.67, 1.55, 0.25, { bg: '#221a16', fg: '#e6b27c', border: '#6e4c37', size: 58 });
  return g;
}

function buildBlackMarketOffice(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.darkWall, floor: MAT.gunmetal, accent: MAT.gold, sideLow: 1.2 });
  // big broker screens
  screenPanel(g, 'data', 51, 2.4, 1.45, -1.3, 2.05, -d / 2 + 0.26);
  screenPanel(g, 'photos', 52, 1.7, 1.2, 1.2, 2.05, -d / 2 + 0.26);
  // desk
  B(g, 2.4, 0.14, 1.0, MAT.black, 0, 0.86, 0.2);
  B(g, 2.55, 0.07, 1.1, MAT.gunmetal, 0, 0.95, 0.2);
  for (const sx of [-1, 1]) B(g, 0.16, 0.84, 1.0, MAT.darkSteel, sx * 1.08, 0.43, 0.2);
  B(g, 0.6, 0.07, 0.42, MAT.darkSteel, -0.55, 1.0, 0.42, 0.15);
  B(g, 0.5, 0.32, 0.05, MAT.black, -0.55, 1.3, 0.02);
  B(g, 0.44, 0.25, 0.03, flatMat('#44c997'), -0.55, 1.3, 0.06);
  cashStack(g, 0.35, 1.0, 0.22, 3, 0.8);
  CY(g, 0.08, 0.09, 0.2, MAT.goldDark, 1.05, 1.06, 0.15, 10);
  officeChair(g, 0, 1.25, Math.PI, MAT.black);
  // crates of gear along the side
  for (let i = 0; i < 2; i++) {
    const z = -1.35 + i * 1.4;
    B(g, 0.9, 0.7, 1.1, MAT.gunmetal, w / 2 - 0.85, 0.5, z, 0.04);
    B(g, 0.94, 0.08, 1.14, MAT.hazard, w / 2 - 0.85, 0.88, z, 0.04);
    gunSmg(g, w / 2 - 0.85, 0.95, z - 0.1, 0.03, 0.75);
  }
  boxStack(g, -w / 2 + 1.0, 0.1, -0.9, MAT.woodLight, 2, 0.85);
  B(g, 0.5, 0.5, 0.5, MAT.black, -w / 2 + 1.2, 1.62, 0.4);
  plate(g, 'BLACK MARKET', 0, h - 0.42, -d / 2 + 0.25, 2.2, 0.32, { sub: 'TRADING OFFICE', size: 58 });
  return g;
}

function buildLuxuryExchange(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: flatMat('#2a2420'), floor: MAT.marble, accent: MAT.gold, sideLow: 1.15 });
  B(g, w - 0.6, 0.05, d - 0.7, flatMat('#3d121c'), 0, 0.125, 0);
  // glass display cases on both sides
  for (const s of [-1, 1]) {
    const x = s * 2.55;
    B(g, 0.95, 0.72, 2.5, MAT.marble, x, 0.48, -0.2);
    B(g, 0.86, 0.62, 2.3, MAT.glass, x, 1.15, -0.2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.06, 1.25, 0.06, MAT.gold, x + sx * 0.43, 0.9, -0.2 + sz * 1.15);
    B(g, 0.96, 0.06, 2.4, MAT.gold, x, 1.62, -0.2);
    for (let i = 0; i < 3; i++) {
      B(g, 0.32, 0.28, 0.44, i === 1 ? flatMat('#6e1423') : flatMat('#30241c'), x, 0.96, -1.0 + i * 0.8, 0.1);
      TORUS(g, 0.11, 0.025, MAT.gold, x, 1.15, -1.0 + i * 0.8, 0.35, 0, 0, Math.PI);
    }
  }
  // centre pedestal with gold bars
  B(g, 1.6, 0.8, 1.2, MAT.black, 0, 0.5, 0.2);
  B(g, 1.75, 0.1, 1.35, MAT.gold, 0, 0.95, 0.2);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) {
    B(g, 0.3, 0.14, 0.5, MAT.gold, -0.35 + i * 0.35 + r * 0.17, 1.07 + r * 0.15, 0.2, 0.06);
  }
  // chandelier
  CY(g, 0.03, 0.03, 1.2, MAT.darkSteel, 0, h - 0.6, 0.2, 6);
  TORUS(g, 0.72, 0.06, MAT.gold, 0, h - 1.2, 0.2);
  for (let i = 0; i < 8; i++) { const a = i * 0.785; SP(g, 0.09, MAT.goldGlow, Math.cos(a) * 0.72, h - 1.08, 0.2 + Math.sin(a) * 0.72); CY(g, 0.03, 0.03, 0.2, flatMat('#fff2d0'), Math.cos(a) * 0.72, h - 0.98, 0.2 + Math.sin(a) * 0.72, 6); }
  smallPlant(g, -w / 2 + 0.8, 0.1, d / 2 - 1.0, 0.9);
  smallPlant(g, w / 2 - 0.8, 0.1, d / 2 - 1.0, 0.9);
  plate(g, 'LUXURY EXCHANGE', 0, h - 0.45, -d / 2 + 0.25, 2.6, 0.32, { sub: 'FINE GOODS & COLLECTIBLES', size: 58, bg: '#17120e', fg: '#f4d58b', border: '#a67f36' });
  return g;
}

function buildGamblingRoom(g, def) {
  const crystal = def.id === 'crystal_casino';
  const privateRoom = def.id === 'private_casino';
  const big = crystal || privateRoom;
  const w = def.w, d = def.d, h = def.h;
  const wall = crystal ? flatMat('#1b162b') : privateRoom ? flatMat('#2a1a1d') : MAT.darkWall;
  const accent = crystal ? MAT.cyanGlow : MAT.gold;
  const floor = crystal ? flatMat('#171326') : privateRoom ? MAT.marble : MAT.gunmetal;
  roomShell(g, w, d, h, { wall, floor, accent, sideLow: 1.2 });
  // carpet/floor inlay
  B(g, w - 1.2, 0.04, d - 1.4, crystal ? flatMat('#241b3d') : flatMat('#5b1220'), 0, 0.13, 0.1);
  // card tables
  const felt = crystal ? flatMat('#2a2456') : MAT.greenLeafDark;
  const rim = crystal ? MAT.brushed : privateRoom ? MAT.gold : MAT.wood;
  cardTable(g, -1.2, 0.2, felt, rim, 1.05);
  cardTable(g, 1.5, 1.15, felt, rim, 1.05);
  if (big) cardTable(g, 1.9, -1.5, felt, rim, 0.92);
  // roulette table at the side
  B(g, 2.0, 0.72, 0.9, MAT.mahogany, w / 2 - 2.0, 0.48, d / 2 - 2.0, -0.3);
  B(g, 2.1, 0.1, 1.0, MAT.goldDark, w / 2 - 2.0, 0.89, d / 2 - 2.0, -0.3);
  CY(g, 0.62, 0.62, 0.1, MAT.mahogany, w / 2 - 2.0, 0.98, d / 2 - 2.0, 24);
  CY(g, 0.52, 0.52, 0.11, MAT.black, w / 2 - 2.0, 1.0, d / 2 - 2.0, 24);
  CY(g, 0.19, 0.19, 0.07, MAT.gold, w / 2 - 2.0, 1.08, d / 2 - 2.0, 16);
  for (let i = 0; i < 10; i++) { const a = i * 0.628; B(g, 0.08, 0.05, 0.18, i % 2 ? flatMat('#a3132c') : MAT.black, w / 2 - 2.0 + Math.cos(a) * 0.36, 1.06, d / 2 - 2.0 + Math.sin(a) * 0.36, -a); }
  // cashier cage along the back-left
  B(g, 2.2, 2.1, 0.7, MAT.gunmetal, -w / 2 + 1.75, 1.15, -d / 2 + 0.65);
  B(g, 2.0, 0.8, 0.06, MAT.glass, -w / 2 + 1.75, 1.75, -d / 2 + 1.02);
  for (let i = 0; i < 5; i++) B(g, 0.045, 0.86, 0.1, MAT.brushed, -w / 2 + 0.85 + i * 0.44, 1.75, -d / 2 + 1.02);
  B(g, 2.24, 0.1, 0.76, MAT.gold, -w / 2 + 1.75, 2.23, -d / 2 + 0.65);
  B(g, 1.8, 0.08, 0.5, MAT.mahogany, -w / 2 + 1.75, 1.02, -d / 2 + 1.28);
  cashStack(g, -w / 2 + 1.4, 1.08, -d / 2 + 1.25, 4, 0.85);
  plate(g, 'CASHIER', -w / 2 + 1.75, 1.52, -d / 2 + 1.06, 1.1, 0.26, { bg: '#15100c', fg: '#f0c15a', border: '#8f6a28', frame: false });
  // slot machines in a row at the back-right
  const slots = big ? 4 : 3;
  for (let i = 0; i < slots; i++) {
    const x = w / 2 - 2.6 + i * 0.62;
    B(g, 0.54, 1.75, 0.5, i % 2 ? MAT.crimsonWall : MAT.darkSteel, x, 1.02, -d / 2 + 0.62);
    B(g, 0.46, 0.5, 0.06, MAT.black, x, 1.48, -d / 2 + 0.9);
    B(g, 0.36, 0.34, 0.03, flatMat(i % 2 ? '#ffd27a' : '#ff6b81'), x, 1.48, -d / 2 + 0.94);
    B(g, 0.48, 0.26, 0.06, flatMat('#e8b552'), x, 1.06, -d / 2 + 0.9);
    CY(g, 0.03, 0.03, 0.34, MAT.brushed, x + 0.32, 1.32, -d / 2 + 0.85, 8);
    SP(g, 0.075, MAT.crimsonGlow, x + 0.32, 1.52, -d / 2 + 0.85);
  }
  // bar / lounge for the larger rooms
  if (big) {
    B(g, 2.8, 1.0, 0.7, MAT.mahogany, w / 2 - 2.2, 0.62, d / 2 - 0.95);
    B(g, 3.0, 0.1, 0.86, MAT.marble, w / 2 - 2.2, 1.17, d / 2 - 0.95);
    B(g, 2.9, 0.07, 0.02, accent, w / 2 - 2.2, 1.07, d / 2 - 0.58);
    for (let i = 0; i < 3; i++) barStool(g, w / 2 - 3.1 + i * 0.9, d / 2 - 0.3);
    const sofa2 = new THREE.Group(); sofa2.position.set(-w / 2 + 2.0, 0, d / 2 - 1.2); sofa2.scale.setScalar(0.72); g.add(sofa2); buildSofa(sofa2);
  }
  // overhead feature
  if (crystal) {
    for (let i = 0; i < 7; i++) {
      const x = -3 + i * 1.0, z = (i % 2 ? 0.4 : -1.8), len = 0.7 + (i % 3) * 0.35;
      CY(g, 0.015, 0.015, 1.5, MAT.brushed, x, h - 0.75, z, 5);
      OCTA(g, 0.34, i % 2 ? MAT.cyanGlow : flatMat('#e58bff'), x, h - 1.55 - len * 0.2, z, 0.7, 1.55, 0.7);
    }
    for (const s of [-1, 1]) B(g, 0.09, 0.12, d - 1.6, MAT.cyanGlow, s * (w / 2 - 0.28), h * 0.68, 0.2);
  } else {
    const lamps = big ? 3 : 2;
    for (let i = 0; i < lamps; i++) {
      const x = -1.6 + i * 1.7;
      CY(g, 0.03, 0.03, 1.4, MAT.darkSteel, x, h - 0.7, 0.2, 6);
      CONE(g, 0.46, 0.4, i % 2 ? MAT.crimson : MAT.gold, x, h - 1.55, 0.2, 16, Math.PI);
      CONE(g, 0.4, 0.09, MAT.warmGlow, x, h - 1.78, 0.2, 16, Math.PI);
    }
  }
  plate(g, crystal ? 'CRYSTAL CASINO' : privateRoom ? 'PRIVATE CASINO' : 'LUCK ROOM', 0, h - 0.45, -d / 2 + 0.25, 2.4, 0.32,
    { sub: crystal ? 'PRESTIGE EXCLUSIVE' : privateRoom ? 'HIGH LIMIT TABLES' : 'UNDERGROUND GAMING', size: 58, bg: crystal ? '#121022' : '#160f0d', fg: crystal ? '#a8f3ff' : '#f0c15a', border: crystal ? '#47c8e6' : '#8f6a28' });
  return g;
}
// ---------------------------------------------------------------------------
// ROOMS
// ---------------------------------------------------------------------------

function buildSmallOffice(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.drywall, floor: MAT.wood, accent: MAT.gold, sideLow: 1.05 });
  B(g, w - 1.0, 0.035, d - 1.0, flatMat('#4c4038'), 0, 0.125, 0.2);
  // window frames on the back wall
  for (const x of [-2.2, 2.1]) {
    B(g, 1.45, 1.20, 0.08, MAT.glassDark, x, 2.15, -d / 2 + 0.24);
    B(g, 1.6, 0.1, 0.14, MAT.darkSteel, x, 1.5, -d / 2 + 0.24);
    B(g, 1.6, 0.1, 0.14, MAT.darkSteel, x, 2.8, -d / 2 + 0.24);
    for (const dx of [-0.76, 0.76]) B(g, 0.1, 1.4, 0.14, MAT.darkSteel, x + dx, 2.15, -d / 2 + 0.24);
    B(g, 0.06, 1.2, 0.14, MAT.darkSteel, x, 2.15, -d / 2 + 0.24);
  }
  // main desk
  B(g, 2.3, 0.12, 1.0, MAT.mahogany, 0.15, 0.86, -0.85);
  for (const sx of [-1, 1]) B(g, 0.14, 0.82, 0.9, MAT.mahogany, 0.15 + sx * 1.02, 0.43, -0.85);
  B(g, 0.55, 0.7, 0.82, MAT.darkSteel, 0.95, 0.43, -0.85);
  B(g, 0.7, 0.44, 0.07, MAT.black, 0.05, 1.22, -1.12);
  B(g, 0.62, 0.35, 0.03, flatMat('#1e4a55'), 0.05, 1.22, -1.08);
  B(g, 0.52, 0.05, 0.24, MAT.darkSteel, 0.05, 1.0, -0.82);
  B(g, 0.5, 0.04, 0.34, MAT.paper, -0.55, 0.95, -0.78, 0.1);
  B(g, 0.3, 0.06, 0.22, MAT.black, 0.58, 0.96, -0.6, 0.2);
  officeChair(g, 0.15, 0.0, 0.1, MAT.black);
  // safe + cabinet
  B(g, 0.95, 1.5, 0.85, MAT.darkSteel, -w / 2 + 0.85, 0.85, -d / 2 + 0.85);
  CY(g, 0.24, 0.24, 0.1, MAT.brushed, -w / 2 + 0.85, 0.95, -d / 2 + 1.3, 18, Math.PI / 2);
  B(g, 0.36, 0.06, 0.08, MAT.gold, -w / 2 + 0.85, 0.95, -d / 2 + 1.36);
  B(g, 0.62, 1.25, 0.6, MAT.gunmetal, -w / 2 + 1.0, 0.73, 0.5);
  for (let i = 0; i < 3; i++) B(g, 0.5, 0.04, 0.03, MAT.brushed, -w / 2 + 1.0, 0.5 + i * 0.34, 0.82);
  smallPlant(g, w / 2 - 0.85, 0.1, 0.5, 0.9);
  // glass divider at the open side
  for (const x of [-w / 2 + 0.25, -1.45]) B(g, 0.08, 1.5, 0.08, MAT.darkSteel, x, 0.85, d / 2 - 0.2);
  B(g, 3.4, 0.07, 0.07, MAT.gold, -1.58, 1.6, d / 2 - 0.2);
  B(g, 3.25, 1.4, 0.03, MAT.glass, -1.58, 0.88, d / 2 - 0.2);
  plate(g, 'SMALL OFFICE', 0, h - 0.46, -d / 2 + 0.25, 2.0, 0.3, { sub: 'ADMINISTRATION', size: 58 });
  return g;
}

function buildHeistRoom(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.darkWall, floor: MAT.gunmetal, accent: MAT.crimsonBright, sideLow: 1.18 });
  // red planning carpet
  B(g, w - 2.2, 0.035, d - 2.2, flatMat('#3d1019'), 0, 0.125, 0.25);
  // big planning table (long axis x)
  const tx = 0.1, tz = 0.45, ty = 1.02;
  B(g, 3.8, 0.14, 2.0, MAT.black, tx, 0.92, tz);
  B(g, 3.6, 0.05, 1.8, MAT.gunmetal, tx, ty, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.16, 0.86, 0.16, MAT.darkSteel, tx + sx * 1.68, 0.43, tz + sz * 0.82);
  B(g, 3.9, 0.07, 0.07, MAT.gold, tx, 0.92, tz + 1.0);
  // interactive city map lying on the table
  const map = plane(g, screenTexture('citymap', 4), 2.15, 1.32, tx - 0.45, ty + 0.04, tz, { rx: -Math.PI / 2, rz: 0 });
  map.rotation.z = 0.02;
  B(g, 2.28, 0.03, 1.42, MAT.darkSteel, tx - 0.45, ty + 0.025, tz);
  // hologram pips rising off the map
  for (let i = 0; i < 4; i++) {
    const px = tx - 1.05 + i * 0.42, pz = tz - 0.25 + (i % 2) * 0.42;
    CY(g, 0.02, 0.02, 0.28, MAT.cyanGlow, px, ty + 0.18, pz, 6);
    SP(g, 0.045, MAT.cyanGlow, px, ty + 0.34, pz);
  }
  // papers, photos and markers on the right side of the table
  for (let i = 0; i < 4; i++) B(g, 0.26, 0.015, 0.34, MAT.paper, tx + 1.08 + (i % 2) * 0.28, ty + 0.045, tz - 0.55 + Math.floor(i / 2) * 0.55 + i * 0.07, i * 0.4 - 0.5);
  for (let i = 0; i < 3; i++) B(g, 0.2, 0.05, 0.2, i === 0 ? MAT.crimsonBright : i === 1 ? MAT.gold : MAT.cyanGlow, tx + 1.3 + i * 0.2, ty + 0.085, tz + 0.72, 0.4);
  cashStack(g, tx + 0.75, ty + 0.04, tz - 0.68, 2, 0.55);
  // chairs around the table
  officeChair(g, tx - 1.0, tz + 1.25, Math.PI, MAT.black);
  officeChair(g, tx + 0.65, tz + 1.25, Math.PI, MAT.black);
  officeChair(g, tx - 1.0, tz - 1.3, 0, MAT.black);
  officeChair(g, tx + 0.55, tz - 1.3, 0, MAT.black);
  // TARGET PHOTO BOARD on the back wall
  const bz = -d / 2 + 0.25;
  screenPanel(g, 'photos', 21, 3.1, 1.85, -1.75, 2.25, bz);
  TORUS(g, 0.2, 0.05, MAT.crimsonBright, -1.75, 3.28, bz + 0.03, 0, 0, 0, Math.PI, 0, 0);
  // mission / reward / risk boards
  B(g, 1.25, 1.55, 0.06, MAT.black, 0.55, 2.25, bz);
  B(g, 1.15, 1.45, 0.03, flatMat('#10161c'), 0.55, 2.25, bz + 0.045);
  for (let i = 0; i < 5; i++) {
    B(g, 0.85, 0.1, 0.02, i === 0 ? MAT.crimson : i === 4 ? MAT.gold : MAT.gunmetal, 0.55, 2.78 - i * 0.22, bz + 0.065);
    B(g, 0.22 + (i % 3) * 0.12, 0.045, 0.02, i === 0 ? MAT.crimsonGlow : MAT.brushed, 0.18, 2.78 - i * 0.22, bz + 0.08);
    SP(g, 0.035, i % 2 ? MAT.goldGlow : MAT.greenGlow, 0.98, 2.78 - i * 0.22, bz + 0.08);
  }
  plate(g, 'MISSIONS', 0.55, 3.1, bz + 0.1, 0.9, 0.18, { frame: false, bg: '#10161c', fg: '#f0c15a', border: '#3a3f47', size: 70 });
  // crew selection board / progress screens on the right
  screenPanel(g, 'radar', 9, 2.0, 1.3, 2.75, 2.35, bz);
  B(g, 2.1, 0.5, 0.06, MAT.darkSteel, 2.75, 1.3, bz);
  for (let i = 0; i < 3; i++) { B(g, 0.6, 0.1, 0.05, MAT.gold, 2.2 + i * 0.54, 1.3, bz + 0.05); B(g, 0.38, 0.05, 0.05, MAT.crimsonGlow, 2.2 + i * 0.54, 1.42, bz + 0.05); }
  plate(g, 'CREW / PROGRESS', 2.75, 1.6, bz + 0.05, 1.5, 0.18, { frame: false, bg: '#10161c', fg: '#c9c2b2', border: '#3a3f47', size: 62 });
  // console desk on the left wall
  B(g, 1.9, 0.9, 0.7, MAT.gunmetal, -w / 2 + 1.45, 0.55, 1.6);
  B(g, 2.0, 0.08, 0.8, MAT.darkSteel, -w / 2 + 1.45, 1.04, 1.6);
  B(g, 0.8, 0.46, 0.06, MAT.black, -w / 2 + 1.45, 1.38, 1.55);
  B(g, 0.72, 0.38, 0.03, flatMat('#44c997'), -w / 2 + 1.45, 1.38, 1.6);
  for (let i = 0; i < 3; i++) B(g, 0.22, 0.04, 0.16, MAT.darkSteel, -w / 2 + 1.05 + i * 0.36, 1.1, 1.92);
  // red-string evidence lines
  const stringMat = new THREE.LineBasicMaterial({ color: 0xe3384f });
  LINE(g, [[-1.75, 2.6, bz + 0.05], [-0.55, 2.1, bz + 0.12], [0.55, 2.55, bz + 0.09]], stringMat);
  LINE(g, [[-1.0, 2.0, bz + 0.06], [-0.45, tz, 0.95]], stringMat);
  LINE(g, [[0.55, 2.25, bz + 0.08], [tx + 0.9, ty + 0.08, tz + 0.2]], stringMat);
  plate(g, 'HEIST PLANNING', 0, h - 0.48, bz + 0.02, 3.0, 0.36, { sub: 'VESPER CITY // ACTIVE OPERATIONS', size: 56, bg: '#140c0f', fg: '#ff5368', border: '#c92f4a' });
  return g;
}

function buildGangHQ(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.crimsonWall, floor: MAT.wood, accent: MAT.gold, sideLow: 1.2 });
  B(g, w - 2.0, 0.04, d - 2.4, flatMat('#39161a'), 0, 0.13, 0.1);
  // war table
  cardTable(g, 0, 0.5, flatMat('#2a2e35'), MAT.gold, 1.55);
  B(g, 1.8, 0.03, 1.2, flatMat('#2a3440'), 0, 0.97, 0.5);
  const map = plane(g, screenTexture('citymap', 6), 1.65, 1.05, 0, 0.995, 0.5, { rx: -Math.PI / 2 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    const ch = officeChair(g, Math.cos(a) * 2.15, 0.5 + Math.sin(a) * 1.85, -a + Math.PI, MAT.black);
    ch.scale.setScalar(0.9);
  }
  // crest on the back wall
  const bz = -d / 2 + 0.25;
  B(g, 2.0, 2.0, 0.12, MAT.black, 0, 2.15, bz);
  TORUS(g, 0.8, 0.08, MAT.gold, 0, 2.15, bz + 0.08);
  OP: SP(g, 0.6, MAT.crimsonGlow, 0, 2.15, bz + 0.07, 1, 1, 0.14);
  OP2: CONE(g, 0.34, 0.62, MAT.gold, 0, 2.3, bz + 0.16, 5);
  B(g, 0.3, 0.55, 0.12, MAT.gold, 0, 1.9, bz + 0.13);
  plate(g, 'CRIME EMPIRE', 0, 3.32, bz + 0.08, 2.4, 0.32, { sub: 'GANG HEADQUARTERS', size: 60, bg: '#120b0d', fg: '#ff5368', border: '#c92f4a' });
  // banners
  for (const s of [-1, 1]) {
    B(g, 0.9, 2.6, 0.06, flatMat('#6e1222'), s * 2.9, 2.7, bz + 0.02);
    B(g, 0.1, 2.5, 0.08, MAT.gold, s * 2.9, 2.7, bz + 0.06);
    SP(g, 0.22, MAT.goldGlow, s * 2.9, 3.2, bz + 0.1, 1, 1, 0.2);
    CONE(g, 0.45, 0.55, flatMat('#6e1222'), s * 2.9, 1.1, bz + 0.02, 4, 0, 0, Math.PI);
  }
  // left lockers, right lounge
  for (let i = 0; i < 4; i++) {
    B(g, 0.8, 2.1, 0.55, MAT.gunmetal, -w / 2 + 0.62, 1.15, -2.0 + i * 0.82);
    B(g, 0.58, 0.06, 0.04, MAT.darkSteel, -w / 2 + 0.62, 1.5, -2.0 + i * 0.82 + 0.29);
    B(g, 0.2, 0.25, 0.04, MAT.crimson, -w / 2 + 0.62, 1.9, -2.0 + i * 0.82 + 0.29);
  }
  const sofa2 = new THREE.Group(); sofa2.position.set(w / 2 - 1.75, 0.1, 0.6); sofa2.rotation.y = -Math.PI / 2; sofa2.scale.setScalar(0.8); g.add(sofa2); buildSofa(sofa2);
  const sg = new THREE.Group(); sg.position.set(w / 2 - 0.95, 0.1, -0.85); sg.rotation.y = -Math.PI / 2; sg.scale.setScalar(0.68); g.add(sg); buildSofa(sg);
  smallPlant(g, -w / 2 + 0.9, 0.1, d / 2 - 0.9, 1.0);
  plate(g, 'LOYALTY • POWER • RESPECT', 0, 0.22, d / 2 - 0.3, 2.4, 0.05, { frame: false, bg: '#6e1222', fg: '#f0c15a', border: '#6e1222', size: 60 });
  return g;
}

function buildArmoryShowroom(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.darkWall, floor: MAT.marble, accent: MAT.gold, sideLow: 1.15 });
  B(g, w - 1.6, 0.05, d - 2.0, flatMat('#5b1220'), 0, 0.13, 0.2);
  // back wall display case
  const bz = -d / 2 + 0.3;
  B(g, 5.6, 2.0, 0.5, MAT.black, 0, 2.15, bz);
  B(g, 5.4, 1.7, 0.06, flatMat('#3a1019'), 0, 2.15, bz + 0.27);
  B(g, 5.5, 1.82, 0.05, MAT.glass, 0, 2.15, bz + 0.45);
  for (let i = 0; i < 3; i++) {
    B(g, 5.6, 0.08, 0.6, MAT.gold, 0, 1.2 + i * 0.82, bz + 0.2);
  }
  for (let i = 0; i < 4; i++) gunRifle(g, -2.1 + i * 1.3, 1.3 + (i % 2) * 0.82, bz + 0.28, 0.03, 0.9, i % 2 ? MAT.black : MAT.gunmetal, i % 2 ? MAT.goldGlow : MAT.gold);
  B(g, 5.7, 0.12, 0.12, MAT.goldGlow, 0, 3.22, bz + 0.42);
  // side cases
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 1.1);
    B(g, 1.3, 0.8, 2.8, MAT.black, x, 0.55, 0.4);
    B(g, 1.16, 0.72, 2.6, MAT.glass, x, 1.3, 0.4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.06, 1.35, 0.06, MAT.gold, x + sx * 0.6, 1.0, 0.4 + sz * 1.32);
    B(g, 1.34, 0.07, 2.84, MAT.gold, x, 1.82, 0.4);
    gunSmg(g, x, 1.08, -0.4, s * 0.3, 0.95);
    gunShotgun(g, x, 1.08, 0.8, s * 0.2, 0.95);
  }
  // central pedestal with gold piece
  CY(g, 0.75, 0.85, 0.75, MAT.black, 0, 0.5, 0.7, 20);
  CY(g, 0.9, 0.9, 0.09, MAT.gold, 0, 0.92, 0.7, 24);
  B(g, 0.86, 0.13, 0.5, MAT.crimson, 0, 1.02, 0.7, 0.2);
  gunRifle(g, -0.05, 1.08, 0.72, 0.2, 1.2, MAT.gold, MAT.crimsonGlow);
  gunPistol(g, 0.52, 1.07, 0.35, 0.8, 1.1, MAT.gold);
  CONE(g, 0.6, 0.6, MAT.warmGlow, 0, 3.5, 0.7, 20, Math.PI);
  CY(g, 0.025, 0.025, 0.9, MAT.darkSteel, 0, 3.9, 0.7, 6);
  // rope stanchions
  for (const sx of [-1.2, 1.2]) for (const sz of [-0.1, 1.5]) {
    CY(g, 0.06, 0.08, 1.0, MAT.brass || MAT.gold, sx, 0.6, sz, 10);
    SP(g, 0.09, MAT.gold, sx, 1.12, sz);
  }
  plate(g, 'ARMORY SHOWROOM', 0, h - 0.48, bz + 0.52, 3.0, 0.36, { sub: 'FICTIONAL DISPLAY PIECES', size: 58 });
  return g;
}
function buildExecutiveOffice(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: flatMat('#241d1a'), floor: MAT.wood, accent: MAT.gold, sideLow: 1.2 });
  B(g, w - 2.2, 0.04, d - 2.2, flatMat('#4c4038'), 0, 0.13, 0.25);
  B(g, w - 2.0, 0.05, 3.4, flatMat('#5b1220'), 0.1, 0.15, 0.35);
  // skyline window on the back wall
  const bz = -d / 2 + 0.25;
  B(g, 4.9, 2.2, 0.1, MAT.black, -0.4, 2.15, bz);
  const sky = plane(g, facadeTexture(103, '#1a2638', '#ffd27a', 10, 8), 4.7, 2.0, -0.4, 2.15, bz + 0.075);
  B(g, 0.08, 2.2, 0.14, MAT.darkSteel, -0.4, 2.15, bz + 0.08);
  for (const x of [-2.1, 1.3]) B(g, 0.08, 2.2, 0.14, MAT.darkSteel, x, 2.15, bz + 0.08);
  B(g, 5.0, 0.1, 0.16, MAT.gold, -0.4, 3.28, bz + 0.08);
  // executive desk
  B(g, 2.9, 0.16, 1.25, MAT.mahogany, 0.15, 0.9, -0.4);
  B(g, 3.05, 0.07, 1.36, MAT.black, 0.15, 1.0, -0.4);
  for (const sx of [-1, 1]) B(g, 0.16, 0.86, 1.1, MAT.mahogany, 0.15 + sx * 1.28, 0.45, -0.4);
  B(g, 0.9, 0.66, 0.08, MAT.black, 0.15, 0.55, 0.16);
  B(g, 0.76, 0.1, 0.03, MAT.gold, 0.15, 0.64, 0.21);
  // monitor, lamp, globe, papers
  B(g, 0.9, 0.52, 0.07, MAT.black, -0.3, 1.32, -0.72);
  B(g, 0.8, 0.42, 0.03, flatMat('#245a63'), -0.3, 1.32, -0.67);
  B(g, 0.56, 0.05, 0.24, MAT.darkSteel, -0.3, 1.06, -0.35);
  B(g, 0.5, 0.045, 0.34, MAT.paper, 0.65, 1.06, -0.15, -0.12);
  CY(g, 0.2, 0.22, 0.05, MAT.darkSteel, 1.05, 1.08, -0.55, 14);
  SP(g, 0.17, flatMat('#2a4d60'), 1.05, 1.27, -0.55);
  TORUS(g, 0.22, 0.025, MAT.gold, 1.05, 1.27, -0.55, 0.5, 0, 0, Math.PI * 1.3);
  CONE(g, 0.3, 0.4, flatMat('#2a2622'), 1.25, 1.6, -0.75, 16);
  CONE(g, 0.26, 0.08, MAT.goldGlow, 1.25, 1.41, -0.75, 16, Math.PI);
  // leather boss chair
  const ch = new THREE.Group(); ch.position.set(0.15, 0, 0.75); ch.rotation.y = Math.PI + 0.08; g.add(ch);
  buildLoungeChair(ch); ch.scale.set(0.95, 1.1, 0.95);
  // bookshelf / display cabinet on the left
  B(g, 1.8, 2.5, 0.6, MAT.mahogany, -w / 2 + 1.3, 1.4, -1.3);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) B(g, 0.15, 0.42 + (i % 2) * 0.1, 0.4, flatMat(['#5a2a22', '#2d3c4d', '#6e5a2a', '#2d4d3b'][(r + i) % 4]), -w / 2 + 0.7 + i * 0.26, 0.55 + r * 0.72, -1.3);
  for (let r = 1; r < 4; r++) B(g, 1.9, 0.06, 0.66, MAT.goldDark, -w / 2 + 1.3, 0.2 + r * 0.72, -1.3);
  // side lounge + plant
  const sofa2 = new THREE.Group(); sofa2.position.set(w / 2 - 1.35, 0.1, 1.25); sofa2.rotation.y = -Math.PI / 2; sofa2.scale.setScalar(0.72); g.add(sofa2); buildSofa(sofa2);
  smallPlant(g, w / 2 - 0.95, 0.1, -1.6, 1.1);
  plate(g, 'EXECUTIVE OFFICE', 0, h - 0.45, bz + 0.1, 2.6, 0.32, { sub: 'THE BOSS SEES EVERYTHING', size: 58, bg: '#17120e', fg: '#f4d58b', border: '#a67f36' });
  return g;
}

function buildIntelligenceCenter(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.darkWall, floor: MAT.gunmetal, accent: MAT.cyanGlow, sideLow: 1.15 });
  B(g, w - 2.2, 0.04, d - 2.0, flatMat('#0d1c24'), 0, 0.13, 0.25);
  const bz = -d / 2 + 0.26;
  // video wall
  screenPanel(g, 'radar', 31, 3.0, 1.85, -1.35, 2.25, bz);
  screenPanel(g, 'data', 32, 2.2, 1.85, 1.65, 2.25, bz);
  for (const s of [-1, 1]) B(g, 0.1, 2.5, 0.12, MAT.cyanGlow, s * 2.85, 2.2, bz + 0.02);
  // server racks along both sides
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (w / 2 - 0.55), z = -1.65 + i * 1.35;
    B(g, 0.72, 2.45, 1.05, MAT.black, x, 1.32, z);
    B(g, 0.78, 0.1, 1.1, MAT.cyanGlow, x, 2.56, z);
    for (let r = 0; r < 8; r++) {
      B(g, 0.04, 0.11, 0.86, MAT.gunmetal, x - s * 0.38, 0.45 + r * 0.24, z);
      SP(g, 0.028, [MAT.cyanGlow, MAT.greenGlow, MAT.redLight][(r + i) % 3], x - s * 0.41, 0.45 + r * 0.24, z - 0.3 + (r % 3) * 0.12);
    }
  }
  // analyst desk and keyboards
  B(g, 3.6, 0.75, 1.0, MAT.darkSteel, 0, 0.52, 0.9);
  B(g, 3.8, 0.09, 1.15, MAT.brushed, 0, 0.97, 0.9);
  for (let i = 0; i < 3; i++) {
    B(g, 1.0, 0.56, 0.06, MAT.black, -1.15 + i * 1.12, 1.36, 0.95);
    B(g, 0.9, 0.46, 0.03, flatMat(i === 1 ? '#163b45' : '#122c36'), -1.15 + i * 1.12, 1.36, 1.0);
    B(g, 0.75, 0.04, 0.24, MAT.black, -1.15 + i * 1.12, 1.03, 1.2);
  }
  officeChair(g, -0.8, 1.65, Math.PI, MAT.black);
  officeChair(g, 0.8, 1.65, Math.PI, MAT.black);
  // central hologram table
  CY(g, 0.9, 0.75, 0.72, MAT.gunmetal, 0, 0.48, -0.35, 24);
  CY(g, 0.82, 0.82, 0.08, MAT.cyanGlow, 0, 0.88, -0.35, 24);
  CY(g, 0.05, 0.08, 0.9, MAT.cyanGlow, 0, 1.45, -0.35, 8);
  OCTA(g, 0.42, MAT.cyanGlow, 0, 2.08, -0.35, 1, 1.2, 1);
  TORUS(g, 0.62, 0.025, MAT.cyanGlow, 0, 1.75, -0.35, 1.2, 0, 0);
  // floor cable strip
  B(g, w - 2.4, 0.03, 0.14, MAT.cyanGlow, 0, 0.14, -0.35);
  plate(g, 'INTELLIGENCE CENTER', 0, h - 0.46, bz + 0.1, 2.9, 0.34, { sub: 'SIGNALS // CREW INTEL // CITY WATCH', size: 56, bg: '#08171e', fg: '#8eeeff', border: '#2b9dbb' });
  return g;
}

function buildNightclub(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: flatMat('#14101d'), floor: MAT.black, accent: flatMat('#c834b8'), sideLow: 1.25 });
  const bz = -d / 2 + 0.26;
  // dance floor: 6x6 grid of alternating illuminated tiles
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    const col = (i + j) % 3 === 0 ? '#c834b8' : (i + j) % 3 === 1 ? '#2bc7e8' : '#3a3252';
    B(g, 0.78, 0.06, 0.78, flatMat(col), -1.95 + i * 0.78, 0.15, 0.4 + j * 0.78);
  }
  // DJ booth at the back
  B(g, 4.2, 1.15, 1.1, MAT.black, 0, 0.68, -d / 2 + 2.0);
  B(g, 4.4, 0.12, 1.25, flatMat('#2a2238'), 0, 1.3, -d / 2 + 2.0);
  B(g, 4.0, 0.07, 0.08, flatMat('#c834b8'), 0, 1.22, -d / 2 + 2.58);
  for (let i = 0; i < 3; i++) {
    screenPanel(g, 'data', 70 + i, 1.0, 0.66, -1.3 + i * 1.3, 1.95, -d / 2 + 2.18);
  }
  // deck + mixer
  B(g, 0.8, 0.08, 0.6, MAT.darkSteel, -0.75, 1.4, -d / 2 + 2.2);
  CY(g, 0.22, 0.22, 0.08, MAT.black, -0.75, 1.48, -d / 2 + 2.2, 18);
  B(g, 0.8, 0.08, 0.6, MAT.darkSteel, 0.75, 1.4, -d / 2 + 2.2);
  CY(g, 0.22, 0.22, 0.08, MAT.black, 0.75, 1.48, -d / 2 + 2.2, 18);
  B(g, 0.7, 0.16, 0.5, flatMat('#3a2c55'), 0, 1.46, -d / 2 + 2.2);
  for (let i = 0; i < 5; i++) SP(g, 0.035, i % 2 ? MAT.goldGlow : MAT.cyanGlow, -0.24 + i * 0.12, 1.56, -d / 2 + 2.2);
  // speaker stacks
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    B(g, 1.0, 2.0, 0.9, MAT.black, s * 3.65, 1.15 + i * 1.9, -d / 2 + 1.85);
    for (const yy of [0.5, 1.25]) { CY(g, 0.32, 0.32, 0.1, MAT.gunmetal, s * 3.65, 1.15 + i * 1.9 + yy - 0.5, -d / 2 + 2.32, 20, Math.PI / 2); CY(g, 0.11, 0.11, 0.12, MAT.brushed, s * 3.65, 1.15 + i * 1.9 + yy - 0.5, -d / 2 + 2.35, 14, Math.PI / 2); }
    CY(g, 0.45, 0.45, 0.03, flatMat('#c834b8'), s * 3.65, 1.9 + i * 1.9, -d / 2 + 2.36, 20, Math.PI / 2);
  }
  // bar along the left side
  B(g, 1.0, 1.05, 3.2, MAT.mahogany, -w / 2 + 1.25, 0.64, -0.3);
  B(g, 1.25, 0.1, 3.5, flatMat('#dbd6ca'), -w / 2 + 1.25, 1.2, -0.3);
  B(g, 1.2, 0.07, 0.02, flatMat('#c834b8'), -w / 2 + 1.9, 1.1, -0.3);
  for (let i = 0; i < 4; i++) barStool(g, -w / 2 + 2.25, -1.5 + i * 0.85);
  for (let i = 0; i < 8; i++) CY(g, 0.05, 0.06, 0.26, [MAT.goldGlow, MAT.greenLeafLight, MAT.crimsonBright, MAT.cyanGlow][i % 4], -w / 2 + 1.25, 1.38, -1.65 + i * 0.38, 8);
  B(g, w / 2 + 0.0, 0, 0, MAT.black, 0, 0, 0).visible = false;
  // VIP booths around the right/back edge
  for (let i = 0; i < 2; i++) {
    const u = new THREE.Group(); u.position.set(w / 2 - 1.7, 0.1, -2.8 + i * 2.8); u.rotation.y = -Math.PI / 2; u.scale.setScalar(0.72); g.add(u); buildSofa(u);
    B(g, 1.2, 0.65, 0.8, MAT.black, w / 2 - 2.6, 0.45, -2.8 + i * 2.8);
    B(g, 1.32, 0.07, 0.92, flatMat('#c834b8'), w / 2 - 2.6, 0.8, -2.8 + i * 2.8);
    CY(g, 0.08, 0.09, 0.26, MAT.glassWarm, w / 2 - 2.6, 1.02, -2.8 + i * 2.8, 8);
  }
  // neon strips along the walls
  for (const s of [-1, 1]) B(g, 0.08, 0.1, d - 1.2, flatMat('#2bc7e8'), s * (w / 2 - 0.27), 1.4, 0.2);
  B(g, w - 1.0, 0.1, 0.08, flatMat('#c834b8'), 0, 1.4, bz - 0.02);
  // disco ball and laser beams
  CY(g, 0.03, 0.03, 1.0, MAT.darkSteel, 0, h - 0.5, -0.4, 6);
  SP(g, 0.46, MAT.brushed, 0, h - 1.15, -0.4, 1, 1, 1, 14, 10);
  const beamCols = [0xd43cc0, 0x2bc7e8, 0xf0c15a, 0xd43cc0, 0x2bc7e8];
  for (let i = 0; i < 5; i++) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.22, 6.2, 8, 1, true), new THREE.MeshBasicMaterial({ color: beamCols[i], transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    beam.position.set(-0.8 + i * 0.4, 2.6, 0.8 + (i % 2) * 0.8); beam.rotation.z = -0.5 + i * 0.22; beam.rotation.x = -0.35 + (i % 2) * 0.3; g.add(beam);
  }
  plate(g, 'UNDERGROUND', 0, h - 0.44, bz + 0.0, 2.8, 0.4, { sub: 'NIGHTCLUB // LIVE ALL NIGHT', size: 64, bg: '#120a1b', fg: '#ff7df0', border: '#2bc7e8' });
  return g;
}

function buildUndergroundVault(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.gunmetalWall, floor: MAT.darkSteel, accent: MAT.gold, sideLow: 1.2 });
  B(g, w - 1.8, 0.04, d - 2.2, MAT.gunmetal, 0, 0.13, 0.2);
  // reinforced ribs
  for (let i = 0; i < 5; i++) {
    B(g, 0.3, h, 0.36, MAT.steel, -w / 2 + 0.5 + i * ((w - 1.0) / 4), h / 2, -d / 2 + 0.34);
    B(g, 0.36, 0.16, 0.4, MAT.goldDark, -w / 2 + 0.5 + i * ((w - 1.0) / 4), h - 0.3, -d / 2 + 0.35);
  }
  // vault door in back wall
  const bz = -d / 2 + 0.32;
  B(g, 3.7, 3.2, 0.3, MAT.darkSteel, 0, 1.75, bz);
  CY(g, 1.3, 1.34, 0.34, MAT.steel, 0, 1.7, bz + 0.25, 36, Math.PI / 2);
  CY(g, 1.12, 1.14, 0.38, MAT.gunmetal, 0, 1.7, bz + 0.3, 36, Math.PI / 2);
  TORUS(g, 1.02, 0.08, MAT.gold, 0, 1.7, bz + 0.48);
  CY(g, 0.36, 0.36, 0.36, MAT.darkSteel, 0, 1.7, bz + 0.5, 22, Math.PI / 2);
  for (let i = 0; i < 3; i++) B(g, 1.75, 0.16, 0.2, MAT.brushed, 0, 1.7, bz + 0.56, i * 1.047);
  SP(g, 0.2, MAT.gold, 0, 1.7, bz + 0.7);
  for (let i = 0; i < 8; i++) { const a = i * 0.785; SP(g, 0.07, MAT.gold, Math.cos(a) * 1.12, 1.7 + Math.sin(a) * 1.12, bz + 0.5); }
  B(g, 0.6, 0.54, 0.1, MAT.black, 1.15, 2.0, bz + 0.42);
  B(g, 0.46, 0.3, 0.04, MAT.greenGlow, 1.15, 2.06, bz + 0.48);
  SP(g, 0.07, MAT.redLight, 1.15, 1.92, bz + 0.5);
  // gold pallets + cash
  for (const [px, pz, n] of [[-3.2, 1.2, 7], [2.9, 1.8, 5], [3.2, -1.4, 8]]) {
    B(g, 1.5, 0.16, 1.2, MAT.wood, px, 0.2, pz);
    for (let r = 0; r < Math.ceil(n / 3); r++) for (let i = 0; i < 3 - (r % 2); i++) {
      if (r * 3 + i >= n) break;
      B(g, 0.3, 0.15, 0.62, MAT.gold, px - 0.36 + i * 0.36 + (r % 2) * 0.14, 0.36 + r * 0.16, pz, 0.04);
    }
  }
  cashStack(g, 0.0, 0.18, 1.8, 5, 1.2);
  cashStack(g, 0.5, 0.18, 2.1, 4, 1.1);
  // safe deposit boxes along the right wall
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
    B(g, 0.62, 0.46, 0.14, MAT.gunmetal, w / 2 - 2.7 + i * 0.62, 0.7 + j * 0.48, bz + 0.06);
    SP(g, 0.045, MAT.gold, w / 2 - 2.7 + i * 0.62, 0.7 + j * 0.48, bz + 0.14);
  }
  for (let i = 0; i < 3; i++) {
    CY(g, 0.03, 0.03, 0.7, MAT.darkSteel, -2 + i * 2, h - 0.35, 0.5, 6);
    CONE(g, 0.45, 0.3, MAT.goldGlow, -2 + i * 2, h - 0.75, 0.5, 16, Math.PI);
  }
  plate(g, 'UNDERGROUND VAULT', 0, h - 0.48, bz + 0.6, 3.1, 0.36, { sub: 'BANK-GRADE STORAGE', size: 58 });
  return g;
}
function buildPenthouseOffice(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.marble, floor: MAT.marble, accent: MAT.gold, sideLow: 1.2 });
  B(g, w - 2.2, 0.04, d - 2.4, flatMat('#d6d0c4'), 0, 0.13, 0.2);
  B(g, w - 2.0, 0.05, 3.2, flatMat('#e2ddd2'), 0, 0.145, 0.3);
  const bz = -d / 2 + 0.25;
  // panoramic glass wall with night skyline
  for (let i = 0; i < 3; i++) {
    const x = -2.45 + i * 2.45;
    B(g, 2.2, 2.5, 0.08, MAT.black, x, 2.15, bz);
    plane(g, facadeTexture(103 + i * 2, '#162030', '#ffd27a', 8, 9), 2.05, 2.35, x, 2.15, bz + 0.065);
    B(g, 2.3, 0.1, 0.16, MAT.black, x, 0.9, bz + 0.06);
    B(g, 0.1, 2.6, 0.16, MAT.gold, x - 1.12, 2.15, bz + 0.06);
    B(g, 0.1, 2.6, 0.16, MAT.gold, x + 1.12, 2.15, bz + 0.06);
  }
  B(g, w - 0.8, 0.12, 0.18, MAT.gold, 0, 3.42, bz + 0.08);
  // white-and-gold executive desk
  B(g, 3.0, 0.18, 1.3, MAT.marble, 0, 0.92, -0.35);
  B(g, 3.15, 0.08, 1.42, MAT.gold, 0, 1.04, -0.35);
  for (const sx of [-1, 1]) B(g, 0.18, 0.88, 1.16, MAT.goldDark, sx * 1.32, 0.46, -0.35);
  B(g, 1.0, 0.68, 0.08, flatMat('#d6d0c4'), 0, 0.56, 0.22);
  B(g, 0.82, 0.1, 0.03, MAT.gold, 0, 0.66, 0.27);
  B(g, 0.92, 0.54, 0.07, MAT.black, -0.35, 1.38, -0.68);
  B(g, 0.82, 0.44, 0.03, flatMat('#214a5c'), -0.35, 1.38, -0.63);
  B(g, 0.52, 0.05, 0.24, MAT.darkSteel, -0.35, 1.1, -0.3);
  cashStack(g, 0.6, 1.1, -0.2, 3, 0.85);
  CY(g, 0.19, 0.22, 0.06, MAT.darkSteel, 0.1, 1.1, -0.6, 14);
  SP(g, 0.16, MAT.gold, 0.1, 1.28, -0.6);
  CH: B(g, 0.06, 0.3, 0.06, MAT.gold, 0.1, 1.12, -0.6);
  const ch = new THREE.Group(); ch.position.set(0, 0, 0.9); g.add(ch); buildLoungeChair(ch); ch.scale.set(0.9, 1.08, 0.9); ch.children.forEach((c) => { if (c.material === flatMat('#70202e')) c.material = flatMat('#d9d2c2'); });
  // glass wine/whiskey bar on the right
  B(g, 1.5, 0.95, 0.7, MAT.marble, w / 2 - 1.3, 0.58, -1.3);
  B(g, 1.6, 0.08, 0.8, MAT.gold, w / 2 - 1.3, 1.1, -1.3);
  for (let i = 0; i < 4; i++) { CY(g, 0.055, 0.06, 0.28, [MAT.goldGlow, MAT.greenLeafLight, MAT.brushed, MAT.crimsonBright][i], w / 2 - 1.75 + i * 0.3, 1.3, -1.3, 10); }
  // grand piano silhouette on the left
  const px = -w / 2 + 1.7, pz = 1.2;
  B(g, 1.9, 0.5, 1.3, MAT.black, px, 0.86, pz, 0.2);
  B(g, 1.76, 0.08, 1.15, MAT.brushed, px, 1.13, pz, 0.2);
  B(g, 1.2, 0.1, 0.28, MAT.paper, px + 0.12, 1.06, pz + 0.68, 0.2);
  for (const s of [-1, 1]) B(g, 0.14, 0.8, 0.14, MAT.black, px + s * 0.66, 0.42, pz - 0.2);
  B(g, 0.7, 0.42, 0.24, MAT.black, px + 0.78, 0.8, pz + 0.95, 0.2);
  // chandelier
  CY(g, 0.03, 0.03, 0.9, MAT.gold, 0, h - 0.45, 0.2, 6);
  for (let i = 0; i < 3; i++) { const ring = TORUS(g, 0.42 + i * 0.3, 0.035, MAT.gold, 0, h - 1.05 - i * 0.18, 0.2); }
  for (let i = 0; i < 10; i++) { const a = i * 0.628, rr = 0.45 + (i % 3) * 0.28; SP(g, 0.07, MAT.goldGlow, Math.cos(a) * rr, h - 1.32 - (i % 3) * 0.18, 0.2 + Math.sin(a) * rr); }
  smallPlant(g, -w / 2 + 0.85, 0.1, d / 2 - 0.9, 1.15);
  smallPlant(g, w / 2 - 0.85, 0.1, d / 2 - 0.9, 1.15);
  plate(g, 'PENTHOUSE OFFICE', 0, h - 0.38, bz + 0.18, 2.6, 0.28, { sub: 'THE TOP OF VESPER CITY', size: 54, bg: '#171410', fg: '#f4d58b', border: '#a67f36' });
  return g;
}

function buildSyndicateRoom(g, def) {
  const w = def.w, d = def.d, h = def.h;
  roomShell(g, w, d, h, { wall: MAT.mahogany, floor: MAT.marble, accent: MAT.gold, sideLow: 1.25 });
  B(g, w - 1.8, 0.05, d - 2.4, flatMat('#4c121c'), 0, 0.14, 0.2);
  const bz = -d / 2 + 0.26;
  // giant round table
  CY(g, 2.35, 2.15, 0.16, MAT.black, 0, 0.92, 0.35, 36);
  CY(g, 2.2, 2.1, 0.06, MAT.marble, 0, 1.02, 0.35, 36);
  TORUS(g, 2.32, 0.1, MAT.gold, 0, 0.96, 0.35, Math.PI / 2, 0, 0);
  CY(g, 0.5, 0.9, 0.88, MAT.mahogany, 0, 0.48, 0.35, 20);
  // inset city map
  const mp = plane(g, screenTexture('citymap', 17), 2.4, 1.5, 0, 1.06, 0.35, { rx: -Math.PI / 2 });
  // 12 chairs
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const ch = officeChair(g, Math.cos(a) * 3.15, 0.35 + Math.sin(a) * 3.05, -a - Math.PI / 2, i % 3 === 0 ? MAT.crimson : MAT.black);
    ch.scale.setScalar(0.95);
  }
  // documents and tabletop details
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.3;
    B(g, 0.38, 0.02, 0.5, MAT.paper, Math.cos(a) * 1.72, 1.075, 0.35 + Math.sin(a) * 1.6, a);
  }
  cashStack(g, 0.6, 1.07, -0.35, 3, 0.7);
  CY(g, 0.16, 0.19, 0.32, MAT.gold, -0.75, 1.22, 0.55, 14);
  // back wall screen + banners
  screenPanel(g, 'photos', 77, 2.6, 1.5, 0, 2.3, bz);
  for (const s of [-1, 1]) {
    B(g, 1.0, 2.8, 0.06, flatMat('#5e0e1c'), s * 3.4, 2.4, bz);
    B(g, 0.09, 2.8, 0.09, MAT.gold, s * 3.4, 2.4, bz + 0.05);
    SP(g, 0.25, MAT.goldGlow, s * 3.4, 3.35, bz + 0.12, 1, 1, 0.2);
    CONE(g, 0.5, 0.55, flatMat('#5e0e1c'), s * 3.4, 0.95, bz, 4, 0, 0, Math.PI);
  }
  B(g, 3.0, 0.14, 0.24, MAT.gold, 0, 3.3, bz + 0.04);
  // side credenzas
  for (const s of [-1, 1]) {
    B(g, 0.7, 1.1, 2.4, MAT.mahogany, s * (w / 2 - 0.65), 0.66, 1.2);
    B(g, 0.82, 0.08, 2.5, MAT.marble, s * (w / 2 - 0.65), 1.25, 1.2);
    CY(g, 0.11, 0.13, 0.36, MAT.gold, s * (w / 2 - 0.65), 1.46, 0.6, 12);
    CY(g, 0.1, 0.12, 0.32, MAT.crimsonBright, s * (w / 2 - 0.65), 1.44, 1.6, 12);
  }
  // chandelier rings
  CY(g, 0.03, 0.03, 0.9, MAT.darkSteel, 0, h - 0.45, 0.35, 6);
  TORUS(g, 1.25, 0.06, MAT.gold, 0, h - 1.1, 0.35);
  TORUS(g, 0.8, 0.05, MAT.goldGlow, 0, h - 1.28, 0.35);
  for (let i = 0; i < 12; i++) { const a = i * 0.524; SP(g, 0.085, i % 3 ? MAT.goldGlow : MAT.crimsonGlow, Math.cos(a) * 1.25, h - 1.0, 0.35 + Math.sin(a) * 1.25); }
  plate(g, 'SYNDICATE ROOM', 0, h - 0.42, bz + 0.07, 2.8, 0.34, { sub: 'THE CITY IS DECIDED HERE', size: 58, bg: '#120c0a', fg: '#f4d58b', border: '#a67f36' });
  return g;
}

// ---------------------------------------------------------------------------
// ITEM REGISTRY
// ---------------------------------------------------------------------------

const ITEM_BUILDERS = {
  pistol_table: buildPistolTable, gilded_pistol_table: buildPistolTable,
  smg_table: buildSmgTable, shotgun_table: buildShotgunTable, rifle_table: buildRifleTable,
  heavy_table: buildHeavyTable, legend_forge: buildLegendForge, ammo_storage: buildAmmoStorage,
  maintenance_bench: buildMaintenanceBench, weapon_vault: buildWeaponVault,
  cannabis_table: buildGrowTable, pharma_station: buildPharmaStation, powder_packager: buildPowderPackager,
  product_racks: buildProductRacks, distribution_desk: buildDistributionDesk, secure_inventory: buildSecureInventory,
  counterfeit_workshop: buildCounterfeitWorkshop, stolen_goods_desk: buildStolenGoodsDesk,
  black_market_office: buildBlackMarketOffice, luxury_exchange: buildLuxuryExchange,
  gambling_room: buildGamblingRoom, private_casino: buildGamblingRoom, crystal_casino: buildGamblingRoom,
  small_office: buildSmallOffice, heist_room: buildHeistRoom, gang_hq: buildGangHQ,
  armory_showroom: buildArmoryShowroom, executive_office: buildExecutiveOffice,
  intelligence_center: buildIntelligenceCenter, nightclub: buildNightclub,
  underground_vault: buildUndergroundVault, penthouse_office: buildPenthouseOffice, syndicate_room: buildSyndicateRoom,
  crate_stack: buildCrateStack, metal_shelf: buildMetalShelf, office_desk: buildOfficeDesk,
  sofa: buildSofa, lounge_chair: buildLoungeChair, plant: buildPlant, floor_lamp: buildFloorLamp,
  bar_counter: buildBarCounter, rug: buildRug, safe: buildSafe, statue: (g) => buildStatue(g, false),
  gold_statue: (g) => buildStatue(g, true), tv_screen: buildTVScreen, neon_sign: buildNeonSign,
  red_neon_emblem: buildNeonSign, ceiling_lamp: buildCeilingLamp, syndicate_throne: buildThrone,
  brick_wall: (g) => wallPanel(g, MAT.brick), steel_wall: (g, d) => wallPanel(g, MAT.gunmetalWall, 3.0, 3.2, 0.3, { accent: MAT.darkSteel }),
  crimson_wall: (g) => wallPanel(g, MAT.crimsonWall, 3.0, 3.2, 0.3, { accent: MAT.gold, bands: 3 }),
  glass_partition: buildGlassPartition, window_wall: buildWindowWall, garage_door: buildGarageDoor,
  security_gate: buildSecurityGate, pillar: buildPillar, staircase: buildStaircase, elevator: buildElevator,
  loft_deck: buildLoftDeck, floor_pad: buildFloorPad,
  security_camera: buildSecurityCamera, alarm_system: buildAlarmSystem, guard_post: buildGuardPost,
};

export function makeItemModel(def) {
  const g = new THREE.Group();
  const fn = ITEM_BUILDERS[def.id];
  if (fn) fn(g, def);
  else {
    // generic safety fallback (never expected for catalog items)
    B(g, def.w, def.h, def.d, MAT.gunmetal, 0, def.h / 2, 0);
    plate(g, def.code || 'ITEM', 0, def.h * 0.6, def.d / 2 + 0.02, 1.0, 0.26);
  }
  finishItem(g);
  g.userData.defId = def.id;
  return g;
}
// ---------------------------------------------------------------------------
// CHARACTERS
// ---------------------------------------------------------------------------

const SKIN = ['#f1c9a5', '#d9a47a', '#b77a52', '#8b5a3c', '#5f3c28', '#f5d7bd'];
const HAIR = ['#121212', '#2a1b12', '#4b2d18', '#8a6a3f', '#c7b299', '#6e1f1f', '#3d1f14'];
const CLOTH = ['#1c1f25', '#2f3540', '#4a1f25', '#5a3a24', '#1f3a33', '#3a2c55', '#5c5c5c', '#8a6f2e', '#23262d', '#402336'];
const SHIRTS = ['#d8d2c4', '#883044', '#2e4d5e', '#c9a250', '#3e3e46', '#325f4d', '#6f4d8c'];
const PANTS = ['#15171c', '#1f232b', '#2b2f38', '#25201e', '#1a2630'];
const SHOES = ['#0b0c0e', '#1b1612', '#2e2318', '#4a4640'];

function rpick(arr, r = Math.random) { return arr[Math.floor(r() * arr.length)]; }

export function randomLook(seed = 0) {
  const r = seed ? (() => { let a = seed * 9301 + 49297; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280; }; })() : Math.random;
  return {
    skin: rpick(SKIN, r), hair: rpick(HAIR, r), clothing: rpick(CLOTH, r), shirt: rpick(SHIRTS, r),
    accent: rpick(['#c9a250', '#9e1230', '#2e4d5e', '#d8d2c4', '#a3132c'], r), pants: rpick(PANTS, r), shoes: rpick(SHOES, r),
    hairStyle: Math.floor(r() * 4), beard: r() < 0.32, glasses: r() < 0.22, female: r() < 0.42, hat: 'none', badge: false,
  };
}

export function playerLook() {
  return { skin: '#d9a47a', hair: '#1b120c', clothing: '#15181d', shirt: '#7e1020', accent: '#e2b24a', pants: '#0f1115', shoes: '#090a0c', hairStyle: 0, beard: true, glasses: false, female: false, hat: 'fedora', badge: false, goldTrim: true };
}

export function policeLook() {
  return { skin: rpick(SKIN), hair: rpick(HAIR), clothing: '#1d2b45', shirt: '#b9c0ca', accent: '#d8a743', pants: '#141d2e', shoes: '#0b0c0f', hairStyle: 0, beard: Math.random() < 0.2, glasses: Math.random() < 0.25, female: Math.random() < 0.35, hat: 'police', badge: true };
}

export function guardLook() {
  return { skin: rpick(SKIN), hair: rpick(HAIR), clothing: '#191c22', shirt: '#2e3541', accent: '#c9a250', pants: '#121418', shoes: '#090a0c', hairStyle: 0, beard: Math.random() < 0.3, glasses: false, female: Math.random() < 0.25, hat: 'none', badge: true };
}

function charMat(hex, rough = 0.78, metal = 0.04) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
}

export class Character {
  constructor(opts = {}) {
    const { look = randomLook(), rankIndex = 0, player = false, detail = 'high', badge = false } = opts;
    this.look = look; this.rankIndex = rankIndex; this.player = player; this.detail = detail;
    this.mode = 'idle'; this.moveSpeed = 1.6; this.phase = Math.random() * 6; this.timeOff = Math.random() * 10;
    const group = new THREE.Group(); this.group = group;
    const body = new THREE.Group(); this.body = body; group.add(body);
    const M = {
      skin: charMat(look.skin, 0.72),
      hair: charMat(look.hair, 0.9),
      cloth: charMat(look.clothing, 0.72, 0.05),
      cloth2: charMat(new THREE.Color(look.clothing).offsetHSL(0, 0, 0.06).getStyle(), 0.7, 0.05),
      shirt: charMat(look.shirt, 0.8),
      accent: charMat(look.accent, 0.55, rankIndex >= 2 || player ? 0.4 : 0.05),
      pants: charMat(look.pants, 0.82),
      shoe: charMat(look.shoes, 0.55, 0.08),
      dark: charMat('#0c0d10', 0.7),
    };
    this.mats = M;
    const high = detail !== 'low';
    // ---- torso / hips ----
    B(body, 0.5, 0.2, 0.3, M.pants, 0, 0.93, 0);
    B(body, 0.6, 0.68, 0.32, M.cloth, 0, 1.28, 0);
    B(body, 0.7, 0.17, 0.35, M.cloth2, 0, 1.57, 0);
    B(body, 0.2, 0.4, 0.035, M.shirt, 0, 1.38, 0.172);
    const lapL = B(body, 0.085, 0.48, 0.035, M.cloth2, -0.115, 1.42, 0.19); lapL.rotation.z = 0.3;
    const lapR = B(body, 0.085, 0.48, 0.035, M.cloth2, 0.115, 1.42, 0.19); lapR.rotation.z = -0.3;
    B(body, 0.052, 0.34, 0.03, M.accent, 0, 1.33, 0.2);
    B(body, 0.5, 0.065, 0.325, M.dark, 0, 0.99, 0);
    B(body, 0.085, 0.075, 0.03, M.accent, 0, 0.99, 0.17);
    if (look.goldTrim || rankIndex >= 2 || player) B(body, 0.035, 0.03, 0.02, M.accent, 0.0, 1.12, 0.178);
    if (high && (rankIndex >= 2 || player)) {
      TORUS(body, 0.115, 0.014, M.accent, 0, 1.46, 0.186, 0, 0, 0.35, Math.PI * 1.15).rotation.z = -0.2;
    }
    if (rankIndex >= 3) {
      for (const s of [-1, 1]) B(body, 0.17, 0.045, 0.26, M.accent, s * 0.3, 1.665, 0);
    }
    if (badge || look.badge) {
      B(body, 0.085, 0.11, 0.03, MAT.gold, -0.18, 1.46, 0.185);
      B(body, 0.11, 0.035, 0.025, M.dark, -0.18, 1.54, 0.19);
    }
    // ---- head ----
    const head = new THREE.Group(); head.position.set(0, 1.76, 0); body.add(head); this.head = head;
    CY(head, 0.085, 0.1, 0.13, M.skin, 0, -0.13, 0, 10);
    SP(head, 0.21, M.skin, 0, 0.02, 0, 0.93, 1.1, 0.95, 14, 11);
    for (const s of [-1, 1]) SP(head, 0.045, M.skin, s * 0.2, 0.01, -0.01, 0.6, 1, 0.9, 8, 6);
    B(head, 0.055, 0.085, 0.07, M.skin, 0, -0.005, 0.205);
    if (high) {
      for (const s of [-1, 1]) {
        SP(head, 0.043, MAT.white, s * 0.077, 0.052, 0.176, 1, 0.82, 0.42, 8, 6);
        SP(head, 0.023, MAT.black, s * 0.077, 0.052, 0.199, 1, 1, 0.5, 8, 6);
        const brow = B(head, 0.085, 0.021, 0.025, M.hair, s * 0.078, 0.112, 0.188); brow.rotation.z = -s * 0.15;
      }
      B(head, 0.085, 0.024, 0.03, charMat(new THREE.Color(look.skin).offsetHSL(0, 0, -0.17).getStyle()), 0, -0.095, 0.185);
      if (look.lipColor) B(head, 0.075, 0.028, 0.02, charMat(look.lipColor), 0, -0.092, 0.196);
      // sideburns
      if (look.hairStyle !== 4) for (const s of [-1, 1]) B(head, 0.035, 0.11, 0.06, M.hair, s * 0.19, 0.06, 0.03);
    }
    if (look.beard && high) {
      B(head, 0.27, 0.1, 0.1, M.hair, 0, -0.13, 0.11);
      B(head, 0.19, 0.055, 0.07, M.hair, 0, -0.085, 0.16);
    }
    if (look.hairStyle !== 4) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.222, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), M.hair);
      cap.position.set(0, 0.065, -0.008); cap.scale.set(0.96, 1.05, 0.98); head.add(cap);
      if (look.hairStyle === 1) B(head, 0.3, 0.2, 0.12, M.hair, 0, -0.06, -0.15);
      if (look.hairStyle === 2) SP(head, 0.11, M.hair, 0, 0.26, -0.12, 1, 0.95, 1, 10, 8);
      if (look.hairStyle === 3) for (const s of [-1, 1]) B(head, 0.07, 0.34, 0.13, M.hair, s * 0.17, -0.11, -0.08);
    }
    if (look.glasses) {
      const gm = charMat('#0c0d10', 0.3, 0.5);
      for (const s of [-1, 1]) { B(head, 0.1, 0.055, 0.02, gm, s * 0.078, 0.052, 0.205); B(head, 0.02, 0.02, 0.16, gm, s * 0.17, 0.058, 0.13); }
      B(head, 0.06, 0.015, 0.02, gm, 0, 0.058, 0.208);
    }
    const hat = look.hat || 'none';
    if (hat === 'fedora' || rankIndex >= 5) {
      const hatMat = M.dark;
      CY(head, 0.33, 0.33, 0.035, hatMat, 0, 0.2, -0.01, 18);
      CY(head, 0.165, 0.205, 0.2, hatMat, 0, 0.31, -0.01, 16);
      CY(head, 0.208, 0.21, 0.055, M.accent, 0, 0.255, -0.01, 16);
      SP(head, 0.164, hatMat, 0, 0.405, -0.01, 1, 0.28, 1, 12, 6);
    } else if (hat === 'police') {
      B(head, 0.46, 0.13, 0.44, M.cloth2, 0, 0.23, -0.01);
      B(head, 0.4, 0.05, 0.24, M.dark, 0, 0.18, 0.26);
      B(head, 0.09, 0.09, 0.03, MAT.gold, 0, 0.25, 0.226);
    } else if (hat === 'beanie') {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M.cloth2);
      b.position.set(0, 0.09, 0); b.scale.set(0.98, 1, 1); head.add(b);
    }
    // ---- arms ----
    const mkArm = (side) => {
      const arm = new THREE.Group(); arm.position.set(side * 0.4, 1.52, 0); body.add(arm);
      B(arm, 0.19, 0.36, 0.22, M.cloth, 0, -0.18, 0);
      B(arm, 0.2, 0.07, 0.23, M.cloth2, 0, -0.34, 0);
      const elbow = new THREE.Group(); elbow.position.set(0, -0.36, 0); arm.add(elbow);
      B(elbow, 0.16, 0.32, 0.19, M.cloth, 0, -0.16, 0);
      B(elbow, 0.17, 0.055, 0.2, M.shirt, 0, -0.3, 0);
      if (high) SP(elbow, 0.085, M.skin, 0, -0.37, 0.01, 0.9, 1.12, 0.82, 10, 8);
      else B(elbow, 0.14, 0.15, 0.16, M.skin, 0, -0.37, 0);
      return { arm, elbow };
    };
    const al = mkArm(-1), ar = mkArm(1);
    this.armL = al.arm; this.armR = ar.arm; this.elbowL = al.elbow; this.elbowR = ar.elbow;
    // ---- legs ----
    const mkLeg = (side) => {
      const leg = new THREE.Group(); leg.position.set(side * 0.16, 0.88, 0); body.add(leg);
      B(leg, 0.23, 0.42, 0.25, M.pants, 0, -0.21, 0);
      const knee = new THREE.Group(); knee.position.set(0, -0.42, 0); leg.add(knee);
      B(knee, 0.2, 0.4, 0.22, M.pants, 0, -0.2, 0);
      B(knee, 0.22, 0.13, 0.36, M.shoe, 0, -0.42, 0.07);
      B(knee, 0.23, 0.045, 0.37, M.dark, 0, -0.475, 0.07);
      return { leg, knee };
    };
    const ll = mkLeg(-1), lr = mkLeg(1);
    this.legL = ll.leg; this.legR = lr.leg; this.kneeL = ll.knee; this.kneeR = lr.knee;
    // carrying crate with visible stock on top
    const box = new THREE.Group(); box.position.set(0, 1.2, 0.46); body.add(box);
    B(box, 0.52, 0.36, 0.42, MAT.woodLight, 0, 0, 0); B(box, 0.54, 0.06, 0.44, MAT.hazard, 0, 0.12, 0); B(box, 0.1, 0.38, 0.44, MAT.wood, 0, 0, 0);
    B(box, 0.17, 0.15, 0.17, MAT.crimsonBright, -0.13, 0.25, 0.05);
    B(box, 0.15, 0.13, 0.15, MAT.goldDark, 0.14, 0.24, -0.07);
    B(box, 0.12, 0.1, 0.12, MAT.brushed, 0.03, 0.23, 0.13);
    box.visible = false; this.carryBox = box; this.carrying = false; this.baseY = 0;
    // weapon held while defending
    const weapon = new THREE.Group(); weapon.position.set(0.2, 1.3, 0.36); body.add(weapon);
    B(weapon, 0.09, 0.11, 0.5, MAT.darkSteel, 0, 0, 0.12);
    B(weapon, 0.07, 0.2, 0.09, MAT.darkSteel, 0, -0.13, -0.02);
    B(weapon, 0.055, 0.06, 0.26, MAT.brushed, 0, 0.02, 0.46);
    B(weapon, 0.1, 0.07, 0.16, MAT.goldDark, 0, 0.05, -0.08);
    weapon.visible = false; this.weaponProp = weapon;
    // red ring on the floor under a defending gang member
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 28), new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; ring.visible = false; group.add(ring); this.defendRing = ring;
    group.traverse((o) => { if (o.isMesh) { o.castShadow = detail !== 'low'; o.receiveShadow = true; } });
    this.setMode('idle');
  }

  setMode(mode, speed = 1.6) {
    if (mode === this.mode && speed === this.moveSpeed) return;
    this.mode = mode; this.moveSpeed = speed;
    this.carryBox.visible = mode === 'carry';
    if (this.weaponProp) this.weaponProp.visible = mode === 'defend';
    if (this.defendRing) this.defendRing.visible = mode === 'defend';
  }

  update(dt, time) {
    const m = this.mode, t = time + this.timeOff;
    let legL = 0, legR = 0, kneeL = 0, kneeR = 0, armLx = 0, armRx = 0, elbL = -0.22, elbR = -0.22;
    let armLz = -0.08, armRz = 0.08, torsoX = 0, torsoY = 0, headY = 0, headX = 0, bodyY = 0, bob = 0;
    if (m === 'walk' || m === 'run') {
      const run = m === 'run';
      this.phase += dt * (run ? 10.2 : 3.2 + this.moveSpeed * 2.5);
      const amp = run ? 0.95 : 0.62, sw = Math.sin(this.phase), cw = Math.cos(this.phase);
      legL = -sw * amp; legR = sw * amp;
      kneeL = Math.max(0, cw) * amp * 1.35; kneeR = Math.max(0, -cw) * amp * 1.35;
      armLx = sw * amp * 0.78; armRx = -sw * amp * 0.78;
      elbL = run ? -1.05 : -0.42; elbR = run ? -1.05 : -0.42;
      armLz = -0.1; armRz = 0.1;
      torsoX = run ? 0.17 : 0.045; torsoY = sw * 0.06; headY = -torsoY * 0.6;
      bob = Math.abs(cw) * (run ? 0.065 : 0.032);
    } else if (m === 'carry') {
      this.phase += dt * (2.4 + this.moveSpeed * 2.1);
      const sw = Math.sin(this.phase), cw = Math.cos(this.phase), amp = 0.46;
      legL = -sw * amp; legR = sw * amp; kneeL = Math.max(0, cw) * amp * 1.2; kneeR = Math.max(0, -cw) * amp * 1.2;
      armLx = -1.26; armRx = -1.26; elbL = -0.58; elbR = -0.58; armLz = 0.08; armRz = -0.08;
      torsoX = 0.06; torsoY = sw * 0.035; bob = Math.abs(cw) * 0.026;
    } else if (m === 'work') {
      const s = Math.sin(t * 6.4), c = Math.sin(t * 3.2);
      armLx = -1.04 + s * 0.3; armRx = -1.0 - s * 0.3; elbL = -0.82 + c * 0.18; elbR = -0.82 - c * 0.18;
      armLz = -0.16; armRz = 0.16; torsoX = 0.11; headX = 0.2; headY = s * 0.08; bob = Math.abs(Math.sin(t * 6.4)) * 0.018;
    } else if (m === 'sit' || m === 'drive') {
      bodyY = -0.36; legL = -1.38; legR = -1.38; kneeL = 1.38; kneeR = 1.38;
      armLx = m === 'drive' ? -1.05 : -0.5; armRx = armLx; elbL = m === 'drive' ? -0.5 : -0.78; elbR = elbL; armLz = -0.1; armRz = 0.1; headX = 0.04;
    } else if (m === 'guard') {
      armLx = -0.22 + Math.sin(t * 1.2) * 0.03; armRx = -0.22 - Math.sin(t * 1.2) * 0.03; elbL = -0.62; elbR = -0.62; armLz = -0.25; armRz = 0.25;
      legL = -0.06; legR = 0.06; headY = Math.sin(t * 1.1) * 0.36; torsoY = Math.sin(t * 0.5) * 0.05;
    } else if (m === 'defend') {
      const sc = Math.sin(t * 1.1), br = Math.sin(t * 4.2);
      bodyY = -0.07; legL = -0.34; legR = 0.3; kneeL = 0.46; kneeR = 0.34;
      armLx = -1.32 + br * 0.03; armRx = -1.28 - br * 0.03; elbL = -0.55; elbR = -0.5; armLz = 0.34; armRz = -0.32;
      torsoX = 0.12; torsoY = -0.14 + sc * 0.12; headY = sc * 0.28; bob = Math.abs(Math.sin(t * 3.1)) * 0.012;
    } else if (m === 'cheer') {
      const w = Math.sin(t * 8);
      armLx = -2.5; armRx = -2.5; armLz = -0.3 + w * 0.1; armRz = 0.3 - w * 0.1; elbL = -0.3; elbR = -0.3; bob = Math.abs(Math.sin(t * 6)) * 0.08;
      legL = w * 0.15; legR = -w * 0.15;
    } else if (m === 'down') {
      bodyY = -0.55; legL = -1.2; legR = 0.4; kneeL = 1.6; kneeR = 0.5; armLx = -0.4; armRx = -0.2; headX = -0.35;
    } else if (m === 'talk') {
      armLx = Math.sin(t * 1.6) * 0.04; armRx = -0.5 - Math.sin(t * 2.2) * 0.35; elbR = -1.0 + Math.sin(t * 2.2) * 0.25; armRz = 0.18;
      headY = Math.sin(t * 0.8) * 0.2; torsoX = Math.sin(t * 1.2) * 0.02;
    } else {
      armLx = Math.sin(t * 1.5) * 0.045; armRx = -Math.sin(t * 1.5) * 0.045; elbL = -0.2; elbR = -0.2;
      torsoX = Math.sin(t * 1.15) * 0.014; headY = Math.sin(t * 0.55) * 0.17; torsoY = Math.sin(t * 0.35) * 0.025; armLz = -0.09; armRz = 0.09;
    }
    const s = 1 - Math.exp(-Math.min(dt, 0.1) * 13);
    this.legL.rotation.x += (legL - this.legL.rotation.x) * s;
    this.legR.rotation.x += (legR - this.legR.rotation.x) * s;
    this.kneeL.rotation.x += (kneeL - this.kneeL.rotation.x) * s;
    this.kneeR.rotation.x += (kneeR - this.kneeR.rotation.x) * s;
    this.armL.rotation.x += (armLx - this.armL.rotation.x) * s;
    this.armR.rotation.x += (armRx - this.armR.rotation.x) * s;
    this.armL.rotation.z += (armLz - this.armL.rotation.z) * s;
    this.armR.rotation.z += (armRz - this.armR.rotation.z) * s;
    this.elbowL.rotation.x += (elbL - this.elbowL.rotation.x) * s;
    this.elbowR.rotation.x += (elbR - this.elbowR.rotation.x) * s;
    this.body.rotation.x += (torsoX - this.body.rotation.x) * s;
    this.body.rotation.y += (torsoY - this.body.rotation.y) * s;
    this.head.rotation.y += (headY - this.head.rotation.y) * s;
    this.head.rotation.x += (headX - this.head.rotation.x) * s;
    this.baseY += (bodyY - this.baseY) * s;
    this.body.position.y = this.baseY + bob;
  }
}
// ---------------------------------------------------------------------------
// VEHICLES (origin at ground centre, forward = +Z)
// ---------------------------------------------------------------------------

const VEHICLE_SPECS = {
  starter: { L: 4.4, W: 1.84, baseH: 0.5, cabL: 1.95, cabH: 0.5, cabZ: -0.2, r: 0.36, topY: 0.9 },
  sedan: { L: 4.55, W: 1.86, baseH: 0.52, cabL: 2.05, cabH: 0.5, cabZ: -0.2, r: 0.36, topY: 0.9 },
  pickup: { L: 5.2, W: 1.96, baseH: 0.58, cabL: 1.6, cabH: 0.62, cabZ: 0.7, r: 0.4, topY: 0.94 },
  van: { L: 5.0, W: 1.96, baseH: 0.64, cabL: 3.3, cabH: 0.86, cabZ: -0.35, r: 0.37, topY: 0.97 },
  suv: { L: 4.85, W: 1.98, baseH: 0.68, cabL: 2.85, cabH: 0.68, cabZ: -0.35, r: 0.4, topY: 0.98 },
  muscle: { L: 4.75, W: 1.94, baseH: 0.5, cabL: 1.75, cabH: 0.48, cabZ: -0.12, r: 0.37, topY: 0.9 },
  sports: { L: 4.45, W: 1.98, baseH: 0.42, cabL: 1.58, cabH: 0.44, cabZ: 0.02, r: 0.36, topY: 0.86 },
  armored: { L: 5.15, W: 2.06, baseH: 0.72, cabL: 2.5, cabH: 0.6, cabZ: -0.1, r: 0.43, topY: 1.0 },
  luxury: { L: 6.3, W: 2.0, baseH: 0.54, cabL: 3.05, cabH: 0.54, cabZ: -0.2, r: 0.38, topY: 0.91 },
};

export function makeVehicle(def, colorHex, opts = {}) {
  const group = new THREE.Group();
  const type = def.id || 'sedan';
  const sp = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
  const { L, W, baseH, cabL, cabH, cabZ, r, topY } = sp;
  const police = !!opts.police;
  const paint = new THREE.MeshStandardMaterial({ color: colorHex || def.color || '#3b424c', metalness: 0.62, roughness: 0.28 });
  const paint2 = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex || def.color || '#3b424c').multiplyScalar(0.72), metalness: 0.6, roughness: 0.34 });
  const trim = type === 'luxury' ? MAT.chrome : type === 'armored' ? MAT.armorPlate : MAT.darkSteel;
  const glass = type === 'armored' ? flatMat('#0c1117') : MAT.glassDark;
  const roofY = topY + cabH + 0.06;
  // underbody and main body
  B(group, W - 0.28, 0.22, L - 0.5, MAT.black, 0, 0.36, 0);
  B(group, W, baseH, L, paint, 0, 0.36 + baseH / 2, 0);
  B(group, W + 0.03, 0.12, L * 0.96, paint2, 0, 0.39, 0);
  // hood and trunk
  const cabFront = cabZ + cabL / 2, cabRear = cabZ - cabL / 2;
  const hoodLen = L / 2 - cabFront;
  if (hoodLen > 0.12) B(group, W - 0.1, 0.08, hoodLen - 0.04, paint, 0, topY + 0.005, cabFront + hoodLen / 2);
  const trunkLen = cabRear + L / 2;
  if (trunkLen > 0.2 && type !== 'van' && type !== 'pickup' && type !== 'suv') B(group, W - 0.12, 0.07, trunkLen - 0.08, paint, 0, topY + 0.0, cabRear - trunkLen / 2 + 0.02);
  // cabin glass + roof + pillars
  if (type !== 'pickup') {
    B(group, W - 0.2, cabH, cabL, glass, 0, topY + cabH / 2 - 0.03, cabZ);
    B(group, W - 0.14, 0.1, cabL + 0.12, paint, 0, topY + cabH + 0.03, cabZ);
    B(group, W - 0.16, 0.035, cabL + 0.04, paint2, 0, topY + cabH + 0.09, cabZ);
  } else {
    B(group, W - 0.2, cabH, cabL, glass, 0, topY + cabH / 2 - 0.03, cabZ);
    B(group, W - 0.14, 0.1, cabL + 0.14, paint, 0, topY + cabH + 0.03, cabZ);
  }
  const pw = W - 0.18;
  for (const sx of [-1, 1]) {
    for (const pz of [cabZ + cabL / 2 - 0.05, cabZ - cabL / 2 + 0.05, cabZ]) {
      if (type === 'sports' && pz === cabZ) continue;
      B(group, 0.075, cabH + 0.06, 0.1, paint, sx * (pw / 2), topY + cabH / 2, pz);
    }
    B(group, 0.14, 0.08, 0.22, paint, sx * (W / 2 + 0.06), topY + cabH * 0.42, cabZ + cabL / 2 - 0.18);
    B(group, 0.035, 0.045, 0.2, trim, sx * (W / 2 + 0.005), 0.82, cabZ + 0.15);
    B(group, 0.035, 0.045, 0.2, trim, sx * (W / 2 + 0.005), 0.82, cabZ - 0.65);
    // rocker panel
    B(group, 0.05, 0.12, L * 0.54, trim, sx * (W / 2 + 0.02), 0.4, 0);
  }
  // bumpers, grille, lights
  for (const s of [-1, 1]) {
    B(group, W + 0.06, 0.17, 0.16, trim, 0, 0.46, s * (L / 2 + 0.02));
    for (const sx of [-1, 1]) {
      B(group, 0.38, 0.14, 0.06, s > 0 ? MAT.warmGlow : MAT.redLight, sx * (W / 2 - 0.35), 0.73, s * (L / 2 + 0.025));
    }
    B(group, 0.88, 0.11, 0.03, MAT.paper, 0, 0.5, s * (L / 2 + 0.11));
  }
  B(group, 0.72, 0.18, 0.05, MAT.black, 0, 0.74, L / 2 + 0.025);
  for (let i = 0; i < 4; i++) B(group, 0.68, 0.02, 0.06, trim, 0, 0.69 + i * 0.04, L / 2 + 0.035);
  // wheels
  const spins = [], steers = [];
  const wz = L * 0.31;
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const steer = new THREE.Group(); steer.position.set(sx * (W / 2 - 0.045), r, sz * wz); group.add(steer);
    const spin = new THREE.Group(); steer.add(spin);
    CY(spin, r, r, 0.28, MAT.rubber, 0, 0, 0, 18, 0, Math.PI / 2);
    CY(spin, r * 0.6, r * 0.6, 0.3, type === 'luxury' ? MAT.gold : MAT.brushed, 0, 0, 0, 14, 0, Math.PI / 2);
    CY(spin, r * 0.18, r * 0.18, 0.32, MAT.darkSteel, 0, 0, 0, 10, 0, Math.PI / 2);
    for (let k = 0; k < 5; k++) { const a = k * 1.257; B(spin, 0.31, r * 0.92, 0.045, type === 'luxury' ? MAT.goldDark : MAT.gunmetal, 0, 0, 0).rotation.x = a; }
    spins.push(spin);
    if (sz > 0) steers.push(steer);
    // wheel arch
    const arch = CY(group, r + 0.06, r + 0.06, 0.34, MAT.black, sx * (W / 2 - 0.1), r + 0.03, sz * wz, 16, 0, Math.PI / 2);
    arch.scale.set(0.62, 1, 1);
  }
  // ---- per-class details ----
  if (type === 'starter') {
    B(group, W + 0.02, baseH * 0.55, 0.9, MAT.armorPlate, -0.01, 0.6, 0.75).rotation.z = 0.01;
    B(group, W - 0.4, 0.05, 1.3, MAT.darkSteel, 0, roofY - 0.02, cabZ);
    for (const sx of [-1, 1]) B(group, 0.05, 0.12, 1.1, MAT.darkSteel, sx * 0.62, roofY + 0.07, cabZ);
    B(group, W - 0.5, 0.05, 0.08, MAT.darkSteel, 0, roofY + 0.13, cabZ - 0.5);
    B(group, W - 0.5, 0.05, 0.08, MAT.darkSteel, 0, roofY + 0.13, cabZ + 0.5);
  }
  if (type === 'van') {
    for (const sx of [-1, 1]) {
      B(group, 0.02, cabH * 0.6, 0.08, MAT.darkSteel, sx * (W / 2 + 0.012), topY + cabH * 0.52, cabZ - 0.3);
      B(group, 0.02, 0.06, cabL * 0.7, MAT.gunmetal, sx * (W / 2 + 0.012), 0.62, cabZ);
      B(group, 0.02, 0.06, cabL * 0.7, MAT.gunmetal, sx * (W / 2 + 0.012), 1.2, cabZ);
    }
    B(group, W - 0.4, 0.05, 1.6, MAT.darkSteel, 0, roofY + 0.02, cabZ - 0.2);
  }
  if (type === 'pickup') {
    B(group, W - 0.24, 0.1, 1.95, MAT.gunmetal, 0, topY + 0.04, -L / 2 + 1.08);
    for (const sx of [-1, 1]) B(group, 0.1, 0.36, 1.95, paint, sx * (W / 2 - 0.1), topY + 0.2, -L / 2 + 1.08);
    B(group, W - 0.2, 0.36, 0.1, paint, 0, topY + 0.2, -L / 2 + 0.12);
    B(group, W - 0.3, 0.12, 0.08, MAT.crimson, 0, 0.62, -L / 2 - 0.02);
    for (const sx of [-1, 1]) B(group, 0.07, 0.06, 1.3, MAT.darkSteel, sx * 0.65, topY + 0.38, -L / 2 + 1.08);
  }
  if (type === 'suv') {
    for (const sx of [-1, 1]) B(group, 0.06, 0.07, cabL * 0.85, MAT.brushed, sx * (W / 2 - 0.28), roofY + 0.07, cabZ);
    for (const z of [cabZ - cabL * 0.35, cabZ + cabL * 0.35]) B(group, W - 0.5, 0.05, 0.07, MAT.brushed, 0, roofY + 0.08, z);
    B(group, W - 0.3, 0.12, 0.12, MAT.darkSteel, 0, 0.48, -L / 2 - 0.07);
  }
  if (type === 'muscle') {
    for (const sx of [-1, 1]) {
      B(group, 0.28, 0.02, L * 0.9, flatMat('#e8e2d2'), sx * 0.28, topY + 0.055, 0.05);
      B(group, 0.12, 0.025, cabL + 0.14, flatMat('#e8e2d2'), sx * 0.28, roofY + 0.066, cabZ);
    }
    B(group, 0.72, 0.16, 0.9, paint2, 0, topY + 0.1, L * 0.3);
    B(group, 0.5, 0.06, 0.3, MAT.black, 0, topY + 0.19, L * 0.3 + 0.25);
    for (const sx of [-1, 1]) B(group, 0.08, 0.28, 0.16, MAT.black, sx * (W / 2 - 0.32), roofY - 0.08, cabZ - cabL / 2 - 0.18);
    B(group, W - 0.25, 0.07, 0.3, MAT.black, 0, roofY + 0.02, -L / 2 + 0.25);
  }
  if (type === 'sports') {
    B(group, W - 0.2, 0.1, 0.36, MAT.black, 0, roofY + 0.14, -L / 2 + 0.3);
    for (const sx of [-1, 1]) {
      B(group, 0.08, 0.24, 0.2, MAT.black, sx * (W / 2 - 0.36), roofY + 0.02, -L / 2 + 0.36);
      B(group, 0.04, 0.2, 0.7, MAT.black, sx * (W / 2 + 0.012), 0.64, -0.35);
      B(group, 0.05, 0.08, L * 0.76, paint2, sx * (W / 2 + 0.012), 0.52, 0);
    }
    B(group, 0.8, 0.05, 0.6, MAT.carbon || MAT.black, 0, topY + 0.05, L * 0.32);
    for (let i = 0; i < 3; i++) B(group, 0.9, 0.02, 0.06, MAT.black, 0, topY + 0.06, L * 0.2 + i * 0.14);
  }
  if (type === 'armored') {
    for (const sx of [-1, 1]) {
      B(group, 0.08, 0.5, L * 0.62, MAT.armorPlate, sx * (W / 2 + 0.02), 0.68, 0);
      for (let i = 0; i < 4; i++) SP(group, 0.04, MAT.brushed, sx * (W / 2 + 0.07), 0.6 + (i % 2) * 0.22, -1.3 + i * 0.85);
      B(group, 0.04, 0.13, cabL * 0.6, flatMat('#0c1117'), sx * (W / 2 + 0.012), topY + cabH * 0.58, cabZ);
    }
    B(group, W, 0.2, 0.24, MAT.armorPlate, 0, 0.5, L / 2 + 0.17);
    for (let i = 0; i < 4; i++) B(group, 0.08, 0.36, 0.14, MAT.steel, -0.6 + i * 0.4, 0.58, L / 2 + 0.25);
    CY(group, 0.36, 0.38, 0.1, MAT.armorPlate, 0, roofY + 0.05, cabZ - 0.2, 16);
    SP(group, 0.07, MAT.gold, -0.25, roofY + 0.11, cabZ - 0.2);
  }
  if (type === 'luxury') {
    for (const sx of [-1, 1]) {
      B(group, 0.035, 0.05, L * 0.82, MAT.gold, sx * (W / 2 + 0.02), 0.57, 0);
      B(group, 0.03, 0.05, cabL * 0.86, MAT.gold, sx * (W / 2 + 0.012), roofY - 0.06, cabZ);
      B(group, 0.03, 0.32, 0.06, MAT.gold, sx * (W / 2 + 0.012), topY + 0.22, cabZ - 0.1);
    }
    for (let i = 0; i < 5; i++) B(group, W + 0.08, 0.035, 0.035, MAT.chrome, 0, 0.45 + i * 0.025, L / 2 + 0.11);
    SP(group, 0.09, MAT.gold, 0, topY + 0.08, L / 2 - 0.3);
  }
  if (police) {
    // dark door panels, light bar + POLICE lettering
    for (const sx of [-1, 1]) {
      B(group, 0.025, 0.44, 1.1, paint2, sx * (W / 2 + 0.013), 0.64, cabZ + 0.1);
      const txt = textTexture('POLICE', { bg: '#e8e6e0', fg: '#18243b', border: '#18243b', w: 512, h: 128, size: 84 });
      plane(group, txt, 1.0, 0.24, sx * (W / 2 + 0.03), 0.66, cabZ + 0.1, { ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
    B(group, 1.0, 0.08, 0.24, MAT.black, 0, roofY + 0.12, cabZ + 0.25);
    const l1 = B(group, 0.36, 0.13, 0.22, MAT.redLight, -0.26, roofY + 0.21, cabZ + 0.25);
    const l2 = B(group, 0.36, 0.13, 0.22, MAT.blueLight, 0.26, roofY + 0.21, cabZ + 0.25);
    group.userData.lights = [l1, l2];
    for (const sx of [-1, 1]) B(group, 0.06, 0.42, 0.08, MAT.darkSteel, sx * 0.4, 0.55, L / 2 + 0.2);
    B(group, W - 0.5, 0.06, 0.08, MAT.darkSteel, 0, 0.76, L / 2 + 0.2);
    B(group, W - 0.5, 0.06, 0.08, MAT.darkSteel, 0, 0.5, L / 2 + 0.2);
  }
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.userData.defId = type; group.userData.spins = spins; group.userData.steers = steers; group.userData.spec = sp;
  return { group, spins, steers };
}

export { ITEM_BUILDERS };

