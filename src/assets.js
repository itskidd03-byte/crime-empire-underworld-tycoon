import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Procedural textures + shared PBR materials. No external asset requests.
// ---------------------------------------------------------------------------

export const TEX = {};
export const MAT = {};
export const facadeCache = new Map();
export const textCache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function textureFrom(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

function noise(ctx, w, h, count, shades, alpha = 0.25, seed = 7) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = shades[Math.floor(r() * shades.length)];
    ctx.globalAlpha = alpha * (0.35 + r() * 0.65);
    const s = 1 + r() * 3;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

function makeConcreteTexture() {
  const c = canvas(512, 512), x = c.getContext('2d');
  x.fillStyle = '#565b62'; x.fillRect(0, 0, 512, 512);
  noise(x, 512, 512, 9000, ['#3f444a', '#6d737a', '#7c8288', '#474c52'], 0.24, 11);
  // large soft stains
  const r = rng(5);
  for (let i = 0; i < 9; i++) {
    const g = x.createRadialGradient(r() * 512, r() * 512, 8, r() * 512, r() * 512, 60 + r() * 70);
    g.addColorStop(0, 'rgba(20,22,25,0.18)'); g.addColorStop(1, 'rgba(20,22,25,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  }
  // expansion joints
  x.strokeStyle = 'rgba(18,20,22,0.75)'; x.lineWidth = 4;
  x.strokeRect(2, 2, 508, 508);
  x.beginPath(); x.moveTo(256, 0); x.lineTo(256, 512); x.moveTo(0, 256); x.lineTo(512, 256); x.stroke();
  x.strokeStyle = 'rgba(160,166,172,0.18)'; x.lineWidth = 1.5;
  x.strokeRect(7, 7, 498, 498); x.beginPath(); x.moveTo(256, 7); x.lineTo(256, 505); x.moveTo(7, 256); x.lineTo(505, 256); x.stroke();
  // hazard-free yellow floor guide lines at corners? keep subtle
  return textureFrom(c);
}

function makeBrickTexture() {
  const c = canvas(512, 512), x = c.getContext('2d');
  x.fillStyle = '#2b2320'; x.fillRect(0, 0, 512, 512);
  const bw = 128, bh = 64, r = rng(21);
  const cols = ['#7a4134', '#6a372d', '#864a3a', '#5d332b', '#754237', '#8a4d3d'];
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < 5; col++) {
      x.fillStyle = cols[Math.floor(r() * cols.length)];
      x.fillRect(col * bw + off + 3, row * bh + 3, bw - 6, bh - 6);
      x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(col * bw + off + 3, row * bh + 3, bw - 6, 4);
      x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(col * bw + off + 3, row * bh + bh - 9, bw - 6, 6);
    }
  }
  noise(x, 512, 512, 4000, ['#2a1a16', '#a16a56', '#1b1311'], 0.16, 31);
  return textureFrom(c, 1.4, 1.2);
}

function makeAsphaltTexture() {
  const c = canvas(512, 512), x = c.getContext('2d');
  x.fillStyle = '#1d2024'; x.fillRect(0, 0, 512, 512);
  noise(x, 512, 512, 10000, ['#111316', '#2b2f34', '#383d42', '#0c0d0f'], 0.35, 44);
  const r = rng(91);
  x.strokeStyle = 'rgba(10,10,12,0.5)'; x.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    x.beginPath(); let px = r() * 512, py = r() * 512; x.moveTo(px, py);
    for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 90; py += (r() - 0.5) * 90; x.lineTo(px, py); }
    x.stroke();
  }
  return textureFrom(c, 1, 1);
}

function makeSidewalkTexture() {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#8b8e90'; x.fillRect(0, 0, 256, 256);
  noise(x, 256, 256, 3000, ['#6f7275', '#a3a6a8', '#5f6265'], 0.25, 13);
  x.strokeStyle = 'rgba(45,47,50,0.7)'; x.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  return textureFrom(c, 1, 1);
}

function makeHazardTexture() {
  const c = canvas(256, 64), x = c.getContext('2d');
  x.fillStyle = '#e2b33b'; x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#161616';
  for (let i = -64; i < 300; i += 48) {
    x.beginPath(); x.moveTo(i, 64); x.lineTo(i + 24, 64); x.lineTo(i + 60, 0); x.lineTo(i + 36, 0); x.closePath(); x.fill();
  }
  return textureFrom(c, 1, 1);
}

