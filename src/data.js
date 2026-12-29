// ---------------------------------------------------------------------------
// CRIME EMPIRE: UNDERWORLD TYCOON — game data
// All businesses, substances, missions, officials and cities are fictional.
// ---------------------------------------------------------------------------

export const GAME_TITLE = 'CRIME EMPIRE';
export const CITY_NAME = 'Vesper City';
export const DAY_LENGTH = 420; // real seconds in one game day
export const LOFT_Y = 4.0;
export const FLOOR_H = 4.0; // clear height of each upper story
export const MAX_FLOORS = 6; // stories in the tallest warehouse
export const SAVE_KEY = 'crime-empire-save-v1';
export const LAYOUT_KEY = 'crime-empire-layouts-v1';

export const WORLD = {
  baseXMin: -20,
  baseXMax: 20,
  baseZMin: -15,
  gateZ: 15,
  gateHalf: 5,
  wallH: 7.6,
  cityStartZ: 46,
  yardHalf: 29,
};

export const HEAT_THRESHOLDS = [0, 15, 35, 60, 85, 115];
export const MAX_HEAT = 150;
export const WANTED_LABELS = [
  'Clean',
  'Minor Suspicion',
  'Active Investigation',
  'Major Criminal Activity',
  'Citywide Enforcement',
  'Maximum Wanted',
];

export const RANKS = [
  { name: 'Recruit', salary: 90, reqXp: 0, signCost: 400, mult: 1.0, badge: 'I' },
  { name: 'Associate', salary: 160, reqXp: 80, signCost: 1200, mult: 1.1, badge: 'II' },
  { name: 'Soldier', salary: 260, reqXp: 220, signCost: 3000, mult: 1.22, badge: 'III' },
  { name: 'Enforcer', salary: 400, reqXp: 430, signCost: 7000, mult: 1.36, badge: 'IV' },
  { name: 'Lieutenant', salary: 600, reqXp: 720, signCost: 16000, mult: 1.52, badge: 'V' },
  { name: 'Captain', salary: 900, reqXp: 1100, signCost: 38000, mult: 1.72, badge: 'VI', reqTier: 2 },
  { name: 'Underboss', salary: 1400, reqXp: 1600, signCost: 85000, mult: 1.95, badge: 'VII', reqTier: 4 },
  { name: 'Right-Hand Man', salary: 2100, reqXp: 2300, signCost: 180000, mult: 2.25, badge: 'VIII', reqTier: 6 },
];

export const SPECIALIZATIONS = ['Weapons', 'Production', 'Sales', 'Security', 'Tech', 'Driving'];

export const SPEC_COLORS = {
  Weapons: '#e05555',
  Production: '#58b7d6',
  Sales: '#e8b552',
  Security: '#9a86e8',
  Tech: '#50d6a0',
  Driving: '#e58c45',
};

export const HEIST_ROLES = {
  Driver: { spec: 'Driving', desc: 'Wheelman. Gets the crew in and out.' },
  Lookout: { spec: 'Sales', desc: 'Watches streets, cameras and timing.' },
  Muscle: { spec: 'Security', desc: 'Handles guards and keeps the crew calm.' },
  Tech: { spec: 'Tech', desc: 'Bypasses alarms, locks and systems.' },
  Inside: { spec: 'Sales', desc: 'Knows the target and its routines.' },
};

// --- Prestige -----------------------------------------------------------------
export const PRESTIGE_TIERS = [
  { name: 'Street Hustler', pp: 0, mult: 1.0, eff: 1.0, startCash: 75000, accent: '#8d949e', desc: 'A rented warehouse and a hard stare.' },
  { name: 'Neighborhood Boss', pp: 6, mult: 1.12, eff: 1.06, startCash: 85000, accent: '#b88a5f', desc: 'The block knows your name.' },
  { name: 'Block Captain', pp: 16, mult: 1.25, eff: 1.12, startCash: 100000, accent: '#c8a24a', desc: 'Every corner has eyes.' },
  { name: 'Gang Leader', pp: 30, mult: 1.4, eff: 1.18, startCash: 120000, accent: '#d4a13c', desc: 'You command soldiers, not just friends.' },
  { name: 'Crime Boss', pp: 48, mult: 1.58, eff: 1.25, startCash: 145000, accent: '#e07435', desc: 'The city starts to bend.' },
  { name: 'Underboss', pp: 72, mult: 1.8, eff: 1.32, startCash: 175000, accent: '#cf4a3a', desc: 'One step from the throne.' },
  { name: 'Kingpin', pp: 100, mult: 2.05, eff: 1.4, startCash: 210000, accent: '#c92f4a', desc: 'Your reach crosses every district.' },
  { name: 'Syndicate Leader', pp: 135, mult: 2.35, eff: 1.5, startCash: 260000, accent: '#b23cc4', desc: 'Other bosses answer when you call.' },
  { name: 'Crime Lord', pp: 178, mult: 2.75, eff: 1.62, startCash: 320000, accent: '#7e6bff', desc: 'The underworld is your machine.' },
  { name: 'Underworld Legend', pp: 230, mult: 3.2, eff: 1.75, startCash: 400000, accent: '#f6d36b', desc: 'They will tell stories about you forever.' },
];

// --- Expansions ---------------------------------------------------------------
export const EXPANSIONS = [
  { id: 'east', name: 'East Wing', code: 'E1', desc: 'Weld on an 8 m east bay.', dx: 8, dz: 0, cost: 35000, reqTier: 0 },
  { id: 'west', name: 'West Wing', code: 'W1', desc: 'Add a 6 m west bay.', dx: -6, dz: 0, cost: 30000, reqTier: 0 },
  { id: 'north', name: 'North Bay', code: 'N1', desc: 'Extend 8 m to the north.', dx: 0, dz: 8, cost: 50000, reqTier: 1 },
  { id: 'east2', name: 'East Dock Extension', code: 'E2', desc: 'Add 10 m on the east side.', dx: 10, dz: 0, cost: 110000, reqTier: 3 },
  { id: 'west2', name: 'West Depot Extension', code: 'W2', desc: 'Add 8 m on the west side.', dx: -8, dz: 0, cost: 150000, reqTier: 5 },
  { id: 'north2', name: 'Deep North Bay', code: 'N2', desc: 'Add 12 m of deep storage.', dx: 0, dz: 12, cost: 240000, reqTier: 7 },
];

