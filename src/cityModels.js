import * as THREE from 'three';
import { MAT, textTexture, facadeMaterial, screenTexture } from './assets.js';
import { B, CY, SP, ICO, CONE, TORUS, plate, plane } from './models.js';

// ---------------------------------------------------------------------------
// Vesper City building kit. Origin at ground centre; front faces +Z.
// ---------------------------------------------------------------------------

export function makeTower(o) {
  const { w = 12, d = 12, h = 32, seed = 1, base = '#3d444e', lit = '#ffd27a', cols = 6, rows = 10, label = 'VESPER', labelColor = '#f0c15a', accent = '#d8a743', style = 'glass' } = o;
  const g = new THREE.Group();
  const rx = Math.max(1, Math.round(w / 6)), ry = Math.max(1, Math.round(h / 7));
  const mat = facadeMaterial(seed, base, lit, cols, rows, rx, ry, 0.5);
  const mat2 = facadeMaterial(seed + 3, base, lit, cols, rows, Math.max(1, Math.round(w / 9)), Math.max(1, Math.round((h * 0.22) / 7)), 0.55);
  const topY = 3.2;
  // podium
  B(g, w + 1.3, topY, d + 1.3, MAT.gunmetal, 0, topY / 2, 0);
  B(g, w + 1.5, 0.28, d + 1.5, MAT.darkSteel, 0, topY + 0.06, 0);
  B(g, w * 0.62, 2.2, 0.12, MAT.glassDark, 0, 1.32, d / 2 + 0.7);
  const door = plane(g, textTexture(label, { bg: '#0f141a', fg: labelColor, border: accent, size: 76 }), Math.min(w * 0.56, 6.4), 0.95, 0, 3.58, d / 2 + 0.72);
  // awning
  B(g, w * 0.7, 0.12, 1.6, MAT.black, 0, 2.86, d / 2 + 1.25);
  B(g, w * 0.7, 0.06, 0.1, flat(accent), 0, 2.8, d / 2 + 2.03);
  for (const sx of [-1, 1]) {
    B(g, 0.22, 3.0, 0.22, MAT.darkSteel, sx * (w * 0.35), 1.5, d / 2 + 1.95);
    B(g, 0.62, 0.1, 0.62, flat(accent), sx * (w * 0.35), 3.06, d / 2 + 1.95);
  }
  // tower shaft
  const shaftH = h;
  B(g, w, shaftH, d, mat, 0, topY + shaftH / 2, 0);
  // corner ribs
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(g, 0.35, shaftH, 0.35, MAT.darkSteel, sx * (w / 2 - 0.02), topY + shaftH / 2, sz * (d / 2 - 0.02));
  }
  // crown setback
  const sh2 = h * 0.2;
  B(g, w * 0.72, sh2, d * 0.72, mat2, 0, topY + shaftH + sh2 / 2, 0);
  B(g, w * 0.78, 0.3, d * 0.78, MAT.darkSteel, 0, topY + shaftH + sh2 + 0.12, 0);
  B(g, w * 0.24, 1.7, d * 0.24, MAT.gunmetal, 0, topY + shaftH + sh2 + 1.0, 0);
  CY(g, 0.12, 0.18, h * 0.16, MAT.brushed, 0, topY + shaftH + sh2 + 1.8 + h * 0.08, 0, 6);
  SP(g, 0.26, MAT.redLight, 0, topY + shaftH + sh2 + 2.0 + h * 0.16, 0);
  // corner neon accent
  if (style === 'neon') {
    for (const sx of [-1, 1]) B(g, 0.12, shaftH * 0.86, 0.12, flat(labelColor), sx * (w / 2 + 0.12), topY + shaftH * 0.5, d / 2 + 0.06);
  }
  if (style === 'gold') {
    B(g, w + 0.25, 0.25, 0.25, flat(accent), 0, topY + shaftH - 0.3, d / 2 + 0.05);
    B(g, w * 0.74, 0.2, 0.2, flat(accent), 0, topY + shaftH + sh2, d * 0.36 + 0.06);
  }
  g.userData.isCityBuilding = true;
  return g;
}