function makeCorrugatedTexture() {
  const c = canvas(256, 256), x = c.getContext('2d');
  for (let i = 0; i < 256; i += 16) {
    const g = x.createLinearGradient(i, 0, i + 16, 0);
    g.addColorStop(0, '#3a4047'); g.addColorStop(0.45, '#69717a'); g.addColorStop(0.6, '#555d65'); g.addColorStop(1, '#2f343a');
    x.fillStyle = g; x.fillRect(i, 0, 16, 256);
  }
  noise(x, 256, 256, 1000, ['#22262b', '#7e868e'], 0.16, 55);
  return textureFrom(c, 1, 1);
}

function makeDrywallTexture() {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#343940'; x.fillRect(0, 0, 256, 256);
  noise(x, 256, 256, 2500, ['#252a30', '#454b53', '#4f565e'], 0.22, 71);
  x.strokeStyle = 'rgba(18,20,23,0.55)'; x.lineWidth = 2;
  x.strokeRect(0, 0, 256, 256); x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke();
  return textureFrom(c, 1.5, 1.5);
}

function makeGrassTexture() {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#2f4a30'; x.fillRect(0, 0, 256, 256);
  noise(x, 256, 256, 6000, ['#243b26', '#3d5e3c', '#4a6b45', '#1f3322'], 0.4, 97);
  return textureFrom(c, 1, 1);
}

function makeMarbleTexture() {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#d9d5ca'; x.fillRect(0, 0, 256, 256);
  const r = rng(33);
  for (let i = 0; i < 14; i++) {
    x.strokeStyle = `rgba(70,72,78,${0.08 + r() * 0.18})`; x.lineWidth = 1 + r() * 2;
    x.beginPath(); let px = r() * 256, py = 0; x.moveTo(px, py);
    for (let k = 0; k < 7; k++) { px += (r() - 0.5) * 60; py += 36; x.lineTo(px, py); }
    x.stroke();
  }
  return textureFrom(c, 1.5, 1.5);
}