// --- Real estate: bigger warehouses -------------------------------------------
// The loading gate always stays on the south side (zMax = 15). A bigger property adds width on
// both sides and depth to the north. Your placed objects stay where they are.
export const ESTATES = [
  { id: 'shed', name: 'Starter Shed', code: 'W0', halfW: 20, depth: 15, cost: 0, reqTier: 0, desc: 'The starter warehouse in the Industrial District. 40 × 30 m floor.' },
  { id: 'depot', name: 'Depot Warehouse', code: 'W1', halfW: 28, depth: 21, cost: 150000, reqTier: 1, desc: 'Move into the depot next door. A 56 × 36 m floor: 16 m wider and 6 m deeper. Every object comes with you.' },
  { id: 'harbor', name: 'Harbor Warehouse', code: 'W2', halfW: 38, depth: 30, cost: 380000, reqTier: 3, desc: 'A 76 × 45 m harbor warehouse. Room for a full production line on every floor.' },
  { id: 'terminal', name: 'Port Freight Terminal', code: 'W3', halfW: 48, depth: 40, cost: 850000, reqTier: 6, desc: 'A 96 × 55 m freight terminal. The biggest warehouse in Vesper City.' },
];

// --- Real estate: extra floors -------------------------------------------------
// The warehouse starts with 1 story. Each plan adds the next floor, up to 6 stories.
export const FLOOR_PLANS = [
  { floor: 2, cost: 60000, reqTier: 0, desc: 'Pour a steel-concrete deck across the whole warehouse. Opens floor 2 for objects and stations.' },
  { floor: 3, cost: 120000, reqTier: 1, desc: 'Add the third story with its full floor deck.' },
  { floor: 4, cost: 220000, reqTier: 2, desc: 'Add the fourth story with its full floor deck.' },
  { floor: 5, cost: 380000, reqTier: 4, desc: 'Add the fifth story with its full floor deck.' },
  { floor: 6, cost: 600000, reqTier: 6, desc: 'Add the sixth and top story. The warehouse is now a 6-story tower.' },
];

// --- Item catalog -------------------------------------------------------------
// income = base cash per game-minute at full staffing. opCost = daily overhead.
const C = (id, name, code, cat, kind, price, w, d, h, extra = {}) => ({
  id, name, code, cat, kind, price, w, d, h,
  income: 0, opCost: 0, risk: 0, staff: 0, spec: '', tier: 0,
  desc: '', elev: 0, heightAdjust: false, noCollide: false,
  unique: false, platform: false, levelAccess: false, storage: false,
  bonus: {}, ...extra,
});