export function makeHouse(o) {
  const { w = 7, d = 7, h = 3.8, wall = '#8a7f70', roof = '#5a3329', seed = 1 } = o;
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roof, roughness: 0.8 });
  B(g, w, h, d, wallMat, 0, h / 2, 0);
  B(g, w + 0.2, 0.5, d + 0.2, MAT.gunmetal, 0, 0.26, 0);
  // gable roof (prism-ish using two tilted slabs)
  const rh = 1.9, slope = Math.atan2(rh, w / 2), slabLen = Math.hypot(w / 2 + 0.4, rh + 0.2);
  for (const s of [-1, 1]) {
    const slab = B(g, slabLen, 0.2, d + 0.7, roofMat, s * (w / 4 + 0.05), h + rh / 2, 0);
    slab.rotation.z = -s * slope;
  }
  const gableGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.01);
  for (const sz of [-1, 1]) {
    const tri = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w * 0.5, 0.2, 3, 1, false), wallMat);
    tri.rotation.x = Math.PI / 2; tri.rotation.z = Math.PI / 6; tri.scale.set(0.58, 1, 1);
    tri.position.set(0, h + rh * 0.35, sz * (d / 2 - 0.08)); g.add(tri);
  }
  // chimney
  B(g, 0.7, 1.8, 0.7, MAT.brick, w * 0.24, h + rh - 0.2, -d * 0.18);
  B(g, 0.84, 0.16, 0.84, MAT.darkSteel, w * 0.24, h + rh + 0.75, -d * 0.18);
  // door + porch
  B(g, 1.0, 2.0, 0.12, MAT.mahogany, 0, 1.25, d / 2 + 0.03);
  SP(g, 0.055, MAT.gold, 0.32, 1.25, d / 2 + 0.12);
  B(g, 1.7, 0.16, 0.9, MAT.gunmetal, 0, 0.42, d / 2 + 0.45);
  B(g, 0.14, 2.2, 0.14, MAT.wood, -0.8, 1.3, d / 2 + 0.78);
  B(g, 0.14, 2.2, 0.14, MAT.wood, 0.8, 1.3, d / 2 + 0.78);
  B(g, 2.0, 0.14, 1.2, roofMat, 0, 2.46, d / 2 + 0.48);
  // windows
  for (const sx of [-1, 1]) {
    for (const yy of [1.6, h - 0.7]) {
      B(g, 1.15, 1.05, 0.12, MAT.darkSteel, sx * w * 0.3, yy, d / 2 + 0.04);
      B(g, 0.95, 0.85, 0.07, (seed + Math.round(sx + yy)) % 2 ? MAT.windowLit : MAT.windowDark, sx * w * 0.3, yy, d / 2 + 0.09);
      B(g, 0.06, 0.85, 0.13, MAT.darkSteel, sx * w * 0.3, yy, d / 2 + 0.1);
    }
  }
  for (const sx of [-1, 1]) {
    B(g, 0.1, 1.0, 1.1, MAT.darkSteel, sx * (w / 2 + 0.02), 1.65, 0.2);
    B(g, 0.06, 0.82, 0.94, MAT.windowDark, sx * (w / 2 + 0.07), 1.65, 0.2);
  }
  // front yard, fence
  B(g, w + 2.6, 0.16, 2.6, MAT.grass, 0, 0.08, d / 2 + 1.7);
  B(g, 1.2, 0.1, 2.2, MAT.sidewalk, 0, 0.2, d / 2 + 1.6);
  for (let i = 0; i < 5; i++) {
    B(g, 0.14, 0.8, 0.14, MAT.paper, -w / 2 - 0.9 + i * 1.3, 0.55, d / 2 + 2.85);
  }
  B(g, w + 2.5, 0.1, 0.1, MAT.paper, 0, 0.82, d / 2 + 2.85);
  return g;
}

