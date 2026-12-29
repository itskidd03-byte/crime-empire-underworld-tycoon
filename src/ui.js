import {
  CATALOG, CATALOG_BY_ID, SHOP_TABS, PRESTIGE_TIERS, RANKS, EXPANSIONS, HEISTS, HEIST_DIFFICULTIES, HEIST_ROLES, GEAR,
  OFFICIALS, FAVORS, GIFT_COST, VEHICLES, VEHICLE_BY_ID, VEHICLE_PAINTS, VEHICLE_UPGRADES, MAX_UPGRADE_LEVEL, DISTRICTS_BY_ID,
  RIVALS_BY_ID, STOCK_META, STATION_STOCK, DAY_LENGTH, HEAT_THRESHOLDS, WANTED_LABELS, SPECIALIZATIONS, SPEC_COLORS, QUALITY_PRESETS,
  SAVE_KEY, TRAINING, FLEET_UPGRADES, FLEET_MAX_LEVEL, CREW_TRAITS, GOALS, SAFEHOUSE_UPGRADES, STORE_UPGRADES, ESTATES, FLOOR_PLANS, MAX_FLOORS, money, clamp, fmtTime, pick, uid,
} from './data.js';
import {
  computeFinance, isEmployeeAvailable, employeeEffectiveEfficiency, wantedLevel, wantedInfo, heistChance, bestCrewForRole,
  heistRoomPlaced, itemUnlocked, isUniqueOwned, heatGainMult, bestVehicleHeistBonus,
  fleetSlots, fleetUpgradeCost, trainingCost, shelfCap, heistEscapeChance, findMission, goalProgress, hasPerk,
  estateIndex, warehouseFloors,
} from './logic.js';
import { itemUpgradeCost, itemSellValue, MAX_ITEM_LEVEL } from './actions.js';
import { HEIST_DISTRICTS } from './sim.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SAVE_LABEL = SAVE_KEY;
function agoStr(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - (ts || 0)) / 1000));
  if (sec < 60) return 'just now';
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

function clockStr(mins) {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
}
function durStr(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}
function bar(pct, cls = '', thick = '') {
  const p = clamp(Math.round(pct), 0, 100);
  return `<div class="bar ${cls} ${thick}"><i style="width:${p}%"></i></div>`;
}
function initials(name) {
  return String(name || '?').split(/\s+/).map((p) => p[0] || '').join('').slice(0, 2).toUpperCase();
}
function avatarHtml(e, size = '') {
  const col = SPEC_COLORS[e.spec] || '#7a8494';
  return `<div class="avatar" style="background:linear-gradient(145deg, ${col}, #161a22);${size === 'sm' ? 'width:34px;height:34px;font-size:14px;' : ''}">${esc(initials(e.name))}</div>`;
}

