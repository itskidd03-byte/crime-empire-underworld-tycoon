import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAT, TEX, textTexture, screenTexture } from './assets.js';
import { B, CY, CONE, SP, plate, flatMat } from './models.js';
import { clamp, lerp } from './data.js';

export const WEATHER_INFO = {
  clear: { label: 'Clear', sun: 1.0, hemi: 1.0, fogNear: 60, fogFar: 285 },
  overcast: { label: 'Overcast', sun: 0.58, hemi: 0.86, fogNear: 55, fogFar: 240 },
  rain: { label: 'Rain', sun: 0.34, hemi: 0.72, fogNear: 42, fogFar: 195 },
  storm: { label: 'Storm', sun: 0.22, hemi: 0.62, fogNear: 36, fogFar: 165 },
  fog: { label: 'Fog', sun: 0.36, hemi: 0.85, fogNear: 20, fogFar: 125 },
};

function clonedTex(base, rx, ry) {
  const m = base.clone();
  m.needsUpdate = true; m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.set(rx, ry);
  return m;
}

function buildAtmosphere(scene, renderer, quality) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;
  scene.background = new THREE.Color(0x1c2432);
  scene.fog = new THREE.Fog(0x1c2432, 60, 280);
  const hemi = new THREE.HemisphereLight(0x9bb4d8, 0x2a2320, 0.8);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.2);
  sun.position.set(36, 58, 30);
  sun.target.position.set(0, 0, 0);
  scene.add(sun); scene.add(sun.target);
  if (quality.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 180;
    sun.shadow.camera.left = -46; sun.shadow.camera.right = 46;
    sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  }
  const fill = new THREE.DirectionalLight(0x5577aa, 0.28);
  fill.position.set(-30, 24, -24);
  scene.add(fill);
  const focus = new THREE.Vector3();
  return {
    hemi, sun, fill, focus, envRT,
    setFocus(v) {
      focus.copy(v);
      sun.target.position.copy(focus); sun.target.updateMatrixWorld();
      const off = sun.position.clone().sub(sun.target.position);
      // sun position is always updated in update(); keep target following the focus
    },
  };
}