export function makeMansion(o) {
  const { w = 14, d = 11, h = 6.4, seed = 1 } = o;
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: '#d4c7ad', roughness: 0.82 });
  const roof = new THREE.MeshStandardMaterial({ color: '#4a2b25', roughness: 0.76 });
  const trim = MAT.cream;
  B(g, w, h, d, wall, 0, h / 2, 0);
  B(g, w + 0.6, 0.9, d + 0.6, MAT.gunmetal, 0, 0.45, 0);
  // roof
  for (const s of [-1, 1]) {
    const slab = B(g, w * 0.62, 0.24, d + 0.9, roof, s * w * 0.23, h + 1.0, 0);
    slab.rotation.z = -s * 0.5;
  }
  B(g, w * 0.2, 2.0, d * 0.7, wall, 0, h + 1.25, 0);
  for (const s of [-1, 1]) {
    const slab = B(g, w * 0.16, 0.22, d * 0.42, roof, s * w * 0.09, h + 2.3, 0);
    slab.rotation.z = -s * 0.35;
  }
  // wings
  for (const sx of [-1, 1]) {
    B(g, w * 0.34, h * 0.74, d * 0.74, wall, sx * (w * 0.63), h * 0.37, -d * 0.08);
    B(g, w * 0.38, 0.2, d * 0.8, roof, sx * (w * 0.63), h * 0.74 + 0.08, -d * 0.08);
    B(g, 2.4, 2.0, 0.12, MAT.glassDark, sx * (w * 0.63), 2.15, d * 0.3);
    B(g, 2.6, 0.14, 0.2, MAT.gold, sx * (w * 0.63), 3.2, d * 0.33);
  }
  // classical porch with columns
  B(g, w * 0.5, 0.5, 2.4, trim, 0, 0.75, d / 2 + 1.0);
  for (let i = 0; i < 4; i++) {
    const cx = -w * 0.19 + i * (w * 0.38 / 3);
    CY(g, 0.32, 0.38, h * 0.72, trim, cx, h * 0.36 + 0.9, d / 2 + 1.8, 12);
    B(g, 0.86, 0.22, 0.86, MAT.marble, cx, 1.05, d / 2 + 1.8);
    B(g, 0.84, 0.2, 0.84, MAT.marble, cx, h * 0.72 + 0.85, d / 2 + 1.8);
  }
  B(g, w * 0.54, 0.36, 2.3, trim, 0, h * 0.72 + 1.15, d / 2 + 0.9);
  // pediment triangle (scaled 3-sided cylinder)
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.29, w * 0.29, 0.3, 3, 1), trim);
  ped.rotation.x = Math.PI / 2; ped.rotation.z = Math.PI / 6; ped.scale.set(0.62, 1, 1); ped.position.set(0, h * 0.72 + 1.8, d / 2 + 1.9); g.add(ped);
  // grand door
  B(g, 2.0, 3.1, 0.15, MAT.mahogany, 0, 2.25, d / 2 + 0.02);
  B(g, 0.08, 3.1, 0.2, MAT.gold, 0, 2.25, d / 2 + 0.08);
  for (const sx of [-1, 1]) {
    SP(g, 0.09, MAT.gold, sx * 0.3, 2.2, d / 2 + 0.14);
    B(g, 0.15, 3.4, 0.3, trim, sx * 1.15, 2.25, d / 2 + 0.1);
  }
  // tall windows with gold frames
  for (const sx of [-1, 1]) for (const z of [-2.2, 0.6, 2.2]) {
    if (z === 0.6 && Math.abs(sx) < 1) continue;
    B(g, 1.3, 2.7, 0.1, MAT.darkSteel, sx * w * 0.3, 2.9, d / 2 + 0.06);
    B(g, 1.1, 2.5, 0.07, (seed + z > 0) ? MAT.windowLit : MAT.glassDark, sx * w * 0.3, 2.9, d / 2 + 0.11);
    B(g, 0.07, 2.5, 0.14, MAT.gold, sx * w * 0.3, 2.9, d / 2 + 0.1);
    B(g, 1.3, 0.08, 0.14, MAT.gold, sx * w * 0.3, 4.25, d / 2 + 0.1);
  }
  // driveway + pool + hedges
  B(g, w + 5, 0.18, 4.5, MAT.sidewalk, 0, 0.09, d / 2 + 4.2);
  B(g, 4.0, 0.08, 5.5, MAT.asphalt, -w * 0.15, 0.2, d / 2 + 5.2);
  B(g, 4.8, 0.22, 3.2, MAT.sidewalk, w * 0.7, 0.11, d / 2 + 4.2);
  B(g, 4.1, 0.08, 2.5, flat('#2fa7c9'), w * 0.7, 0.25, d / 2 + 4.2);
  B(g, 4.5, 0.03, 2.9, MAT.glass, w * 0.7, 0.3, d / 2 + 4.2);
  for (let i = 0; i < 5; i++) {
    const hedge = ICO(g, 0.7, MAT.greenLeafDark, -w / 2 - 2 + i * 2.1, 0.7, d / 2 + 2.3, 0, 1.2, 0.9, 0.7);
  }
  g.userData.isCityBuilding = true;
  return g;
}

function flat(color) { return new THREE.MeshBasicMaterial({ color, toneMapped: false }); }