export const CATALOG = [
  // ------------------------------ WEAPONS ------------------------------------
  C('pistol_table', 'Pistol Display Table', 'PST', 'weapons', 'station', 2500, 2.6, 1.4, 1.6,
    { income: 55, opCost: 90, risk: 2, staff: 1, spec: 'Weapons', desc: 'A lit glass case of fictional sidearms. Sells to select buyers.' }),
  C('smg_table', 'SMG Display Table', 'SMG', 'weapons', 'station', 7500, 2.8, 1.4, 1.6,
    { income: 110, opCost: 140, risk: 3, staff: 1, spec: 'Weapons', desc: 'Compact display table for fictional rapid-fire pieces.' }),
  C('shotgun_table', 'Shotgun Display Table', 'SHG', 'weapons', 'station', 4800, 2.8, 1.4, 1.6,
    { income: 80, opCost: 110, risk: 3, staff: 1, spec: 'Weapons', desc: 'A heavy display rack with fictional scatter guns.' }),
  C('rifle_table', 'Rifle Display Table', 'RFL', 'weapons', 'station', 6000, 3.0, 1.4, 1.7,
    { income: 95, opCost: 125, risk: 3, staff: 1, spec: 'Weapons', desc: 'Long guns on velvet stands. High demand, high scrutiny.' }),
  C('heavy_table', 'Heavy Weapons Display', 'HVY', 'weapons', 'station', 14000, 3.4, 1.6, 1.8,
    { income: 160, opCost: 230, risk: 4, staff: 1, spec: 'Weapons', tier: 2, desc: 'Fictional heavy ordnance display. Draws serious heat.' }),
  C('ammo_storage', 'Ammunition Storage', 'AMMO', 'weapons', 'station', 3200, 2.4, 1.1, 2.2,
    { income: 50, opCost: 80, risk: 2, staff: 1, spec: 'Weapons', storage: true, desc: 'Stacked crates of fictional training rounds.' }),
  C('maintenance_bench', 'Weapon Maintenance Bench', 'FIX', 'weapons', 'station', 4200, 2.8, 1.2, 1.5,
    { income: 70, opCost: 80, risk: 1, staff: 1, spec: 'Weapons', desc: 'Cleaning, polishing and custom work for fictional props.' }),
  C('weapon_vault', 'Secure Weapon Vault', 'VLT', 'weapons', 'station', 18000, 3.2, 2.2, 2.9,
    { income: 140, opCost: 190, risk: 4, staff: 1, spec: 'Weapons', tier: 1, desc: 'A locked vault for premium fictional inventory.' }),
  C('gilded_pistol_table', 'Gilded Pistol Table', 'GLD', 'weapons', 'station', 18000, 2.8, 1.5, 1.7,
    { income: 130, opCost: 160, risk: 2, staff: 1, spec: 'Weapons', tier: 2, desc: 'Prestige-exclusive design with gold trim and brighter margins.' }),
  C('legend_forge', 'Legend Forge', 'LEG', 'weapons', 'station', 320000, 3.6, 1.8, 2.0,
    { income: 900, opCost: 600, risk: 3, staff: 1, spec: 'Weapons', tier: 9, desc: 'Underworld-legend exclusive workshop. The finest fictional pieces in the city.' }),

  // ------------------------------ PRODUCT ------------------------------------
  C('cannabis_table', 'Botanical Grow Table', 'BOT', 'product', 'station', 3800, 2.8, 1.5, 2.0,
    { income: 75, opCost: 110, risk: 2, staff: 1, spec: 'Production', desc: 'A fictional indoor botanical table with grow lights.' }),
  C('pharma_station', 'Pharma Mixing Station', 'PHR', 'product', 'station', 7000, 2.8, 1.5, 1.8,
    { income: 105, opCost: 150, risk: 3, staff: 1, spec: 'Production', desc: 'Fictional pill-press and blending station. Numbers only.' }),
  C('powder_packager', 'Powder Packaging Station', 'PWD', 'product', 'station', 9500, 3.0, 1.6, 1.9,
    { income: 130, opCost: 190, risk: 4, staff: 1, spec: 'Production', desc: 'Fictional sealed pouches and scales. High risk, high margin.' }),
  C('product_racks', 'Product Storage Racks', 'RACK', 'product', 'station', 3000, 2.6, 1.0, 2.4,
    { income: 45, opCost: 70, risk: 1, staff: 1, spec: 'Production', storage: true, desc: 'Racked boxes for fictional product inventory.' }),
  C('distribution_desk', 'Distribution Desk', 'DIST', 'product', 'station', 6000, 2.8, 1.3, 1.6,
    { income: 100, opCost: 120, risk: 2, staff: 1, spec: 'Sales', storage: true, desc: 'Dispatch, invoices and quiet deliveries.' }),
  C('secure_inventory', 'Secure Inventory Room', 'INV', 'product', 'station', 12000, 3.8, 3.0, 3.0,
    { income: 65, opCost: 150, risk: 1, staff: 1, spec: 'Production', storage: true, desc: 'A caged stock room that keeps product safe from raids.' }),

  // ------------------------------ OTHER --------------------------------------
  C('counterfeit_workshop', 'Counterfeit Workshop', 'CNT', 'other', 'station', 7500, 3.2, 1.6, 1.8,
    { income: 95, opCost: 140, risk: 2, staff: 1, spec: 'Production', desc: 'Fictional presses and designer knock-off workshops.' }),
  C('stolen_goods_desk', 'Stolen Goods Desk', 'STOL', 'other', 'station', 5000, 2.6, 1.3, 1.6,
    { income: 90, opCost: 100, risk: 3, staff: 1, spec: 'Sales', storage: true, desc: 'Fictional resale desk for goods of questionable origin.' }),
  C('gambling_room', 'Underground Gambling Room', 'GAMB', 'other', 'room', 26000, 7.5, 6.2, 3.2,
    { income: 230, opCost: 330, risk: 4, staff: 2, spec: 'Sales', tier: 1, unique: true, desc: 'Card tables, dice cage and a cashier. Two staff required.' }),
  C('black_market_office', 'Black-Market Trading Office', 'BLK', 'other', 'room', 16000, 6.4, 5.2, 3.2,
    { income: 140, opCost: 180, risk: 4, staff: 1, spec: 'Sales', tier: 1, unique: true, desc: 'A dim broker office for fictional contraband lots.' }),
  C('luxury_exchange', 'Luxury Goods Exchange', 'LUX', 'other', 'room', 22000, 7.0, 5.4, 3.2,
    { income: 180, opCost: 220, risk: 3, staff: 1, spec: 'Sales', tier: 2, unique: true, desc: 'Watches, art and rare collectibles change hands here.' }),
  C('crystal_casino', 'Crystal Casino Floor', 'CRYS', 'other', 'room', 180000, 11.0, 8.6, 3.6,
    { income: 480, opCost: 700, risk: 4, staff: 2, spec: 'Sales', tier: 6, unique: true, desc: 'Prestige-exclusive crystal-lit casino with elite payouts.' }),

  // ------------------------------ ROOMS --------------------------------------
  C('small_office', 'Small Office', 'OFF', 'rooms', 'room', 6000, 7.0, 5.4, 3.2,
    { tier: 0, unique: true, bonus: { eff: 0.03 }, desc: 'The first office. Desk, terminal, safe and a creaky chair. +3% staff efficiency.' }),
  C('heist_room', 'Heist Planning Room', 'PLAN', 'rooms', 'room', 18000, 9.0, 6.6, 3.5,
    { tier: 0, unique: true, desc: 'A dedicated planning room with city map, mission board and crew screens. Required to launch heists.' }),
  C('gang_hq', 'Gang Headquarters', 'HQ', 'rooms', 'room', 55000, 10.0, 8.0, 3.8,
    { tier: 3, unique: true, bonus: { loyalty: 6, hireQuality: 8 }, desc: 'A command room with banners, lockers and a war table. Employees gain loyalty and better recruits appear.' }),
  C('armory_showroom', 'Armory Showroom', 'ARMR', 'rooms', 'room', 70000, 10.0, 8.0, 3.8,
    { tier: 3, unique: true, bonus: { heist: 5, weaponsIncome: 0.08 }, desc: 'Glass armory displays for fictional pieces. +5 heist power, +8% weapons income.' }),
  C('private_casino', 'Private Casino', 'CASA', 'rooms', 'room', 85000, 11.0, 9.0, 3.8,
    { tier: 4, unique: true, income: 320, opCost: 420, risk: 4, staff: 2, spec: 'Sales', bonus: { respect: 3 }, desc: 'High-limit private tables and a gold cage. Two staff required.' }),
  C('executive_office', 'Luxury Executive Office', 'EXEC', 'rooms', 'room', 65000, 8.0, 6.2, 3.6,
    { tier: 5, unique: true, bonus: { income: 0.08 }, desc: 'A mahogany-and-glass office for the boss. +8% empire income.' }),
  C('intelligence_center', 'Intelligence Center', 'INTL', 'rooms', 'room', 90000, 9.0, 7.0, 3.6,
    { tier: 5, unique: true, bonus: { heist: 6, raid: 0.1 }, desc: 'Server racks, wall screens and a signal desk. +6 heist power, -10% raid chance.' }),
  C('nightclub', 'Underground Nightclub', 'CLUB', 'rooms', 'room', 95000, 12.0, 10.0, 4.0,
    { tier: 4, unique: true, income: 280, opCost: 380, risk: 4, staff: 2, spec: 'Sales', bonus: { respect: 4, flashy: 3 }, desc: 'Neon dance floor, DJ booth and VIP lounge. Two staff required.' }),
  C('underground_vault', 'Underground Vault', 'UVLT', 'rooms', 'room', 120000, 10.0, 8.0, 3.6,
    { tier: 6, unique: true, bonus: { income: 0.05, confiscation: 0.2 }, desc: 'A bank-grade vault built into the floor. +5% income, -20% losses when raided.' }),
  C('penthouse_office', 'Luxury Penthouse Office', 'PENT', 'rooms', 'room', 130000, 9.0, 7.2, 3.6,
    { tier: 6, unique: true, bonus: { income: 0.12, influencePerDay: 1 }, desc: 'Skyline glass, leather and marble. +12% income, +1 influence each day.' }),
  C('syndicate_room', 'Syndicate Meeting Room', 'SYND', 'rooms', 'room', 160000, 11.0, 8.2, 3.8,
    { tier: 7, unique: true, bonus: { income: 0.1, heist: 8, influencePerDay: 1 }, desc: 'A round table for the city’s most dangerous people. +10% income, +8 heist power.' }),

  // ------------------------------ FURNITURE / DECOR ---------------------------
  C('crate_stack', 'Crate Stack', 'CRAT', 'furniture', 'furniture', 250, 1.8, 1.8, 1.8, { desc: 'Wooden shipping crates. Cheap cover and filler.' }),
  C('metal_shelf', 'Metal Shelf', 'SHLF', 'furniture', 'furniture', 800, 2.4, 0.8, 2.4, { desc: 'Industrial shelving with boxes and parts.' }),
  C('office_desk', 'Office Desk', 'DESK', 'furniture', 'furniture', 900, 2.2, 1.1, 1.1, { desc: 'A solid desk with monitor and lamp.' }),
  C('sofa', 'Leather Sofa', 'SOFA', 'furniture', 'furniture', 1200, 2.8, 1.2, 0.95, { desc: 'Deep crimson leather. A boss needs somewhere to sit.' }),
  C('lounge_chair', 'Lounge Chair', 'SEAT', 'furniture', 'furniture', 500, 1.2, 1.2, 1.0, { desc: 'A worn armchair for the crew lounge.' }),
  C('plant', 'Potted Palm', 'PLNT', 'furniture', 'decor', 300, 0.9, 0.9, 1.8, { desc: 'Something alive in a concrete box.' }),
  C('floor_lamp', 'Industrial Floor Lamp', 'LAMP', 'furniture', 'decor', 350, 0.6, 0.6, 2.2, { desc: 'Warm work light on a steel tripod.' }),
  C('bar_counter', 'Private Bar Counter', 'BAR', 'furniture', 'furniture', 3500, 3.4, 1.2, 1.25, { desc: 'Bottles, glasses and a polished top.' }),
  C('rug', 'Crimson Area Rug', 'RUG', 'furniture', 'decor', 600, 3.4, 2.4, 0.05, { noCollide: true, desc: 'Walk-over rug. Add colour to a cold floor.' }),
  C('safe', 'Floor Safe', 'SAFE', 'furniture', 'furniture', 1800, 1.3, 1.3, 1.7, { desc: 'A heavy combination safe. Mostly for show.' }),
  C('statue', 'Marble Bust', 'STAT', 'furniture', 'decor', 2500, 1.0, 1.0, 2.3, { desc: 'A stern classical bust on a plinth.' }),
  C('tv_screen', 'Wall Screen', 'SCRN', 'furniture', 'decor', 2400, 2.4, 0.3, 1.4, { elev: 2.1, heightAdjust: true, desc: 'A large wall screen with market data. Adjust its height.' }),
  C('neon_sign', 'Neon Sign', 'NEON', 'furniture', 'decor', 1500, 2.2, 0.25, 0.8, { elev: 3.0, heightAdjust: true, desc: 'A crimson or gold neon accent. Adjust its height.' }),
  C('ceiling_lamp', 'Hanging Work Lamp', 'LITE', 'furniture', 'decor', 700, 1.4, 1.4, 0.7, { elev: 6.2, heightAdjust: true, desc: 'Industrial pendant light. Adds a warm glow.' }),
  C('red_neon_emblem', 'Crime Empire Emblem', 'EMBL', 'furniture', 'decor', 6000, 3.0, 0.3, 1.6, { elev: 3.4, heightAdjust: true, tier: 2, desc: 'A glowing crest for the wall. Prestige-exclusive.' }),
  C('gold_statue', 'Solid Gold Panther', 'AURM', 'furniture', 'decor', 25000, 1.4, 1.0, 2.4, { tier: 4, desc: 'An absurdly expensive gold panther. Pure intimidation.' }),
  C('syndicate_throne', 'Syndicate Throne', 'THRN', 'furniture', 'decor', 250000, 2.6, 2.2, 3.2, { tier: 9, desc: 'Underworld-legend exclusive throne. Black marble, crimson leather, gold claws.' }),

  // ------------------------------ STRUCTURE ----------------------------------
  C('brick_wall', 'Brick Wall Segment', 'WALL', 'structure', 'structure', 250, 3.0, 0.3, 3.2, { desc: '3 m free-standing brick wall segment. Build any room you want.' }),
  C('steel_wall', 'Gunmetal Wall Segment', 'STLW', 'structure', 'structure', 450, 3.0, 0.3, 3.2, { desc: '3 m matte steel partition.' }),
  C('crimson_wall', 'Crimson Accent Wall', 'CRMW', 'structure', 'structure', 650, 3.0, 0.3, 3.2, { tier: 1, desc: '3 m lacquered crimson feature wall with gold trim.' }),
  C('glass_partition', 'Glass Partition', 'GLAS', 'structure', 'structure', 600, 3.0, 0.15, 2.8, { desc: '3 m glass wall segment. See-through with a steel frame.' }),
  C('window_wall', 'Window Wall Segment', 'WIND', 'structure', 'structure', 450, 3.0, 0.25, 3.2, { desc: '3 m wall segment with factory windows.' }),
  C('garage_door', 'Roller Garage Door', 'DOOR', 'structure', 'structure', 4000, 6.0, 0.4, 4.6, { tier: 1, desc: 'A 6 m industrial roller door. Decorative frame for a garage bay.' }),
  C('security_gate', 'Security Gate', 'GATE', 'structure', 'structure', 3200, 4.0, 0.6, 3.2, { tier: 2, desc: 'A 4 m steel gate with warning light. -4% raid chance.' , bonus: { raid: 0.04 } }),
  C('pillar', 'Steel Pillar', 'PILL', 'structure', 'structure', 350, 0.8, 0.8, 4.2, { tier: 0, desc: 'A riveted support column.' }),
  C('staircase', 'Steel Staircase', 'STRS', 'structure', 'structure', 2500, 2.4, 4.4, 4.0, { tier: 0, levelAccess: true, desc: 'Access to upper floors. Required for objects and staffed stations above the ground floor.' }),
  C('elevator', 'Freight Elevator', 'LIFT', 'structure', 'structure', 12000, 2.2, 2.2, 4.2, { tier: 2, levelAccess: true, desc: 'A compact freight lift. Also gives access to every upper floor.' }),
  C('loft_deck', 'Loft Deck', 'LOFT', 'structure', 'structure', 9000, 10.0, 6.0, 0.35, { platform: true, desc: 'A 10×6 m elevated steel deck at 4 m. On a 1-story warehouse, switch placement level to UPPER to build on it.' }),
  C('floor_pad', 'Painted Floor Pad', 'PAD', 'structure', 'decor', 300, 4.0, 3.0, 0.04, { noCollide: true, desc: 'A 4×3 m painted floor section. Customise the floor colour.' }),

  // ------------------------------ SECURITY -----------------------------------
  C('security_camera', 'Security Camera', 'CAM', 'security', 'security', 900, 0.5, 0.5, 0.7, { elev: 4.8, heightAdjust: true, bonus: { raid: 0.04 }, desc: '-4% raid chance. Adjust its height.' }),
  C('alarm_system', 'Alarm System', 'ALRM', 'security', 'security', 1400, 0.7, 0.4, 0.9, { elev: 3.4, heightAdjust: true, bonus: { raid: 0.04, confiscation: 0.08 }, desc: '-4% raid chance, -8% stock lost to raids.' }),
  C('guard_post', 'Guard Post', 'GRD', 'security', 'security', 3800, 2.2, 2.2, 1.3, { staff: 1, spec: 'Security', bonus: { raid: 0.06, defense: 8 }, desc: 'A staffed security desk. -6% raid chance and stronger defence against rivals.' }),
];