export function createWorld(scene, renderer, quality) {
  const atmo = buildAtmosphere(scene, renderer, quality);
  const root = new THREE.Group(); root.name = 'WarehouseRoot'; scene.add(root);
  const shell = new THREE.Group(); root.add(shell);
  const yard = new THREE.Group(); root.add(yard);

  // ---------------- warehouse floor ----------------
  const floorTex = TEX.concrete.clone(); floorTex.needsUpdate = true; floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, color: 0xb9bcc0, roughness: 0.9, metalness: 0.06 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 1), floorMat);
  floor.receiveShadow = true; root.add(floor);

  // interior lights
  const interiorLights = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.PointLight(0xffc98a, 130, 34, 1.8);
    p.userData.base = 130; root.add(p); interiorLights.push(p);
  }
  const neonLight = new THREE.PointLight(0xff2a4b, 42, 20, 1.9);
  neonLight.userData.base = 42; root.add(neonLight);
  const gateLight = new THREE.PointLight(0xffd8a8, 55, 22, 1.8);
  gateLight.userData.base = 55; root.add(gateLight);

  let ceilingBulbMats = [];
  let slabs = [];
  let shadowExtent = 46;

  function disposeGroup(g) {
    g.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    g.clear();
  }

  function rebuildShell(bounds, floors = 1) {
    disposeGroup(shell);
    ceilingBulbMats = [];
    slabs.length = 0;
    const stories = Math.max(1, Math.min(6, Math.round(Number(floors) || 1)));
    const { xMin, xMax, zMin, zMax } = bounds;
    const w = xMax - xMin, d = zMax - zMin, cx = (xMin + xMax) / 2, cz = (zMin + zMax) / 2;
    // Each lower story is 4 m clear. The top story keeps the tall 7.6 m roof space.
    const H = 7.6 + (stories - 1) * 4.0;
    shadowExtent = Math.max(46, Math.max(w, d) * 0.62);

    // floor
    floor.scale.set(w + 0.5, 1, d + 0.5);
    floor.position.set(cx, -0.1, cz);
    floorMat.map.repeat.set(w / 6.2, d / 6.2);

    const wallMat = new THREE.MeshStandardMaterial({ map: clonedTex(TEX.corrugated, Math.max(1, w / 5), Math.max(2.4, H / 3.2)), color: 0x9ba3ab, metalness: 0.42, roughness: 0.7 });
    const wallMatSide = new THREE.MeshStandardMaterial({ map: clonedTex(TEX.corrugated, Math.max(1, d / 5), Math.max(2.4, H / 3.2)), color: 0x8d969e, metalness: 0.42, roughness: 0.7 });
    const brickBase = new THREE.MeshStandardMaterial({ map: clonedTex(TEX.brick, Math.max(2, w / 3), 0.6), roughness: 0.92 });
    const brickBaseSide = new THREE.MeshStandardMaterial({ map: clonedTex(TEX.brick, Math.max(2, d / 3), 0.6), roughness: 0.92 });

    // floor safety lines (thin overlay just above floor)
    const lineY = 0.012;
    const lineMat = flatMat('#d6a93b');
    B(shell, w - 1.0, 0.012, 0.12, lineMat, cx, lineY, zMin + 0.55);
    B(shell, 0.12, 0.012, d - 1.0, lineMat, xMin + 0.55, lineY, cz);
    B(shell, 0.12, 0.012, d - 1.0, lineMat, xMax - 0.55, lineY, cz);
    for (const sx of [-1, 1]) {
      B(shell, 0.12, 0.012, 5.6, lineMat, sx * 4.25, lineY, zMax - 3.2);
      for (let i = 0; i < 6; i++) {
        const a = B(shell, 0.62, 0.013, 0.1, flatMat('#e8b552'), sx * 4.25, lineY + 0.002, zMax - 5.6 - i * 0.8, 0.55);
        const b = B(shell, 0.62, 0.013, 0.1, flatMat('#e8b552'), sx * 4.25, lineY + 0.002, zMax - 5.6 - i * 0.8, -0.55);
      }
    }
    // central dashed lane from the gate into the bay
    for (let z = zMax - 4.2; z > zMin + 2.5; z -= 2.8) B(shell, 0.16, 0.012, 1.3, flatMat('#8b9096'), 0, lineY, z);

    // ---- walls ----
    const T = 0.55;
    // left / right
    for (const side of [-1, 1]) {
      const x = side < 0 ? xMin - T / 2 : xMax + T / 2;
      B(shell, T, H, d + T * 2, wallMatSide, x, H / 2, cz);
      // brick wainscot inside
      B(shell, 0.18, 1.35, d - 0.2, brickBaseSide, side < 0 ? xMin + 0.08 : xMax - 0.08, 0.675, cz);
      B(shell, 0.3, 0.16, d - 0.2, MAT.darkSteel, side < 0 ? xMin + 0.1 : xMax - 0.1, 1.4, cz);
      // pilasters
      const n = Math.max(3, Math.round(d / 6.5));
      for (let i = 0; i <= n; i++) {
        const z = zMin + 0.4 + i * ((d - 0.8) / n);
        B(shell, 0.55, H + 0.2, 0.5, MAT.darkSteel, side < 0 ? xMin + 0.22 : xMax - 0.22, H / 2, z);
        B(shell, 0.66, 0.36, 0.62, MAT.goldDark, side < 0 ? xMin + 0.26 : xMax - 0.26, 6.2, z);
      }
      B(shell, 0.26, 0.34, d + 0.2, MAT.darkSteel, side < 0 ? xMin + 0.18 : xMax - 0.18, 6.55, cz);
    }
    // back wall
    B(shell, w + T * 2, H, T, wallMat, cx, H / 2, zMin - T / 2);
    B(shell, w - 0.2, 1.35, 0.18, brickBase, cx, 0.675, zMin + 0.08);
    B(shell, w - 0.2, 0.16, 0.3, MAT.darkSteel, cx, 1.4, zMin + 0.1);
    const nb = Math.max(3, Math.round(w / 7));
    for (let i = 0; i <= nb; i++) {
      const x = xMin + 0.4 + i * ((w - 0.8) / nb);
      B(shell, 0.5, H + 0.2, 0.55, MAT.darkSteel, x, H / 2, zMin + 0.22);
      B(shell, 0.62, 0.36, 0.66, MAT.goldDark, x, 6.2, zMin + 0.26);
    }
    B(shell, w + 0.2, 0.34, 0.26, MAT.darkSteel, cx, 6.55, zMin + 0.18);
    // giant back-wall emblem
    const bw = Math.min(10.5, w * 0.52);
    B(shell, bw + 0.5, 2.1, 0.2, MAT.black, cx, 4.65, zMin + 0.3);
    B(shell, bw + 0.62, 0.1, 0.28, MAT.crimsonBright, cx, 5.74, zMin + 0.34);
    B(shell, bw + 0.62, 0.1, 0.28, MAT.gold, cx, 3.56, zMin + 0.34);
    B(shell, bw + 0.3, 1.5, 0.06, flatMat('#160c10'), cx, 4.65, zMin + 0.42);
    plate(shell, 'CRIME EMPIRE', cx, 4.92, zMin + 0.48, bw - 0.2, 1.02, { sub: 'UNDERWORLD TYCOON', size: 64, bg: '#160c10', fg: '#ff4a5e', border: '#c92f4a', frame: false });
    for (const s of [-1, 1]) {
      B(shell, 0.18, 2.1, 0.26, MAT.glowStrip || MAT.crimsonGlow, cx + s * (bw / 2 + 0.3), 4.65, zMin + 0.35);
    }

    // front wall (with loading gate at zMax)
    const gateHalf = 5;
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? xMin : gateHalf, x1 = s < 0 ? -gateHalf : xMax;
      const segW = x1 - x0;
      if (segW > 0.1) {
        B(shell, segW + 0.1, H, T, wallMat, (x0 + x1) / 2, H / 2, zMax + T / 2);
        B(shell, segW - 0.2, 1.35, 0.18, brickBase, (x0 + x1) / 2, 0.675, zMax - 0.08);
        B(shell, segW - 0.2, 0.16, 0.3, MAT.darkSteel, (x0 + x1) / 2, 1.4, zMax - 0.1);
        const nf = Math.max(2, Math.round(segW / 7));
        for (let i = 0; i <= nf; i++) {
          const x = x0 + 0.3 + i * ((segW - 0.6) / nf);
          B(shell, 0.5, H + 0.2, 0.55, MAT.darkSteel, x, H / 2, zMax - 0.22);
        }
      }
    }
    // header above gate
    B(shell, gateHalf * 2 + 0.9, H - 5.2 + 0.1, T, wallMat, 0, 5.2 + (H - 5.2) / 2, zMax + T / 2);
    B(shell, gateHalf * 2 + 0.2, 0.2, 0.45, MAT.hazard, 0, 5.28, zMax - 0.1);
    // gate frame / pillars
    for (const s of [-1, 1]) {
      B(shell, 0.8, 5.5, 1.0, MAT.darkSteel, s * (gateHalf + 0.4), 2.75, zMax + 0.1);
      B(shell, 0.95, 0.45, 1.15, MAT.hazard, s * (gateHalf + 0.4), 0.24, zMax + 0.1);
      B(shell, 0.95, 0.36, 1.15, MAT.gold, s * (gateHalf + 0.4), 5.5, zMax + 0.1);
      // rolled shutter housing
      SP(shell, 0.34, MAT.crimsonGlow, s * (gateHalf + 0.4), 5.94, zMax + 0.62);
    }
    CY(shell, 0.28, 0.28, gateHalf * 2, MAT.gunmetal, 0, 5.65, zMax + 0.4, 14, 0, Math.PI / 2);
    // gate roof sign
    B(shell, 11.5, 1.35, 0.36, MAT.black, 0, 6.75, zMax + 0.66);
    plate(shell, 'CRIME EMPIRE', 0, 6.8, zMax + 0.88, 7.5, 1.12, { sub: 'LOADING BAY 01 // UNDERWORLD TYCOON', size: 62, bg: '#0e1014', fg: '#f0c15a', border: '#c92f4a' });
    for (const s of [-1, 1]) B(shell, 0.2, 1.6, 0.2, MAT.darkSteel, s * 6.2, 6.7, zMax + 0.5);

    // ---- extra stories: ring beams, full floor decks, underside girders ----
    if (stories > 1) {
      const slabMat = new THREE.MeshStandardMaterial({ color: 0x5c636c, roughness: 0.82, metalness: 0.25 });
      const edgeMat = flatMat('#d6a93b');
      const laneMat = flatMat('#8b9096');
      for (let k = 1; k < stories; k++) {
        const y = k * 4.0;
        // ring beam around the shell at this floor line
        const beamY = y + 0.16;
        B(shell, T + 0.18, 0.32, d + T * 2 + 0.18, MAT.darkSteel, xMin - T / 2, beamY, cz);
        B(shell, T + 0.18, 0.32, d + T * 2 + 0.18, MAT.darkSteel, xMax + T / 2, beamY, cz);
        B(shell, w + T * 2 + 0.18, 0.32, T + 0.18, MAT.darkSteel, cx, beamY, zMin - T / 2);
        for (const s of [-1, 1]) {
          const x0 = s < 0 ? xMin : gateHalf + 0.4, x1 = s < 0 ? -gateHalf - 0.4 : xMax;
          if (x1 - x0 > 0.1) B(shell, x1 - x0, 0.32, T + 0.18, MAT.darkSteel, (x0 + x1) / 2, beamY, zMax + T / 2);
        }
        // full floor deck (top surface at y = k * 4 m)
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), slabMat);
        slab.position.set(cx, y - 0.14, cz);
        slab.receiveShadow = true; slab.castShadow = true; slab.userData.slab = true;
        shell.add(slab); slabs.push(slab);
        // underside girders
        const nbx = Math.max(2, Math.round(w / 8));
        for (let i = 1; i < nbx; i++) B(shell, 0.34, 0.3, d - 0.4, MAT.darkSteel, xMin + i * (w / nbx), y - 0.43, cz);
        const nbz = Math.max(2, Math.round(d / 8));
        for (let j = 1; j < nbz; j++) B(shell, w - 0.4, 0.24, 0.3, MAT.gunmetal, cx, y - 0.4, zMin + j * (d / nbz));
        // safety lines and lane on the deck
        B(shell, w - 1.0, 0.012, 0.12, edgeMat, cx, y + 0.008, zMin + 0.55);
        B(shell, w - 1.0, 0.012, 0.12, edgeMat, cx, y + 0.008, zMax - 0.55);
        B(shell, 0.12, 0.012, d - 1.0, edgeMat, xMin + 0.55, y + 0.008, cz);
        B(shell, 0.12, 0.012, d - 1.0, edgeMat, xMax - 0.55, y + 0.008, cz);
        for (let z = zMax - 4.2; z > zMin + 2.5; z -= 2.8) B(shell, 0.16, 0.012, 1.3, laneMat, 0, y + 0.008, z);
      }
    }

    // ---- roof trusses (open-top industrial shed at the top story) ----
    for (let z = zMin + 2.2; z < zMax - 1; z += 6.2) {
      B(shell, w + 0.3, 0.32, 0.22, MAT.darkSteel, cx, H - 0.18, z);
      B(shell, w + 0.1, 0.14, 0.14, MAT.steel, cx, H - 0.62, z);
      for (let x = xMin + 2; x < xMax - 1; x += 4.2) B(shell, 0.1, 0.46, 0.1, MAT.gunmetal, x, H - 0.42, z);
    }
    for (const x of [xMin + 2.4, cx, xMax - 2.4]) B(shell, 0.2, 0.26, d, MAT.darkSteel, x, H, cz);

    // ---- pendant work lamps (visual), one row of lamps per story ----
    const nx = Math.max(2, Math.round(w / 9.5)), nz = Math.max(2, Math.round(d / 7.5));
    for (let k = 0; k < stories; k++) {
      const y = stories === 1 ? 6.9 : (k === stories - 1 ? H - 0.78 : (k + 1) * 4.0 - 0.72);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = xMin + (i + 0.5) * (w / nx), z = zMin + (j + 0.5) * (d / nz);
        if (k === 0 && Math.abs(x) < 7 && z > zMax - 6) continue;
        CY(shell, 0.025, 0.025, 0.7, MAT.darkSteel, x, y + 0.1, z, 6);
        CONE(shell, 0.72, 0.42, MAT.gunmetal, x, y - 0.45, z, 18, Math.PI);
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe3ad, toneMapped: false });
        ceilingBulbMats.push(bulbMat);
        const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 18), bulbMat);
        bulb.position.set(x, y - 0.64, z); shell.add(bulb);
        SP(shell, 0.1, MAT.warmGlow, x, y - 0.58, z);
      }
    }

    // update interior light positions
    const low = stories > 1;
    const lights = [
      [xMin + w * 0.26, low ? 2.9 : 5.7, zMin + d * 0.3], [xMin + w * 0.74, low ? 2.9 : 5.7, zMin + d * 0.3],
      [xMin + w * 0.26, low ? H - 4.2 : 5.7, zMin + d * 0.74], [xMin + w * 0.74, low ? H - 4.2 : 5.7, zMin + d * 0.74],
    ];
    interiorLights.forEach((l, i) => { l.position.set(...lights[i]); });
    neonLight.position.set(cx, low ? 2.9 : 4.6, zMin + 1.3);
    gateLight.position.set(0, low ? 3.1 : 4.2, zMax - 1.6);
  }

  // ---------------- loading yard + apron ----------------
  function buildYard() {
    const g = yard;
    // yard concrete apron
    B(g, 54, 0.08, 15, MAT.asphalt, 0, 0.01, 22.5);
    B(g, 10, 0.07, 19.2, new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.94 }), 0, 0.035, 24.5);
    // painted parking bays
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = s * (7.5 + i * 4.0);
        B(g, 0.1, 0.012, 8.6, flatMat('#b8b4a8'), x + s * 1.9, 0.06, 21.6);
      }
      B(g, 19.4, 0.012, 0.1, flatMat('#b8b4a8'), s * 16.5, 0.06, 25.9);
      B(g, 19.4, 0.012, 0.1, flatMat('#b8b4a8'), s * 16.5, 0.06, 17.3);
    }
    // hazard strip at gate
    B(g, 10, 0.02, 0.4, MAT.hazard, 0, 0.065, 15.5);
    for (const s of [-1, 1]) {
      B(g, 6.2, 0.012, 0.25, flatMat('#d7b34a'), s * 19, 0.062, 29.0);
    }
    // fence along the sides
    const fenceMat = MAT.gunmetal;
    for (const s of [-1, 1]) {
      const x = s * 27.2;
      for (let z = 15.6; z <= 29.6; z += 3.5) {
        B(g, 0.14, 2.6, 0.14, fenceMat, x, 1.3, z);
        B(g, 0.32, 0.12, 0.32, MAT.darkSteel, x, 2.66, z);
      }
      for (const yy of [0.5, 1.15, 1.8, 2.45]) B(g, 0.08, 0.09, 14.4, fenceMat, x, yy, 22.6);
      // fence mesh suggestion (thin vertical bars)
      for (let z = 15.9; z < 29.8; z += 0.55) B(g, 0.035, 2.2, 0.035, MAT.brushed, x, 1.35, z);
    }
    // floodlights on poles
    for (const s of [-1, 1]) {
      CY(g, 0.12, 0.18, 7.2, MAT.darkSteel, s * 25.6, 3.6, 29.1, 8);
      B(g, 0.16, 0.16, 1.8, MAT.darkSteel, s * 25.6, 7.3, 28.3);
      B(g, 0.7, 0.22, 0.9, MAT.gunmetal, s * 25.6, 7.25, 27.5);
      B(g, 0.58, 0.08, 0.78, MAT.warmGlow, s * 25.6, 7.12, 27.5);
    }
    // stacked shipping containers at the back corners
    const cont = (x, z, w, d, h, mat, ry = 0) => {
      const main = B(g, w, h, d, mat, x, h / 2 + 0.02, z, ry);
      for (let i = -3; i <= 3; i++) {
        B(g, w * 0.92, 0.08, 0.05, MAT.darkSteel, x + 0, h / 2 + 0.02, z + d / 2 + 0.03, 0);
      }
      B(g, w + 0.12, 0.14, d + 0.12, MAT.darkSteel, x, h + 0.05, z, ry);
      return main;
    };
    const cRed = new THREE.MeshStandardMaterial({ color: 0x6f2020, roughness: 0.8, metalness: 0.25 });
    const cBlue = new THREE.MeshStandardMaterial({ color: 0x223b55, roughness: 0.8, metalness: 0.25 });
    cont(-23.5, 17.9, 5.6, 2.5, 2.6, cBlue); cont(-23.5, 17.9, 5.6, 2.5, 2.6, cRed).position.y += 2.64;
    cont(23.4, 17.7, 5.6, 2.5, 2.6, cRed);
    // crates near the gate
    B(g, 1.2, 0.9, 1.0, MAT.woodLight, -8.4, 0.5, 16.1, 0.1);
    B(g, 0.9, 0.7, 0.8, MAT.wood, -8.6, 1.3, 16.1, -0.2);
    // 'no parking' sign / small arrow
    plate(g, 'LOADING BAY', 0, 2.35, 31.2, 3.2, 0.6, { sub: 'DELIVERIES // VESPER FREIGHT CO.', size: 58, bg: '#15181d', fg: '#f0c15a', border: '#c92f4a' });
  }
  buildYard();

  let lastEnv = { hour: 16, weather: 'clear' };
  const sunColorDay = new THREE.Color(0xfff2da), sunColorDusk = new THREE.Color(0xff9558), sunColorNight = new THREE.Color(0x8aa4d8);
  const skyDay = new THREE.Color(0x6f96c0), skyDusk = new THREE.Color(0xcf6f4f), skyNight = new THREE.Color(0x060a14);
  const skyOvercast = new THREE.Color(0x68707b), skyRain = new THREE.Color(0x3d4651), skyStorm = new THREE.Color(0x1e232c), skyFog = new THREE.Color(0x80868c);
  const tmp = new THREE.Color(), tmp2 = new THREE.Color();

  function applyAtmosphere(env) {
    lastEnv = env;
    const q = WEATHER_INFO[env.weather] || WEATHER_INFO.clear;
    const hour = env.hour;
    const sunH = Math.sin(((hour - 6) / 14) * Math.PI);
    const day = clamp(sunH, 0, 1);
    const dusk = clamp(1 - Math.abs(hour - 19.1) / 2.0, 0, 1) + clamp(1 - Math.abs(hour - 5.9) / 2.0, 0, 1);
    const duskAmt = clamp(dusk, 0, 1);
    // sky
    tmp.copy(skyNight).lerp(skyDay, Math.pow(day, 0.65));
    tmp.lerp(skyDusk, duskAmt * 0.75);
    if (env.weather === 'overcast') tmp.lerp(skyOvercast, 0.62 - day * 0.15);
    else if (env.weather === 'rain') tmp.lerp(skyRain, 0.68 - day * 0.12);
    else if (env.weather === 'storm') tmp.lerp(skyStorm, 0.8 - day * 0.1);
    else if (env.weather === 'fog') tmp.lerp(skyFog, 0.55 - day * 0.1);
    scene.background.copy(tmp);
    scene.fog.color.copy(tmp);
    scene.fog.near = q.fogNear; scene.fog.far = q.fogFar;
    scene.environmentIntensity = 0.22 + day * 0.5 * q.hemi;
    // sun / moon
    atmo.hemi.color.copy(tmp).lerp(new THREE.Color(0xbfd4f2), 0.45);
    atmo.hemi.groundColor.set(0x2a2320);
    atmo.hemi.intensity = (0.26 + day * 0.62) * q.hemi;
    atmo.fill.intensity = 0.18 + day * 0.18;
    let angle, elev, colMix;
    if (day > 0.02) {
      angle = ((hour - 6) / 14) * Math.PI;
      elev = Math.sin(angle) * 66 + 8;
      colMix = sunH;
    } else {
      // moon direction
      angle = 1.9;
      elev = 44;
      colMix = 0;
    }
    const ox = Math.cos(angle) * 58, oz = 26 + Math.sin(Math.max(0.1, day) * Math.PI) * 8;
    atmo.sun.position.set(atmo.focus.x + ox, elev, atmo.focus.z + oz);
    atmo.sun.target.position.copy(atmo.focus); atmo.sun.target.updateMatrixWorld();
    atmo.sun.color.copy(sunColorNight).lerp(sunColorDusk, clamp(duskAmt * 1.5, 0, 1)).lerp(sunColorDay, clamp((colMix - 0.25) * 1.6, 0, 1));
    atmo.sun.intensity = ((day > 0.02 ? (0.35 + day * 2.15) : 0.18) * q.sun) + (env.weather === 'storm' ? Math.random() * 0.25 : 0);
    if (atmo.sun.castShadow) {
      const se = shadowExtent;
      atmo.sun.shadow.camera.left = -se; atmo.sun.shadow.camera.right = se;
      atmo.sun.shadow.camera.top = se; atmo.sun.shadow.camera.bottom = -se;
      atmo.sun.shadow.camera.updateProjectionMatrix();
    }
    // interior lights brighten when dark or stormy
    const interior = clamp(1.2 - day * 0.62 + (env.weather === 'clear' ? 0 : 0.14), 0.5, 1.45);
    for (const l of interiorLights) l.intensity = l.userData.base * interior;
    neonLight.intensity = neonLight.userData.base * (0.9 + (1 - day) * 0.35);
    gateLight.intensity = gateLight.userData.base * interior;
    for (const m of ceilingBulbMats) m.color.setRGB(1.0, 0.89 * 0.98, 0.68).multiplyScalar(clamp(0.55 + (1 - day) * 0.6, 0.55, 1.3));
    // interior fills at night even at low sun
    if (env.city) {
      for (const mat of env.city.lamps) mat.color.set('#ffd8a0').multiplyScalar(clamp(0.3 + (1 - day) * 1.1, 0.3, 1.2));
    }
    if (env.weather === 'fog' || env.weather === 'rain' || env.weather === 'storm') {
      // cooler, heavier air
      scene.fog.color.lerp(new THREE.Color(0x8b9299), 0.25);
    }
  }

  rebuildShell({ xMin: -20, xMax: 20, zMin: -15, zMax: 15 }, 1);

  return {
    root, shell, yard, floor, floorMat, atmo, interiorLights, neonLight, gateLight, slabs,
    rebuildShell, applyAtmosphere,
    get lastEnv() { return lastEnv; },
    lightCount: interiorLights.length + 2,
  };
}