export function initAssets(renderer) {
  const aniso = renderer.capabilities.getMaxAnisotropy ? Math.min(renderer.capabilities.getMaxAnisotropy(), 8) : 4;
  TEX.concrete = makeConcreteTexture();
  TEX.brick = makeBrickTexture();
  TEX.asphalt = makeAsphaltTexture();
  TEX.sidewalk = makeSidewalkTexture();
  TEX.hazard = makeHazardTexture();
  TEX.corrugated = makeCorrugatedTexture();
  TEX.drywall = makeDrywallTexture();
  TEX.grass = makeGrassTexture();
  TEX.marble = makeMarbleTexture();
  for (const t of Object.values(TEX)) { t.anisotropy = aniso; t.needsUpdate = true; }

  const std = (o) => new THREE.MeshStandardMaterial(o);

  Object.assign(MAT, {
    steel: std({ color: 0x59616b, metalness: 0.78, roughness: 0.38 }),
    darkSteel: std({ color: 0x1c2026, metalness: 0.72, roughness: 0.46 }),
    gunmetal: std({ color: 0x2e343d, metalness: 0.65, roughness: 0.5 }),
    brushed: std({ color: 0x9aa2ab, metalness: 0.88, roughness: 0.3 }),
    chrome: std({ color: 0xd6dde3, metalness: 0.95, roughness: 0.16 }),
    gold: std({ color: 0xd8a743, metalness: 0.9, roughness: 0.24 }),
    goldDark: std({ color: 0x8f6a28, metalness: 0.82, roughness: 0.35 }),
    crimson: std({ color: 0x9e1230, metalness: 0.42, roughness: 0.42 }),
    crimsonBright: std({ color: 0xd62442, metalness: 0.35, roughness: 0.4 }),
    crimsonGlow: std({ color: 0xff2a4b, emissive: 0xff1838, emissiveIntensity: 1.8, roughness: 0.35 }),
    goldGlow: std({ color: 0xffd27a, emissive: 0xffb43c, emissiveIntensity: 1.25, roughness: 0.35 }),
    cyanGlow: std({ color: 0x7fe8ff, emissive: 0x30c8e8, emissiveIntensity: 1.35, roughness: 0.3 }),
    greenGlow: std({ color: 0x7dffb0, emissive: 0x1fbf69, emissiveIntensity: 1.1, roughness: 0.35 }),
    warmGlow: std({ color: 0xffe3ad, emissive: 0xffc46a, emissiveIntensity: 1.15, roughness: 0.4 }),
    white: std({ color: 0xd9d6cf, metalness: 0.05, roughness: 0.75 }),
    paper: std({ color: 0xe8e2d2, roughness: 0.9 }),
    black: std({ color: 0x0e1013, metalness: 0.35, roughness: 0.62 }),
    rubber: std({ color: 0x0d0e10, metalness: 0.1, roughness: 0.9 }),
    concrete: std({ map: TEX.concrete, color: 0xbfc2c6, roughness: 0.93, metalness: 0.04 }),
    brick: std({ map: TEX.brick, roughness: 0.9, metalness: 0.02 }),
    gunmetalWall: std({ map: TEX.corrugated, color: 0x9ca4ac, metalness: 0.45, roughness: 0.68 }),
    drywall: std({ map: TEX.drywall, roughness: 0.88, metalness: 0.04 }),
    darkWall: std({ color: 0x171b21, roughness: 0.8, metalness: 0.12 }),
    crimsonWall: std({ color: 0x5c1020, roughness: 0.55, metalness: 0.2 }),
    mahogany: std({ color: 0x3b2118, roughness: 0.55, metalness: 0.08 }),
    wood: std({ color: 0x6c4528, roughness: 0.82 }),
    woodLight: std({ color: 0xa2784e, roughness: 0.8 }),
    marble: std({ map: TEX.marble, roughness: 0.32, metalness: 0.08 }),
    asphalt: std({ map: TEX.asphalt, color: 0xb8bcc2, roughness: 0.96 }),
    sidewalk: std({ map: TEX.sidewalk, roughness: 0.92 }),
    grass: std({ map: TEX.grass, roughness: 1 }),
    hazard: std({ map: TEX.hazard, roughness: 0.8 }),
    brickRed: std({ color: 0x7a4134, roughness: 0.92 }),
    brickDark: std({ color: 0x3f3a3a, roughness: 0.92 }),
    cream: std({ color: 0xcbbfa8, roughness: 0.88 }),
    terracotta: std({ color: 0xa85c3c, roughness: 0.86 }),
    greenLeaf: std({ color: 0x2e6b3c, roughness: 0.85 }),
    greenLeafLight: std({ color: 0x4e9b55, roughness: 0.85 }),
    greenLeafDark: std({ color: 0x214b2e, roughness: 0.85 }),
    soil: std({ color: 0x34251b, roughness: 0.95 }),
    redLight: std({ color: 0xff3b47, emissive: 0xff1f30, emissiveIntensity: 1.7, roughness: 0.35 }),
    blueLight: std({ color: 0x5ab1ff, emissive: 0x2585ff, emissiveIntensity: 1.7, roughness: 0.35 }),
    armorPlate: std({ color: 0x3f464d, metalness: 0.7, roughness: 0.55 }),
  });

  MAT.glass = new THREE.MeshPhysicalMaterial({
    color: 0x9ed7e8, metalness: 0.1, roughness: 0.06, transparent: true, opacity: 0.24,
    side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.2,
  });
  MAT.glassDark = new THREE.MeshPhysicalMaterial({
    color: 0x16232e, metalness: 0.6, roughness: 0.08, transparent: true, opacity: 0.62,
    side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4,
  });
  MAT.glassWarm = new THREE.MeshPhysicalMaterial({
    color: 0xffdca0, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.3,
    side: THREE.DoubleSide, depthWrite: false,
  });
  MAT.windowLit = std({ color: 0x2a2a2a, emissive: 0xffd27a, emissiveIntensity: 1.25, roughness: 0.4 });
  MAT.windowDark = std({ color: 0x18222d, metalness: 0.4, roughness: 0.15 });
}

// ---------------------------------------------------------------------------
// Dynamic textures
// ---------------------------------------------------------------------------