export const CATALOG_BY_ID = Object.fromEntries(CATALOG.map((d) => [d.id, d]));

export const SHOP_TABS = [
  { id: 'weapons', label: 'Weapons', glyph: '⚔' },
  { id: 'product', label: 'Product', glyph: '⚗' },
  { id: 'other', label: 'Other', glyph: '◈' },
  { id: 'rooms', label: 'Rooms', glyph: '⌂' },
  { id: 'furniture', label: 'Furniture', glyph: '▤' },
  { id: 'structure', label: 'Build', glyph: '▦' },
  { id: 'security', label: 'Security', glyph: '◎' },
  { id: 'expand', label: 'Real Estate', glyph: '⤢' },
];

// --- Heists -------------------------------------------------------------------
export const HEIST_DIFFICULTIES = [
  { id: 'quiet', name: 'Quiet', desc: 'Low profile. Less reward, less heat, higher success.', rewardMult: 0.82, chanceMod: 12, heatMult: 0.55, costMult: 0.8 },
  { id: 'standard', name: 'Standard', desc: 'Balanced plan and execution.', rewardMult: 1.0, chanceMod: 0, heatMult: 1.0, costMult: 1.0 },
  { id: 'loud', name: 'Loud', desc: 'Hit hard and fast. Big reward, big heat, harder escape.', rewardMult: 1.55, chanceMod: -16, heatMult: 1.65, costMult: 1.25 },
];