export function makeIndustrial(o) {
  const { w = 16, d = 13, h = 7, label = 'VESPER FREIGHT', accent = '#c9a250', seed = 1 } = o;
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: null, color: '#6c747b', metalness: 0.35, roughness: 0.72 });
  B(g, w, h, d, mat, 0, h / 2, 0);
  B(g, w + 0.2, 0.6, d + 0.2, MAT.gunmetal, 0, 0.32, 0);
  // gable roof + ribs
  for (const s of [-1, 1]) {
    const slab = B(g, w * 0.62, 0.22, d + 0.8, MAT.gunmetalWall, s * w * 0.24, h + 0.85, 0);
    slab.rotation.z = -s * 0.35;
  }
  for (let i = 0; i < 7; i++) B(g, 0.18, h, 0.25, MAT.darkSteel, -w / 2 + 0.4 + i * ((w - 0.8) / 6), h / 2, -d / 2 + 0.05);
  // loading doors
  for (const sx of [-1, 1]) {
    B(g, w * 0.24, h * 0.62, 0.2, MAT.gunmetal, sx * w * 0.27, h * 0.34, d / 2 + 0.06);
    for (let i = 0; i < 6; i++) B(g, w * 0.23, 0.14, 0.24, i % 2 ? MAT.gunmetalWall : MAT.gunmetal, sx * w * 0.27, 0.55 + i * (h * 0.62 / 6.2), d / 2 + 0.08);
    B(g, w * 0.25, 0.12, 0.24, MAT.hazard, sx * w * 0.27, h * 0.65, d / 2 + 0.09);
    B(g, w * 0.3, 0.3, 1.6, MAT.sidewalk, sx * w * 0.27, 0.3, d / 2 + 0.85);
  }
  // office windows + sign
  B(g, w * 0.2, 1.4, 0.1, MAT.black, 0, h * 0.68, d / 2 + 0.06);
  for (let i = 0; i < 3; i++) B(g, w * 0.055, 1.05, 0.07, MAT.windowLit, -(w * 0.065) + i * (w * 0.065), h * 0.68, d / 2 + 0.11);
  plate(g, label, 0, h * 0.86, d / 2 + 0.14, Math.min(w * 0.46, 8), 0.82, { bg: '#14181d', fg: accent, border: accent, size: 60 });
  // stacks and tanks
  CY(g, 0.55, 0.75, 7, MAT.gunmetal, w * 0.35, h + 2.0, -d * 0.25, 12);
  TORUS(g, 0.58, 0.08, MAT.hazard, w * 0.35, h + 4.2, -d * 0.25);
  for (let i = 0; i < 2; i++) {
    CY(g, 1.1, 1.1, 2.8, MAT.steel, -w * 0.3 + i * 2.6, 1.6, -d * 0.34, 14);
    CY(g, 1.15, 1.15, 0.2, MAT.brushed, -w * 0.3 + i * 2.6, 3.1, -d * 0.34, 14);
  }
  g.userData.isCityBuilding = true;
  return g;
}
export function makeShop(o) {
  const { w = 10, d = 9, h = 5.2, label = 'PAWN & LOAN', color = '#5a3329', awning = '#b52236', accent = '#f0c15a', seed = 1, billboard = true } = o;
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  B(g, w, h, d, wall, 0, h / 2, 0);
  B(g, w + 0.4, 0.5, d + 0.4, MAT.gunmetal, 0, 0.25, 0);
  B(g, w + 0.3, 0.25, d + 0.3, MAT.darkSteel, 0, h + 0.1, 0);
  // parapet sign
  B(g, w * 0.82, 1.15, 0.3, MAT.black, 0, h + 0.78, d / 2 - 0.25);
  plate(g, label, 0, h + 0.78, d / 2 - 0.08, w * 0.78, 0.92, { bg: '#0f1318', fg: accent, border: accent, size: 58 });
  // shopfront glass + door
  B(g, w * 0.8, 2.6, 0.12, MAT.darkSteel, 0, 1.85, d / 2 + 0.03);
  B(g, w * 0.36, 2.25, 0.1, MAT.windowLit, -w * 0.19, 1.85, d / 2 + 0.08);
  B(g, w * 0.3, 2.25, 0.1, MAT.glassDark, w * 0.2, 1.85, d / 2 + 0.08);
  B(g, w * 0.35, 0.08, 0.16, MAT.darkSteel, -w * 0.19, 2.25, d / 2 + 0.1);
  for (let i = 0; i < 4; i++) B(g, 0.08, 2.3, 0.16, MAT.darkSteel, -w * 0.36 + i * (w * 0.36 / 3), 1.85, d / 2 + 0.1);
  B(g, 0.08, 2.3, 0.14, MAT.gold, w * 0.34 - 0.05, 1.85, d / 2 + 0.16);
  // striped awning
  for (let i = 0; i < 8; i++) {
    const m = i % 2 ? flat('#e8e2d2') : flat(awning);
    const a = B(g, w * 0.85 / 8, 0.1, 2.0, m, -w * 0.425 + (i + 0.5) * (w * 0.85 / 8), 3.55, d / 2 + 0.95);
    a.rotation.x = 0.24;
  }
  B(g, w * 0.86, 0.16, 0.14, MAT.darkSteel, 0, 3.32, d / 2 + 1.88);
  // upper windows
  for (let i = 0; i < 3; i++) {
    const lit = (seed + i) % 2 === 0;
    B(g, 1.1, 1.15, 0.1, MAT.darkSteel, -w * 0.28 + i * (w * 0.28), h - 0.85, d / 2 + 0.05);
    B(g, 0.9, 0.95, 0.07, lit ? MAT.windowLit : MAT.windowDark, -w * 0.28 + i * (w * 0.28), h - 0.85, d / 2 + 0.1);
  }
  if (billboard) {
    for (const sx of [-1, 1]) B(g, 0.16, 2.4, 0.16, MAT.darkSteel, sx * 2.2, h + 1.9, -1.2);
    B(g, 5.6, 2.1, 0.18, MAT.black, 0, h + 2.9, -1.2);
    plate(g, label, 0, h + 2.9, -1.1, 5.35, 1.84, { bg: '#131017', fg: accent, border: accent, size: 58 });
    B(g, 5.7, 0.12, 0.26, flat(accent), 0, h + 3.98, -1.2);
  }
  g.userData.isCityBuilding = true;
  return g;
}