export function textTexture(text, opts = {}) {
  const { bg = '#111419', fg = '#f0c15a', border = '#d8a743', w = 512, h = 128, size = 68, font = '900', key = null, transparent = false, sub = '' } = opts;
  const ck = key || [text, bg, fg, border, w, h, size, transparent, sub].join('|');
  if (textCache.has(ck)) return textCache.get(ck);
  const c = canvas(w, h), x = c.getContext('2d');
  if (!transparent) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  if (border) {
    x.strokeStyle = border; x.lineWidth = Math.max(4, h * 0.045);
    x.strokeRect(6, 6, w - 12, h - 12);
  }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `${font} ${size}px Arial, Helvetica, sans-serif`;
  const yy = sub ? h * 0.42 : h * 0.52;
  x.fillText(text, w / 2, yy, w - 36);
  if (sub) {
    x.font = `700 ${Math.round(size * 0.32)}px Arial`;
    x.fillStyle = border || fg;
    x.fillText(sub, w / 2, h * 0.76, w - 40);
  }
  const t = textureFrom(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  textCache.set(ck, t);
  return t;
}

export function facadeTexture(seed = 1, base = '#3d444e', lit = '#ffd27a', cols = 6, rows = 10) {
  const ck = [seed, base, lit, cols, rows].join('|');
  if (facadeCache.has(ck)) return facadeCache.get(ck);
  const W = 256, H = 512;
  const c = canvas(W, H), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  noise(x, W, H, 1500, ['#000000', '#ffffff'], 0.08, seed);
  const r = rng(seed * 7919 + 13);
  const mx = W / cols, my = H / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const px = i * mx + mx * 0.18, py = j * my + my * 0.2, ww = mx * 0.64, hh = my * 0.58;
      const isLit = r() < 0.42;
      if (isLit) {
        const tones = ['#ffd27a', '#ffe7b5', '#f2b45b', '#9ad5ee', '#ffc76b'];
        x.fillStyle = tones[Math.floor(r() * tones.length)];
        x.globalAlpha = 0.65 + r() * 0.35;
      } else {
        x.fillStyle = r() < 0.5 ? '#111923' : '#1b2c3a';
        x.globalAlpha = 0.95;
      }
      x.fillRect(px, py, ww, hh);
      x.globalAlpha = 0.35; x.strokeStyle = '#080b0e'; x.lineWidth = 2;
      x.strokeRect(px, py, ww, hh);
      x.globalAlpha = 1;
      // mullion
      x.fillStyle = 'rgba(8,10,13,0.45)';
      x.fillRect(px + ww * 0.48, py, 1.5, hh);
    }
  }
  // floor bands
  x.fillStyle = 'rgba(0,0,0,0.22)';
  for (let j = 0; j <= rows; j++) x.fillRect(0, j * my - 2, W, 4);
  const t = textureFrom(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  facadeCache.set(ck, t);
  return t;
}

export function facadeMaterial(seed, base, lit, cols, rows, repeatX = 1, repeatY = 1, emissive = 0.55) {
  const src = facadeTexture(seed, base, lit, cols, rows);
  const map = src.clone(); map.needsUpdate = true; map.repeat.set(repeatX, repeatY);
  const m = new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: emissive,
    roughness: 0.55, metalness: 0.25, color: 0xffffff,
  });
  return m;
}