export const HEISTS = [
  {
    id: 'jewelry', name: 'Glass & Gold Jewelry', cat: 'Jewelry Store', code: 'JWL', security: 1, minCrew: 2,
    roles: ['Driver', 'Lookout'], reward: [18000, 30000], prep: 800, heat: 10, duration: 16, tier: 0,
    gear: ['masks', 'lockpicks'], color: '#e8b552', desc: 'A small jewellery shop on the edge of Downtown. Thin locks, one sleepy guard and a very full window display.',
  },
  {
    id: 'armored', name: 'Armored Transport Interception', cat: 'Armored Transport', code: 'ARM', security: 3, minCrew: 3,
    roles: ['Driver', 'Muscle', 'Tech'], reward: [52000, 82000], prep: 2800, heat: 22, duration: 19, tier: 0,
    gear: ['masks', 'smg', 'jammer'], color: '#83949e', desc: 'A fictional cash truck runs the same industrial route every night. Stop it, crack the cargo and vanish before backup arrives.',
  },
  {
    id: 'mansion', name: 'Luxury Mansion Job', cat: 'Luxury Mansion', code: 'MNS', security: 2, minCrew: 3,
    roles: ['Driver', 'Lookout', 'Tech'], reward: [45000, 74000], prep: 2200, heat: 14, duration: 18, tier: 1,
    gear: ['masks', 'lockpicks', 'jammer'], color: '#b48be0', desc: 'A tech billionaire leaves for a gala at nine. The art vault in his study is old, heavy and poorly watched.',
  },
  {
    id: 'bank', name: 'First Vesper Bank & Trust', cat: 'Bank Robbery', code: 'BNK', security: 4, minCrew: 4,
    roles: ['Driver', 'Lookout', 'Muscle', 'Tech'], reward: [95000, 150000], prep: 6000, heat: 32, duration: 22, tier: 1,
    gear: ['masks', 'smg', 'torch', 'jammer'], color: '#4ea8d8', desc: 'A marble bank with a vault full of fictional bonds and cash. Cameras everywhere. You need four strong roles on the board.',
  },
  {
    id: 'gallery', name: 'Nocturne Art Gallery', cat: 'Art Gallery', code: 'ART', security: 3, minCrew: 3,
    roles: ['Driver', 'Lookout', 'Tech'], reward: [70000, 112000], prep: 4200, heat: 20, duration: 20, tier: 2,
    gear: ['masks', 'lockpicks', 'jammer', 'smoke'], color: '#d85f8a', desc: 'A private gallery showing paintings that officially do not exist. Fictional sensor beams guard the main hall.',
  },
  {
    id: 'warehouse', name: 'Rival High-Value Warehouse', cat: 'Warehouse Robbery', code: 'WHS', security: 4, minCrew: 4,
    roles: ['Driver', 'Lookout', 'Muscle', 'Tech'], reward: [120000, 188000], prep: 5500, heat: 30, duration: 22, tier: 2,
    gear: ['masks', 'rifle', 'torch', 'smoke'], color: '#e0934e', desc: 'A rival crew stores a shipment of fictional luxury goods in a dockside warehouse. Take it before they move it.',
  },
  {
    id: 'casino', name: 'The Gilded Crown Casino', cat: 'Casino Robbery', code: 'CSN', security: 5, minCrew: 5,
    roles: ['Driver', 'Lookout', 'Muscle', 'Muscle', 'Tech'], reward: [175000, 275000], prep: 12000, heat: 42, duration: 26, tier: 3,
    gear: ['masks', 'smg', 'torch', 'jammer', 'smoke'], color: '#f2c94c', desc: 'The most secure cash cage in Vesper City. Five roles, heavy security and a famous vault. Only a true crew can touch it.',
  },
];

export const GEAR = {
  masks: { name: 'Getaway Masks', code: 'MSK', cost: 500, desc: 'Basic identity cover for any crew.' },
  lockpicks: { name: 'Lockpick Set', code: 'LCK', cost: 1000, desc: 'Mechanical bypass kit.' },
  smoke: { name: 'Smoke Grenades', code: 'SMK', cost: 900, desc: 'Cover for a clean exit.' },
  jammer: { name: 'Signal Jammer', code: 'JAM', cost: 6000, desc: 'Disrupts cameras and alarms for a few minutes.' },
  torch: { name: 'Cutting Torch', code: 'TRCH', cost: 4500, desc: 'Opens fictional vault hinges and grates.' },
  smg: { name: 'SMG Kit', code: 'SMG', cost: 8000, desc: 'Crew equipment for armed roles.' },
  rifle: { name: 'Rifle Kit', code: 'RFL', cost: 12000, desc: 'Long-gun crew equipment for heavy jobs.' },
};