export function makeClub(o) {
  const { w = 13, d = 11, h = 8.5, label = 'NEON PALACE', color = '#1a1524', neon = '#ff3fa8', neon2 = '#36d6ee', seed = 1 } = o;
  const g = new THREE.Group();
  B(g, w, h, d, flat(color), 0, h / 2, 0);
  B(g, w + 0.4, 0.6, d + 0.4, MAT.gunmetal, 0, 0.3, 0);
  // neon outlines
  for (const sx of [-1, 1]) {
    B(g, 0.18, h * 0.84, 0.18, flat(neon), sx * (w / 2 - 0.25), h * 0.52, d / 2 + 0.06);
    B(g, 0.18, h * 0.84, 0.18, flat(neon2), sx * (w / 2 - 0.25), h * 0.52, -d / 2 - 0.06);
    B(g, w * 0.2, 0.15, 0.18, flat(neon), sx * (w * 0.38), h - 0.2, d / 2 + 0.06);
  }
  B(g, w * 0.92, 0.2, 0.2, flat(neon), 0, h - 0.1, d / 2 + 0.06);
  B(g, w * 0.7, 0.14, 0.16, flat(neon2), 0, h * 0.44, d / 2 + 0.1);
  // marquee sign
  B(g, w * 0.74, 2.3, 0.45, MAT.black, 0, h * 0.74, d / 2 + 0.2);
  plane(g, textTexture(label, { bg: '#0d0815', fg: neon, border: neon2, w: 768, h: 190, size: 82 }), w * 0.66, 1.9, 0, h * 0.74, d / 2 + 0.44);
  for (let i = 0; i < 7; i++) SP(g, 0.075, i % 2 ? MAT.goldGlow : flat(neon2), -w * 0.32 + i * (w * 0.64 / 6), h * 0.74 + 1.22, d / 2 + 0.46);
  // entrance canopy + queue barrier
  B(g, w * 0.5, 0.22, 2.4, flat('#242035'), 0, 3.2, d / 2 + 0.8);
  for (const sx of [-1, 1]) {
    CY(g, 0.04, 0.04, 3.2, MAT.gold, sx * w * 0.22, 1.6, d / 2 + 1.9, 8);
    SP(g, 0.1, MAT.crimsonGlow, sx * w * 0.22, 3.24, d / 2 + 1.9);
    B(g, w * 0.17, 2.7, 0.12, MAT.glassDark, sx * w * 0.27, 1.7, d / 2 + 0.06);
  }
  B(g, w * 0.16, 2.9, 0.14, MAT.black, 0, 1.6, d / 2 + 0.08);
  B(g, w * 0.1, 2.5, 0.06, MAT.glassDark, 0, 1.55, d / 2 + 0.16);
  // side posters
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      B(g, 0.1, 2.2, 1.8, MAT.black, sx * (w / 2 + 0.03), 3.9, -2.8 + i * 4.2);
      plane(g, screenTexture(i ? 'data' : 'radar', 90 + seed + i), 1.6, 2.0, sx * (w / 2 + 0.1), 3.9, -2.8 + i * 4.2, { ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }
  // roof edge
  B(g, w * 0.55, 1.6, d * 0.55, flat('#221b32'), 0, h + 0.8, -1.2);
  B(g, w * 0.56, 0.16, d * 0.56, flat(neon2), 0, h + 1.66, -1.2);
  g.userData.isCityBuilding = true; g.userData.isClub = true;
  return g;
}

export function makePoliceStation() {
  const g = new THREE.Group();
  const w = 15, d = 13, h = 8.2;
  B(g, w, h, d, MAT.concrete, 0, h / 2, 0);
  B(g, w + 0.6, 0.9, d + 0.6, MAT.gunmetal, 0, 0.45, 0);
  B(g, w + 0.3, 0.3, d + 0.3, MAT.darkSteel, 0, h + 0.1, 0);
  // blue stripe + big sign
  B(g, w + 0.05, 0.5, 0.08, flat('#2f6fb5'), 0, 5.2, d / 2 + 0.06);
  plate(g, 'VESPER CITY POLICE', 0, 6.55, d / 2 + 0.2, 8.6, 1.25, { sub: 'PRECINCT 9 // PROTECT & SERVE', size: 58, bg: '#0d1724', fg: '#d9e8ff', border: '#3f8fdc' });
  // entrance columns + glass doors
  for (let i = 0; i < 4; i++) CY(g, 0.3, 0.34, 4.0, MAT.cream, -3 + i * 2, 2.9, d / 2 + 1.6, 12);
  B(g, 7.4, 0.45, 2.4, MAT.cream, 0, 5.15, d / 2 + 1.1);
  B(g, 4.8, 2.9, 0.14, MAT.glassDark, 0, 2.0, d / 2 + 0.08);
  B(g, 0.14, 2.9, 0.16, MAT.darkSteel, 0, 2.0, d / 2 + 0.14);
  B(g, 4.6, 0.12, 0.2, MAT.brushed, 0, 3.0, d / 2 + 0.14);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      B(g, 1.6, 1.45, 0.1, MAT.darkSteel, sx * 4.9, 4.0 + 0, d / 2 + 0.05 - 0.02 + 0) && null;
    }
  }
  // windows row
  for (let i = 0; i < 5; i++) {
    B(g, 1.7, 1.5, 0.1, MAT.darkSteel, -5.2 + i * 2.6, 3.7, d / 2 + 0.06);
    B(g, 1.45, 1.25, 0.07, i % 2 ? MAT.windowLit : MAT.windowDark, -5.2 + i * 2.6, 3.7, d / 2 + 0.12);
    B(g, 1.7, 1.1, 0.1, MAT.darkSteel, -5.2 + i * 2.6, 6.6 + 0.2, d / 2 + 0.06);
    B(g, 1.45, 0.88, 0.07, MAT.windowDark, -5.2 + i * 2.6, 6.8, d / 2 + 0.12);
  }
  // rooftop antenna + beacons
  CY(g, 0.1, 0.16, 5.0, MAT.brushed, w * 0.28, h + 2.8, -d * 0.18, 8);
  SP(g, 0.22, MAT.redLight, w * 0.28, h + 5.4, -d * 0.18);
  B(g, 1.4, 0.5, 0.5, MAT.darkSteel, -w * 0.24, h + 0.45, -d * 0.1);
  SP(g, 0.22, MAT.blueLight, -w * 0.3, h + 0.82, -d * 0.1); SP(g, 0.22, MAT.redLight, -w * 0.18, h + 0.82, -d * 0.1);
  // steps
  for (let i = 0; i < 3; i++) B(g, 6.8 - i * 0.5, 0.22, 2.6 - i * 0.55, MAT.sidewalk, 0, 0.11 + i * 0.2, d / 2 + 1.8 - i * 0.2);
  // flag pole
  CY(g, 0.055, 0.07, 6.5, MAT.brushed, -7.5, 3.7, d / 2 + 2.4, 8);
  plane(g, null, 2.2, 1.3, -6.45, 6.2, d / 2 + 2.4, { color: 0x274f9e, ry: Math.PI / 2 });
  g.userData.isCityBuilding = true; g.userData.isPolice = true;
  return g;
}