export function initUI(game) {
  const root = document.getElementById('ui');
  if (!root) return;
  root.innerHTML = `
    <div id="topbar">
      <div class="brand"><span class="brand-mark">CE</span><div class="brand-t"><b>CRIME EMPIRE</b><small>UNDERWORLD TYCOON</small></div></div>
      <div class="pills" id="pills">
        <div class="pill cash" title="Cash on hand"><em>$</em><b id="st-cash">$0</b><i id="st-flow">+$0/min</i></div>
        <div class="pill bank" title="Bank balance (earns 1.5% interest each day)"><small>BANK</small><b id="st-bank">$0</b></div>
        <div class="pill inf" title="Influence: spend it on officials"><small>INFLUENCE</small><b id="st-inf">0</b></div>
        <div class="pill pp" title="Prestige points"><small>PRESTIGE</small><b id="st-pp">0</b></div>
        <div class="pill turf" id="pill-turf" title="Turf income: cash from districts you control, paid every minute" style="display:none"><small>TURF</small><b id="st-turf">+$0/min</b></div>
        <div class="pill wanted" title="Heat and wanted level"><div class="heat"><i id="st-heat"></i></div><b id="st-wanted">CLEAN</b><i id="st-clock">Day 1 · 16:00</i></div>
      </div>
      <div class="top-btns"><button class="icon-btn" data-action="open" data-id="settings" title="Settings">⚙</button></div>
    </div>
    <nav id="rail">
      <button data-action="tab-build" data-tab="build" id="nav-build"><span>▦</span><small>BUILD</small></button>
      <button data-action="open" data-id="gang"><span>☰</span><small>GANG</small></button>
      <button data-action="open" data-id="heists"><span>◈</span><small>HEISTS</small></button>
      <button data-action="open" data-id="city"><span>⌂</span><small>CITY</small></button>
      <button data-action="open" data-id="vehicles"><span>⛟</span><small>CARS</small></button>
      <button data-action="open" data-id="influence"><span>⚖</span><small>INFLUENCE</small></button>
      <button data-action="open" data-id="prestige"><span>★</span><small>PRESTIGE</small></button>
      <button data-action="open" data-id="finance"><span>▤</span><small>FINANCE</small></button>
      <button data-action="open" data-id="inventory"><span>▣</span><small>GEAR</small></button>
    </nav>
    <div id="guide" class="panel hidden"></div>
    <div id="shop" class="panel hidden"></div>
    <div id="selcard" class="panel hidden"></div>
    <div id="placebar" class="hidden"></div>
    <div id="eventcard" class="hidden"></div>
    <div id="streetcard" class="hidden"></div>
    <div id="travelbar" class="hidden"></div>
    <div id="heisthud"></div>
    <div id="drivehud" class="hidden"></div>
    <div id="prompt" class="hidden"></div>
    <div id="modebar">
      <button id="btn-mode" class="mode-btn" data-action="toggle-mode" title="Switch build / explore (B)"><span class="dot"></span><b>BUILD</b><small>B</small></button>
      <button class="icon-btn" data-action="reset-cam" title="Reset camera">⟲</button>
    </div>
    <div id="joy" class="hidden"><div class="joy-ring"><div id="joy-knob"></div></div></div>
    <button id="runbtn" class="hidden" data-action="run-toggle">RUN</button>
    <div id="toasts"></div>
    <div id="saveflash" class="hidden"></div>
    <div id="jail" class="hidden"></div>
    <div id="cinematic" class="hidden"></div>
    <div id="modal-root" class="hidden"><div class="modal-back" data-action="close-modal"></div><div class="modal"><div class="modal-head"><h2 id="modal-title"></h2><button class="icon-btn" data-action="close-modal" title="Close">✕</button></div><div class="modal-body" id="modal-body"></div></div></div>
  `;
  const $ = (id) => document.getElementById(id);
  const S = {
    tab: 'weapons', modal: null, modalArg: null, modalScroll: 0, guideScroll: 0, shopScroll: 0,
    heist: { missionId: null, diffId: 'standard', assignments: {} },
    welcomeShown: false, cine: null, resultTimer: null, bankMsg: '',
  };

  if (game.isTouch) document.body.classList.add('touch');
  document.body.classList.add('playing');

  // The Android APK sits next to the web build on GitHub Pages. Show download buttons only when it is there and we are not inside the installed app.
  const isNativeApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  if (!isNativeApp) {
    fetch('./crime-empire-underworld-tycoon.apk', { method: 'HEAD' })
      .then((r) => { if (r.ok && !/text\/html/i.test(r.headers.get('content-type') || '')) document.body.classList.add('has-apk'); })
      .catch(() => {});
  }

  // =========================================================================
  // Small renderers
  // =========================================================================
  function fin() { return game.finance || computeFinance(game.state, game.simTime); }

  function renderTop() {
    const s = game.state, f = fin();
    if ($('st-cash')) $('st-cash').textContent = money(s.cash);
    const flow = $('st-flow');
    if (flow) {
      flow.textContent = `${f.netPerMin >= 0 ? '+' : ''}${money(f.netPerMin)}/min`;
      flow.className = f.netPerMin < 0 ? 'neg' : '';
    }
    if ($('st-bank')) $('st-bank').textContent = money(s.bank);
    if ($('st-inf')) $('st-inf').textContent = Math.floor(s.influence);
    if ($('st-pp')) $('st-pp').textContent = Math.floor(s.prestigePoints || 0);
    const w = wantedLevel(s.heat);
    const heatEl = $('st-heat'); if (heatEl) heatEl.style.width = clamp((s.heat / 150) * 100, 0, 100) + '%';
    const we = $('st-wanted');
    if (we) { we.textContent = `W${w} ${WANTED_LABELS[w].toUpperCase()}`; we.className = 'w' + w; }
    const ce = $('st-clock'); if (ce) ce.textContent = `Day ${game.day} · ${clockStr(game.clockMin)}`;
    const turfEl = $('st-turf'), turfPill = $('pill-turf');
    if (turfEl && turfPill) {
      const inc = f.turfIncome || 0;
      turfPill.style.display = inc > 0 ? '' : 'none';
      if (inc > 0) turfEl.textContent = `+${money(inc)}/min`;
    }
  }

  function showGuide() {
    const s = game.state;
    return game.mode === 'build' && s.settings.tutorial && !s.tutorial.dismissed;
  }

  function renderGuide() {
    const g = $('guide'); if (!g) return;
    const on = showGuide();
    document.body.classList.toggle('guide-on', on);
    g.classList.toggle('hidden', !on);
    if (!on) return;
    const s = game.state, t = s.tutorial;
    const steps = [
      { id: 'station', done: !!t.station, text: 'BUILD: open BUILD and place a money-making workstation anywhere.' },
      { id: 'stock', done: !!t.stock, text: 'CARRY STOCK: walk to a workstation in EXPLORE and press E (or select it in BUILD and press CARRY STOCK). Customers buy from the shelf.' },
      { id: 'hire', done: !!t.hire, text: 'HIRE: sign a new crew member in GANG. You can also talk to people on the street.' },
      { id: 'heist', done: !!t.heist, text: 'FIRST HEIST: place a Heist Planning Room, buy gear and launch a job in HEISTS.' },
    ];
    const done = steps.filter((x) => x.done).length;
    const prev = $('guide-list'); const sc = prev ? prev.scrollTop : S.guideScroll;
    g.innerHTML = `<div class="panel-h"><h3>BOSS GUIDE</h3><small>${done}/${steps.length} done</small></div>
      <div class="guide-list" id="guide-list">${steps.map((x) => `<div class="guide-row ${x.done ? 'done' : ''}" data-action="guide" data-id="${x.id}"><span class="chk">${x.done ? '✓' : ''}</span><span>${esc(x.text)}</span></div>`).join('')}</div>
      <div class="guide-foot"><span>Tap a step to jump there</span><button class="btn sm" data-action="dismiss-guide">HIDE GUIDE</button></div>`;
    const gl = $('guide-list'); if (gl) gl.scrollTop = sc;
  }

  function renderShopItem(d, s) {
    const unlocked = itemUnlocked(d, s), ownedUnique = isUniqueOwned(s, d.id);
    const afford = s.cash >= d.price;
    const sub = [];
    if (d.income > 0) sub.push(`<span class="inc">+$${Math.round(d.income)}/min base</span>`);
    if (d.staff > 0) sub.push(`${d.staff} staff${d.spec ? ' · ' + d.spec : ''}`);
    if (d.risk > 0) sub.push(`risk ${d.risk}`);
    if (d.platform) sub.push('loft deck (+4 m)');
    if (d.levelAccess) sub.push('level access');
    if (d.storage) sub.push('storage');
    if (!sub.length) sub.push(d.kind === 'wall' ? 'wall attachment' : d.kind);
    const price = !unlocked ? `TIER ${(d.tier || 0) + 1}` : ownedUnique ? 'OWNED' : '$' + d.price.toLocaleString();
    return `<button class="item-card ${unlocked ? '' : 'locked'} ${ownedUnique ? 'unique-owned' : ''}" data-action="shop-pick" data-id="${d.id}" title="${esc(d.desc)}">
      <span class="item-glyph">${esc(d.code || '')}</span>
      <span class="item-info"><b>${esc(d.name)}</b><small>${sub.join(' · ')}</small></span>
      <span class="item-price ${afford || !unlocked || ownedUnique ? '' : 'no'}">${price}${unlocked && !ownedUnique && !afford ? '<small>NEED MORE</small>' : ''}</span>
    </button>`;
  }

  function expansionHtml(e, s) {
    const owned = s.expansions.includes(e.id);
    const reqOk = (e.reqTier || 0) <= s.tier;
    const afford = game.canPay(e.cost);
    const reqName = reqOk ? '' : ` · Requires ${PRESTIGE_TIERS[e.reqTier].name}`;
    return `<div class="exp-card ${owned ? 'done' : ''}"><b>${esc(e.name)}</b><small>${esc(e.desc)}${reqName}</small>
      <div class="exp-row">${owned ? '<span class="tag good">BUILT</span>' : `<span class="item-price ${afford && reqOk ? '' : 'no'}">$${e.cost.toLocaleString()}</span><button class="btn sm ${afford && reqOk ? 'gold' : ''}" data-action="buy-expansion" data-id="${e.id}" ${!reqOk ? 'disabled' : ''}>${reqOk ? 'BUILD' : 'LOCKED'}</button>`}</div></div>`;
  }

  function estateHtml(e, s, cur) {
    const idx = ESTATES.indexOf(e);
    const owned = idx <= cur;
    const next = idx === cur + 1;
    const reqOk = (e.reqTier || 0) <= s.tier;
    const afford = game.canPay(e.cost);
    const reqName = reqOk ? '' : ` · Requires ${PRESTIGE_TIERS[e.reqTier].name}`;
    const first = next ? '' : ` · Buy the ${ESTATES[cur + 1].name} first`;
    const size = `${e.halfW * 2} × ${e.depth + 15} m floor`;
    let row;
    if (owned) row = '<span class="tag good">OWNED</span>';
    else if (next) row = `<span class="item-price ${afford && reqOk ? '' : 'no'}">$${e.cost.toLocaleString()}</span><button class="btn sm ${afford && reqOk ? 'gold' : ''}" data-action="buy-estate" data-id="${e.id}" ${!reqOk ? 'disabled' : ''}>${reqOk ? 'BUY' : 'LOCKED'}</button>`;
    else row = `<span class="item-price no">$${e.cost.toLocaleString()}</span><span class="tag">LOCKED</span>`;
    return `<div class="exp-card ${owned ? 'done' : ''}"><b>${esc(e.name)} <span class="muted">· ${size}</span></b><small>${esc(e.desc)}${owned ? '' : reqName + first}</small>
      <div class="exp-row">${row}</div></div>`;
  }

  function floorPlanHtml(p, s, stories) {
    const built = stories >= p.floor;
    const next = stories + 1 === p.floor;
    const reqOk = (p.reqTier || 0) <= s.tier;
    const afford = game.canPay(p.cost);
    const reqName = reqOk ? '' : ` · Requires ${PRESTIGE_TIERS[p.reqTier].name}`;
    let row;
    if (built) row = '<span class="tag good">BUILT</span>';
    else if (next) row = `<span class="item-price ${afford && reqOk ? '' : 'no'}">$${p.cost.toLocaleString()}</span><button class="btn sm ${afford && reqOk ? 'gold' : ''}" data-action="buy-floor" ${!reqOk ? 'disabled' : ''}>${reqOk ? 'BUILD' : 'LOCKED'}</button>`;
    else row = `<span class="item-price no">$${p.cost.toLocaleString()}</span><span class="tag">BUILD FLOOR ${p.floor - 1} FIRST</span>`;
    return `<div class="exp-card ${built ? 'done' : ''}"><b>Floor ${p.floor} <span class="muted">· story ${p.floor} of ${MAX_FLOORS}</span></b><small>${esc(p.desc)}${built ? '' : reqName}</small>
      <div class="exp-row">${row}</div></div>`;
  }

  function renderShop(force = false) {
    const wrap = $('shop'); if (!wrap) return;
    if (game.mode !== 'build') { wrap.classList.add('hidden'); return; }
    wrap.classList.remove('hidden');
    const s = game.state, tab = S.tab;
    const shopKey = tab + '|' + s.tier + '|' + s.expansions.length + '|' + warehouseFloors(s) + '|' + estateIndex(s) + '|' + s.cash;
    if (!force && S._shopKey === shopKey) return;
    S._shopKey = shopKey;
    const oldList = $('shop-list'); const sc = oldList ? oldList.scrollTop : S.shopScroll;
    const head = `<div class="panel-h"><h3>WAREHOUSE SHOP</h3><small>Pick an object, then place it anywhere</small></div>
      <div class="shop-tabs">${SHOP_TABS.map((t) => `<button class="shop-tab ${t.id === tab ? 'on' : ''}" data-action="shop-tab" data-tab="${t.id}">${t.glyph} ${esc(t.label)}</button>`).join('')}</div>`;
    let listHtml = '';
    if (tab === 'expand') {
      const cur = estateIndex(s), stories = warehouseFloors(s);
      const est = ESTATES[cur];
      listHtml = `<div class="shop-note">REAL ESTATE: buy a bigger warehouse, add floors up to 6 stories, or weld on extra bays. A bigger warehouse keeps every object you placed. Upper floors need a Staircase or Elevator.</div>`
        + `<div class="shop-cat">YOUR PROPERTY</div>`
        + `<div class="exp-card done"><b>${esc(est.name)}</b><small>Floor ${est.halfW * 2} × ${est.depth + 15} m · ${stories} of ${MAX_FLOORS} stories built</small><div class="exp-row"><span class="tag good">OWNED</span><span class="muted">Head to build mode and press L to place objects on another floor.</span></div></div>`
        + `<div class="shop-cat">BIGGER WAREHOUSES</div>` + ESTATES.slice(1).map((e) => estateHtml(e, s, cur)).join('')
        + `<div class="shop-cat">FLOORS · ${stories} / ${MAX_FLOORS} STORIES</div>` + FLOOR_PLANS.map((p) => floorPlanHtml(p, s, stories)).join('')
        + `<div class="shop-cat">SHELL WINGS</div>` + EXPANSIONS.map((e) => expansionHtml(e, s)).join('');
    } else {
      const items = CATALOG.filter((d) => d.cat === tab);
      const groups = {};
      for (const d of items) { if (!groups[d.kind]) groups[d.kind] = []; groups[d.kind].push(d); }
      const order = ['station', 'room', 'business', 'storage', 'platform', 'level', 'structure', 'wall', 'decor', 'furniture', 'security', 'light'];
      const keys = Object.keys(groups).sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)));
      listHtml = items.length
        ? keys.map((k) => `<div class="shop-cat">${esc(k.toUpperCase())}</div>` + groups[k].map((d) => renderShopItem(d, s)).join('')).join('')
        : '<div class="empty">Nothing in this category yet.</div>';
    }
    wrap.innerHTML = head + `<div class="shop-list" id="shop-list">${listHtml}</div>`;
    const nl = $('shop-list'); if (nl) nl.scrollTop = sc;
  }

  function floorLabel(level, s) {
    if (!level) return 'GROUND';
    return warehouseFloors(s) > 1 ? `FLOOR ${level + 1}` : 'UPPER +4m';
  }

  function renderPlacement() {
    const barEl = $('placebar'); if (!barEl) return;
    const pl = game.placing;
    document.body.classList.toggle('placing', !!pl);
    if (!pl) { barEl.classList.add('hidden'); barEl.innerHTML = ''; return; }
    barEl.classList.remove('hidden');
    const d = pl.def, s = game.state;
    let status;
    if (pl.valid) status = `<span class="ok">✓ VALID PLACEMENT</span>${pl.overlap ? ' · <span class="ov">⚠ OVERLAPPING — FREE PLACEMENT ALLOWS IT</span>' : ''}`;
    else status = `<span class="no">✕ ${esc((pl.reasons && pl.reasons.length ? pl.reasons : ['Cannot place here']).join(' · '))}</span>`;
    const deg = ((Math.round((pl.rot || 0) * 180 / Math.PI) % 360) + 360) % 360;
    barEl.className = pl.valid ? (pl.overlap ? 'warn' : 'valid') : 'invalid';
    barEl.innerHTML = `
      <div class="pb-top"><b>${pl.isNew ? 'PLACING' : 'MOVING'}: ${esc(d.name)}</b><span class="pb-pos">X ${pl.x.toFixed(1)} · Z ${pl.z.toFixed(1)} · ${deg}° · ${floorLabel(pl.level, s)}${pl.y ? ' · H ' + Number(pl.y).toFixed(2) : ''}</span></div>
      <div class="pb-state">${status} <span class="muted"> ${esc(d.desc || '')}</span></div>
      <div class="pb-row">
        <button data-action="pb-rot-l" title="Rotate -15°">⟲ 15°</button>
        <button data-action="pb-rot-r" title="Rotate +15°">⟳ 15°</button>
        ${d.heightAdjust ? '<button data-action="pb-h-up" title="Raise height (])">▲ H</button><button data-action="pb-h-dn" title="Lower height ([)">▼ H</button>' : ''}
        ${d.levelAccess || d.platform ? '' : `<button data-action="pb-level" class="${pl.level > 0 ? 'on' : ''}" title="Next floor (L)">LEVEL: ${pl.level === 0 ? 'GROUND' : (warehouseFloors(s) > 1 ? 'FLOOR ' + (pl.level + 1) : 'UPPER')}</button>`}
        <button data-action="pb-grid" class="${s.settings.gridSnap ? 'on' : ''}" title="Grid snapping (G)">GRID ${s.settings.gridSnap ? 'ON' : 'OFF'}</button>
        <button data-action="pb-free" class="${s.settings.freePlacement ? 'on' : ''}" title="Free placement (H)">FREE ${s.settings.freePlacement ? 'ON' : 'OFF'}</button>
        <span class="pb-cost">${pl.isNew ? '$' + d.price.toLocaleString() : 'MOVE · FREE'}</span>
        <button class="danger" data-action="pb-cancel">CANCEL (X)</button>
        <button class="gold" data-action="pb-confirm" ${pl.valid ? '' : 'disabled'}>CONFIRM (ENTER)</button>
      </div>
      <div class="pb-hint">Drag on screen to move · WASD pan · right-drag or Q/E orbit · wheel zoom · R rotate 15° · [ ] height · L level · G grid · H free placement · Enter confirm · X cancel · arrows nudge</div>`;
  }

  let selInfo = null;
  function renderSelection(info) {
    const c = $('selcard'); if (!c) return;
    if (info === undefined) info = selInfo;
    selInfo = info || null;
    if (!info) { c.classList.add('hidden'); c.innerHTML = ''; return; }
    const s = game.state, { item, def, staff, row } = info;
    if (!s.items.some((it) => it.uid === item.uid)) { c.classList.add('hidden'); return; }
    c.classList.remove('hidden');
    const lvl = item.levelUp || 1;
    const active = item.active !== false;
    const availStaff = (staff || []).filter((e) => isEmployeeAvailable(e, game.simTime)).length;
    const isBusiness = def.income > 0;
    const toggleable = def.staff > 0 || def.income > 0 || (def.bonus && Object.keys(def.bonus).length > 0);
    const upgCost = itemUpgradeCost(def, lvl);
    const sellVal = itemSellValue(def, lvl);
    const damagedLeft = Math.max(0, Math.ceil((item.damagedUntil || 0) - game.simTime));
    const statusTxt = !active ? '<span class="bad-t">PAUSED</span>' : damagedLeft > 0 ? `<span class="bad-t">DAMAGED ${damagedLeft}s</span>` : def.staff > 0 ? (availStaff >= def.staff ? `<span class="good-t">STAFFED ${availStaff}/${def.staff}</span>` : `<span class="warn-t">NEEDS STAFF ${availStaff}/${def.staff}</span>`) : '<span class="good-t">ACTIVE</span>';
    const shelfKey = STATION_STOCK[item.type] || null;
    const shelfMax = shelfCap(item, s.storeLevel || 0);
    const canRestock = !!shelfKey && active && (item.level || 0) === 0 && (item.shelf || 0) < shelfMax && (s.stock[shelfKey] || 0) >= 1;
    const cats = { weapons: 'Weapons', product: 'Product', other: 'Other business', rooms: 'Room', furniture: 'Furniture', structure: 'Build', security: 'Security' };
    c.innerHTML = `
      <div class="sel-head"><div><b>${esc(def.name)}</b><small>${esc(def.code || '')} · ${esc(cats[def.cat] || def.cat || 'Object')} · ${def.w} × ${def.d} m${def.unique ? ' · UNIQUE ROOM' : ''}</small></div><button class="x-btn" data-action="deselect" title="Deselect">✕</button></div>
      <p class="sel-desc">${esc(def.desc || '')}</p>
      <div class="sel-stats">
        <div><small>STATUS</small><b>${statusTxt}</b></div>
        ${isBusiness ? `<div><small>OUTPUT NOW</small><b>${row && row.income > 0 ? `<span class="good-t">+$${Math.round(row.income)}/min</span>` : '—'}</b></div><div><small>LEVEL</small><b>${lvl} / ${MAX_ITEM_LEVEL}</b></div>` : `<div><small>STAFF NEEDED</small><b>${def.staff || 0}</b></div>`}
        ${shelfKey ? `<div><small>SHELF STOCK</small><b class="${(item.shelf || 0) > 0 ? 'good-t' : 'bad-t'}">${item.shelf || 0} / ${shelfMax}</b></div>` : ''}
        <div><small>SELL VALUE</small><b class="gold-t">$${sellVal.toLocaleString()}</b></div>
      </div>
      ${staff && staff.length ? `<div class="muted" style="margin-bottom:7px">Crew here: ${staff.map((e) => esc(e.name) + (isEmployeeAvailable(e, game.simTime) ? '' : ' (away)')).join(', ')}</div>` : ''}
      <div class="sel-row">
        <button data-action="sel-move" data-id="${item.uid}" title="Pick up and move (M)">✥ MOVE</button>
        ${isBusiness ? `<button data-action="sel-upgrade" data-id="${item.uid}" ${lvl >= MAX_ITEM_LEVEL || !game.canPay(upgCost) ? 'disabled' : ''} title="+25% output per level">▲ UPGRADE <span>$${upgCost.toLocaleString()}</span></button>` : ''}
        ${toggleable ? `<button data-action="sel-toggle" data-id="${item.uid}">${active ? '❚❚ PAUSE' : '▶ RESUME'}</button>` : ''}
        ${shelfKey ? `<button data-action="shelf-restock" data-id="${item.uid}" ${canRestock ? '' : 'disabled'} title="Carry one crate from your stores to this shelf. Customers pay tips from shelf stock.">＋ CARRY STOCK 1</button>` : ''}
        <button class="danger" data-action="sel-sell" data-id="${item.uid}" title="Sell for 60% of value">SELL +$${sellVal.toLocaleString()}</button>
      </div>`;
  }

  function renderChrome() {
    const explore = game.mode === 'explore';
    document.body.classList.toggle('mode-build', !explore);
    document.body.classList.toggle('mode-explore', explore);
    const mb = $('btn-mode');
    if (mb) mb.innerHTML = `<span class="dot"></span><b>${explore ? 'EXPLORE' : 'BUILD'}</b><small>B</small>`;
    const nb = $('nav-build'); if (nb) nb.classList.toggle('on', !explore && !S.modal && S.tab === 'build');
    renderGuide();
    renderShop(true);
    renderPlacement();
    renderSelection();
  }

  function haptic(pattern) {
    try {
      if (!game.state || !game.state.settings.vibrate) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch (err) { /* ignore */ }
  }
  // Quick district travel strip for explore mode.
  function renderTravelBar() {
    const box = $('travelbar'); if (!box) return;
    const s = game.state;
    const show = game.mode === 'explore' && !S.modal && !s.pendingEnforcement;
    if (!show) { if (!box.classList.contains('hidden')) { box.classList.add('hidden'); S._travelKey = null; } return; }
    const pp = game.explorePos ? game.explorePos() : { x: game.player.pos.x, z: game.player.pos.z };
    let curId = 'underground', best = 1e9;
    for (const d of s.districts) { const dist = Math.hypot(d.travel.x - pp.x, d.travel.z - pp.z); if (dist < best) { best = dist; curId = d.id; } }
    const key = curId + '|' + s.districts.map((d) => d.id + Math.round(d.player)).join(',');
    if (S._travelKey === key) return;
    S._travelKey = key;
    box.classList.remove('hidden');
    box.innerHTML = s.districts.map((d) => `<button class="tb-btn ${d.id === curId ? 'on' : ''}" data-action="travel-hud" data-id="${d.id}" title="Travel to ${esc(d.name)}">${esc(d.code || d.name.slice(0, 3).toUpperCase())}</button>`).join('');
  }

  let saveFlashT = null;
  function showSaveFlash(at) {
    const el = $('saveflash'); if (!el) return;
    const d = new Date(at || Date.now());
    el.textContent = `SAVED ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    el.classList.remove('hidden'); el.classList.add('on');
    if (saveFlashT) clearTimeout(saveFlashT);
    saveFlashT = setTimeout(() => { el.classList.remove('on'); saveFlashT = setTimeout(() => el.classList.add('hidden'), 400); }, 1600);
  }

  function toast(msg, kind = 'info') {
    const box = $('toasts'); if (!box) return;
    while (box.children.length >= 4) box.removeChild(box.firstChild);
    const d = document.createElement('div');
    d.className = 'toast ' + esc(kind);
    d.textContent = msg;
    box.appendChild(d);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 320); }, 3000);
  }

  // =========================================================================
  // Modal framework
  // =========================================================================
  function openModal(name, arg = null) {
    S.modal = name; S.modalArg = arg; S.modalScroll = 0;
    $('modal-root').classList.remove('hidden');
    document.body.classList.add('modal-open');
    renderModal(false);
    renderChrome();
  }

  function closeModal(force = false) {
    const name = S.modal; if (!name) return;
    if (!force) {
      if (name === 'enforcement' || name === 'offline') return;
      if (name === 'welcome') { dismissWelcome(); return; }
    }
    if (name === 'welcome') { game.state.welcomeSeen = true; game.saveGame(true, true); }
    S.modal = null; S.modalArg = null;
    $('modal-root').classList.add('hidden');
    document.body.classList.remove('modal-open');
    if (name === 'settings') game.saveGame(true, true);
    renderChrome();
  }

  function renderModal(keepScroll = false) {
    const mr = $('modal-root');
    if (!S.modal) { mr.classList.add('hidden'); document.body.classList.remove('modal-open'); return; }
    const def = MODALS[S.modal];
    if (!def) { S.modal = null; mr.classList.add('hidden'); document.body.classList.remove('modal-open'); return; }
    const body = $('modal-body');
    const prev = keepScroll ? (body ? body.scrollTop : 0) : 0;
    $('modal-title').textContent = typeof def.title === 'function' ? def.title(S.modalArg) : def.title;
    body.innerHTML = def.render(S.modalArg);
    body.scrollTop = prev;
  }

  function refreshModal() {
    if (!S.modal) return;
    if (S.modal === 'enforcement' && !game.state.pendingEnforcement) { closeModal(true); return; }
    if (S.modal === 'welcome' || S.modal === 'offline') return;
    renderModal(true);
  }

  function dismissWelcome() {
    game.state.welcomeSeen = true;
    game.state.tutorial.dismissed = false;
    S.modal = null; S.modalArg = null;
    $('modal-root').classList.add('hidden'); document.body.classList.remove('modal-open');
    game.saveGame(true, true);
    renderChrome();
  }

  function statLine(label, val, cls = '') {
    return `<div class="stat-line"><span>${label}</span>${bar(val, cls)}<b>${Math.round(val)}</b></div>`;
  }

  // =========================================================================
  // GANG
  // =========================================================================
  function employeeStatusHtml(e) {
    const s = game.state;
    if (e.heistId) return '<span class="tag bad">ON HEIST</span>';
    if ((e.injuredUntil || 0) > game.simTime) return `<span class="tag warn">LAYING LOW ${Math.ceil(e.injuredUntil - game.simTime)}s</span>`;
    if ((e.detainedUntil || 0) > game.simTime) return `<span class="tag bad">DETAINED ${Math.ceil(e.detainedUntil - game.simTime)}s</span>`;
    const it = e.assignedTo ? s.items.find((i) => i.uid === e.assignedTo) : null;
    const d = it ? CATALOG_BY_ID[it.type] : null;
    if (d) return `<span class="tag good">AT ${esc(d.name.toUpperCase())}</span>`;
    return '<span class="tag">IDLE · AUTO-ASSIGN</span>';
  }

  function empCardHtml(e) {
    const s = game.state;
    const avail = isEmployeeAvailable(e, game.simTime);
    const rank = e.rank || 0;
    const next = rank + 1;
    const canRank = next < RANKS.length;
    const def = RANKS[Math.min(next, RANKS.length - 1)];
    const rankCost = Math.round(1200 * Math.pow(next + 1, 1.7));
    const xpOk = (e.xp || 0) >= 100;
    const tierOk = canRank && (def.reqTier || 0) <= s.tier;
    const promoteOk = canRank && xpOk && tierOk && game.canPay(rankCost);
    let promoteTip = 'Already at the highest rank.';
    if (canRank) {
      promoteTip = `Promote to ${def.name}: $${rankCost.toLocaleString()}, needs 100 XP (has ${Math.floor(e.xp || 0)})`;
      if ((def.reqTier || 0) > s.tier) promoteTip += `, requires ${PRESTIGE_TIERS[def.reqTier].name}`;
    }
    const riding = s.rideAlongId === e.id;
    return `<div class="card emp-card">
      <div class="emp-top">${avatarHtml(e)}<div class="emp-name"><b>${esc(e.name)}</b><div class="meta"><span class="rank-badge">${esc(RANKS[rank].badge)} · ${esc(RANKS[rank].name)}</span><span class="spec-badge" style="color:${SPEC_COLORS[e.spec] || '#aab'}">${esc(e.spec)}</span>${CREW_TRAITS[e.trait] ? `<span class="tag purple" title="${esc(CREW_TRAITS[e.trait].desc)}">${esc(CREW_TRAITS[e.trait].name.toUpperCase())}</span>` : ''}${employeeStatusHtml(e)}</div></div></div>
      <div class="emp-bars">${statLine('Efficiency', e.efficiency, '')}${statLine('Combat', e.combat, 'bad')}${statLine('Loyalty', e.loyalty, e.loyalty < 35 ? 'bad' : 'good')}${statLine('Morale', e.morale, e.morale < 35 ? 'bad' : 'blue')}</div>
      <div class="xp-wrap"><span>XP</span><div class="bar"><i style="width:${clamp(e.xp || 0, 0, 100)}%"></i></div><b>${Math.floor(e.xp || 0)}/100</b><span>· ${money(e.salary)}/day</span></div>
      <div class="row">
        <button class="btn sm" data-action="emp-raise" data-id="${e.id}" title="+12% salary · +8 morale · +10 loyalty">RAISE +12%</button>
        <button class="btn sm" data-action="emp-bonus" data-id="${e.id}" data-amt="1000" ${game.canPay(1000) ? '' : 'disabled'}>BONUS $1K</button>
        <button class="btn sm" data-action="emp-bonus" data-id="${e.id}" data-amt="5000" ${game.canPay(5000) ? '' : 'disabled'}>BONUS $5K</button>
        <button class="btn sm ${promoteOk ? 'gold' : ''}" data-action="emp-promote" data-id="${e.id}" ${promoteOk ? '' : 'disabled'} title="${esc(promoteTip)}">▲ PROMOTE${canRank ? ' $' + rankCost.toLocaleString() : ''}</button>
        <button class="btn sm ${riding ? 'on' : ''}" data-action="emp-ride" data-id="${e.id}" ${avail ? '' : 'disabled'} title="Sits in your passenger seat when you drive">${riding ? '★ RIDE-ALONG' : 'RIDE-ALONG'}</button>
        <button class="btn sm danger" data-action="emp-fire" data-id="${e.id}" ${e.heistId ? 'disabled' : ''} title="Fire · 2 days severance">FIRE</button>
      </div>
    </div>`;
  }

  function candCardHtml(c, i) {
    const afford = game.canPay(c.cost);
    return `<div class="card emp-card">
      <div class="emp-top">${avatarHtml(c)}<div class="emp-name"><b>${esc(c.name)}</b><div class="meta"><span class="rank-badge">RECRUIT</span><span class="spec-badge" style="color:${SPEC_COLORS[c.spec] || '#aab'}">${esc(c.spec)}</span>${CREW_TRAITS[c.trait] ? `<span class="tag purple" title="${esc(CREW_TRAITS[c.trait].desc)}">${esc(CREW_TRAITS[c.trait].name.toUpperCase())}</span>` : ''}</div></div><div style="text-align:right"><div class="gold-t" style="font-weight:800">$${c.cost.toLocaleString()}</div><small class="muted">signing fee</small></div></div>
      <div class="emp-bars">${statLine('Efficiency', c.efficiency, '')}${statLine('Combat', c.combat, 'bad')}${statLine('Loyalty', c.loyalty, c.loyalty < 35 ? 'bad' : 'good')}${statLine('Morale', c.morale, 'blue')}</div>
      <div class="row between"><small class="muted">Salary about ${money(c.salary)}/day · ${esc(c.spec)} specialist</small><button class="btn sm ${afford ? 'gold' : ''}" data-action="hire" data-idx="${i}" ${afford ? '' : 'disabled'}>${afford ? 'HIRE' : 'NEED ' + money(c.cost)}</button></div>
    </div>`;
  }

  function renderGang() {
    const s = game.state, f = fin();
    const emps = s.employees;
    const stations = f.breakdown.filter((b) => b.needed > 0);
    const staffed = stations.filter((b) => b.staff >= b.needed && b.active).length;
    return `<div class="grid3" style="margin-bottom:10px">
        <div class="card"><small class="muted">CREW</small><div class="big-num">${emps.length}</div><small class="muted">${emps.filter((e) => isEmployeeAvailable(e, game.simTime)).length} available now</small></div>
        <div class="card"><small class="muted">DAILY WAGES</small><div class="big-num gold-t">${money(f.wagesPerDay)}</div><small class="muted">Paid automatically from income</small></div>
        <div class="card"><small class="muted">WORKSTATIONS STAFFED</small><div class="big-num good-t">${staffed}/${stations.length}</div><small class="muted">New stations auto-assign free crew</small></div>
      </div>
      ${(() => {
        const claimed = (s.goals && s.goals.claimed) || [];
        const rows = GOALS.map((g) => {
          const prog = Math.min(g.target, goalProgress(s, g));
          const done = prog >= g.target, got = claimed.includes(g.id);
          return `<div class="row between" style="padding:5px 0;border-bottom:1px solid #1e232d"><div style="min-width:0;flex:1 1 auto"><b style="font-size:12px">${esc(g.name)}</b> <span class="muted">${esc(g.desc)}</span><div style="max-width:220px;margin-top:3px">${bar(g.target ? (prog / g.target) * 100 : 0, got || done ? 'good' : 'gold', 'thin')}</div></div><div class="row" style="flex:0 0 auto"><span class="muted">${prog}/${g.target >= 1000 ? g.target.toLocaleString() : g.target}</span><button class="btn sm ${done && !got ? 'gold' : ''}" data-action="goal-claim" data-id="${g.id}" ${got || !done ? 'disabled' : ''}>${got ? 'CLAIMED' : done ? `CLAIM ${money(g.reward)}` : money(g.reward)}</button></div></div>`;
        }).join('');
        const doneCount = GOALS.filter((g) => claimed.includes(g.id)).length;
        return `<h3 class="sec-h">GOALS <small>${doneCount}/${GOALS.length} claimed · small cash rewards for early milestones</small></h3><div class="card" style="margin-bottom:10px">${rows}</div>`;
      })()}
      ${(() => {
        const lvl = s.training || 0, maxed = lvl >= TRAINING.max, cost = trainingCost(lvl);
        const dp = game.defendPower();
        return `<h3 class="sec-h">HIDEOUT TRAINING <small>Raise defence power against rival crews and police raids</small></h3>
        <div class="card" style="margin-bottom:10px"><div class="row between"><div style="min-width:0;flex:1 1 auto"><b>Gang training · level ${lvl} / ${TRAINING.max}</b><div class="muted">Each level adds +${TRAINING.perCrew} defence power to every available crew member. Current defence power: <b class="gold-t">${dp.power}</b> (crew ${dp.crewPower} / security ${dp.security}).</div><div class="row" style="gap:3px;margin-top:4px">${Array.from({ length: TRAINING.max }, (_, i) => `<span style="width:20px;height:5px;border-radius:2px;background:${i < lvl ? 'var(--gold)' : '#252b37'}"></span>`).join('')}</div></div><button class="btn sm ${!maxed && game.canPay(cost) ? 'gold' : ''}" data-action="train-crew" ${maxed || !game.canPay(cost) ? 'disabled' : ''}>${maxed ? 'MAX LEVEL' : `TRAIN CREW · ${money(cost)}`}</button></div></div>`;
      })()}
      ${(() => {
        const sh = s.safehouseLevel || 0, shNext = SAFEHOUSE_UPGRADES[sh];
        const st = s.storeLevel || 0, stNext = STORE_UPGRADES[st];
        return `<h3 class="sec-h">HIDEOUT &amp; STORE UPGRADES <small>Spend cash to grow the crew and the shop floor</small></h3>
        <div class="grid2" style="margin-bottom:10px">
          <div class="card"><b>Safehouse · level ${sh} / ${SAFEHOUSE_UPGRADES.length}</b><div class="muted">Recruit openings: ${5 + sh}. Hurt crew recover ${sh * 12}% faster.${shNext ? ` Next: ${esc(shNext.name)} — ${esc(shNext.desc)}` : ' Fully upgraded.'}</div><button class="btn sm ${shNext && game.canPay(shNext.cost) ? 'gold' : ''}" data-action="safehouse-upgrade" ${!shNext || !game.canPay(shNext.cost) ? 'disabled' : ''}>${shNext ? `UPGRADE · ${money(shNext.cost)}` : 'MAX LEVEL'}</button></div>
          <div class="card"><b>Store floor · level ${st} / ${STORE_UPGRADES.length}</b><div class="muted">Shelf space: +${2 * st} at every shop. Customer patience: +${st * 15}%.${stNext ? ` Next: ${esc(stNext.name)} — ${esc(stNext.desc)}` : ' Fully upgraded.'}</div><button class="btn sm ${stNext && game.canPay(stNext.cost) ? 'gold' : ''}" data-action="store-upgrade" ${!stNext || !game.canPay(stNext.cost) ? 'disabled' : ''}>${stNext ? `UPGRADE · ${money(stNext.cost)}` : 'MAX LEVEL'}</button></div>
        </div>`;
      })()}
      <h3 class="sec-h">YOUR CREW <small>Every member physically walks, works and hauls in the 3D warehouse · traits change jobs, defence, tips and XP</small></h3>
      ${emps.length ? `<div class="grid2">${emps.map(empCardHtml).join('')}</div>` : '<div class="empty">No crew yet. Hire someone below.</div>'}
      <h3 class="sec-h">RECRUIT CANDIDATES <small>One candidate is replaced by a better one each day</small></h3>
      <div class="grid2">${s.candidates.map(candCardHtml).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn sm" data-action="refresh-candidates" ${game.canPay(500) ? '' : 'disabled'}>REFRESH CANDIDATES · $500</button><span class="muted">XP comes from heists and turf pushes. Promotions cost money and raise salary.</span></div>`;
  }

  // =========================================================================
  // HEISTS
  // =========================================================================
  function validHeistPlan() {
    const s = game.state;
    const mission = findMission(s, S.heist.missionId) || HEISTS[0];
    S.heist.missionId = mission.id;
    const diff = HEIST_DIFFICULTIES.find((d) => d.id === S.heist.diffId) || HEIST_DIFFICULTIES[1];
    S.heist.diffId = diff.id;
    const asg = S.heist.assignments;
    const seen = new Set();
    for (const r of mission.roles) {
      const id = asg[r];
      const e = id ? s.employees.find((x) => x.id === id) : null;
      if (!e || !isEmployeeAvailable(e, game.simTime) || seen.has(id)) delete asg[r]; else seen.add(id);
    }
    return { mission, diff, asg };
  }

  function renderHeists() {
    const s = game.state;
    const f = fin();
    const { mission, diff, asg } = validHeistPlan();
    const roomPlaced = s.items.some((it) => it.type === 'heist_room');
    const roomActive = s.items.some((it) => it.type === 'heist_room' && it.active !== false);
    const available = s.employees.filter((e) => isEmployeeAvailable(e, game.simTime));
    const usedIds = new Set(Object.values(asg));
    const chance = heistChance(s, mission, diff, asg, f);
    const prepCost = Math.round(mission.prep * diff.costMult);
    const gearOk = mission.gear.every((g) => (s.gear[g] || 0) >= 1);
    const rolesFilled = mission.roles.every((r) => asg[r]);
    const jail = s.jailUntil > game.simTime;
    const outCars = s.activeHeists.filter((h) => !h.resolved).length;
    const fleet = fleetSlots(s);
    const fleetOk = outCars < fleet;
    const activeContract = s.activeHeists.some((h) => !h.resolved && h.missionId === mission.id);
    const canLaunch = roomPlaced && roomActive && !s.pendingEnforcement && !jail && !activeContract && gearOk && rolesFilled && (mission.tier || 0) <= s.tier && game.canPay(prepCost) && fleetOk;
    let why = '';
    if (!roomPlaced) why = 'Place a Heist Planning Room first.';
    else if (!roomActive) why = 'The Heist Planning Room is paused. Resume it.';
    else if (s.pendingEnforcement) why = 'Resolve the police action first.';
    else if (activeContract) why = 'This contract is already out with a crew.';
    else if (jail) why = 'You are in custody.';
    else if ((mission.tier || 0) > s.tier) why = `Unlocks at ${PRESTIGE_TIERS[mission.tier].name}.`;
    else if (!rolesFilled) why = 'Assign crew to every role.';
    else if (!gearOk) why = 'Missing required gear.';
    else if (!game.canPay(prepCost)) why = `Need ${money(prepCost)} for prep and launch.`;
    else if (!fleetOk) why = fleet <= 1 ? 'The getaway car is out on a job. Wait for it to return, or upgrade the fleet in CARS.' : `All ${fleet} getaway cars are out on jobs. Wait for one to return, or add a car in CARS.`;

    const listHtml = HEISTS.map((m) => {
      const locked = (m.tier || 0) > s.tier;
      return `<button class="mission-item ${m.id === mission.id ? 'on' : ''} ${locked ? 'locked' : ''}" data-action="heist-select" data-id="${m.id}">
        <span class="mi-code" style="background:${m.color || '#888'}">${esc(m.code)}</span>
        <span style="min-width:0;flex:1 1 auto"><b>${esc(m.name)}</b><small>${locked ? `Locked · ${PRESTIGE_TIERS[m.tier].name}` : `${esc(m.cat)} · ${m.roles.length} crew · sec ${m.security}`}</small></span></button>`;
    }).join('');
    const contracts = s.contracts || [];
    const contractOut = new Set(s.activeHeists.filter((h) => !h.resolved).map((h) => h.missionId));
    const contractHtml = `<div class="shop-cat">CONTRACT BOARD · NEW JOBS EACH DAY</div>` + (contracts.length ? contracts.map((c) => `<button class="mission-item ${c.id === mission.id ? 'on' : ''}" data-action="heist-select" data-id="${c.id}">
        <span class="mi-code" style="background:${c.color || '#888'}">${esc(c.code)}</span>
        <span style="min-width:0;flex:1 1 auto"><b>${esc(c.name)}</b><small>${contractOut.has(c.id) ? 'OUT WITH CREW · ' : ''}${esc(c.cat)} · ${c.roles.length} crew · sec ${c.security} · ${money(c.reward[0])} – ${money(c.reward[1])}</small></span></button>`).join('') : '<div class="empty">No contracts left today. New jobs arrive on the next day.</div>');
    const gcar = game.getawayCarDef();
    const armorPct = Math.min(15, (gcar.armor || 0) * 5);

    const roleRows = mission.roles.map((role) => {
      const pref = HEIST_ROLES[role] ? HEIST_ROLES[role].spec : '';
      const current = asg[role] || '';
      const opts = available.filter((e) => !usedIds.has(e.id) || e.id === current).map((e) => {
        const match = e.spec === pref || (role === 'Muscle' && e.spec === 'Weapons');
        return `<option value="${e.id}" ${current === e.id ? 'selected' : ''}>${esc(e.name)} · ${esc(e.spec)} · EFF ${Math.round(e.efficiency)} / CBT ${Math.round(e.combat)} / L${e.rank || 0}${match ? ' ★' : ''}</option>`;
      }).join('');
      const chosen = current ? s.employees.find((e) => e.id === current) : null;
      const matched = chosen && (chosen.spec === pref || (role === 'Muscle' && chosen.spec === 'Weapons'));
      return `<div class="role-row"><label title="${esc(HEIST_ROLES[role] ? HEIST_ROLES[role].desc : '')}">${esc(role)}</label>
        <select class="input" data-action="heist-assign" data-role="${esc(role)}"><option value="">— Pick crew (best: ${esc(pref)}) —</option>${opts}</select>
        <span class="rp">${chosen ? (matched ? '<span class="good-t">★ MATCH</span>' : '<span class="muted">OFF-SPEC</span>') : '—'}</span></div>`;
    }).join('');

    const gearHtml = mission.gear.map((g) => {
      const have = s.gear[g] || 0;
      return `<span class="gear-pill ${have >= 1 ? 'ok' : 'miss'}">${have >= 1 ? '✓' : '✕'} ${esc(GEAR[g].name)} · have ${have}</span>`;
    }).join('');

    const diffHtml = HEIST_DIFFICULTIES.map((d) => `<button class="diff-btn ${d.id === diff.id ? 'on' : ''}" data-action="heist-diff" data-id="${d.id}"><b>${esc(d.name)}</b><small>${esc(d.desc)}</small></button>`).join('');
    const chanceCls = chance >= 65 ? 'good-t' : chance >= 40 ? 'gold-t' : 'bad-t';

    const activeHtml = s.activeHeists.filter((h) => !h.resolved).map((h) => {
      const m = findMission(s, h.missionId) || { name: 'Contract' };
      const rem = Math.max(0, h.endsAt - Date.now());
      const total = Math.max(1, h.endsAt - h.startedAt);
      const pct = clamp(100 - (rem / total) * 100, 0, 100);
      const names = (h.crewIds || []).map((id) => { const e = s.employees.find((x) => x.id === id); return e ? e.name : '?'; }).join(', ');
      return `<div class="card" style="margin-bottom:6px"><div class="row between"><div><b>${esc(m.name)}</b> <span class="tag blue">${esc((HEIST_DIFFICULTIES.find((d) => d.id === h.diffId) || diff).name.toUpperCase())}</span></div><span class="gold-t" style="font-weight:800">${durStr(rem / 1000)} left</span></div><div class="muted" style="margin:3px 0">Crew: ${esc(names)} · ${h.chance}% chance</div>${bar(pct, '')}<div class="row" style="margin-top:6px"><button class="btn sm gold" data-action="watch-heist" data-id="${h.id}">▶ WATCH LIVE</button></div></div>`;
    }).join('');

    return `
      ${!roomPlaced ? `<div class="banner bad"><span>You need a <b>Heist Planning Room</b> in the warehouse before you can plan jobs. Buy it in the shop and place it anywhere.</span><button class="btn sm gold" data-action="goto-shop" data-tab="rooms">OPEN ROOMS SHOP</button></div>` : ''}
      ${roomPlaced && !roomActive ? `<div class="banner bad"><span>The <b>Heist Planning Room</b> is paused. Select it and press RESUME.</span></div>` : ''}
      ${s.activeHeists.some((h) => !h.resolved) ? `<h3 class="sec-h">ACTIVE HEISTS <small>Crew members have physically left the warehouse</small></h3>${activeHtml}` : ''}
      <div class="heist-layout">
        <div class="mission-list">${contractHtml}${listHtml}</div>
        <div class="mission-detail">
          <div class="m-cat">${esc(mission.cat)} · TIER ${(mission.tier || 0) + 1}</div>
          <h4>${esc(mission.name)}</h4>
          <p class="muted" style="margin:0 0 8px">${esc(mission.desc)}</p>
          <div class="row" style="margin-bottom:6px"><span class="tag ${mission.security >= 4 ? 'bad' : mission.security >= 3 ? 'warn' : 'gold'}">SECURITY ${mission.security}/5</span><span class="tag">${mission.roles.length} ROLES</span><span class="tag gold">REWARD ${money(mission.reward[0])} – ${money(mission.reward[1])}</span><span class="tag blue">${mission.duration}s</span></div>
          <h3 class="sec-h" style="margin-top:8px">CREW ASSIGNMENT <small>${available.length} available · ★ = specialization match</small></h3>
          ${roleRows}
          <div class="row" style="margin-top:6px"><button class="btn sm" data-action="heist-autofill" ${available.length ? '' : 'disabled'}>AUTO-FILL BEST CREW</button><button class="btn sm" data-action="heist-clear" ${Object.keys(asg).length ? '' : 'disabled'}>CLEAR</button></div>
          <h3 class="sec-h" style="margin-top:10px">DIFFICULTY</h3>
          <div class="diff-row">${diffHtml}</div>
          <h3 class="sec-h" style="margin-top:8px">REQUIRED GEAR <small>Consumed on launch</small></h3>
          <div class="gear-need">${gearHtml}</div>
          <div class="chance-box"><div class="cb-num ${chanceCls}">${chance}%</div><div class="cb-info"><b>Estimated success chance.</b> Based on crew stats, role matches, rank XP, best vehicle (+${bestVehicleHeistBonus(s)}), reputation, room bonuses and mission security. A failed roll can still bring a partial payout (10% band).<br>Prep + launch cost: <b class="gold-t">${money(prepCost)}</b> · Heat on success: <b>${Math.round(mission.heat * diff.heatMult * 0.9 * heatGainMult(s))}</b><br>Getaway fleet: <b>${outCars}/${fleet}</b> cars out · fastest car <b>${esc(gcar.def.name)}</b> · return-chase escape chance <b>${Math.round(heistEscapeChance(s, diff, Object.values(asg)) * 100)}%</b> · a caught car loses <b>${15 - armorPct}%</b> of the take (15% base, car armor −${armorPct}%).</div></div>
          <div class="row between">
            <button class="btn gold" style="padding:10px 22px;font-size:13px" data-action="heist-launch" ${canLaunch ? '' : 'disabled'}>▶ LAUNCH HEIST · ${money(prepCost)}</button>
            <span class="muted">${canLaunch ? 'Crew will walk out of the warehouse.' : esc(why)}</span>
          </div>
        </div>
      </div>`;
  }

  // =========================================================================
  // CITY + RIVALS
  // =========================================================================
  function trafficInfo() {
    const hour = (game.clockMin / 60) % 24;
    const wet = game.weather === 'rain' || game.weather === 'storm';
    const period = hour >= 17 && hour < 23 ? 'Evening rush — more customers' : (hour >= 23 || hour < 6) ? 'Late night — few customers' : 'Daytime — normal customer flow';
    return `${period}${wet ? ' · Rain — fewer customers on the street' : ''} · ${clockStr(game.clockMin)}`;
  }

  function renderCity() {
    const s = game.state, f = fin();
    const w = wantedInfo(s.heat);
    const pushCost = 1000 + s.tier * 400;
    const avail = s.employees.filter((e) => isEmployeeAvailable(e, game.simTime)).length;
    const cards = s.districts.map((d) => {
      const rival = d.rivalId ? s.rivals.find((r) => r.id === d.rivalId) : null;
      const rivalDef = d.rivalId ? RIVALS_BY_ID[d.rivalId] : null;
      const neutral = Math.max(0, 100 - d.player - d.rival);
      const lead = d.player >= 60 && d.player > d.rival;
      const rlead = d.rival >= 70 && d.rival > d.player;
      const tag = d.id === 'underground' ? '<span class="tag gold">HOME TURF</span>' : lead ? '<span class="tag good">YOUR TERRITORY</span>' : rlead ? '<span class="tag bad">RIVAL STRONGHOLD</span>' : d.player > d.rival ? '<span class="tag blue">YOU LEAD</span>' : '<span class="tag warn">CONTESTED</span>';
      const cd = 20 - (game.simTime - (d.lastPushAt ?? -999));
      const truceCost = game.rivalTruceCost(d.id);
      const truceCd = 30 - (game.simTime - (d.lastTruceAt ?? -999));
      const copCd = 45 - (game.simTime - (d.lastCopCallAt ?? -999));
      const sabLeft = Math.max(0, Math.ceil((d.sabotageUntil || 0) - game.simTime));
      const sabCd = 60 - (game.simTime - (d.lastSabotageAt ?? -999));
      const sabCost = game.sabotageCost(d.id);
      const grudge = rival ? Math.round(rival.grudge || 0) : 0;
      const perkOn = d.perk ? hasPerk(s, d.id) : false;
      const disabledPush = d.id === 'underground' || cd > 0 || avail === 0 || !game.canPay(pushCost) || !!s.pendingEnforcement;
      let pushLabel = `PUSH TURF · $${pushCost.toLocaleString()}`;
      if (d.id === 'underground') pushLabel = 'YOUR HOME BASE';
      else if (cd > 0) pushLabel = `COOLDOWN ${Math.ceil(cd)}s`;
      else if (!avail) pushLabel = 'NO CREW AVAILABLE';
      else if (!game.canPay(pushCost)) pushLabel = `NEED ${money(pushCost)}`;
      return `<div class="card district-card">
        <h4>${esc(d.name)} ${tag}</h4>
        <div class="terr-bar"><div class="tp" style="width:${d.player}%"></div><div class="tr" style="width:${d.rival}%"></div><div class="tn"></div></div>
        <div class="row between" style="font-size:11px;font-weight:800"><span class="gold-t">YOU ${Math.round(d.player)}%</span><span style="color:var(--crimson2)">${rivalDef ? esc(rivalDef.name) + ' ' : 'NO RIVAL '}${Math.round(d.rival)}%</span><span class="muted">${Math.round(neutral)}% neutral</span></div>
        <p>${esc(d.desc)}</p>
        ${rivalDef ? `<div class="muted">Boss: <b class="gold-t">${esc(rivalDef.boss)}</b> · Rival power ${rival ? Math.round(rival.power) : '—'}/100 · Strength ×${Number(d.strength || 1).toFixed(2)} · Grudge ${grudge}/100 · Relation ${rival ? Math.round(rival.relation) : '—'}</div>` : ''}
        <div class="muted">Turf payout: <b class="gold-t">${money(d.income || 0)}/min</b> while you control this district (50%+ and ahead of the rival). Stronger rival crews are harder to push out.</div>
        ${d.perk ? `<div class="muted">District perk: <b class="${perkOn ? 'good-t' : ''}">${esc(d.perk.label)}</b> — ${esc(d.perk.desc)} ${perkOn ? '<span class="tag good">ACTIVE</span>' : '<span class="tag">LOCKED · control 50%+ and lead</span>'}${sabLeft > 0 ? ` · <span class="gold-t">Sabotage active ${sabLeft}s</span>` : ''}</div>` : ''}
        <div class="row" style="margin-top:3px">
          <button class="btn sm gold" data-action="travel" data-id="${d.id}">TRAVEL HERE</button>
          <button class="btn sm" data-action="push-turf" data-id="${d.id}" ${disabledPush ? 'disabled' : ''} title="Send up to 4 crew to push for control. Costs 5 heat on success, 7 on failure.">${esc(pushLabel)}</button>
          ${d.id !== 'underground' ? `<button class="btn sm" data-action="pay-rival" data-id="${d.id}" ${truceCd > 0 || !game.canPay(truceCost) ? 'disabled' : ''} title="Pay the rival crew to pull back from this district.">PAY OFF · ${money(truceCost)}${truceCd > 0 ? ` (${Math.ceil(truceCd)}s)` : ''}</button><button class="btn sm" data-action="cop-rival" data-id="${d.id}" ${copCd > 0 ? 'disabled' : ''} title="Call in an anonymous tip on the rival crew (snitching costs 1 respected).">CALL POLICE${copCd > 0 ? ` (${Math.ceil(copCd)}s)` : ''}</button><button class="btn sm" data-action="sabotage" data-id="${d.id}" ${sabLeft > 0 || sabCd > 0 || !game.canPay(sabCost) || d.rival < 4 ? 'disabled' : ''} title="Spend cash to cut rival strength by 30% for 120s. Raises rival grudge.">${sabLeft > 0 ? `SABOTAGE ACTIVE ${sabLeft}s` : sabCd > 0 ? `SABOTAGE (${Math.ceil(sabCd)}s)` : `SABOTAGE · ${money(sabCost)}`}</button>` : ''}
          <span class="muted">${d.id === 'underground' ? 'Warehouse + tunnels' : '5% income bonus for each district you lead'}</span>
        </div>
      </div>`;
    }).join('');
    const rivals = s.rivals.map((r) => `<div class="card"><div class="row between"><b>${esc(r.name)}</b><span class="muted">Power ${Math.round(r.power)}/100</span></div><div class="muted" style="margin-bottom:3px">Boss ${esc(r.boss)} · aggression ${Math.round(r.aggression * 100)}%</div>${bar(r.power, 'bad')}<div class="row between" style="margin-top:4px"><span class="muted">Grudge ${Math.round(r.grudge || 0)}/100</span><span class="muted">High grudge: stronger attacks and more raids on your turf</span></div>${bar(r.grudge || 0, 'bad', 'thin')}<div class="muted" style="margin-top:4px">${esc(r.desc)}</div></div>`).join('');
    return `
      <div class="banner"><span><b>Streets right now:</b> ${esc(trafficInfo())}</span></div>
      <div class="grid4" style="margin-bottom:9px">
        <div class="card"><small class="muted">HEAT</small><div class="big-num ${w.level >= 4 ? 'bad-t' : w.level >= 2 ? 'warn-t' : 'gold-t'}">${Math.round(s.heat)} / 150</div>${bar((s.heat / 150) * 100, w.level >= 4 ? 'bad' : '')}<small class="muted">W${w.level} ${WANTED_LABELS[w.level]} · next at ${HEAT_THRESHOLDS[Math.min(5, w.level + 1)]}</small></div>
        <div class="card"><small class="muted">TURF BONUS</small><div class="big-num good-t">+${Math.round(f.turfBonus * 100)}%</div><small class="muted">${f.turf.length} district${f.turf.length === 1 ? '' : 's'} under your control · <b class="gold-t">${money(f.turfIncome || 0)}/min</b> turf payout</small></div>
        <div class="card"><small class="muted">FEARED / RESPECTED</small><div class="big-num">${Math.round(s.rep.feared)} / ${Math.round(s.rep.respected)}</div><small class="muted">Connected ${Math.round(s.rep.connected)} · Flashy ${Math.round(s.rep.flashy)}</small></div>
        <div class="card"><small class="muted">ACTIVE EFFECTS</small><div style="font-size:12px;line-height:1.5">${s.protectionUntil > game.simTime ? `<span class="good-t">Protection ${Math.ceil(s.protectionUntil - game.simTime)}s</span>` : '<span class="muted">No protection</span>'}<br>${s.warningUntil > game.simTime ? `<span class="blue-t">Police intel ${Math.ceil(s.warningUntil - game.simTime)}s</span>` : '<span class="muted">No intel warning</span>'}<br>${s.investigationDelayUntil > game.simTime ? `<span class="gold-t">Enforcement delayed ${Math.ceil(s.investigationDelayUntil - game.simTime)}s</span>` : '<span class="muted">No delay active</span>'}</div></div>
      </div>
      <h3 class="sec-h">DISTRICTS OF VESPER CITY <small>Travel or drive out of the gate · a rival beacon and crew stand in each district near the arrival point · press E near them or use PUSH TURF</small></h3>
      <div class="grid2">${cards}</div>
      <h3 class="sec-h">RIVAL EMPIRES <small>Rivals grow every 30 seconds · hit their districts to push them back</small></h3>
      <div class="grid2">${rivals}</div>`;
  }

  // =========================================================================
  // VEHICLES
  // =========================================================================
  function vehBar(label, val, max, cls = '') {
    return `<div class="veh-stat"><span>${label}</span>${bar(clamp((val / max) * 100, 0, 100), cls, 'thin')}<b>${typeof val === 'number' ? Math.round(val) : val}</b></div>`;
  }

  function renderVehicles() {
    const s = game.state;
    const ride = s.rideAlongId ? s.employees.find((e) => e.id === s.rideAlongId) : null;
    const dealer = VEHICLES.filter((v) => v.price > 0).map((v) => {
      const owned = s.vehicles.filter((x) => x.type === v.id).length;
      const afford = game.canPay(v.price);
      return `<div class="card veh-card">
        <h4>${esc(v.name)} ${owned ? `<span class="tag good">OWNED ×${owned}</span>` : ''}</h4>
        <small class="muted" style="margin-top:-4px">${esc(v.class)} · ${esc(v.maker)}</small>
        ${vehBar('Speed', v.speed, 36, '')}${vehBar('Accel', v.accel, 17, 'blue')}${vehBar('Handling', v.handling, 3.4, 'good')}${vehBar('Heist +', v.heistBonus, 5, 'bad')}
        <p class="muted" style="margin:2px 0">${esc(v.desc)}</p>
        <div class="row between"><b class="gold-t">${money(v.price)}</b><button class="btn sm ${afford ? 'gold' : ''}" data-action="veh-buy" data-id="${v.id}" ${afford ? '' : 'disabled'}>${afford ? 'BUY' : 'NEED ' + money(v.price)}</button></div>
      </div>`;
    }).join('');
    const garage = s.vehicles.map((v) => {
      const def = VEHICLE_BY_ID[v.type] || VEHICLE_BY_ID.starter;
      const driving = game.player.inVehicle === v.id;
      const ups = VEHICLE_UPGRADES.map((u) => {
        const lvl = (v.upgrades && v.upgrades[u.id]) || 0;
        const cost = u.baseCost * (lvl + 1);
        const maxed = lvl >= MAX_UPGRADE_LEVEL;
        return `<div class="row between"><div style="min-width:0;flex:1 1 auto"><b style="font-size:11.5px;letter-spacing:0.6px">${esc(u.name)}</b><div class="muted" style="font-size:10.5px">${esc(u.desc)}</div><div class="row" style="gap:3px;margin-top:2px">${[1, 2, 3].map((n) => `<span style="width:22px;height:4px;border-radius:2px;background:${n <= lvl ? 'var(--gold)' : '#252b37'}"></span>`).join('')}</div></div><button class="btn sm" data-action="veh-upgrade" data-id="${v.id}" data-key="${u.id}" ${maxed || !game.canPay(cost) ? 'disabled' : ''}>${maxed ? 'MAX' : 'LV ' + (lvl + 1) + ' · ' + money(cost)}</button></div>`;
      }).join('');
      const val = Math.round(def.price * 0.45 + Object.values(v.upgrades || {}).reduce((a, b) => a + b, 0) * 800);
      return `<div class="card veh-card">
        <h4>${esc(def.name)} <span class="tag ${driving ? 'good' : 'blue'}">${driving ? 'DRIVING NOW' : 'IN GARAGE'}</span></h4>
        ${vehBar('Speed', def.speed * (1 + 0.1 * ((v.upgrades && v.upgrades.engine) || 0)), 44, '')}${vehBar('Accel', def.accel * (1 + 0.08 * ((v.upgrades && v.upgrades.engine) || 0) + 0.12 * ((v.upgrades && v.upgrades.turbo) || 0)), 24, 'blue')}${vehBar('Handling', def.handling * (1 + 0.1 * ((v.upgrades && v.upgrades.tires) || 0)), 4.2, 'good')}${vehBar('Heist +', (def.heistBonus || 0) + ((v.upgrades && v.upgrades.armor) || 0), 8, 'bad')}
        <div class="muted" style="margin:2px 0 4px">Heist bonus uses your best car automatically</div>
        <div class="stack" style="gap:5px">${ups}</div>
        <div class="row" style="margin-top:5px"><span class="muted">PAINT · $3,000</span>${VEHICLE_PAINTS.map((p) => `<button class="swatch ${v.color === p.hex ? 'on' : ''}" style="background:${p.hex}" data-action="veh-paint" data-id="${v.id}" data-hex="${p.hex}" title="${esc(p.name)}"></button>`).join('')}</div>
        <div class="row" style="margin-top:3px">
          <button class="btn sm gold" data-action="veh-drive" data-id="${v.id}" ${s.pendingEnforcement || s.jailUntil > game.simTime ? 'disabled' : ''}>▶ DRIVE NOW</button>
          <button class="btn sm" data-action="veh-summon" data-id="${v.id}" title="Park at the loading dock">SUMMON TO DOCK</button>
          <button class="btn sm danger" data-action="veh-sell" data-id="${v.id}" title="Sell for $${val.toLocaleString()}">SELL +${money(val)}</button>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="banner ${ride ? 'ok' : ''}"><span>${ride ? `Passenger seat: <b>${esc(ride.name)}</b> rides along when you drive.` : 'Pick a crew member in GANG and press RIDE-ALONG to make them your passenger.'}</span>${ride ? `<button class="btn sm" data-action="emp-ride" data-id="${ride.id}">CLEAR PASSENGER</button>` : ''}</div>
      ${(() => {
        const lvl = s.fleetLevel || 0, slots = fleetSlots(s), maxed = lvl >= FLEET_MAX_LEVEL, cost = fleetUpgradeCost(s);
        const g = game.getawayCarDef();
        return `<h3 class="sec-h">GETAWAY FLEET <small>Each car lets one more heist run at the same time</small></h3>
        <div class="card" style="margin-bottom:9px"><div class="row between"><div style="min-width:0;flex:1 1 auto"><b>Heist cars: ${slots} / ${FLEET_UPGRADES.length}</b><div class="muted">The fastest car in your garage is used for every job: <b class="gold-t">${esc(g.def.name)}</b> (speed ${g.def.speed}). A faster car escapes police chases on the way home more often.</div></div><button class="btn sm ${!maxed && game.canPay(cost) ? 'gold' : ''}" data-action="fleet-upgrade" ${maxed || !game.canPay(cost) ? 'disabled' : ''}>${maxed ? 'MAX CARS' : `ADD GETAWAY CAR · ${money(cost)}`}</button></div></div>`;
      })()}
      <h3 class="sec-h">YOUR GARAGE <small>Every car is a real drivable 3D model · press DRIVE NOW to get in</small></h3>
      ${s.vehicles.length ? `<div class="grid2">${garage}</div>` : '<div class="empty">No vehicles yet.</div>'}
      <h3 class="sec-h">DEALERSHIP <small>New cars are delivered to the yard beside the warehouse</small></h3>
      <div class="grid2">${dealer}</div>`;
  }

  // =========================================================================
  // INFLUENCE / OFFICIALS
  // =========================================================================
  function renderInfluence() {
    const s = game.state, f = fin();
    const lockedCount = s.officials.filter((o) => !o.known).length;
    const sorted = [...s.officials].sort((a, b) => (Number(b.known) - Number(a.known)) || ((a.rank || 0) - (b.rank || 0)));
    const cards = sorted.map((o) => {
      if (!o.known) {
        return `<div class="card off-card" style="opacity:.6"><div class="off-top"><div class="avatar">?</div><div class="emp-name"><b>Unknown Contact</b><div class="meta"><span class="tag">LOCKED</span><span class="tag purple">${(o.tier || 0) >= 1 ? 'HIGHER PRESTIGE' : 'POLITICAL CONNECTION'}</span></div><div class="muted" style="margin-top:3px">Unlock with the Political Connection favor or by reaching ${PRESTIGE_TIERS[Math.min(PRESTIGE_TIERS.length - 1, (o.tier || 0) + 1)].name}.</div></div></div></div>`;
      }
      const cd = 35 - (game.simTime - (o.lastFavorAt ?? -999));
      const canGift = game.canPay(GIFT_COST);
      const favBtns = o.favors.map((key) => {
        const fav = FAVORS[key];
        let disabled = false, why = '';
        if (!o.recruited && o.relationship < 24) { disabled = true; why = 'Needs 24% relationship'; }
        else if (cd > 0) { disabled = true; why = `Cooldown ${Math.ceil(cd)}s`; }
        else if (s.influence < fav.cost) { disabled = true; why = `Need ${fav.cost} influence`; }
        else if (key === 'connect' && lockedCount === 0) { disabled = true; why = 'All contacts known'; }
        else if (key === 'protect' && s.protectionUntil > game.simTime) { disabled = true; why = 'Already active'; }
        const odds = game.favorOdds(o, key);
        return `<button class="fav-btn" data-action="favor" data-id="${o.id}" data-key="${key}" ${disabled ? 'disabled' : ''} title="${esc(why || fav.desc)}"><b>${fav.icon} ${esc(fav.name)} <span class="fc">· ${fav.cost} INF</span></b><small>${esc(fav.desc)} · <b class="good-t">Accept ${Math.round(odds.accept * 100)}%</b> · <b class="bad-t">Betray ${Math.round(odds.betray * 100)}%</b>${disabled ? ' · ' + esc(why) : ''}</small></button>`;
      }).join('');
      const rel = clamp(o.relationship, 0, 100);
      return `<div class="card off-card">
        <div class="off-top"><div class="avatar">${esc(initials(o.name))}</div><div class="emp-name"><b>${esc(o.name)}</b><div class="meta"><span class="tag gold">${esc(o.role)}</span><span class="tag">${esc(o.personality)}</span>${o.recruited ? '<span class="tag good">LOYAL ALLY · +1 INF/DAY</span>' : ''}${o.lastAction === 'betrayed' ? '<span class="tag bad">BETRAYED YOU</span>' : ''}${o.lastAction === 'refused' ? '<span class="tag warn">REFUSED</span>' : ''}</div><div class="muted" style="margin-top:3px">${esc(o.bio)}</div></div><div style="text-align:right;flex:0 0 auto"><div class="gold-t" style="font-weight:800;font-size:16px">${Math.round(rel)}%</div><small class="muted">relationship</small></div></div>
        ${bar(rel, rel >= 70 ? 'good' : rel >= 35 ? '' : 'bad')}
        <div class="grid2" style="gap:0 14px;margin-top:3px">${statLine('Corruption', o.corruption, 'bad')}${statLine('Influence', o.influence, 'purple')}${statLine('Loyalty', o.loyalty, 'good')}${statLine('Betray risk', o.risk, 'bad')}</div>
        <div class="row between"><span class="muted">Suspicion ${Math.round(o.suspicion || 0)}% · ${cd > 0 ? `next favor in ${Math.ceil(cd)}s` : 'ready for a favor'}</span><button class="btn sm ${canGift ? 'gold' : ''}" data-action="gift" data-id="${o.id}" ${canGift ? '' : 'disabled'} title="Gift raises relationship and lowers suspicion">🎁 GIFT · ${money(GIFT_COST)}</button></div>
        <div class="fav-row">${favBtns}</div>
      </div>`;
    }).join('');
    return `
      <div class="grid4" style="margin-bottom:9px">
        <div class="card"><small class="muted">INFLUENCE</small><div class="big-num" style="color:#b79bff">${Math.floor(s.influence)}</div><small class="muted">Spent on favors · earn from prestige rooms and loyal allies</small></div>
        <div class="card"><small class="muted">COURT FAVORS</small><div class="big-num gold-t">${s.courtFavor || 0} / 3</div><small class="muted">Used in court to weaken or dismiss a case</small></div>
        <div class="card"><small class="muted">PROTECTION</small><div class="big-num ${s.protectionUntil > game.simTime ? 'good-t' : 'muted'}">${s.protectionUntil > game.simTime ? Math.ceil(s.protectionUntil - game.simTime) + 's' : 'NONE'}</div><small class="muted">No inspections or raids while active</small></div>
        <div class="card"><small class="muted">GIFTS SENT · BRIBES</small><div class="big-num">${s.stats.bribes || 0} bribes</div><small class="muted">Influence earning rate: +${(f.bonuses.influencePerDay || 0) + s.officials.filter((o) => o.recruited).length} per day</small></div>
      </div>
      <div class="banner"><span><b>How influence works:</b> favors cost influence. Each official can <b class="good-t">accept</b>, <b class="warn-t">refuse</b> (influence is still spent) or <b class="bad-t">betray</b> you (heat +8 and police arrive faster). Higher relationship, loyalty and recruitment improve the odds. Gifts cost ${money(GIFT_COST)}.</span></div>
      <div class="grid2">${cards}</div>`;
  }

  // =========================================================================
  // PRESTIGE
  // =========================================================================
  function renderPrestige() {
    const s = game.state, f = fin();
    const cur = PRESTIGE_TIERS[s.tier] || PRESTIGE_TIERS[0];
    const nextIdx = s.tier + 1;
    const next = PRESTIGE_TIERS[nextIdx] || null;
    const gain = f.gain;
    const pool = (s.prestigePoints || 0) + gain;
    const can = !!next && pool >= next.pp;
    const tiers = PRESTIGE_TIERS.map((t, i) => {
      const cls = i === s.tier ? 'cur' : i < s.tier ? 'done' : i === nextIdx ? 'next' : '';
      const stateTxt = i === s.tier ? '<span class="tag gold">CURRENT</span>' : i < s.tier ? '<span class="tag good">PASSED</span>' : '';
      return `<div class="tier-row ${cls}"><div class="t-num">${i + 1}</div><div style="min-width:0;flex:1 1 auto"><b>${esc(t.name)} ${stateTxt}</b><small>Income ×${t.mult} · crew efficiency ×${t.eff} · start cash ${money(t.startCash)} · ${esc(t.desc)}</small></div><div class="t-pts">${t.pp} PP</div></div>`;
    }).join('');
    const nextLine = next ? (can ? `You can prestige now. ${next.name} unlocks: higher multipliers, new rooms and heists, and ${'$' + next.startCash.toLocaleString()} starting cash.` : `You need <b class="gold-t">${next.pp} PP</b> total. This run is worth <b class="gold-t">${gain} PP</b>, so you would have <b>${pool} PP</b> — ${next.pp - pool} short.`) : 'You hold the highest title: Underworld Legend.';
    return `
      <div class="grid4" style="margin-bottom:9px">
        <div class="card" style="border-top:3px solid ${cur.accent || '#c8102e'}"><small class="muted">CURRENT TIER ${s.tier + 1}/10</small><div class="big-num" style="color:${cur.accent || 'var(--gold)'}">${esc(cur.name)}</div><small class="muted">${esc(cur.desc)}</small></div>
        <div class="card"><small class="muted">PRESTIGE POINTS</small><div class="big-num gold-t">${Math.floor(s.prestigePoints || 0)} PP</div><small class="muted">+${gain} PP available from this run</small></div>
        <div class="card"><small class="muted">NEXT TIER</small><div class="big-num">${next ? esc(next.name) : 'MAX'}</div><small class="muted">${next ? `Needs ${next.pp} PP total` : 'Every title earned'}</small></div>
        <div class="card"><small class="muted">EMPIRE VALUE</small><div class="big-num good-t">${money(f.empireValue)}</div><small class="muted">Business ${money(f.businessValue)} · stock ${money(f.stockValue)}</small></div>
      </div>
      ${next ? `<div class="banner ${can ? 'ok' : ''}"><span>${nextLine}</span></div><div class="grid2" style="margin-bottom:10px"><div class="card"><b class="gold-t">RESETS ON PRESTIGE</b><div class="muted" style="line-height:1.5;margin-top:3px">Warehouse property, floors, objects and expansions · crew and candidates · cash and bank (replaced by ${'$' + next.startCash.toLocaleString()}) · vehicles (starter sedan only) · stock, gear, heat, rivals and districts · heists in progress</div></div><div class="card"><b class="good-t">STAYS WITH YOU</b><div class="muted" style="line-height:1.5;margin-top:3px">Prestige tier and leftover PP · your 10% stronger organization · official relationships and allies · reputation · settings · saved layouts and lifetime earnings</div></div></div>` : ''}
      ${S.confirmPrestige && can && next ? `<div class="banner bad"><span><b>Confirm prestige:</b> the warehouse is reset and you restart as <b>${esc(next.name)}</b> with ${money(next.startCash)} and ${pool - next.pp} PP left over. This cannot be undone.</span><div class="row"><button class="btn sm" data-action="prestige-cancel">CANCEL</button><button class="btn sm danger" data-action="prestige-confirm">YES, PRESTIGE NOW</button></div></div>` : ''}
      <div class="row" style="margin-bottom:12px">${next ? `<button class="btn gold" style="padding:11px 24px;font-size:14px" data-action="prestige" ${can ? '' : 'disabled'}>★ PRESTIGE TO ${esc(next.name.toUpperCase())} · ${pool}/${next.pp} PP</button>` : ''}<span class="muted">Gain PP from empire value, heist and business earnings, and controlled districts. Unlocks: prestige rooms (tier 2+), Captain (tier 3+), armored & luxury cars, new heists, and every multiplier below.</span></div>
      <h3 class="sec-h">PRESTIGE TIERS <small>Every tier unlocks real items, ranks, vehicles, heists or rooms</small></h3>
      <div class="stack">${tiers}</div>`;
  }

  // =========================================================================
  // FINANCE
  // =========================================================================
  function renderFinance() {
    const s = game.state, f = fin();
    const shutdown = Math.max(0, (s.shutdownUntil || 0) - game.simTime);
    const rows = f.breakdown.slice().sort((a, b) => b.income - a.income).map((b) => {
      const tag = !b.active ? '<span class="tag warn">PAUSED</span>' : b.damaged ? '<span class="tag bad">DAMAGED</span>' : !b.operating ? `<span class="tag bad">${shutdown > 0 ? 'SHUTDOWN' : 'NO STAFF'}</span>` : '<span class="tag good">RUNNING</span>';
      return `<div class="bd-row"><div><b>${esc(b.name)}${b.level > 1 ? ` · LV ${b.level}` : ''}</b><small>${b.cat}${b.risk > 0 ? ' · risk ' + b.risk : ''}${b.needed > 0 ? ` · staff ${b.staff}/${b.needed} · eff ${Math.round(b.avgEff)}` : ''}${b.needed > 0 && b.income > 0 ? ` · shelf ${b.shelf}` : ''}</small></div><div class="num">${b.income > 0 ? '<span class="good-t">+' + money(b.income) + '</span><small>/min</small>' : '<span class="muted">—</span>'}</div><div class="num">${tag}</div><div class="num muted">${money(b.opCostDay)}<small>/day</small></div></div>`;
    }).join('');
    const logs = (s.log || []).slice(0, 40).map((l) => `<div class="log-row ${esc(l.kind || 'info')}"><small>D${l.day || 1} ${clockStr(Math.floor((l.t || 0) / (DAY_LENGTH / 1440)) % 1440)}</small>${esc(l.text)}</div>`).join('');
    return `
      <div class="grid4" style="margin-bottom:9px">
        <div class="card"><small class="muted">CASH</small><div class="big-num good-t">${money(s.cash)}</div><small class="muted">Liquid money</small></div>
        <div class="card"><small class="muted">BANK</small><div class="big-num">${money(s.bank)}</div><small class="muted">+1.5% interest per day</small></div>
        <div class="card"><small class="muted">HOURLY GROSS</small><div class="big-num">${money(f.hourlyGross)}</div><small class="muted">From placed & staffed stations</small></div>
        <div class="card"><small class="muted">NET PER MINUTE</small><div class="big-num ${f.netPerMin >= 0 ? 'good-t' : 'bad-t'}">${money(f.netPerMin, true)}</div><small class="muted">After wages and overhead</small></div>
        <div class="card"><small class="muted">DAILY EXPENSES</small><div class="big-num warn-t">${money((f.wagesPerDay || 0) + (f.overheadPerDay || 0))}</div><small class="muted">Wages ${money(f.wagesPerDay)} · overhead ${money(f.overheadPerDay)}</small></div>
        <div class="card"><small class="muted">BUSINESS VALUE</small><div class="big-num">${money(f.businessValue)}</div><small class="muted">Objects ${money(f.itemValue)} · cars ${money(f.vehicleValue)} · stock ${money(f.stockValue)}</small></div>
        <div class="card"><small class="muted">TOTAL EMPIRE VALUE</small><div class="big-num gold-t">${money(f.empireValue)}</div><small class="muted">Cash + bank + business</small></div>
        <div class="card"><small class="muted">HEAT & RISK</small><div class="big-num">${Math.round(s.heat)} · W${wantedLevel(s.heat)}</div><small class="muted">Heat +${f.heatPerMin.toFixed(2)}/min · income ×${f.incomeMult.toFixed(2)}${shutdown > 0 ? ` · <span class="bad-t">SEALED ${Math.ceil(shutdown)}s</span>` : ''}</small></div>
      </div>
      ${shutdown > 0 ? `<div class="banner bad"><span><b>WAREHOUSE SEALED</b> for ${Math.ceil(shutdown)}s (${esc(s.shutdownReason || 'Police shutdown')}). Stations produce nothing until it ends.</span></div>` : ''}
      <h3 class="sec-h">BANK ACCOUNT <small>Interest is paid at the start of each day</small></h3>
      <div class="grid2" style="margin-bottom:9px">
        <div class="card"><b class="muted">DEPOSIT</b><div class="row" style="margin-top:5px"><input class="input" id="bank-dep" type="number" min="0" step="100" placeholder="Amount" style="flex:1 1 100px"><button class="btn sm" data-action="bank-dep-25">25%</button><button class="btn sm" data-action="bank-dep-50">50%</button><button class="btn sm" data-action="bank-dep-max">MAX</button><button class="btn sm gold" data-action="bank-deposit">DEPOSIT</button></div></div>
        <div class="card"><b class="muted">WITHDRAW</b><div class="row" style="margin-top:5px"><input class="input" id="bank-wd" type="number" min="0" step="100" placeholder="Amount" style="flex:1 1 100px"><button class="btn sm" data-action="bank-wd-25">25%</button><button class="btn sm" data-action="bank-wd-50">50%</button><button class="btn sm" data-action="bank-wd-max">MAX</button><button class="btn sm gold" data-action="bank-withdraw">WITHDRAW</button></div></div>
      </div>
      <h3 class="sec-h">BUSINESS BREAKDOWN <small>Income comes only from placed, active, staffed workstations</small></h3>
      <div class="stack" style="gap:4px"><div class="bd-row bd-head"><span>STATION</span><span class="num">INCOME</span><span class="num">STATUS</span><span class="num">OVERHEAD</span></div>${rows || '<div class="empty">No businesses yet. Place a workstation in BUILD.</div>'}</div>
      <h3 class="sec-h">ACTIVITY LOG</h3>
      <div class="log-list">${logs || '<div class="empty">Nothing logged yet.</div>'}</div>`;
  }

  // =========================================================================
  // INVENTORY (gear + stock)
  // =========================================================================
  function renderInventory() {
    const s = game.state;
    const gearCards = Object.keys(GEAR).map((k) => {
      const g = GEAR[k]; const have = s.gear[k] || 0;
      const c1 = g.cost, c5 = g.cost * 5;
      return `<div class="card"><div class="row between"><b>${esc(g.name)}</b><span class="tag ${have > 0 ? 'good' : ''}">OWN ${have}</span></div><p class="muted" style="margin:3px 0 6px">${esc(g.desc)} · ${money(g.cost)} each</p><div class="row"><button class="btn sm ${game.canPay(c1) ? 'gold' : ''}" data-action="gear-buy" data-id="${k}" data-qty="1" ${game.canPay(c1) ? '' : 'disabled'}>BUY 1 · ${money(c1)}</button><button class="btn sm" data-action="gear-buy" data-id="${k}" data-qty="5" ${game.canPay(c5) ? '' : 'disabled'}>BUY 5 · ${money(c5)}</button></div></div>`;
    }).join('');
    const stockCards = Object.keys(STOCK_META).map((k) => {
      const have = Math.floor(s.stock[k] || 0); const m = STOCK_META[k];
      return `<div class="card" style="padding:7px 9px"><div class="row between"><b style="font-size:12.5px">${esc(m.name)}</b><span class="tag ${have > 0 ? 'gold' : ''}">${have}</span></div><div class="muted" style="font-size:10.5px">${esc(m.cat)} · value about ${money(have * 140)}</div>${bar((have / 500) * 100, 'gold', 'thin')}</div>`;
    }).join('');
    return `
      <div class="banner"><span><b>Gear</b> is consumed when you launch a heist. Check the required gear list on each mission before you launch. <b>Stock</b> builds up automatically while matching workstations run, and helps grow business value.</span></div>
      <h3 class="sec-h">HEIST GEAR</h3>
      <div class="grid2">${gearCards}</div>
      <h3 class="sec-h">STORED GOODS <small>Produced by operating stations · worth about $140 per unit</small></h3>
      <div class="grid3">${stockCards}</div>`;
  }

  // =========================================================================
  // SETTINGS
  // =========================================================================
  function toggleRow(key, label, desc) {
    const on = !!game.state.settings[key];
    return `<div class="switch-row"><div><b>${esc(label)}</b><small>${esc(desc)}</small></div><button class="switch ${on ? 'on' : ''}" data-action="setting" data-key="${key}" aria-label="${esc(label)}"></button></div>`;
  }

  function sliderRow(key, label, desc) {
    const v = Number(game.state.settings[key] ?? 0.5);
    return `<div class="switch-row"><div><b>${esc(label)}</b><small>${esc(desc)}</small></div><input type="range" min="0" max="1" step="0.05" value="${v}" data-field="${key}" class="vol-slider" aria-label="${esc(label)}"><b class="vol-val" id="vol-${key}">${Math.round(v * 100)}%</b></div>`;
  }

  function renderSettings() {
    const s = game.state, set = s.settings;
    const layouts = game.getLayouts();
    const layoutRows = layouts.map((l) => {
      const pv = game.layoutPreview(l);
      const reasons = [];
      if (pv.missingExp.length) reasons.push('needs expansions: ' + pv.missingExp.map((x) => { const e = EXPANSIONS.find((ex) => ex.id === x); return e ? e.name : x; }).join(', '));
      if (pv.missingEstate) reasons.push('needs a bigger warehouse');
      if (pv.missingFloors) reasons.push(`needs ${l.floors} stories`);
      if (pv.locked.length) reasons.push('locked: ' + pv.locked.slice(0, 2).join(', '));
      const netTxt = pv.net > 0 ? `needs ${money(pv.net)} net` : pv.net < 0 ? `refund ${money(-pv.net)} net` : 'even swap';
      const loadDisabled = !pv.ok;
      const when = new Date(l.savedAt || Date.now());
      const dateTxt = `${when.getMonth() + 1}/${when.getDate()} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
      return `<div class="layout-row"><div style="min-width:0;flex:1 1 180px"><b>${esc(l.name)}</b><small>${pv.count} objects · ${dateTxt} · tier ${(l.tier || 0) + 1} · sell current & rebuild: ${netTxt}${reasons.length ? ' · ' + esc(reasons.join(' · ')) : ''}</small></div><div class="row"><button class="btn sm gold" data-action="layout-load" data-id="${l.id}" ${loadDisabled ? 'disabled' : ''} title="Sells everything in the warehouse, then buys and places this layout">LOAD</button><button class="btn sm danger" data-action="layout-delete" data-id="${l.id}">DELETE</button></div></div>`;
    }).join('');
    const qualityBtns = Object.keys(QUALITY_PRESETS).map((q) => `<button class="tab ${game.qualityKey === q ? 'on' : ''}" data-action="quality" data-id="${q}">${esc(QUALITY_PRESETS[q].label)}</button>`).join('');
    return `
      <h3 class="sec-h">GAMEPLAY</h3>
      <div class="grid2">
        ${toggleRow('gridSnap', 'Grid snapping', 'Snap placement to 1 m grid steps (G).')}
        ${toggleRow('snapObjects', 'Object snapping', 'Gently align objects edge-to-edge when close.')}
        ${toggleRow('freePlacement', 'Free placement', 'Allow overlaps (with a warning). Collisions are ignored. (H)')}
        ${toggleRow('sound', 'Sound & atmosphere', 'Procedural sound effects, night-city ambience and soft music. No audio files.')}
        ${toggleRow('tutorial', 'Boss guide', 'Show the step-by-step guide in build mode.')}
        ${toggleRow('showFps', 'Show FPS', 'Small performance counter.')}
      </div>
      <h3 class="sec-h">SOUND MIX <small>Effects and music have their own volume. Vibration works on Android and supported phones</small></h3>
      <div class="card" style="margin-bottom:8px">
        ${sliderRow('sfxVolume', 'Sound effects', 'Taps, cash, tips, sirens and other effects.')}
        ${sliderRow('musicVolume', 'Ambience & music', 'Night-city ambience and the soft synth loop.')}
        ${toggleRow('vibrate', 'Vibration', 'Short vibration on taps and on heist results (Android and supported phones).')}
      </div>
      <h3 class="sec-h">GRAPHICS & BUILT-IN CAMERA <small>Android-first: lower this for older phones</small></h3>
      <div class="card"><div class="row"><span class="muted">Quality preset:</span>${qualityBtns}<span class="muted">Current: ${esc(QUALITY_PRESETS[game.qualityKey] ? QUALITY_PRESETS[game.qualityKey].label : game.qualityKey)}</span></div><div class="row" style="margin-top:7px"><span class="muted">Camera sensitivity</span><input type="range" min="0.5" max="2" step="0.1" value="${set.sensitivity || 1}" data-field="sensitivity" style="flex:1 1 160px;accent-color:#e8b552"><b>${Number(set.sensitivity || 1).toFixed(1)}×</b><button class="btn sm" data-action="reset-cam">RESET CAMERA</button></div></div>
      <h3 class="sec-h">3D MODELS & ANDROID APP <small>Inspect the models up close or install the game on Android</small></h3>
      <div class="row" style="margin-bottom:8px"><a class="btn" href="./models.html">VIEW 3D MODELS</a><a class="btn gold apk-only" href="./crime-empire-underworld-tycoon.apk" download="crime-empire-underworld-tycoon.apk">DOWNLOAD ANDROID APK</a><span class="muted">The gallery shows the tables, characters and weapons models up close. The APK installs the full game on Android.</span></div>
      <h3 class="sec-h">SAVE & DATA</h3>
      <div class="row" style="margin-bottom:8px"><button class="btn gold" data-action="save-now">SAVE NOW</button><button class="btn" data-action="export-save">EXPORT SAVE FILE</button><button class="btn" data-action="import-save">IMPORT SAVE FILE</button><input type="file" id="import-file" accept=".json,application/json" style="display:none"><span class="muted">Autosaves every 20 seconds and when you leave. Save key: ${esc(SAVE_LABEL)}</span></div>
      <h3 class="sec-h">WAREHOUSE LAYOUTS <small>Save your whole warehouse and restore it later</small></h3>
      <div class="card" style="margin-bottom:7px"><div class="row"><input class="input" id="layout-name" placeholder="Layout name (for example: Weapons Wing)" maxlength="32" value="${esc(S.layoutName || '')}" style="flex:1 1 180px"><button class="btn sm gold" data-action="layout-save">SAVE CURRENT LAYOUT</button></div><div class="muted" style="margin-top:5px">Loading a layout sells every current object for 60% and buys + places the saved layout at full price. Required expansions and prestige tier must be owned.</div></div>
      <div class="stack">${layoutRows || '<div class="empty">No layouts saved yet. Build something, then save it here.</div>'}</div>
      <h3 class="sec-h">CONTROLS</h3>
      <div class="keys-grid">
        <div><kbd>B</kbd> Build / Explore mode</div><div><kbd>LMB</kbd> Select or place object</div><div><kbd>RMB</kbd> Drag: orbit / pan camera</div><div><kbd>Wheel</kbd> Zoom</div>
        <div><kbd>R</kbd> Rotate ghost 15°</div><div><kbd>Shift</kbd>+<kbd>R</kbd> Rotate -15°</div><div><kbd>[</kbd> <kbd>]</kbd> Lower / raise height</div><div><kbd>L</kbd> Next floor / ground</div>
        <div><kbd>G</kbd> Grid snap on / off</div><div><kbd>H</kbd> Free placement on / off</div><div><kbd>Enter</kbd> Confirm placement</div><div><kbd>X</kbd> Cancel placement</div>
        <div><kbd>WASD</kbd> Pan camera / walk</div><div><kbd>Q</kbd> <kbd>E</kbd> Orbit camera</div><div><kbd>Shift</kbd> Sprint / run</div><div><kbd>F</kbd> Enter / exit vehicle</div>
        <div><kbd>E</kbd> Interact in city</div><div><kbd>Esc</kbd> Close menu / deselect</div><div><kbd>Arrows</kbd> Nudge ghost / move</div><div><kbd>Gamepad</kbd> Sticks + A/B/X/Y</div>
      </div>
      <h3 class="sec-h">BACKUP SLOTS <small>Three local saves, separate from the autosave</small></h3>
      ${[1, 2, 3].map((n) => {
        const sl = game.slotInfo(n);
        return `<div class="card" style="margin-bottom:6px"><div class="row"><button class="btn gold" data-action="slot-save" data-slot="${n}">SAVE TO SLOT ${n}</button><button class="btn" data-action="slot-load" data-slot="${n}" ${sl ? '' : 'disabled'}>LOAD SLOT ${n}</button><span class="muted">${sl ? `<b class="good-t">Saved ${agoStr(sl.savedAt)}</b> (${new Date(sl.savedAt).toLocaleString()}) · ${money(sl.cash)} · tier ${sl.tier + 1} · day ${sl.day} · ${sl.employees} crew · ${sl.items} objects` : `Slot ${n} is empty.`}</span></div></div>`;
      }).join('')}
      <div class="muted" style="margin:0 0 7px">Load a slot if the autosave is damaged or you want to return to an earlier point. Autosave never overwrites a backup slot.</div>
      <h3 class="sec-h">DEMO STATE</h3>
      <div class="row" style="margin-bottom:7px"><button class="btn" data-action="reset-demo">RESET TO CLEAN DEMO</button><span class="muted">Restores the clean demo: two crew, stocked tables, $37,300 and a rival crew at the gate. Layouts and backup slot stay.</span></div>
      <h3 class="sec-h">NEW GAME</h3>
      ${S.confirmNew ? `<div class="banner bad"><span><b>Start over?</b> This deletes your current save. Layouts stay saved.</span><div class="row"><button class="btn sm" data-action="new-cancel">CANCEL</button><button class="btn sm danger" data-action="new-confirm">DELETE SAVE & START NEW</button></div></div>` : `<div class="row"><button class="btn danger" data-action="new-game">NEW GAME…</button><span class="muted">Starts from scratch with $75,000, the starter office and Nico Vale.</span></div>`}`;
  }

  // =========================================================================
  // WELCOME / ENFORCEMENT / OFFLINE / RESULT overlays
  // =========================================================================
  function renderWelcome() {
    return `<div class="welcome-hero"><h1>CRIME EMPIRE</h1><p>You own one empty warehouse in Vesper City, a starter sedan, $75,000 and one loyal worker. Build the largest underground empire in the city — and remember the golden rule: <b class="gold-t">there are no preset slots.</b> Every table, vault, room, wall and decoration is placed by you, anywhere in the 3D space.</p></div>
      <div class="welcome-steps">
        <div class="welcome-step"><span>▦</span><b>1 · PLACE ANYTHING</b>Open BUILD, pick an object from the shop, drag the hologram anywhere, rotate in 15° steps, raise it, stack it on a loft deck and confirm.</div>
        <div class="welcome-step"><span>☰</span><b>2 · WATCH YOUR CREW</b>Nico and new hires physically walk to workstations, operate them, carry goods to storage and return. Staffed stations earn money in real time.</div>
        <div class="welcome-step"><span>◈</span><b>3 · PLAN HEISTS</b>Place a Heist Planning Room, assign crew to roles, buy gear, pick a difficulty and watch the cinematic mission play out.</div>
        <div class="welcome-step"><span>★</span><b>4 · RULE VESPER CITY</b>Bribe officials for favors, push rivals out of seven districts, survive police raids and prestige into a stronger empire.</div>
      </div>
      <div class="row" style="justify-content:center;gap:8px;margin-top:6px"><button class="btn gold" style="padding:10px 22px" data-action="welcome-build">START BUILDING</button><button class="btn" style="padding:10px 22px" data-action="welcome-explore">EXPLORE THE CITY</button><a class="btn apk-only" style="padding:10px 22px" href="./crime-empire-underworld-tycoon.apk" download="crime-empire-underworld-tycoon.apk">DOWNLOAD ANDROID APK</a></div>
      <p class="muted" style="text-align:center;margin-top:10px">Desktop: mouse + keyboard · Android: drag, pinch and use the joystick in Explore mode · Controller supported. Progress autosaves every 20 seconds and while you are away your businesses, crew, rivals and city keep moving.</p>`;
  }

  function renderEnforcement() {
    const e = game.state.pendingEnforcement;
    if (!e) return '<div class="empty">No police action is active.</div>';
    const rows = e.options.map((o) => {
      const disabled = o.cost > 0 && o.payNow && !game.canPay(o.cost);
      const payTxt = o.cost > 0 ? ` <span class="cost">· ${money(o.cost)}</span>` : '';
      return `<button class="opt-btn ${esc(o.tone || '')}" data-action="enforce-option" data-id="${esc(o.id)}" ${disabled ? 'disabled' : ''}><b>${esc(o.label)}${payTxt}</b><small>${esc(o.desc)}${disabled ? ' · <b class="bad-t">NOT ENOUGH MONEY</b>' : ''}</small></button>`;
    }).join('');
    return `<div class="banner bad"><span style="font-size:26px;margin-right:4px">${esc(e.icon || '!')}</span><div><b style="font-size:15px;letter-spacing:1px">${esc(e.title)}</b><div class="muted" style="color:#d7d1c5;margin-top:2px;line-height:1.45">${esc(e.text)}</div></div></div>
      <div class="stack">${rows}</div>
      <p class="muted" style="margin-top:9px">Your choice is final and applies immediately. Cash, bank, stock, heat and crew can all change.</p>`;
  }

  function renderOffline(arg) {
    const sum = (arg && arg.away !== undefined) ? arg : game.offlineSummary;
    if (!sum) return '<div class="empty">No offline report.</div>';
    const heists = (sum.heists || []).map((r) => {
      const cls = r.result === 'success' ? 'good-t' : r.result === 'partial' ? 'warn-t' : 'bad-t';
      return `<div class="card" style="margin-bottom:5px"><b class="${cls}">${esc(r.missionName)} — ${esc(r.result.toUpperCase())}</b><div class="muted">${r.reward ? '+' + money(r.reward) + ' · ' : ''}${r.loss ? '-' + money(r.loss) + ' · ' : ''}heat +${r.heat || 0} · crew: ${esc((r.names || []).join(', '))}</div></div>`;
    }).join('');
    return `<div class="welcome-hero" style="padding-bottom:6px"><h1 style="font-size:clamp(26px,4.6vw,40px)">WHILE YOU WERE AWAY</h1><p>The city kept moving for <b class="gold-t">${durStr(sum.away)}</b>. Your staffed stations kept earning at 72% output, wages and overhead were paid, rivals expanded and crew returned from any jobs that finished. Turf income is paid for up to 2 hours away.</p></div>
      <div class="grid4" style="margin-bottom:9px">
        <div class="card"><small class="muted">GROSS INCOME</small><div class="big-num good-t">${money(sum.gross)}</div></div>
        <div class="card"><small class="muted">WAGES + OVERHEAD</small><div class="big-num warn-t">-${money(sum.wages + sum.overhead)}</div></div>
        <div class="card"><small class="muted">NET RESULT</small><div class="big-num ${sum.net >= 0 ? 'good-t' : 'bad-t'}">${money(sum.net, true)}</div></div>
        <div class="card"><small class="muted">DAYS PASSED</small><div class="big-num">${sum.days || 0}</div><small class="muted">Bank interest + influence paid</small></div>
        ${sum.turfPay ? `<div class="card"><small class="muted">TURF WHILE AWAY</small><div class="big-num gold-t">${money(sum.turfPay)}</div><small class="muted">Capped at 2 hours</small></div>` : ''}
      </div>
      ${heists ? `<h3 class="sec-h">HEISTS THAT FINISHED</h3>${heists}` : ''}
      <div class="row" style="justify-content:center;margin-top:8px"><button class="btn gold" style="padding:10px 24px" data-action="close-offline">CONTINUE</button></div>`;
  }

  function renderDayReport(r) {
    if (!r) r = game.state.lastReport;
    if (!r) return '<div class="empty">No daily report yet.</div>';
    const net = (r.earned || 0) - (r.spent || 0);
    return `<div class="welcome-hero" style="padding-bottom:4px"><h1 style="font-size:clamp(24px,4.2vw,36px)">DAY ${r.day} REPORT</h1><p>The books are closed for day ${r.day}. Here is what the empire did.</p></div>
      <div class="grid4" style="margin-bottom:9px">
        <div class="card"><small class="muted">CASH IN</small><div class="big-num good-t">${money(r.earned || 0)}</div><small class="muted">Shops, heists, tips and turf</small></div>
        <div class="card"><small class="muted">CASH OUT</small><div class="big-num warn-t">-${money(r.spent || 0)}</div><small class="muted">Wages, overhead, bills and prep</small></div>
        <div class="card"><small class="muted">NET</small><div class="big-num ${net >= 0 ? 'good-t' : 'bad-t'}">${money(net, true)}</div><small class="muted">Cash + bank now: ${money((r.cash || 0) + (r.bank || 0))}</small></div>
        <div class="card"><small class="muted">TURF INCOME</small><div class="big-num gold-t">${money(r.turf || 0)}</div><small class="muted">From districts you control</small></div>
      </div>
      <div class="grid3" style="margin-bottom:9px">
        <div class="card"><small class="muted">CUSTOMERS SERVED</small><div class="big-num">${r.customers || 0}</div></div>
        <div class="card"><small class="muted">HEISTS WON</small><div class="big-num good-t">${r.heistsWon || 0}</div></div>
        <div class="card"><small class="muted">HEISTS FAILED</small><div class="big-num bad-t">${r.heistsFailed || 0}</div></div>
      </div>
      <div class="row" style="justify-content:center;margin-top:6px"><button class="btn gold" style="padding:10px 22px" data-action="close-modal">START DAY ${(r.day || 1) + 1}</button></div>`;
  }

  function renderHeistResult(out) {
    if (!out) return '<div class="empty">No mission report.</div>';
    const cls = out.result === 'success' ? 'success' : out.result === 'partial' ? 'partial' : 'fail';
    const title = out.result === 'success' ? 'CLEAN GETAWAY' : out.result === 'partial' ? 'PARTIAL PAYOUT' : 'JOB GONE WRONG';
    const next = game.state.activeHeists.filter((h) => !h.resolved).map((h) => `<button class="btn sm" data-action="watch-heist" data-id="${h.id}">WATCH ${esc((findMission(game.state, h.missionId) || {}).name || 'NEXT HEIST')}</button>`).join('');
    return `<div class="cine-result ${cls}" style="width:auto;margin:0 auto;border-top-width:4px">
        <div class="cine-tag">MISSION REPORT</div><h3>${title}</h3><div class="muted">${esc(out.missionName)} · ${esc(out.diffName || '')} plan</div>
        <div class="cine-nums"><div><small>RESULT</small><b class="${out.result === 'success' ? 'good-t' : out.result === 'partial' ? 'warn-t' : 'bad-t'}">${esc(out.result.toUpperCase())}</b></div>${out.reward ? `<div><small>REWARD</small><b class="good-t">+${money(out.reward)}</b></div>` : ''}${out.loss ? `<div><small>LOSSES</small><b class="bad-t">-${money(out.loss)}</b></div>` : ''}<div><small>HEAT</small><b class="warn-t">+${out.heat || 0}</b></div></div>
        <ul>${(out.lines || []).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        <div class="row" style="justify-content:center">${next}<button class="btn gold" data-action="close-modal">CONTINUE</button></div>
      </div>`;
  }

  // =========================================================================
  // Cinematic heist overlay (UI letterbox; crew physically left the warehouse)
  // =========================================================================
  const CINE_LINES = {
    jewelry: ['The crew slips out through the loading dock and into the night traffic.', 'A sleepy jewellery shop on the edge of Downtown. One guard, one camera, thin locks.', 'Two minutes inside. Glass cases, a velvet tray and a very loud silent alarm.', 'The getaway car rolls past the corner with its lights off.'],
    armored: ['The crew leaves the warehouse before the evening rush.', 'An armored truck takes the same industrial route every night at this hour.', 'The intercept lasts forty seconds. The back doors swing open.', 'Smoke on the road, bags in the trunk, sirens far behind.'],
    mansion: ['The crew slips out while the gala lights glow across the hills.', 'A billionaire leaves his study unlocked for exactly one evening.', 'The art vault is heavier than it looked on the blueprints.', 'Headlights sweep the drive as the crew carries the last crate out.'],
    bank: ['The crew walks out of the warehouse in plain clothes, one by one.', 'Marble floors, glass tellers, cameras on every corner of First Vesper Bank.', 'Inside the vault, the crew works against a clock nobody can see.', 'The getaway car waits in the alley with the engine running.'],
    gallery: ['The crew leaves after dark with empty art cases.', 'Nocturne Gallery is showing paintings that officially do not exist.', 'Sensor beams criss-cross the main hall like a web.', 'One by one the paintings vanish into padded cases.'],
    warehouse: ['The crew rolls out toward the docks with the van riding low.', 'A rival crew\'s warehouse, stacked with fictional luxury goods.', 'The loading bay door groans open under the torch.', 'Your people load crates while the rival guards look the wrong way.'],
    casino: ['The crew disappears into the neon of the Entertainment Strip.', 'The Gilded Crown Casino: five roles, heavy security and a famous vault.', 'Every camera, every guard and every minute is part of the plan.', 'The cash cage door swings open. Now it is a race to the doors.'],
  };
  function cineLinesFor(h, mission) {
    const s = game.state; const base = (CINE_LINES[mission.id] || ['The crew moves through the city in silence.', 'The target is exactly where the plan said it would be.', 'Everything now depends on timing and nerve.']).slice();
    const extra = [];
    const firstRole = mission.roles[0], lastRole = mission.roles[mission.roles.length - 1];
    const a = s.employees.find((e) => e.id === (h.roles && h.roles[firstRole]));
    const b = s.employees.find((e) => e.id === (h.roles && h.roles[lastRole]));
    if (a) extra.push(`${a.name} takes the ${firstRole} role and keeps the plan moving.`);
    if (b && b !== a) extra.push(`${b.name} handles ${lastRole} while the clock runs down.`);
    base.splice(2, 0, ...extra);
    base.push('Back at the warehouse, the loading dock stays dark. Everyone is counting seconds.');
    return base;
  }

  function openCinematic(h) {
    if (!h) return;
    if (S.cine && S.cine.heist.id === h.id && S.cine.phase === 'run') { $('cinematic').classList.remove('hidden'); renderCinematic(); return; }
    const mission = findMission(game.state, h.missionId) || HEISTS[0];
    S.cine = { heist: h, phase: 'run', result: null, lines: cineLinesFor(h, mission), lineIdx: -1, t0: performance.now() };
    $('cinematic').classList.remove('hidden');
    renderCinematic();
  }

  function closeCineOverlay() {
    $('cinematic').classList.add('hidden');
    S.cine = null;
  }

  function showCinematicResult(out) {
    if (S.cine) {
      S.cine.phase = 'result'; S.cine.result = out;
      $('cinematic').classList.remove('hidden');
      renderCinematic();
    } else {
      openModal('heist-result', out);
    }
  }

  function cineResultHtml(out) {
    const cls = out.result === 'success' ? 'success' : out.result === 'partial' ? 'partial' : 'fail';
    const title = out.result === 'success' ? 'CLEAN GETAWAY' : out.result === 'partial' ? 'PARTIAL PAYOUT' : 'JOB GONE WRONG';
    const next = game.state.activeHeists.filter((h) => !h.resolved).map((h) => `<button class="btn sm" data-action="watch-heist" data-id="${h.id}">WATCH ${esc((findMission(game.state, h.missionId) || {}).name || 'NEXT HEIST')}</button>`).join('');
    return `<div class="cine-bars"></div><div class="cine-bg"></div>
      <div class="cine-wrap"><div class="cine-result ${cls}">
        <div class="cine-tag">MISSION REPORT · ${esc((out.diffName || 'STANDARD').toUpperCase())} PLAN</div>
        <h3>${title}</h3><div class="muted">${esc(out.missionName)}</div>
        <div class="cine-nums"><div><small>RESULT</small><b class="${out.result === 'success' ? 'good-t' : out.result === 'partial' ? 'warn-t' : 'bad-t'}">${esc(out.result.toUpperCase())}</b></div>${out.reward ? `<div><small>REWARD</small><b class="good-t">+${money(out.reward)}</b></div>` : ''}${out.loss ? `<div><small>LOSSES</small><b class="bad-t">-${money(out.loss)}</b></div>` : ''}<div><small>HEAT</small><b class="warn-t">+${out.heat || 0}</b></div></div>
        <ul>${(out.lines || []).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        <div class="row" style="justify-content:center">${next}<button class="btn gold" style="padding:9px 22px" data-action="cine-done">CONTINUE</button></div>
      </div></div>`;
  }

  function updateCineRun() {
    const c = S.cine; if (!c || c.phase !== 'run') return;
    const h = c.heist, total = Math.max(1, h.endsAt - h.startedAt), rem = Math.max(0, h.endsAt - Date.now());
    const pct = clamp(100 - (rem / total) * 100, 0, 100);
    const pi = $('cine-prog-i'); if (pi) pi.style.width = pct + '%';
    const rm = $('cine-remain'); if (rm) rm.textContent = rem > 0 ? durStr(rem / 1000) + ' remaining' : 'crew returning…';
    const ph = $('cine-phase'); if (ph) ph.textContent = ['Crew moving into position', 'Inside the target', 'Extraction in progress', 'Vanishing into the city'][Math.min(3, Math.floor(pct / 26))] || 'In progress';
    const elapsed = performance.now() - c.t0;
    const per = Math.max(900, (total * 0.82) / c.lines.length);
    const idx = clamp(Math.floor(elapsed / per), 0, c.lines.length - 1);
    if (idx !== c.lineIdx) {
      c.lineIdx = idx;
      const box = $('cinematic'); if (box) box.querySelectorAll('#cine-lines .cine-line').forEach((el, i) => el.classList.toggle('on', i <= idx));
    }
  }

  function renderCinematic() {
    const box = $('cinematic'); if (!box) return;
    const c = S.cine;
    if (!c) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.classList.remove('hidden');
    if (c.phase === 'result' && c.result) { box.innerHTML = cineResultHtml(c.result); return; }
    const h = c.heist;
    const mission = findMission(game.state, h.missionId) || HEISTS[0];
    const diff = HEIST_DIFFICULTIES.find((d) => d.id === h.diffId) || HEIST_DIFFICULTIES[1];
    const s = game.state;
    const crew = (mission.roles || []).map((role) => {
      const id = h.roles && h.roles[role]; const e = id ? s.employees.find((x) => x.id === id) : null;
      return e ? `<b>${esc(e.name)}</b> (${esc(role)})` : null;
    }).filter(Boolean).join(' · ') || (h.crewIds || []).map((id) => { const e = s.employees.find((x) => x.id === id); return e ? `<b>${esc(e.name)}</b>` : null; }).filter(Boolean).join(' · ');
    box.innerHTML = `<div class="cine-bars"></div><div class="cine-bg"></div><div class="cine-grid"></div>
      <div class="cine-wrap">
        <div class="cine-tag">${esc(diff.name.toUpperCase())} PLAN · ${esc(mission.cat.toUpperCase())} · ${h.chance}% EST. CHANCE</div>
        <h1 class="cine-title">${esc(mission.name)}</h1>
        <div class="cine-crew">${crew || 'Crew in the field'}</div>
        <div class="cine-lines" id="cine-lines">${c.lines.map((l) => `<div class="cine-line">${esc(l)}</div>`).join('')}</div>
        <div class="cine-prog-wrap"><div class="cine-prog"><i id="cine-prog-i"></i></div><div class="cine-prog-meta"><span id="cine-phase">Crew moving into position</span><span id="cine-remain">--</span></div></div>
        <button class="cine-skip" data-action="cine-hide">HIDE OVERLAY · HEIST CONTINUES IN REAL TIME</button>
      </div>`;
    c.lineIdx = -1;
    updateCineRun();
  }

  // =========================================================================
  // Dynamic HUD (ticker)
  // =========================================================================
  function renderEventCard() {
    const box = $('eventcard'); if (!box) return;
    const ev = game.state.pendingEvent;
    if (!ev) { if (!box.classList.contains('hidden')) { box.classList.add('hidden'); box.innerHTML = ''; } S._evKey = null; return; }
    const remain = Math.max(0, ev.expiresAt - game.simTime);
    const key = ev.id + '|' + (ev.joined ? 1 : 0) + '|' + ev.options.map((o) => (o.cost && game.canPay(o.cost) ? 1 : 0)).join('');
    if (S._evKey !== key) {
      S._evKey = key;
      box.classList.remove('hidden');
      box.innerHTML = `<div class="event-card ${esc(ev.tone || 'info')}"><div class="event-head"><div class="ev-ico">${esc(ev.icon || '!')}</div><b>${esc(ev.title)}</b><span class="ev-time" id="ev-time">${Math.ceil(remain)}s</span></div><p>${esc(ev.text)}</p>${ev.options.map((o) => {
        const dis = o.cost > 0 && !game.canPay(o.cost);
        return `<button class="opt-btn ${esc(o.tone || '')}" data-action="event-option" data-id="${esc(o.id)}" ${dis ? 'disabled' : ''}><b>${esc(o.label)}${o.cost ? ` <span class="cost">· ${money(o.cost)}</span>` : ''}</b><small>${esc(o.desc)}${dis ? ' · NOT ENOUGH MONEY' : ''}</small></button>`;
      }).join('')}${ev.type === 'rival_attack' ? (ev.joined ? '<div class="ev-joined">✓ YOU ARE AT THE BLOCK · +15 defence power · press E near the rival crew to fight now</div>' : '<button class="opt-btn danger" data-action="event-defend-now"><b>⚔ DEFEND NOW — JOIN THE FIGHT</b><small>Go to the block and lead the crew in person: +15 defence power and extra fear on a win. Walk up to the rival crew and press E to start the fight at once.</small></button>') : ''}</div>`;
    } else { const t = $('ev-time'); if (t) t.textContent = Math.ceil(remain) + 's'; }
  }

  function renderHeistHud() {
    const box = $('heisthud'); if (!box) return;
    const act = game.state.activeHeists.filter((h) => !h.resolved && !(S.cine && S.cine.phase === 'run' && S.cine.heist.id === h.id));
    if (!act.length) { if (box.innerHTML) box.innerHTML = ''; return; }
    box.innerHTML = act.map((h) => {
      const m = findMission(game.state, h.missionId) || { name: 'Heist' };
      const rem = Math.max(0, h.endsAt - Date.now()), total = Math.max(1, h.endsAt - h.startedAt);
      const pct = clamp(100 - (rem / total) * 100, 0, 100);
      return `<div class="heist-chip" data-action="watch-heist" data-id="${h.id}" title="Open the live mission view"><span class="hc-dot"></span><div><b>${esc(m.name)}</b><div class="hc-bar" style="margin-top:3px"><i style="width:${pct}%"></i></div></div><small>${durStr(rem / 1000)}</small></div>`;
    }).join('');
  }

  // Contextual street actions in explore mode: rival crew, shelf restock and street recruits.
  function renderStreetCard(ctx) {
    const box = $('streetcard'); if (!box) return;
    const s = game.state;
    if (!ctx || S.modal || !s || game.player.inVehicle || s.pendingEnforcement) {
      if (!box.classList.contains('hidden')) { box.classList.add('hidden'); box.innerHTML = ''; }
      S._streetKey = null; return;
    }
    let key = 'none', html = '';
    if (ctx.nearCrew && ctx.scDist) {
      const d = ctx.scDist;
      const truceCost = game.rivalTruceCost(d.id);
      const join = ctx.ev && ctx.ev.type === 'rival_attack' && ctx.ev.joined;
      key = `crew:${d.id}:${ctx.fightNow ? 1 : 0}:${ctx.ev ? ctx.ev.id : ''}:${join ? 1 : 0}:${Math.ceil(d.lastPushAt ?? 0)}`;
      html = `<div class="sc-title"><b>${esc(ctx.scRival ? ctx.scRival.name : 'Rival crew')}</b><span class="muted">${esc(d.name)} · strength ×${Number(d.strength || 1).toFixed(2)} · their control ${Math.round(d.rival)}% vs yours ${Math.round(d.player)}%</span></div>
        <div class="row">
          ${ctx.fightNow ? `<button class="btn sm danger" data-action="street-fight">⚔ FIGHT NOW${join ? '' : ' (+15)'}</button>` : `<button class="btn sm gold" data-action="street-push" data-id="${d.id}">PUSH TURF · ${money(1500 + s.tier * 400)}</button>`}
          <button class="btn sm" data-action="street-pay" data-id="${d.id}">PAY OFF · ${money(truceCost)}</button>
          <button class="btn sm" data-action="street-police" data-id="${d.id}">CALL POLICE</button>
        </div>`;
    } else if (ctx.shelfSpot) {
      const sp = ctx.shelfSpot;
      key = `shelf:${sp.item.uid}:${sp.item.shelf || 0}:${Math.floor(s.stock[sp.key] || 0)}`;
      html = `<div class="sc-title"><b>CARRY STOCK</b><span class="muted">${esc(sp.def.name)} · shelf ${sp.item.shelf || 0}/${sp.cap} · ${esc(STOCK_META[sp.key].name)} in store ${Math.floor(s.stock[sp.key] || 0)}</span></div><div class="row"><button class="btn sm gold" data-action="street-restock" data-id="${sp.item.uid}">＋ CARRY STOCK 1</button></div>`;
    } else if (ctx.nearPed) {
      const cd = 8 - (game.simTime - (game.runtime.lastRecruitAt ?? -999));
      key = `ped:${Math.ceil(Math.max(0, cd))}`;
      html = `<div class="sc-title"><b>TALK TO THIS PERSON</b><span class="muted">Ask if they want steady work with your crew.${cd > 0 ? ` Next offer in ${Math.ceil(cd)}s.` : ''}</span></div><div class="row"><button class="btn sm gold" data-action="street-talk" ${cd > 0 ? 'disabled' : ''}>TALK · TRY TO RECRUIT</button></div>`;
    }
    if (!html) {
      if (!box.classList.contains('hidden')) { box.classList.add('hidden'); box.innerHTML = ''; }
      S._streetKey = null; return;
    }
    if (S._streetKey === key) return;
    S._streetKey = key;
    box.classList.remove('hidden');
    box.innerHTML = `<div class="street-card">${html}</div>`;
  }

  function updateDynamic() {
    const s = game.state; if (!s) return;
    renderTop();
    renderEventCard();
    renderHeistHud();
    renderTravelBar();
    // explore HUD: speedometer + prompt + street action card
    const driveHud = $('drivehud'), promptEl = $('prompt');
    if (game.mode === 'explore' && game.player.inVehicle) {
      driveHud.classList.remove('hidden');
      driveHud.innerHTML = `<div><div class="dh-name">${esc(game.hudVehicle || 'Vehicle')}</div><small>W accelerate · S brake · SPACE handbrake · F exit</small></div><b>${Math.round(Math.abs(game.hudSpeed || 0) * 3.6)}</b><div><small>KM/H</small></div>`;
      promptEl.classList.add('hidden');
      renderStreetCard(null);
    } else {
      driveHud.classList.add('hidden');
      if (game.mode === 'explore') {
        promptEl.classList.remove('hidden');
        const sc = game.runtime.streetCrew;
        const scDist = sc && sc.districtId ? s.districts.find((d) => d.id === sc.districtId) : null;
        const scRival = scDist && scDist.rivalId ? RIVALS_BY_ID[scDist.rivalId] : null;
        const pp = game.explorePos();
        const nearCrew = !!(sc && sc.thugs && sc.thugs.length && scRival && Math.hypot(pp.x - sc.center.x, pp.z - sc.center.z) < 5.2);
        const ev = s.pendingEvent;
        const fightNow = !!(nearCrew && ev && ev.type === 'rival_attack' && ev.data && ev.data.districtId === sc.districtId);
        const shelfSpot = (!nearCrew && !game.player.inVehicle && !s.pendingEnforcement && game.nearestShelfSpot) ? game.nearestShelfSpot(3.8) : null;
        const nearPed = (!nearCrew && !shelfSpot && !game.player.inVehicle && !s.pendingEnforcement && !game.nearVehicle && game.nearestStreetPed) ? game.nearestStreetPed(3.2) : null;
        promptEl.textContent = s.pendingEnforcement ? 'Police action in progress…'
          : nearCrew ? (fightNow ? (game.isTouch ? `Rival crew attacking ${scDist.name} · tap FIGHT NOW to lead the defence` : `Press E to lead the fight against the ${scRival.name} crew`)
            : (game.isTouch ? `${scRival.name} crew here · use the buttons below or open CITY` : `Press E to push the ${scRival.name} crew out of this block`))
          : shelfSpot ? (game.isTouch ? `Tap CARRY STOCK to fill the shelf at ${shelfSpot.def.name} (${shelfSpot.item.shelf || 0}/${shelfSpot.cap})` : `Press E to carry stock to ${shelfSpot.def.name} (shelf ${shelfSpot.item.shelf || 0}/${shelfSpot.cap})`)
          : game.nearVehicle ? `Press F to enter the ${game.nearVehicle}`
          : nearPed ? (game.isTouch ? 'Tap TALK to try to recruit this person' : 'Press E to talk to this person')
          : (game.isTouch ? 'Joystick to walk · find a car, a shop or a person' : 'WASD walk · SHIFT run · F enter/exit car · E interact · B build');
        renderStreetCard({ nearCrew, fightNow, sc, scDist, scRival, shelfSpot, nearPed, ev });
      } else { promptEl.classList.add('hidden'); renderStreetCard(null); }
    }
    // touch controls
    const touchOn = game.mode === 'explore' && game.isTouch && !S.modal && !s.pendingEnforcement;
    const joy = $('joy'), runb = $('runbtn');
    if (joy) joy.classList.toggle('hidden', !touchOn);
    if (runb) runb.classList.toggle('hidden', !touchOn);
    // jail overlay
    const remain = Math.max(0, (s.jailUntil || 0) - game.simTime);
    const jailEl = $('jail');
    if (remain > 0) {
      jailEl.classList.remove('hidden');
      if (S._jailKey !== s.jailReason) {
        S._jailKey = s.jailReason;
        jailEl.innerHTML = `<div class="jail-card"><div class="j-ico">⛓</div><h2>IN CUSTODY</h2><div class="j-time" id="jail-time">${durStr(remain)}</div><p>${esc(s.jailReason || 'Held by police')}</p><p>Your businesses keep running on their own. Crew, rivals and the city keep moving while you wait.</p></div>`;
      } else { const jt = $('jail-time'); if (jt) jt.textContent = durStr(remain); }
    } else { jailEl.classList.add('hidden'); S._jailKey = null; }
    // police action takes priority
    if (s.pendingEnforcement && S.modal !== 'enforcement' && S.modal !== 'offline' && !S.cine) openModal('enforcement');
    // daily report card opens as soon as no other overlay is in the way
    if (S.pendingDayReport && !S.modal && !S.cine && !s.pendingEnforcement) { const r = S.pendingDayReport; S.pendingDayReport = null; openModal('dayreport', r); }
    // first-run welcome
    if (!S.welcomeShown && !S.modal) { S.welcomeShown = true; if (!s.welcomeSeen) openModal('welcome'); }
    // keep an open cinematic in sync
    if (S.cine) {
      if (S.cine.phase === 'run') {
        if (!s.activeHeists.some((h) => h.id === S.cine.heist.id)) {
          const lr = s.lastHeistResult;
          if (lr && lr.missionId === S.cine.heist.missionId) showCinematicResult(lr); else closeCineOverlay();
        } else updateCineRun();
      }
    }
    // keep enforcement modal in sync if resolved elsewhere
    if (S.modal === 'enforcement' && !s.pendingEnforcement) closeModal(true);
  }

  // touch joystick + run button
  const joyEl = $('joy'), knob = $('joy-knob');
  let joyId = null;
  function joyMove(e) {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width * 0.34), dy = (e.clientY - cy) / (r.height * 0.34);
    const len = Math.hypot(dx, dy); if (len > 1) { dx /= len; dy /= len; }
    knob.style.transform = `translate(${dx * 30}px, ${dy * 30}px)`;
    game.setJoystick(dx, -dy);
  }
  if (joyEl) {
    joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; try { joyEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } joyMove(e); e.preventDefault(); });
    joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
    const end = (e) => { if (e.pointerId !== joyId) return; joyId = null; knob.style.transform = 'translate(0, 0)'; game.setJoystick(0, 0); };
    joyEl.addEventListener('pointerup', end); joyEl.addEventListener('pointercancel', end);
  }
  const runEl = $('runbtn'); let runId = null;
  if (runEl) {
    runEl.addEventListener('pointerdown', (e) => { runId = e.pointerId; runEl.classList.add('on'); game.setTouchRun(true); try { runEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } e.preventDefault(); });
    const end = (e) => { if (e.pointerId !== runId) return; runId = null; runEl.classList.remove('on'); game.setTouchRun(false); };
    runEl.addEventListener('pointerup', end); runEl.addEventListener('pointercancel', end);
  }

  // =========================================================================
  // Modal registry
  // =========================================================================
  const MODALS = {
    gang: { title: 'GANG MANAGEMENT', render: renderGang },
    heists: { title: 'HEIST PLANNING ROOM', render: renderHeists },
    city: { title: 'VESPER CITY & RIVAL EMPIRES', render: renderCity },
    vehicles: { title: 'VEHICLE DEALERSHIP & GARAGE', render: renderVehicles },
    influence: { title: 'POLITICAL INFLUENCE', render: renderInfluence },
    prestige: { title: 'PRESTIGE', render: renderPrestige },
    finance: { title: 'FINANCE & STATISTICS', render: renderFinance },
    inventory: { title: 'INVENTORY & GEAR', render: renderInventory },
    settings: { title: 'SETTINGS', render: renderSettings },
    welcome: { title: 'WELCOME, BOSS', render: renderWelcome },
    enforcement: { title: () => { const e = game.state.pendingEnforcement; return e ? `VESPER CITY POLICE — ${String(e.title).toUpperCase()}` : 'VESPER CITY POLICE'; }, render: renderEnforcement },
    offline: { title: 'OFFLINE REPORT', render: renderOffline },
    dayreport: { title: () => { const r = S.modalArg || game.state.lastReport; return r ? `DAY ${r.day} REPORT` : 'DAILY REPORT'; }, render: renderDayReport },
    'heist-result': { title: 'MISSION REPORT', render: renderHeistResult },
  };

  // =========================================================================
  // Event delegation
  // =========================================================================
  function onClick(e) {
    const el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el || el.disabled) return;
    const a = el.dataset.action, id = el.dataset.id || null, s = game.state;
    haptic(8);
    switch (a) {
      // navigation
      case 'tab-build':
        if (S.modal) closeModal(true);
        if (game.mode !== 'build') game.setMode('build');
        if (!SHOP_TABS.some((t) => t.id === S.tab)) S.tab = 'weapons';
        S._shopKey = null; renderChrome(); break;
      case 'shop-tab': S.tab = el.dataset.tab; S._shopKey = null; renderChrome(); break;
      case 'shop-pick': game.startPlacement(id); break;
      case 'buy-expansion': game.buyExpansion(id); S._shopKey = null; renderChrome(); renderTop(); break;
      case 'buy-estate': game.buyEstate(id); S._shopKey = null; renderChrome(); renderTop(); break;
      case 'buy-floor': game.buyFloor(); S._shopKey = null; renderChrome(); renderTop(); break;
      case 'guide': {
        if (id === 'hire') openModal('gang');
        else if (id === 'stock') {
          if (S.modal) closeModal(true);
          if (game.mode !== 'explore') game.setMode('explore');
          toast('Walk to a workstation, then press E (or use CARRY STOCK) to fill its shelf.', 'info');
        } else if (id === 'heist') { S.tab = 'rooms'; S._shopKey = null; renderChrome(); }
        else { S.tab = 'weapons'; S._shopKey = null; renderChrome(); }
        break;
      }
      case 'dismiss-guide': s.tutorial.dismissed = true; game.saveGame(true, true); renderChrome(); break;
      case 'open':
        if (id === 'settings') { S.confirmNew = false; }
        if (id === 'prestige') { S.confirmPrestige = false; }
        if (id === 'heists') validHeistPlan();
        openModal(id); break;
      case 'close-modal': closeModal(); break;
      case 'goto-shop':
        S.tab = el.dataset.tab || 'rooms'; S._shopKey = null;
        closeModal(true);
        if (game.mode !== 'build') game.setMode('build');
        renderChrome(); break;
      case 'toggle-mode': game.setMode(game.mode === 'build' ? 'explore' : 'build'); break;
      case 'reset-cam': game.resetCamera(); break;
      case 'run-toggle': break;

      // placement
      case 'pb-rot-l': game.rotateGhost(-Math.PI / 12); break;
      case 'pb-rot-r': game.rotateGhost(Math.PI / 12); break;
      case 'pb-h-up': game.adjustGhostHeight(0.25); break;
      case 'pb-h-dn': game.adjustGhostHeight(-0.25); break;
      case 'pb-level': game.toggleGhostLevel(); break;
      case 'pb-grid': game.toggleSetting('gridSnap'); break;
      case 'pb-free': game.toggleSetting('freePlacement'); break;
      case 'pb-cancel': game.cancelPlacement(); break;
      case 'pb-confirm': game.confirmPlacement(); break;

      // selected object
      case 'deselect': game.deselect(); break;
      case 'sel-move': { const it = s.items.find((x) => x.uid === id); if (it) game.startPlacement(it.type, it.uid); break; }
      case 'sel-upgrade': game.upgradeItem(id); renderTop(); break;
      case 'sel-toggle': game.toggleItemActive(id); break;
      case 'sel-sell': game.sellItem(id); renderTop(); break;

      // gang
      case 'hire': game.hireCandidate(Number(el.dataset.idx)); break;
      case 'refresh-candidates': game.refreshCandidates(); break;
      case 'emp-raise': game.giveRaise(id, 0.12); break;
      case 'emp-bonus': game.giveBonus(id, Number(el.dataset.amt) || 1000); break;
      case 'emp-promote': game.promoteEmployee(id); break;
      case 'emp-fire': {
        const emp = s.employees.find((x) => x.id === id);
        if (emp && window.confirm(`Let ${emp.name} go? You will pay ${money((emp.salary || 0) * 2)} severance.`)) game.fireEmployee(id);
        break;
      }
      case 'emp-ride': game.setRideAlong(id); break;
      case 'train-crew': game.trainCrew(); break;
      case 'goal-claim': game.claimGoal(id); break;
      case 'safehouse-upgrade': game.upgradeSafehouse(); break;
      case 'store-upgrade': game.upgradeStore(); break;
      case 'fleet-upgrade': game.upgradeFleet(); break;
      case 'shelf-restock': game.restockStation(id); break;
      case 'event-defend-now': game.joinDefense(); break;
      case 'street-fight': { const ev = s.pendingEvent; if (ev && ev.type === 'rival_attack') { if (!ev.joined) ev.joined = true; game.resolveEvent('defend'); } break; }
      case 'street-push': if (id) game.pushTerritory(id); break;
      case 'street-pay': if (id) game.payRivalOff(id); break;
      case 'street-police': if (id) game.callPoliceOnRival(id); break;
      case 'street-restock': if (id) game.restockStation(id); break;
      case 'street-talk': game.tryStreetRecruit(); break;

      // heists
      case 'heist-select': S.heist.missionId = id; S.heist.assignments = {}; renderModal(true); break;
      case 'heist-diff': S.heist.diffId = id; renderModal(true); break;
      case 'heist-autofill': {
        const { mission } = validHeistPlan(); const used = new Set(); const asg = {};
        for (const role of mission.roles) { const best = bestCrewForRole(s, mission, role, used, game.simTime); if (best) { asg[role] = best.id; used.add(best.id); } }
        S.heist.assignments = asg; renderModal(true); break;
      }
      case 'heist-clear': S.heist.assignments = {}; renderModal(true); break;
      case 'heist-launch': {
        const { mission, diff, asg } = validHeistPlan();
        const res = game.launchHeist(mission.id, diff.id, { ...asg });
        if (res && res.ok) closeModal(true);
        break;
      }
      case 'watch-heist': {
        const h = s.activeHeists.find((x) => x.id === id);
        if (S.modal) closeModal(true);
        if (h) openCinematic(h);
        break;
      }
      case 'cine-hide': closeCineOverlay(); break;
      case 'cine-done': closeCineOverlay(); break;

      // city
      case 'travel': if (game.travelDistrict(id)) closeModal(true); break;
      case 'push-turf': game.pushTerritory(id); break;
      case 'pay-rival': game.payRivalOff(id); break;
      case 'cop-rival': game.callPoliceOnRival(id); break;
      case 'sabotage': game.sabotageDistrict(id); break;
      case 'travel-hud': { if (game.travelDistrict(id)) { S._travelKey = null; updateDynamic(); } break; }

      // vehicles
      case 'veh-buy': game.buyVehicle(id); break;
      case 'veh-summon': game.summonVehicle(id); break;
      case 'veh-drive': if (game.driveVehicle(id)) closeModal(true); break;
      case 'veh-paint': game.paintVehicle(id, el.dataset.hex); break;
      case 'veh-upgrade': game.upgradeVehicle(id, el.dataset.key); break;
      case 'veh-sell': {
        const v = s.vehicles.find((x) => x.id === id);
        if (v && window.confirm('Sell this vehicle? You get 45% of its price plus upgrades.')) game.sellVehicle(id);
        break;
      }

      // influence
      case 'gift': game.giftOfficial(id); break;
      case 'favor': game.requestFavor(id, el.dataset.key); break;

      // prestige
      case 'prestige': S.confirmPrestige = true; renderModal(true); break;
      case 'prestige-cancel': S.confirmPrestige = false; renderModal(true); break;
      case 'prestige-confirm': S.confirmPrestige = false; if (game.doPrestige()) { closeModal(true); S.pendingDayReport = null; S.welcomeShown = true; S.cine = null; $('cinematic').classList.add('hidden'); S._tab = 'build'; renderChrome(); } break;

      // bank
      case 'bank-deposit': { const v = Number(($('bank-dep') || {}).value); if (game.deposit(v)) renderModal(true); break; }
      case 'bank-withdraw': { const v = Number(($('bank-wd') || {}).value); if (game.withdraw(v)) renderModal(true); break; }
      case 'bank-dep-25': if (game.deposit(s.cash * 0.25)) renderModal(true); break;
      case 'bank-dep-50': if (game.deposit(s.cash * 0.5)) renderModal(true); break;
      case 'bank-dep-max': if (game.deposit(s.cash)) renderModal(true); break;
      case 'bank-wd-25': if (game.withdraw(s.bank * 0.25)) renderModal(true); break;
      case 'bank-wd-50': if (game.withdraw(s.bank * 0.5)) renderModal(true); break;
      case 'bank-wd-max': if (game.withdraw(s.bank)) renderModal(true); break;

      // inventory
      case 'gear-buy': game.buyGear(id, Number(el.dataset.qty) || 1); break;

      // settings
      case 'setting': game.toggleSetting(el.dataset.key); break;
      case 'quality': game.changeQuality(id); break;
      case 'save-now': if (game.saveGame(false)) toast('Game saved.', 'success'); break;
      case 'export-save': {
        try {
          const data = game.exportSave();
          const blob = new Blob([data], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a'); link.href = url; link.download = 'crime-empire-save.json';
          document.body.appendChild(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2500);
          toast('Save file exported.', 'success');
        } catch (err) { toast('Export failed in this browser.', 'error'); }
        break;
      }
      case 'import-save': { const f = $('import-file'); if (f) f.click(); break; }
      case 'layout-save': {
        const inp = $('layout-name'); const l = game.saveLayout(inp ? inp.value : '');
        if (l) { S.layoutName = ''; renderModal(true); }
        break;
      }
      case 'layout-load': if (game.applyLayout(id)) { renderModal(true); renderChrome(); } break;
      case 'layout-delete': if (window.confirm('Delete this saved layout?')) { game.deleteLayout(id); renderModal(true); } break;
      case 'slot-save': game.saveSlot(Number(el.dataset.slot) || 1); break;
      case 'slot-load': {
        const slotNo = Number(el.dataset.slot) || 1;
        if (!window.confirm(`Load backup slot ${slotNo}? Your current autosave is replaced.`)) break;
        if (game.loadSlot(slotNo)) {
          S.modal = null; $('modal-root').classList.add('hidden'); document.body.classList.remove('modal-open');
          closeCineOverlay(); $('cinematic').classList.add('hidden');
          S.heist = { missionId: null, diffId: 'standard', assignments: {} };
          S._shopKey = null; S._evKey = null; S._jailKey = null; S.welcomeShown = true;
          renderChrome(); renderTop();
        }
        break;
      }
      case 'reset-demo': {
        if (!window.confirm('Reset to the clean demo state? Current progress is lost. Layouts and the backup slot stay.')) break;
        S.confirmNew = false; S.confirmPrestige = false; S.layoutName = '';
        S.modal = null; $('modal-root').classList.add('hidden'); document.body.classList.remove('modal-open');
        closeCineOverlay(); $('cinematic').classList.add('hidden');
        game.resetDemo();
        S.heist = { missionId: null, diffId: 'standard', assignments: {} };
        S.pendingDayReport = null;
        S._shopKey = null; S._evKey = null; S._jailKey = null; S.welcomeShown = true;
        renderChrome(); renderTop();
        break;
      }
      case 'new-game': S.confirmNew = true; renderModal(true); break;
      case 'new-cancel': S.confirmNew = false; renderModal(true); break;
      case 'new-confirm': {
        S.confirmNew = false; S.confirmPrestige = false; S.layoutName = '';
        S.modal = null; $('modal-root').classList.add('hidden'); document.body.classList.remove('modal-open');
        closeCineOverlay(); $('cinematic').classList.add('hidden');
        game.newGame();
        S.heist = { missionId: null, diffId: 'standard', assignments: {} };
        S.pendingDayReport = null;
        S._shopKey = null; S._evKey = null; S._jailKey = null; S._evKey = null;
        S.welcomeShown = false;
        renderChrome(); renderTop();
        break;
      }

      // welcome / enforcement / offline / events
      case 'welcome-build': dismissWelcome(); if (game.mode !== 'build') game.setMode('build'); break;
      case 'welcome-explore': dismissWelcome(); game.setMode('explore'); break;
      case 'enforce-option': { game.resolveEnforcement(id); if (S.modal === 'enforcement' && !game.state.pendingEnforcement) closeModal(true); break; }
      case 'close-offline': game.offlineSummary = null; closeModal(true); break;
      case 'event-option': game.resolveEvent(id, false); break;
      default: break;
    }
  }

  root.addEventListener('click', onClick);

  root.addEventListener('change', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === 'import-file') {
      const file = t.files && t.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          closeCineOverlay(); $('cinematic').classList.add('hidden');
          const ok = game.importSave(String(reader.result || ''));
          if (ok) {
            S.modal = null; $('modal-root').classList.add('hidden'); document.body.classList.remove('modal-open');
            S.heist = { missionId: null, diffId: 'standard', assignments: {} };
            S.pendingDayReport = null;
            S.welcomeShown = true; S._shopKey = null; S._evKey = null; S._jailKey = null;
            renderChrome(); renderTop();
          }
        };
        reader.readAsText(file);
      }
      t.value = '';
      return;
    }
    const el = t.closest ? t.closest('[data-action]') : null;
    if (!el) return;
    if (el.dataset.action === 'heist-assign') {
      const role = el.dataset.role;
      const { asg } = validHeistPlan();
      if (el.value) asg[role] = el.value; else delete asg[role];
      renderModal(true);
    }
  });

  root.addEventListener('input', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === 'layout-name') S.layoutName = t.value;
    if (t.dataset && t.dataset.field === 'sensitivity') {
      game.state.settings.sensitivity = clamp(Number(t.value) || 1, 0.5, 2);
      const b = t.parentNode ? t.parentNode.querySelector('b') : null;
      if (b) b.textContent = Number(t.value).toFixed(1) + '×';
    }
    if (t.dataset && (t.dataset.field === 'sfxVolume' || t.dataset.field === 'musicVolume')) {
      const v = clamp(Number(t.value) || 0, 0, 1);
      game.state.settings[t.dataset.field] = v;
      const out = $('vol-' + t.dataset.field);
      if (out) out.textContent = Math.round(v * 100) + '%';
      game.emit('sound', 'tick');
    }
  });

  // =========================================================================
  // Game event wiring
  // =========================================================================
  game.on('toast', (t) => { if (t) toast(t.text, t.kind); });
  game.on('selection', (info) => { renderSelection(info || null); });
  game.on('placement', () => { renderPlacement(); });
  game.on('mode', () => { renderChrome(); });
  game.on('settings', () => { renderChrome(); if (S.modal === 'settings') renderModal(true); });
  game.on('state:major', () => { renderTop(); renderChrome(); refreshModal(); });
  game.on('log', () => { /* finance modal refreshes via state:major */ });
  game.on('offline', (sum) => { openModal('offline', sum); });
  game.on('heist:launched', (h) => { if (S.modal) closeModal(true); openCinematic(h); });
  game.on('heist:resume', () => {
    const act = game.state.activeHeists.filter((h) => !h.resolved).sort((a, b) => a.endsAt - b.endsAt);
    if (act.length) openCinematic(act[0]);
  });
  game.on('heist:result', (out) => { showCinematicResult(out); haptic(out && out.result === 'fail' ? [90, 50, 90] : [35, 45, 35]); });
  game.on('saved', (info) => { showSaveFlash(info && info.at); });
  game.on('enforcement:open', () => { openModal('enforcement'); });
  game.on('dayreport', (r) => { S.pendingDayReport = r; });
  game.on('enforcement:result', () => { if (S.modal === 'enforcement' && !game.state.pendingEnforcement) closeModal(true); });
  game.on('escape', () => {
    if (S.modal) closeModal();
    else if (S.cine) closeCineOverlay();
  });

  // Initial paint + ticker
  S.welcomeShown = false;
  renderChrome();
  renderTop();
  updateDynamic();
  setInterval(updateDynamic, 200);

  return { toast, updateDynamic };
}