export function screenTexture(kind = 'data', seed = 1) {
  const ck = 'screen|' + kind + '|' + seed;
  if (textCache.has(ck)) return textCache.get(ck);
  const W = 512, H = 320;
  const c = canvas(W, H), x = c.getContext('2d');
  const r = rng(seed * 991 + 3);
  if (kind === 'citymap') {
    x.fillStyle = '#0b131c'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#1e3346'; x.lineWidth = 1;
    for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, H); x.stroke(); }
    for (let j = 0; j < 10; j++) { x.beginPath(); x.moveTo(0, j * 32); x.lineTo(W, j * 32); x.stroke(); }
    // city blocks
    for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) {
      if (r() < 0.18) continue;
      x.fillStyle = r() < 0.25 ? '#284f6e' : '#16293a';
      x.fillRect(22 + i * 53 + r() * 6, 20 + j * 48 + r() * 5, 34 + r() * 10, 28 + r() * 8);
    }
    // roads
    x.strokeStyle = '#55738f'; x.lineWidth = 7;
    x.beginPath(); x.moveTo(256, 0); x.lineTo(256, H); x.moveTo(0, 168); x.lineTo(W, 168); x.stroke();
    x.strokeStyle = '#c9a250'; x.setLineDash([8, 8]); x.lineWidth = 2;
    x.beginPath(); x.moveTo(256, 0); x.lineTo(256, H); x.moveTo(0, 168); x.lineTo(W, 168); x.stroke(); x.setLineDash([]);
    // targets
    const targets = [[160, 110], [354, 228], [118, 242], [402, 92]];
    targets.forEach(([tx, ty], i) => {
      x.fillStyle = i === 0 ? '#ff3149' : '#f0c15a';
      x.beginPath(); x.arc(tx, ty, 11, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.beginPath(); x.arc(tx, ty, 19, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(tx - 28, ty); x.lineTo(tx + 28, ty); x.moveTo(tx, ty - 28); x.lineTo(tx, ty + 28); x.stroke();
    });
    x.fillStyle = '#e8e4dc'; x.font = '700 18px Arial'; x.fillText('VESPER CITY // TARGET GRID', 16, 26);
  } else if (kind === 'photos') {
    x.fillStyle = '#1a1a1e'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#121419'; x.fillRect(0, 0, W, 44);
    x.fillStyle = '#f0c15a'; x.font = '900 26px Arial'; x.fillText('TARGETS // ACTIVE JOBS', 16, 31);
    const names = ['JEWELRY', 'BANK', 'MANSION', 'ARMORED', 'GALLERY', 'CASINO'];
    for (let i = 0; i < 6; i++) {
      const px = 16 + i * 82, py = 62 + (i % 2) * 20;
      x.fillStyle = '#d8d4c8'; x.fillRect(px, py, 70, 92);
      x.fillStyle = ['#354353', '#4b3340', '#3f4b3c', '#4f4433', '#333a52', '#492f3c'][i]; x.fillRect(px + 5, py + 5, 60, 58);
      // silhouette
      x.fillStyle = 'rgba(10,12,16,0.75)';
      x.beginPath(); x.arc(px + 35, py + 27, 12, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.ellipse(px + 35, py + 62, 22, 22, 0, Math.PI, 0); x.fill();
      x.fillStyle = '#17191d'; x.font = '700 11px Arial'; x.fillText(names[i], px + 6, py + 78);
      x.fillStyle = '#c93a4c'; x.fillRect(px + 5, py + 83, 40 + r() * 22, 4);
    }
    x.strokeStyle = '#c53446'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(52, 108); x.lineTo(370, 150); x.lineTo(218, 242); x.stroke();
  } else if (kind === 'radar') {
    x.fillStyle = '#040d10'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#1e6f74'; x.lineWidth = 1.5;
    for (let rr = 30; rr <= 150; rr += 30) { x.beginPath(); x.arc(256, 160, rr, 0, Math.PI * 2); x.stroke(); }
    x.beginPath(); x.moveTo(70, 160); x.lineTo(442, 160); x.moveTo(256, 10); x.lineTo(256, 310); x.stroke();
    const g = x.createConicGradient(0.5, 256, 160); g.addColorStop(0, 'rgba(80,240,200,0.5)'); g.addColorStop(0.2, 'rgba(80,240,200,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(256, 160); x.arc(256, 160, 148, 0.5, 1.8); x.closePath(); x.fill();
    x.fillStyle = '#ff4757'; [[318, 96], [170, 200], [340, 226]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 6, 0, Math.PI * 2); x.fill(); });
    x.fillStyle = '#7af0c8'; x.font = '700 16px monospace'; x.fillText('SCANNING // VESPER GRID', 16, 28);
  } else {
    x.fillStyle = '#071016'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#0e2a2b'; x.fillRect(0, 0, W, 40);
    x.fillStyle = '#6ceccf'; x.font = '700 20px monospace'; x.fillText('EMPIRE NET // LIVE', 16, 27);
    for (let i = 0; i < 11; i++) {
      x.fillStyle = ['#6ceccf', '#f0c15a', '#e05a6b', '#7f9bb5'][i % 4];
      x.globalAlpha = 0.55 + r() * 0.4;
      x.fillRect(18, 58 + i * 22, 80 + r() * 300, 8);
    }
    x.globalAlpha = 1;
    x.strokeStyle = '#6ceccf'; x.lineWidth = 2; x.beginPath();
    for (let i = 0; i <= 24; i++) { const xx = 300 + i * 8, yy = 250 + Math.sin(i * 0.7 + seed) * 26 + (r() - 0.5) * 14; i === 0 ? x.moveTo(xx, yy) : x.lineTo(xx, yy); }
    x.stroke();
  }
  const t = textureFrom(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  textCache.set(ck, t);
  return t;
}

export function noteTexture(seed = 1) {
  const ck = 'note|' + seed;
  if (textCache.has(ck)) return textCache.get(ck);
  const c = canvas(128, 160), x = c.getContext('2d'), r = rng(seed);
  x.fillStyle = '#e7e0cf'; x.fillRect(0, 0, 128, 160);
  x.fillStyle = '#c53446'; x.fillRect(0, 0, 128, 18);
  x.fillStyle = '#2a2c31';
  for (let i = 0; i < 8; i++) x.fillRect(12, 34 + i * 14, 40 + r() * 62, 4 + (i === 0 ? 4 : 0));
  const t = textureFrom(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  textCache.set(ck, t); return t;
}