// --- Officials ----------------------------------------------------------------
export const OFFICIALS = [
  { id: 'vega', name: 'Dana Vega', role: 'Patrol Officer', rank: 1, personality: 'Nervous', corruption: 58, influence: 18, loyalty: 36, risk: 18, favors: ['heat', 'intel', 'protect'], known: true, tier: 0, bio: 'Walks the Industrial beat. Complains about overtime and loans.' },
  { id: 'pike', name: 'Toby Pike', role: 'Deputy', rank: 1, personality: 'Greedy', corruption: 66, influence: 26, loyalty: 30, risk: 26, favors: ['heat', 'intel', 'connect'], known: true, tier: 0, bio: 'Serves papers and loses them for a price. Small reach, big appetite.' },
  { id: 'ryker', name: 'Marcus Ryker', role: 'Detective', rank: 2, personality: 'Pragmatic', corruption: 38, influence: 46, loyalty: 24, risk: 32, favors: ['delay', 'intel', 'heat'], known: true, tier: 0, bio: 'A tired investigator who believes every case has a price.' },
  { id: 'marrow', name: 'Iris Marrow', role: 'Prosecutor', rank: 3, personality: 'Icy', corruption: 28, influence: 58, loyalty: 20, risk: 38, favors: ['legal', 'delay'], known: true, tier: 0, bio: 'Sharp, careful and expensive. She never promises twice.' },
  { id: 'hale', name: 'Evelyn Hale', role: 'Police Captain', rank: 4, personality: 'Ambitious', corruption: 44, influence: 68, loyalty: 22, risk: 42, favors: ['delay', 'protect', 'heat'], known: false, tier: 0, bio: 'Runs the precinct like a business. Can make patrols look the other way.' },
  { id: 'thorne', name: 'Solomon Thorne', role: 'Judge', rank: 5, personality: 'Corrupt', corruption: 72, influence: 84, loyalty: 26, risk: 48, favors: ['legal', 'delay', 'protect'], known: false, tier: 1, bio: 'Presides over the most important cases in Vesper City. Rumoured to keep a price list.' },
  { id: 'lane', name: 'Mira Lane', role: 'City Official', rank: 3, personality: 'Calculating', corruption: 49, influence: 72, loyalty: 28, risk: 36, favors: ['connect', 'protect', 'heat'], known: false, tier: 1, bio: 'Licenses, zoning and permits. She knows everyone worth knowing.' },
  { id: 'kane', name: 'Harlan Kane', role: 'Deputy', rank: 1, personality: 'Loyal', corruption: 52, influence: 22, loyalty: 44, risk: 20, favors: ['heat', 'intel'], known: false, tier: 2, bio: 'A quiet deputy who wants a comfortable retirement.' },
];

export const FAVORS = {
  heat: { name: 'Cool the Heat', cost: 4, desc: 'Ask them to pull patrols back and bury a report. Lowers heat.', icon: '▼' },
  delay: { name: 'Delay Investigation', cost: 5, desc: 'Stalls the next enforcement action for 3 minutes.', icon: '⏳' },
  intel: { name: 'Buy Intel', cost: 3, desc: 'Advance warning on enforcement. Cuts the next fine and heat gain.', icon: '◉' },
  legal: { name: 'Legal Insurance', cost: 6, desc: 'Adds one Court Favor. Use it in court to add +16% to contesting a case.', icon: '§' },
  protect: { name: 'Protection', cost: 7, desc: 'No enforcement events for 2.5 minutes.', icon: '⛨' },
  connect: { name: 'Political Connection', cost: 6, desc: 'Unlocks a new official contact.', icon: '✦' },
};

export const GIFT_COST = 5000;

// --- Vehicles -----------------------------------------------------------------
export const VEHICLES = [
  { id: 'starter', name: 'Starter Sedan', maker: 'Vesper Motors', code: 'SED', price: 0, speed: 18, accel: 8.5, handling: 2.3, desc: 'A dented four-door with a strong engine. It gets you there.', color: '#3b424c', class: 'Sedan', heistBonus: 0, dealer: false, passengers: 3 },
  { id: 'sedan', name: 'Vesper GT Sedan', maker: 'Vesper Motors', code: 'GT', price: 18000, speed: 22, accel: 10, handling: 2.6, desc: 'A clean executive sedan with tuned suspension.', color: '#222831', class: 'Sedan', heistBonus: 1, passengers: 3 },
  { id: 'pickup', name: 'Dock Hauler Pickup', maker: 'Foundry Works', code: 'PKP', price: 24000, speed: 21, accel: 9, handling: 2.0, desc: 'A heavy-duty pickup built for loading docks.', color: '#58351f', class: 'Pickup Truck', heistBonus: 1, passengers: 2 },
  { id: 'van', name: 'Getaway Van', maker: 'Foundry Works', code: 'VAN', price: 28000, speed: 20, accel: 8.2, handling: 1.9, desc: 'Sliding doors, tinted glass and room for a crew. +2 heist power.', color: '#d8d4c7', class: 'Van', heistBonus: 2, passengers: 4 },
  { id: 'suv', name: 'Night Rover SUV', maker: 'Vesper Motors', code: 'SUV', price: 36000, speed: 23, accel: 10, handling: 2.2, desc: 'Big, dark and comfortable on any road.', color: '#15191f', class: 'SUV', heistBonus: 2, passengers: 4 },
  { id: 'muscle', name: 'Block Runner Muscle', maker: 'Redline Customs', code: 'MUS', price: 48000, speed: 30, accel: 15, handling: 2.2, desc: 'A roaring muscle car with a hood scoop and no manners.', color: '#8e1b26', class: 'Muscle Car', heistBonus: 2, passengers: 1 },
  { id: 'sports', name: 'Crimson Fang Sports', maker: 'Redline Customs', code: 'SPT', price: 62000, speed: 34, accel: 16, handling: 3.1, desc: 'Low, loud and quick. The best wheelman car in the city.', color: '#c0142e', class: 'Sports Car', heistBonus: 3, passengers: 1 },
  { id: 'armored', name: 'Bastion Armored Truck', maker: 'Bulwark Defense', code: 'ARM', price: 95000, speed: 24, accel: 9, handling: 2.0, desc: 'Plated panels and a reinforced bumper. +5 heist power.', color: '#4b535a', class: 'Armored Vehicle', heistBonus: 5, passengers: 3 },
  { id: 'luxury', name: 'Gold Standard Limousine', maker: 'Maison Royce', code: 'LUX', price: 150000, speed: 27, accel: 11, handling: 2.4, desc: 'A long champagne-and-gold limousine. Pure empire status.', color: '#c9a24a', class: 'Luxury Vehicle', heistBonus: 4, passengers: 4 },
];

export const VEHICLE_BY_ID = Object.fromEntries(VEHICLES.map((v) => [v.id, v]));
export const VEHICLE_PAINTS = [
  { name: 'Obsidian', hex: '#15171c' }, { name: 'Gunmetal', hex: '#444c57' }, { name: 'Crimson', hex: '#a3132c' },
  { name: 'Gold', hex: '#c9a24a' }, { name: 'Ivory', hex: '#ded8c8' }, { name: 'Cobalt', hex: '#274b82' },
  { name: 'Emerald', hex: '#1f6b4f' }, { name: 'Violet', hex: '#56388e' },
];
export const VEHICLE_UPGRADES = [
  { id: 'engine', name: 'Engine Tuning', desc: '+10% top speed, +8% acceleration per level', baseCost: 5000 },
  { id: 'turbo', name: 'Turbo Kit', desc: '+12% acceleration per level', baseCost: 7000 },
  { id: 'tires', name: 'Sport Tires', desc: '+10% handling per level', baseCost: 4000 },
  { id: 'armor', name: 'Armor Plating', desc: '+1 heist power and -5% chase loss per level', baseCost: 9000 },
];
export const MAX_UPGRADE_LEVEL = 3;