export function makeCourthouse() {
  const g = new THREE.Group();
  const w = 20, d = 15, h = 9.5;
  B(g, w, h, d, MAT.cream, 0, h / 2, 0);
  for (let i = 1; i < 4; i++) B(g, w + 0.12 * i, 0.18, d + 0.12 * i, MAT.marble, 0, i * 2.3, 0);
  B(g, w + 1.6, 1.1, d + 1.6, MAT.sidewalk, 0, 0.55, 0);
  for (let i = 0; i < 5; i++) B(g, 9 - i * 0.7, 0.2, 3.5 - i * 0.4, MAT.marble, 0, 1.2 + i * 0.18, d / 2 + 2.6 - i * 0.2);
  // portico columns
  for (let i = 0; i < 6; i++) {
    const cx = -5.25 + i * 2.1;
    CY(g, 0.42, 0.5, 7.2, MAT.cream, cx, 4.9, d / 2 + 2.0, 14);
    B(g, 1.2, 0.28, 1.2, MAT.marble, cx, 1.45, d / 2 + 2.0);
    B(g, 1.1, 0.26, 1.1, MAT.marble, cx, 8.5, d / 2 + 2.0);
  }
  B(g, 13.4, 0.6, 3.2, MAT.cream, 0, 8.9, d / 2 + 1.3);
  // pediment
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 0.5, 3, 1), MAT.cream);
  ped.rotation.x = Math.PI / 2; ped.rotation.z = Math.PI / 6; ped.scale.set(0.5, 1, 1); ped.position.set(0, 10.0, d / 2 + 1.8); g.add(ped);
  plate(g, 'VESPER CITY COURTHOUSE', 0, 9.0, d / 2 + 3.01, 10.5, 0.62, { bg: '#ddd5c4', fg: '#3a2c1d', border: '#3a2c1d', size: 58, frame: false });
  plate(g, 'JUSTICE', 0, 10.28, d / 2 + 3.1, 3.0, 0.56, { bg: '#d4cbb8', fg: '#3a2c1d', border: '#3a2c1d', size: 64, frame: false });
  // doors
  B(g, 4.2, 4.6, 0.16, MAT.mahogany, 0, 3.65, d / 2 + 0.04);
  for (let i = 0; i < 3; i++) B(g, 0.12, 4.6, 0.22, MAT.gold, -1.1 + i * 1.1, 3.65, d / 2 + 0.1);
  B(g, 4.5, 0.3, 0.26, MAT.gold, 0, 6.05, d / 2 + 0.08);
  // side windows + dome
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
    B(g, 1.5, 3.0, 0.12, MAT.darkSteel, sx * 6.9, 4.9, -3.5 + i * 3.5);
    B(g, 1.25, 2.75, 0.07, MAT.glassDark, sx * 6.98, 4.9, -3.5 + i * 3.5);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), MAT.brushed);
  dome.position.set(0, h - 0.2, -1.2); g.add(dome);
  CY(g, 1.5, 1.8, 2.0, MAT.cream, 0, h + 1.7, -1.2, 14);
  SP(g, 0.35, MAT.gold, 0, h + 2.9, -1.2);
  // lamp posts out front
  for (const sx of [-1, 1]) {
    CY(g, 0.08, 0.1, 4.2, MAT.darkSteel, sx * 8.5, 3.2, d / 2 + 4.0, 8);
    SP(g, 0.28, MAT.warmGlow, sx * 8.5, 5.35, d / 2 + 4.0);
  }
  g.userData.isCityBuilding = true; g.userData.isCourthouse = true;
  return g;
}

