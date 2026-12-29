// Tiny procedural WebAudio synth for UI feedback, ambience and music. No audio files needed.
let ctx = null;

// Volume settings are 0..1 sliders stored on the save.
function vol01(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try { ctx = new AC(); } catch (err) { return null; }
  }
  if (ctx.state === 'suspended') { try { ctx.resume(); } catch (err) { /* ignore */ } }
  return ctx;
}

// [wave, startFreq, duration, volume, delay, endFreq]
const SOUNDS = {
  click: [['square', 720, 0.035, 0.02]],
  tick: [['square', 940, 0.03, 0.018]],
  place: [['triangle', 300, 0.08, 0.06, 0, 560], ['triangle', 560, 0.09, 0.045, 0.07, 820]],
  cash: [['square', 880, 0.05, 0.03], ['square', 1320, 0.09, 0.032, 0.06]],
  tip: [['sine', 1040, 0.07, 0.045], ['sine', 1560, 0.13, 0.04, 0.07]],
  error: [['sawtooth', 190, 0.15, 0.045, 0, 130], ['sawtooth', 130, 0.18, 0.045, 0.1]],
  alert: [['sawtooth', 680, 0.16, 0.04], ['sawtooth', 450, 0.2, 0.04, 0.19], ['sawtooth', 680, 0.16, 0.04, 0.4]],
  siren: [['sawtooth', 620, 0.34, 0.032, 0, 900], ['sawtooth', 900, 0.34, 0.032, 0.36, 620], ['sawtooth', 620, 0.34, 0.032, 0.72, 900]],
  good: [['triangle', 523, 0.09, 0.05], ['triangle', 659, 0.09, 0.05, 0.09], ['triangle', 784, 0.17, 0.05, 0.18]],
  cheer: [['triangle', 523, 0.1, 0.045], ['triangle', 659, 0.1, 0.045, 0.11], ['triangle', 784, 0.1, 0.045, 0.22], ['triangle', 1047, 0.24, 0.05, 0.33]],
  hire: [['triangle', 392, 0.1, 0.05], ['triangle', 523, 0.12, 0.05, 0.1], ['triangle', 659, 0.17, 0.05, 0.2]],
  upgrade: [['square', 440, 0.06, 0.032], ['square', 660, 0.07, 0.032, 0.07], ['square', 880, 0.12, 0.032, 0.14]],
  mode: [['sine', 480, 0.1, 0.05, 0, 780]],
  engine: [['sawtooth', 70, 0.38, 0.05, 0, 150]],
  heistStart: [['sawtooth', 196, 0.18, 0.045], ['sawtooth', 262, 0.18, 0.045, 0.18], ['triangle', 392, 0.32, 0.05, 0.36]],
  heistWin: [['triangle', 523, 0.12, 0.055], ['triangle', 659, 0.12, 0.055, 0.12], ['triangle', 784, 0.12, 0.055, 0.24], ['triangle', 1047, 0.32, 0.055, 0.36]],
  heistFail: [['sawtooth', 330, 0.22, 0.045, 0, 220], ['sawtooth', 196, 0.42, 0.045, 0.25, 88]],
  influence: [['sine', 600, 0.24, 0.05, 0, 920], ['triangle', 1220, 0.14, 0.03, 0.2]],
  prestige: [['triangle', 392, 0.2, 0.055], ['triangle', 523, 0.2, 0.055, 0.15], ['triangle', 659, 0.2, 0.055, 0.3], ['triangle', 784, 0.55, 0.06, 0.45]],
  event: [['triangle', 700, 0.1, 0.04], ['triangle', 700, 0.1, 0.04, 0.16]],
};

const lastAt = {};

function play(game, name) {
  if (!game || !game.state || !game.state.settings.sound) return;
  const sfxVol = vol01(game.state.settings.sfxVolume, 0.8);
  if (sfxVol <= 0) return;
  const notes = SOUNDS[name];
  if (!notes) return;
  const c = getCtx();
  if (!c || c.state !== 'running') return;
  const now = c.currentTime;
  if (lastAt[name] && now - lastAt[name] < 0.055) return;
  lastAt[name] = now;
  for (const [wave, f0, dur, vol, delay = 0, f1 = null] of notes) {
    try {
      const t = now + delay;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f0, t);
      if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      const av = Math.min(1, vol * sfxVol);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, av), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(c.destination);
      osc.start(t); osc.stop(t + dur + 0.03);
    } catch (err) { /* ignore */ }
  }
}

// Soft single note used by the music loop.
function note(c, wave, freq, t, dur, vol) {
  try {
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = wave; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  } catch (err) { /* ignore */ }
}

// Night-city ambience: low filtered noise rumble + distant traffic drone.
let amb = null;
function ensureAmbience(c) {
  if (amb) return amb;
  try {
    const gain = c.createGain(); gain.gain.value = 0; gain.connect(c.destination);
    const len = Math.floor(c.sampleRate * 2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.4; }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const hum = c.createGain(); hum.gain.value = 0.55;
    src.connect(lp); lp.connect(hum); hum.connect(gain); src.start();
    const drone = c.createOscillator(); drone.type = 'sawtooth'; drone.frequency.value = 46;
    const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 115;
    const dg = c.createGain(); dg.gain.value = 0.06;
    drone.connect(dlp); dlp.connect(dg); dg.connect(gain); drone.start();
    amb = { gain };
  } catch (err) { amb = null; }
  return amb;
}

const CHORDS = [
  [220.0, 261.6, 329.6, 261.6],
  [174.6, 220.0, 261.6, 220.0],
  [261.6, 329.6, 392.0, 329.6],
  [196.0, 246.9, 293.7, 246.9],
];

export function initAudio(game) {
  game.on('sound', (name) => play(game, name));
  let started = false, step = 0;
  const startLoops = () => {
    const c = getCtx();
    if (!c || started) return;
    started = true;
    ensureAmbience(c);
    // slowly track game state for ambience level
    setInterval(() => {
      if (!amb || !game.state) return;
      const on = !!game.state.settings.sound && ctx && ctx.state === 'running';
      const musicVol = vol01(game.state.settings.musicVolume, 0.5);
      const target = !on ? 0 : (game.mode === 'explore' ? 0.34 : 0.16) * musicVol;
      try { amb.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.8); } catch (err) { /* ignore */ }
    }, 900);
    // gentle synth loop: 4-chord minor progression
    setInterval(() => {
      if (!game.state || !game.state.settings.sound || !ctx || ctx.state !== 'running') return;
      const musicVol = vol01(game.state.settings.musicVolume, 0.5);
      if (musicVol <= 0) return;
      const c2 = ctx, t = c2.currentTime + 0.04;
      const bar = Math.floor(step / 8) % CHORDS.length;
      const chord = CHORDS[bar];
      note(c2, 'triangle', chord[step % 4], t, 0.62, 0.013 * musicVol);
      if (step % 4 === 0) note(c2, 'sine', chord[0] / 4, t, 1.5, 0.024 * musicVol);
      if (step % 8 === 6) note(c2, 'triangle', chord[2] * 2, t, 0.4, 0.007 * musicVol);
      step += 1;
    }, 640);
  };
  const unlock = () => { startLoops(); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}