// --- Districts & rivals -------------------------------------------------------
export const RIVALS = [
  { id: 'serpents', name: 'Iron Serpents', boss: '“Rust” Koval', color: '#4f8fd8', desc: 'Biker crew that controls freight and protection in the Industrial District.', aggression: 0.55 },
  { id: 'saints', name: 'Vesper Saints', boss: '“Saint” Marlo', color: '#e0b84f', desc: 'Old-school racketeers with friends in commerce and entertainment.', aggression: 0.45 },
  { id: 'court', name: 'Crimson Court', boss: 'Lady Vespera', color: '#e04863', desc: 'Flashy social-club gang tied to nightlife and the residential drug trade.', aggression: 0.5 },
  { id: 'hand', name: 'Gilded Hand', boss: 'Mr. Aurel', color: '#c29a45', desc: 'Quiet professionals who own Downtown finance and wealthy clients.', aggression: 0.4 },
];

// strength = how tough the rival crew is in that district (1 = normal).
// income = turf cash paid every minute while you control the district (50%+ and ahead of the rival).
export const DISTRICTS = [
  { id: 'industrial', name: 'Industrial District', code: 'IND', rivalId: 'serpents', player: 14, rival: 62, strength: 1.0, income: 22, desc: 'Rail yards, factories and cheap warehouses. Home to the Iron Serpents.', perk: { key: 'carRepair', label: 'Garage Row', desc: 'Car repair after a police chase costs 30% less.' }, travel: { x: 7, z: 72 }, color: '#8b6f52', terrain: 'industrial' },
  { id: 'downtown', name: 'Downtown', code: 'DTN', rivalId: 'hand', player: 8, rival: 70, strength: 1.4, income: 36, desc: 'Glass towers, banks and courthouses. The Gilded Hand owns the marble floors.', perk: { key: 'fineCut', label: 'Legal Row', desc: 'Police fines cost 20% less.' }, travel: { x: 7, z: 120 }, color: '#5d7b97', terrain: 'downtown' },
  { id: 'residential', name: 'Residential Neighborhoods', code: 'RES', rivalId: 'court', player: 10, rival: 56, strength: 0.85, income: 18, desc: 'Rows of homes, corner stores and quiet streets. The Crimson Court recruits here.', perk: { key: 'recover', label: 'Home Ground', desc: 'Hurt crew recover 25% faster.' }, travel: { x: -70, z: 70 }, color: '#7c9470', terrain: 'residential' },
  { id: 'wealthy', name: 'Wealthy Hills', code: 'WLT', rivalId: 'hand', player: 4, rival: 74, strength: 1.5, income: 40, desc: 'Mansions, pools and private drives. Big scores for bold crews.', perk: { key: 'heistPay', label: 'Old Money', desc: 'Heist payouts +8%.' }, travel: { x: 70, z: 70 }, color: '#b79a62', terrain: 'wealthy' },
  { id: 'commercial', name: 'Commercial District', code: 'COM', rivalId: 'saints', player: 12, rival: 60, strength: 1.1, income: 26, desc: 'Shops, markets and the police precinct. Busy streets mean busy buyers.', perk: { key: 'tips', label: 'Busy Shops', desc: 'Customer tips +25%.' }, travel: { x: 7, z: 174 }, color: '#b26e51', terrain: 'commercial' },
  { id: 'entertainment', name: 'Entertainment Strip', code: 'ENT', rivalId: 'court', player: 6, rival: 66, strength: 1.2, income: 30, desc: 'Neon clubs, theatres and late-night money. The Crimson Court shines here.', perk: { key: 'heatCut', label: 'Nightlife', desc: 'Heat gain 15% lower.' }, travel: { x: -70, z: 170 }, color: '#a25bb5', terrain: 'entertainment' },
  { id: 'underground', name: 'The Underground', code: 'UND', rivalId: null, player: 100, rival: 0, strength: 0, income: 0, desc: 'Your warehouse and the tunnels beneath Vesper City. No rival dares claim it.', perk: null, travel: { x: 0, z: 9 }, color: '#c0273e', terrain: 'underground' },
];

// --- Customers, getaway fleet, training, backup slots -------------------------
export const CUSTOMER_TYPES = {
  regular: { name: 'Regular', weight: 0.62, tipMult: 1, shopWait: 2.6, buffer: 10, minTier: 0 },
  rich: { name: 'Rich', weight: 0.28, tipMult: 2.2, shopWait: 2.0, buffer: 6, minTier: 0 },
  vip: { name: 'VIP', weight: 0.10, tipMult: 4, shopWait: 1.5, buffer: 3, minTier: 1 },
};

// Index = fleet level. cost = price to upgrade TO that level.
export const FLEET_UPGRADES = [
  { slots: 1, cost: 0, name: 'One getaway car' },
  { slots: 2, cost: 9000, name: 'Second getaway car' },
  { slots: 3, cost: 28000, name: 'Third getaway car' },
];
export const FLEET_MAX_LEVEL = FLEET_UPGRADES.length - 1;

export const TRAINING = { max: 10, perCrew: 3, baseCost: 1600, growth: 1.55 };
export const SAVE_SLOT_COUNT = 3;

// --- Crew traits -----------------------------------------------------------------
// Each crew member gets one trait. Traits change heist, defence, shop or XP results.
export const CREW_TRAITS = {
  driver: { name: 'Fast Driver', desc: '+8% escape chance on police chases when this member is on the job.' },
  tough: { name: 'Tough', desc: '+10 defence power when this member is available.' },
  smooth: { name: 'Smooth Talker', desc: '+15% tips at the shop where this member works.' },
  learner: { name: 'Quick Learner', desc: '+25% heist XP for this member.' },
};
export const CREW_TRAIT_IDS = Object.keys(CREW_TRAITS);

// --- Goals -------------------------------------------------------------------------
export const GOALS = [
  { id: 'first_heist', name: 'First Job', desc: 'Finish your first heist with a payout.', stat: 'heistsWon', target: 1, reward: 2000 },
  { id: 'first_sale', name: 'Open for Business', desc: 'Serve 10 customers at your shelves.', stat: 'customers', target: 10, reward: 2500 },
  { id: 'turf_2', name: 'Corner Boss', desc: 'Control 2 districts at the same time.', special: 'districts', target: 2, reward: 5000 },
  { id: 'chase_win', name: 'Clean Getaway', desc: 'Escape a police chase on the way home.', stat: 'chasesEscaped', target: 1, reward: 1500 },
  { id: 'defend_win', name: 'Hold the Block', desc: 'Win a defence against a rival crew.', stat: 'defendsWon', target: 1, reward: 3000 },
  { id: 'train_3', name: 'Hard Lessons', desc: 'Reach gang training level 3.', special: 'training', target: 3, reward: 2500 },
  { id: 'fleet_2', name: 'Two Cars Out', desc: 'Upgrade the getaway fleet to 2 cars.', special: 'fleet', target: 1, reward: 3000 },
  { id: 'crew_4', name: 'A Real Crew', desc: 'Have 4 crew members in your gang.', special: 'crew', target: 4, reward: 4000 },
  { id: 'earn_100k', name: 'Six Figures', desc: 'Earn $100,000 in total.', stat: 'lifetimeEarned', target: 100000, reward: 6000 },
];