export function makeGasStation() {
  const g = new THREE.Group();
  B(g, 9, 0.4, 6, MAT.darkSteel, 0, 5.4, 0);
  B(g, 9.3, 0.25, 6.3, flat('#d9a53a'), 0, 5.15, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) CY(g, 0.18, 0.22, 5.0, MAT.steel, sx * 3.9, 2.5, sz * 2.4, 10);
  plate(g, 'FUEL 24H', 0, 6.3, 0.4, 4.6, 0.85, { sub: 'VESPER PETROL', bg: '#1a1712', fg: '#ffd36a', border: '#d9a53a', size: 62 });
  for (const x of [-2.1, 0, 2.1]) {
    B(g, 0.8, 1.8, 0.6, MAT.darkSteel, x, 0.9, 0.2);
    B(g, 0.65, 0.55, 0.05, flat('#cde3ea'), x, 1.35, 0.52);
    B(g, 0.65, 0.22, 0.05, flat('#d9a53a'), x, 0.82, 0.52);
    CY(g, 0.045, 0.045, 1.1, MAT.black, x + 0.48, 1.0, 0.1, 6);
  }
  B(g, 5.5, 3.6, 4.2, MAT.concrete, 7.5, 1.8, -2);
  B(g, 4.6, 2.0, 0.1, MAT.windowLit, 7.5, 1.9, 0.12);
  B(g, 4.9, 0.2, 0.2, flat('#d9a53a'), 7.5, 3.1, 0.12);
  B(g, 1.2, 2.2, 0.12, MAT.darkSteel, 9.6, 1.2, 0.14);
  g.userData.isCityBuilding = true;
  return g;
}