// --- Contract board ----------------------------------------------------------------
// Three random jobs are offered each day. tier = minimum prestige tier.
export const CONTRACT_TYPES = [
  { id: 'smash', name: 'Smash & Grab', code: 'S&G', cat: 'Corner Shop', desc: 'A corner electronics shop with a weak back door and one tired guard.', tier: 0, roles: ['Driver', 'Lookout'], reward: [9000, 16000], prep: 600, heat: 8, duration: 14, security: 1, gear: ['masks'] },
  { id: 'van', name: 'Armored Van Stop', code: 'VAN', cat: 'Armored Van', desc: 'A cash van with a loose rear lock and a driver who hates his job.', tier: 0, roles: ['Driver', 'Muscle', 'Tech'], reward: [36000, 60000], prep: 2200, heat: 18, duration: 18, security: 3, gear: ['masks'] },
  { id: 'vault', name: 'Dockside Vault', code: 'VLT', cat: 'Warehouse Vault', desc: 'A rival vault packed with untaxed goods and guarded around the clock.', tier: 1, roles: ['Driver', 'Lookout', 'Muscle', 'Tech'], reward: [80000, 130000], prep: 4500, heat: 26, duration: 22, security: 4, gear: ['masks'] },
];

// --- Hideout and store upgrades ----------------------------------------------------
export const SAFEHOUSE_UPGRADES = [
  { level: 1, cost: 9000, name: 'Crew Bunk', desc: '+1 recruit opening · hurt crew recover 12% faster.' },
  { level: 2, cost: 28000, name: 'Field Clinic', desc: '+1 more recruit opening · hurt crew recover 24% faster.' },
  { level: 3, cost: 65000, name: 'Full Safehouse', desc: '+1 more recruit opening · hurt crew recover 36% faster.' },
];
export const STORE_UPGRADES = [
  { level: 1, cost: 6000, name: 'Shop Front', desc: '+2 shelf space at every shop · customers wait 15% longer.' },
  { level: 2, cost: 20000, name: 'Display Upgrade', desc: '+2 more shelf space at every shop · customers wait 30% longer.' },
];

export const DISTRICTS_BY_ID = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));
export const RIVALS_BY_ID = Object.fromEntries(RIVALS.map((r) => [r.id, r]));

export const STOCK_META = {
  pistol: { name: 'Sidearm Units', cat: 'Weapons' },
  smg: { name: 'SMG Units', cat: 'Weapons' },
  shotgun: { name: 'Shotgun Units', cat: 'Weapons' },
  rifle: { name: 'Rifle Units', cat: 'Weapons' },
  heavy: { name: 'Heavy Units', cat: 'Weapons' },
  ammo: { name: 'Ammo Cases', cat: 'Weapons' },
  cannabis: { name: 'Botanical Units', cat: 'Product' },
  pharma: { name: 'Pharma Units', cat: 'Product' },
  powder: { name: 'Sealed Product Units', cat: 'Product' },
  product: { name: 'Racked Product', cat: 'Product' },
  counterfeit: { name: 'Counterfeit Goods', cat: 'Other' },
  stolen: { name: 'Stolen Goods', cat: 'Other' },
  gambling: { name: 'House Earnings', cat: 'Other' },
  luxury: { name: 'Luxury Items', cat: 'Other' },
  blackmarket: { name: 'Broker Lots', cat: 'Other' },
};

export const STATION_STOCK = {
  pistol_table: 'pistol', gilded_pistol_table: 'pistol', smg_table: 'smg', shotgun_table: 'shotgun', rifle_table: 'rifle',
  heavy_table: 'heavy', legend_forge: 'rifle', ammo_storage: 'ammo', weapon_vault: 'heavy', maintenance_bench: 'ammo',
  cannabis_table: 'cannabis', pharma_station: 'pharma', powder_packager: 'powder', product_racks: 'product', distribution_desk: 'product', secure_inventory: 'product',
  counterfeit_workshop: 'counterfeit', stolen_goods_desk: 'stolen', gambling_room: 'gambling', private_casino: 'gambling', crystal_casino: 'gambling',
  luxury_exchange: 'luxury', black_market_office: 'blackmarket', nightclub: 'gambling',
};

// --- Misc ---------------------------------------------------------------------
export const FIRST_NAMES = ['Nico', 'Mara', 'Dante', 'Rosa', 'Silas', 'Vera', 'Enzo', 'Nadia', 'Cass', 'Milo', 'Juno', 'Rook', 'Tess', 'Omar', 'Lena', 'Cruz', 'Ivy', 'Bruno', 'Sable', 'Theo', 'Kira', 'Axel', 'Nora', 'Vince', 'Zara', 'Hugo', 'Pia', 'Jax', 'Etta', 'Memo'];
export const LAST_NAMES = ['Vale', 'Moretti', 'Kane', 'Solis', 'Drake', 'Voss', 'Reyes', 'Kovac', 'Sloane', 'Mercer', 'Sato', 'Rourke', 'Bishop', 'Costa', 'Hale', 'Mako', 'Vidal', 'Wren', 'Cross', 'Sable', 'Okafor', 'Luna', 'Frost', 'Dax', 'Petrova', 'Moss', 'Cinder', 'Quill'];
export const SKIN_TONES = ['#f1c9a5', '#d9a47a', '#b77a52', '#8b5a3c', '#5f3c28', '#f5d7bd'];
export const HAIR_COLORS = ['#121212', '#2a1b12', '#4b2d18', '#8a6a3f', '#c7b299', '#6e1f1f'];
export const CLOTHING_COLORS = ['#1c1f25', '#2f3540', '#4a1f25', '#5a3a24', '#1f3a33', '#3a2c55', '#5c5c5c', '#8a6f2e'];

export const QUALITY_PRESETS = {
  low: { label: 'Low', pixelRatio: 1, shadows: false, shadowSize: 512, pedestrians: 7, traffic: 3, rain: 350, anisotropy: 1 },
  medium: { label: 'Medium', pixelRatio: 1.35, shadows: true, shadowSize: 1024, pedestrians: 11, traffic: 5, rain: 700, anisotropy: 4 },
  high: { label: 'High', pixelRatio: 2, shadows: true, shadowSize: 2048, pedestrians: 16, traffic: 7, rain: 1300, anisotropy: 8 },
};

export function money(n, sign = false) {
  const neg = n < 0;
  const v = Math.abs(Math.round(n));
  const s = '$' + v.toLocaleString('en-US');
  if (neg) return '-$' + v.toLocaleString('en-US');
  return (sign ? '+' : '') + s;
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function randRange(a, b) { return a + Math.random() * (b - a); }
export function randInt(a, b) { return Math.floor(randRange(a, b + 1)); }
export function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
export function uid(prefix = 'id') { return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }
export function fmtTime(seconds) {
  seconds = Math.max(0, Math.floor(seconds));
  const m = Math.floor(seconds / 60), s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