// ---------------------------------------------------------------------------
// Street props
// ---------------------------------------------------------------------------

export function makeTree(kind = 'round') {
  const g = new THREE.Group();
  if (kind === 'palm') {
    for (let i = 0; i < 4; i++) CY(g, 0.16 - i * 0.02, 0.2 - i * 0.02, 1.3, MAT.wood, i * 0.1, 0.65 + i * 1.25, 0, 7, 0, 0.08 + i * 0.02);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.897, leaf = ICO(g, 0.4, i % 2 ? MAT.greenLeaf : MAT.greenLeafLight, Math.cos(a) * 0.95 + 0.3, 5.4 - (i % 2) * 0.15, Math.sin(a) * 0.95, 0, 1.9, 0.16, 0.42);
      leaf.rotation.z = 0.35; leaf.rotation.y = -a;
    }
    return g;
  }
  const h = kind === 'pine' ? 4.6 : 3.2;
  CY(g, 0.2, 0.3, h * 0.62, MAT.wood, 0, h * 0.31, 0, 8);
  if (kind === 'pine') {
    for (let i = 0; i < 3; i++) CONE(g, 1.7 - i * 0.35, 2.2, MAT.greenLeafDark, 0, 2.3 + i * 1.25, 0, 8);
  } else {
    ICO(g, 1.5, MAT.greenLeafDark, 0, h, 0, 0, 1.05, 0.92, 1.05);
    ICO(g, 1.05, MAT.greenLeaf, 0.65, h - 0.15, 0.3, 0, 1, 0.9, 1);
    ICO(g, 0.95, MAT.greenLeafLight, -0.55, h + 0.3, -0.25, 0, 1, 0.9, 1);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export function makeStreetLight(color = '#ffd27a') {
  const g = new THREE.Group();
  CY(g, 0.16, 0.22, 0.45, MAT.darkSteel, 0, 0.22, 0, 8);
  CY(g, 0.075, 0.11, 6.2, MAT.gunmetal, 0, 3.2, 0, 8);
  B(g, 0.08, 0.08, 1.9, MAT.gunmetal, 0, 6.25, 0.85);
  B(g, 0.42, 0.16, 0.9, MAT.darkSteel, 0, 6.18, 1.55);
  const lampMat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.72), lampMat); lamp.position.set(0, 6.08, 1.55); g.add(lamp);
  g.userData.lampMat = lampMat;
  return g;
}

export function makeTrafficLight() {
  const g = new THREE.Group();
  CY(g, 0.11, 0.15, 5.4, MAT.darkSteel, 0, 2.7, 0, 8);
  B(g, 0.1, 0.1, 3.0, MAT.darkSteel, 0, 5.1, 1.3);
  B(g, 0.42, 1.15, 0.36, MAT.black, 0, 4.6, 2.6);
  SP(g, 0.12, MAT.redLight, 0, 4.92, 2.8); SP(g, 0.12, flat('#3a3218'), 0, 4.6, 2.8); SP(g, 0.12, flat('#153522'), 0, 4.28, 2.8);
  for (const s of [-1, 1]) SP(g, 0.08, flat('#1f5b35'), s * 0.45, 5.08, 2.55);
  return g;
}

export function makeBench() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) B(g, 1.8, 0.07, 0.14, MAT.wood, 0, 0.5, -0.12 + i * 0.16);
  for (let i = 0; i < 2; i++) B(g, 1.8, 0.16, 0.07, MAT.wood, 0, 0.78 + i * 0.18, -0.3);
  for (const sx of [-1, 1]) { B(g, 0.08, 0.5, 0.55, MAT.darkSteel, sx * 0.75, 0.25, 0); B(g, 0.08, 0.5, 0.08, MAT.darkSteel, sx * 0.75, 0.65, -0.3); }
  return g;
}

export function makeDumpster() {
  const g = new THREE.Group();
  B(g, 2.1, 1.1, 1.2, flat('#274b3f'), 0, 0.62, 0);
  const lid = B(g, 2.2, 0.12, 1.3, flat('#1b332b'), 0, 1.22, -0.1); lid.rotation.x = -0.22;
  for (const sx of [-1, 1]) CY(g, 0.14, 0.14, 0.12, MAT.rubber, sx * 0.8, 0.15, 0.35, 10, 0, Math.PI / 2);
  return g;
}

