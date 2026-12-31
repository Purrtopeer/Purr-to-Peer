// Purr-to-Peer — palette, world scale, timing and tuning tables (all in metres / seconds).

export const PAL = {
  orange: 0xff8a15, cyan: 0x00e5ff, gold: 0xffd000, steel: 0x3a3e45,
  red: 0xff3366, green: 0x00ff88, purple: 0x9b51e0, cheese: 0xffc21f, amber: 0xffaa00, navy: 0x0b1626,
  asphalt: 0x4a4e54, lawn: 0x5ea638, fir: 0x225232, evWhite: 0xebf0f5, silver: 0xa2a9b1,
  brick: 0x3e2a24, window: 0xffe066,
  // derived helpers
  stripe: 0xc4560a, cream: 0xfff1dc, ratFur: 0x5d524b, ratDark: 0x3b332e, ratPink: 0xd98c8c,
  sidewalk: 0xb8b5ad, curb: 0x9a978f, line: 0xf2e6a0, dirt: 0x6b5a45, trunk: 0x5a3d26,
  sewerWall: 0x2f3a36, sewerFloor: 0x56615a, slime: 0x0f7a4c, iron: 0x2a2d31,
};

// Four pastel house colours (vertex-colour tinted per house).
export const PASTELS = [0xf2c9c2, 0xc6e0f0, 0xf3e5b0, 0xcfe7c8];

// Surface suburb bounds (x = west->east, z = north->south), about 200 m x 140 m.
export const SURF = { minX: -100, maxX: 100, minZ: -70, maxZ: 70, playMinX: -93, playMaxX: 93, playMinZ: -66, playMaxZ: 66 };
// Street-mirror sewers share the same coordinates, about 180 m x 110 m.
export const SEW = { minX: -96, maxX: 96, minZ: -58, maxZ: 58 };

export const ROWS = [-51, -17, 17, 51]; // house row centres
export const FACING = [1, -1, 1, -1]; // +1 = front door faces south (+z)
export const COLS = [-58, -38, -18, 2, 22, 42, 62];
export const UPPER_Z = -34; export const LOWER_Z = 34; export const AVE_HALF = 6; // 12 m avenues
export const WEST_X = -80; export const EAST_X = 82; export const CROSS_HALF = 6;
export const CUL = { x: -80, z: 0, r: 14, island: 5 };
// The streets run on out of town past every corner, this far from the centre (scenery only; play stops at the edge).
export const OUT = 420;
// Difficulty levels (v76: the owner's own table; the game opens on Rookie). count: rats per wave and night, top: the most there can be at once in the
// streets (the guards of the rats' relay come on top), reached at the end of the last night, hp: rat and nest health, speed: rat speed, dmg: damage to Purr, relay: damage to relays, boss: the children's health (v81, the owner: 1,600, 2,500 and 3,300), royal: the King's and the Queen's,
// offline: seconds the mesh may stay offline, tower: seconds to bring down a finished rats' relay (v58), xp: how much of all upgrade points counts, earn: those for a new node, catnip, a house's first power, each parcel left on its porch in the morning (v79, the owner's), regen: Purr's healing. Royals: warn = how long their
// attack warnings last, combo = whether they team up in the finale (and the Queen's kind spit one shot more), extra = extra projectiles, bcd = attack cooldowns.
export const DIFF = {
  rookie: { name: 'Rookie', count: 0.8, top: 135, most: 190, hp: 0.85, speed: 0.97, dmg: 0.7, relay: 0.7, boss: 0.64, royal: 0.85, offline: 45, tower: 45, xp: 0.8, earn: [5, 3, 5, 15], regen: 1.5, warn: 1.15, combo: false, extra: 0, bcd: 1, kid: 8.2, desc: 'Fewer, weaker rats. Purr and the nodes take 30% less damage than on Normal, and a silent town gives you 45 s to restore the signal.' },
  normal: { name: 'Normal', count: 1, top: 158, most: 220, hp: 1, speed: 1, dmg: 1, relay: 1, boss: 1, royal: 1, offline: 40, tower: 40, xp: 1, earn: [5, 3, 4, 10], regen: 1.21, warn: 1, combo: true, extra: 0, bcd: 1, kid: 10, desc: 'The game as designed.' },
  hard: { name: 'Hard', count: 1.25, top: 195, most: 270, hp: 1.18, speed: 1, dmg: 1.18, relay: 1.18, boss: 1.32, royal: 1.3, offline: 35, tower: 40, xp: 1.2, earn: [5, 3, 3, 10], regen: 1, warn: 0.9, combo: true, extra: 1, bcd: 0.9, kid: 11, desc: 'More, tougher rats that hit harder, and only 35 s to get a silent town talking again.' },
};

// (v76, the owner) The report's ranks, A to E: the least score for A, B, C and D (the points are as they always were); quick: the share of it in a quick run.
export const RANKS = Object.assign([13000, 10500, 8000, 4000], { quick: 0.75 });

// (v62) The two avenues' names, and who lives where (house ids): Theo Novac at #1 Cinnamon Street, Bom Tuinn at #8 Maple Street, Mrs. Alvarez
// at #1 Maple Street, the first house on Purr's way in.
export const AVES = ['Cinnamon Street', 'Maple Street'], DOC = 0, BOMH = 24, ALVA = 14;
export const MAPLE = [71.6, 45.2]; // (v62) the Japanese red maple: Maple Street's corner at the end away from the roundabout

// Purr's van, parked on the west side of the cul-de-sac (front faces +z). Walking into the bay behind it or beside
// its sliding door (the +x side) opens that door and fills Purr's pockets with free relay cubes.
export const VAN = { x: -89.4, z: 1.5 };

// Curb grates <-> sewer ladders (1:1 street mirror).
export const GRATES = [
  { x: -50, z: -39.3, ave: AVES[0] }, { x: 10, z: -28.7, ave: AVES[0] }, { x: 60, z: -39.3, ave: AVES[0] },
  { x: -50, z: 39.3, ave: AVES[1] }, { x: 10, z: 28.7, ave: AVES[1] }, { x: 60, z: 39.3, ave: AVES[1] },
  { x: 3.3, z: -2.6, ave: 'greenbelt' }, // (v58) beside the rats' relay (tower.js), over the middle tunnel
];

// Surface rat nests: one possible nest per zone (zone i shares grate i), each with a few lawn sites to dig at.
export const NEST_ZONES = [
  { name: AVES[0] + ' west', sites: [[-70, -60.5], [-38, -60.5], [-68.5, -21], [-58, -8]] },
  { name: AVES[0] + ' middle', sites: [[-4, -59.5], [22, -60.5], [2, -8], [12, -18]] },
  { name: AVES[0] + ' east', sites: [[41, -60.5], [64, -60.5], [71, -20], [62, -8]] },
  { name: AVES[1] + ' west', sites: [[-70, 60.5], [-38, 60.5], [-68.5, 21], [-58, 8]] },
  { name: AVES[1] + ' middle', sites: [[-4, 59.5], [24, 60.5], [2, 8], [12, 18]] },
  { name: AVES[1] + ' east', sites: [[39, 60.5], [64, 60.5], [71, 20], [62, 8]] },
];
export const zoneOf = (x, z) => (z < 0 ? 0 : 3) + (x < -20 ? 0 : x < 35 ? 1 : 2);

// (v58, displacer.js; the owner's rules) The Rat Displacer. By level, 1 to 5 (as many can be out at once as the level): its health, how many
// rats it can pull in at a time, what it does to a Royal it bumps into. m within which it pulls rats in; half the side of the 10 by
// 10 m it patrols; m/s after a rat; from how far rats see it; what a thrown bolt, a Spitter's acid and a burst or shock ring do
// to it; its own last burst (m, damage)
export const DISP = { hp: [50, 60, 75, 90, 100], grip: [1, 1, 2, 3, 4], bump: [20, 25, 30, 40, 50], pull: 2, half: 5, speed: 4.6, reach: 7, bolt: 5, acid: 20, boom: 40, r: 2.4, dmg: 30 };

// Quick-use belt: number keys 1-5 (or the round slots above the action buttons on touch) throw or plant at will.
// lv = weapon level for Dynamite, perk level for the traps; max = charges held, cd = seconds per recharge.
export const BELT = [
  { key: 'bomb', name: 'Antimatter Treat', icon: 'dyn', verb: 'throw or plant', max: (l) => (l >= 4 ? 3 : 2), cd: (l) => 10 - 0.6 * l },
  { key: 'glue', name: 'Glue Pad', icon: 'drop', verb: 'plant', max: (l) => l + 1, cd: () => 7 },
  { key: 'snap', name: 'Rat Displacer', icon: 'vac', verb: 'deploy', max: (l) => l, cd: (l) => 22 - 2 * l }, // (v58; the code keeps the key snap)
  { key: 'zapmat', name: 'Zap Mat', icon: 'grid', verb: 'plant', max: (l) => l, cd: (l) => 24 - 3 * l },
  { key: 'cheese', name: 'Litter Box', icon: 'cheese', verb: 'throw', max: (l) => l, cd: (l) => 18 - 2 * l },
];

// Camera heights (pause menu, the camera button and C); + / - and the mouse wheel step in between.
export const CAMS = [['Near', 0.82], ['Mid', 1], ['Far', 1.35], ['High', 1.85], ['Top', 2.6]];

export const TUNE = {
  cycles: 5,
  dawn: 8, day: 162, sunset: 18, night: 172, // (v51: days +50%, nights +25%, for the story, the 28 nodes and the hunt) ~6 min per cycle -> ~30 min + finale
  quickMul: 0.5,
  offline: 30, // seconds the mesh may stay offline (Hub destroyed or jammed) before Cheddarford goes dark
  // Nodes (v51; the code still calls them relays): one per house, high on the east wall by its south-east corner, on a
  // bracket that turns the box to face the corner (the side the camera sees; the fronts are full of windows and
  // shutters, and half of them face away). Node cubes from the van are free and Purr pockets `kits` of them (v51: 8, was 3); scrap
  // from rats is held up to `scrapMax`. A new node takes a cube or `build` scrap, a rebuild `rebuild` scrap or a cube.
  // (v51) A new node (or a wreck rebuilt with a whole cube) goes up at full health, `newHp`; a wreck patched with scrap
  // comes back at `rebuildHp`. A working node also powers its house and the street lamp in front of it.
  // spot: the bracket's height y and how far it is from the corner (`back`); the repair ring's centre sits rx east
  // and rz south of the corner. buildR: how close to the ring's centre BUILD reaches. full/linkMax: how far a node's
  // signal carries for the grates (the sewer ladders).
  relay: { maxHp: 100, full: 28, linkMax: 32, ringR: 2.2, repair: 20, build: 30, kits: 8, scrapMax: 120, rebuild: 15, start: { 14: 34, 7: 22, 24: 28, 8: 18, 0: 25 }, newHp: 100, rebuildHp: 30, jamR: 12, spot: { y: 2.7, back: 0.5, rx: 1.3, rz: 0.6 }, buildR: 4.2, quietMin: 2, steal: 2.4 },
  // (v58) the nodes' sound (hum.js): a node at `hp` or more keeps the rats out of a ring round its house, a metres across and b
  // front to back from its middle (ox east of the house's, for the node on the east wall). jam: the Jammers up at once at night (one more for
  // every `per` working nodes) and the seconds between two of them coming up
  hum: { hp: 80, a: 8.7, b: 9.5, ox: 0.8 }, jam: { base: 3, per: 3, every: [4, 8] },
  // (v62, the owner: the nodes were almost untouchable) attacks on a node: at night a group comes up together every so many seconds (first: the
  // first of a night), this big, with this many Jammers in it, by night; hunt: how long one that a node's sound has turned away is after Purr
  raid: { first: 6, every: [18, 16, 14, 13, 12], size: [10, 12, 14, 16, 18], jam: [2, 3, 3, 4, 4], hunt: [14, 24] },
  // (v62, the owner) what the rats steal (groceries, Fish & Cheese, snacks, nodes) makes them stronger, up to `full` of it: every small rat up to
  // `rat` more health and damage, the King and the Queen `royal` more health, Greata and Drat `kid` more
  loot: { full: 30, rat: 0.5, royal: 0.6, kid: 1, scrap: 0.04, near: 5 },
  // (v58) people on foot (evs.js): rats see them from `see` metres; with a rat within `scare` they run (`run` times their pace) for the
  // house or the car, lock up and stay in until no rat has been within `clear` for `wait` seconds
  folk: { see: 40, scare: 10, clear: 15, wait: 5, run: 2.6 },
  // (v58) the rats' relay (tower.js), in the middle of the greenbelt path: r its footprint; work: seconds of building with no node
  // down (longer than a night); down: how much faster per node that is down; kid: with one of the King's children there (for stay
  // seconds at a time); hp: health when finished, by night (v81, the owner: a bit more; 25% on top of v62's, which took about 30 seconds of fire on night 1), min: the share it starts with; guards: on
  // night 1 and more each night, day: by day, again: seconds until a fallen one is replaced; mad: seconds after a hit that all of them are after Purr
  tower: { x: 0, z: 0, r: 1.35, work: 200, down: 0.15, kid: 0.1, stay: [20, 40], hp: [1050, 1900, 2500, 3100, 3750], min: 0.15, guards: [10, 5], most: [50, 40], again: 8, mad: 9, points: 21, scrap: 12 },
  purr: { speed: 12, accel: 75, radius: 0.24, hp: 100, pounceDist: 7.5, pounceTime: 0.36, pounceCd: 2.2, pounceR: 1.8, pounceDmg: 26, zoomies: 8, zoomiesCharge: 28, regenDay: 0.6 },
  upgrade: { cooldown: 10, first: 30, more: 10 }, // (v79, the owner: a ladder. The first card costs 30 points, each one after that 10 more, with 10 s between two; it was 6 points, 20% more each and 42 s)
  nightRats: { base: [40, 50, 62, 74, 86], ramp: [24, 28, 34, 40, 46], hunt: 0.75, for: [40, 80] }, // surface rat targets per night (start + ramp); (v63, the owner: far more of them) hunt: the share that goes for Purr as soon as it is up, for so many seconds
  // (v51, 22 Dec, the owner's add-on 4: peer to peer can't be shut down) a house without a working node still lights at
  // `low` of full power, and the mesh keeps a very low, interrupted signal
  house: { clearAt: 0.9, fishCd: 75, low: 0.25, fishHeal: 25 }, // fishHeal: what Fish & Cheese heals (and, 23 Dec, a home's snack)
  // (v51, the owner's snacks) one a day at the van, and `homes` houses leave a snack instead of Fish & Cheese: each fills
  // the whole Zoomies bar (catnip a third; Zoomies turn on and off at will while the bar has charge). The van's also heals
  // Purr fully (v54) and adds `hp` max health and `armor` (5% less damage) for the rest of the run, for the first `ups`
  snack: { homes: 6, hp: 10, armor: 0.05, ups: 5 },
  ev: { count: 3, speed: 10 },
  caps: { endless: [190, 140], surfaceDay: 26, sewer: 34 }, // endless: the most at once in Endless Night, on computers and on phones (v76: in the five nights DIFF.top, phones too)
  // Rainy nights, blizzards in the Christmas edition (night 5 always, other nights from night 2 by chance): `rats` times the night's rats,
  // spawning `rate` times faster. (v76, the owner) On the last night as many as DIFF.top, and `last`: the share of them that are more on top of the
  // night's mix, of the kinds that hurt Purr most, and go straight for him. (v51: the children come up every night, KIDS; on night 5 the King and Queen too, NIGHT5.)
  rain: { rats: 1.2, rate: 1.3, last: 0.2, kinds: ['chewer', 'spitter', 'bloater'] },
  ratDmg: 1.2, // what every small rat's attacks do to Purr, on top of RAT_TYPES (v77, the owner: 20% more)
  // Royals: health is BOSSES.hp times the difficulty (fixed for the run; damage stays between fights); `dmg` scales
  // every Royal attack; `surfR` is their body radius in the streets (they hop fences they can't squeeze past).
  royal: { dmg: 1.2, surfR: 0.45 },
  // (v62) as many nests as the night's number, dug at dusk (those still there count; v58: one); reach: relays this close to a live nest take relayMul damage;
  // spawnW: spawn weight of a live nest vs 1 per grate; calm: grate weight in a zone without a live nest;
  // cut: share of the night's rats removed per nest destroyed that night (capped at cutMax)
  nest: { hp: 140, hpCycle: 45, reach: 24, relayMul: 1.5, spawnW: 1.4, calm: 0.45, cut: 0.12, cutMax: 0.24, points: 12, scrap: 8 },
};

// Rat roster. Sizes are multiples of the standard rat (0.25 x 0.5 x 0.3 m). hp: (v81, the owner's numbers) what each has on Normal on night 1.
export const RAT_TYPES = {
  nibbler: { name: 'Nibbler', hp: 20, speed: 4.6, dmg: 5, scale: 1.0, pts: 1, scrap: 1, goal: 'purr', color: 0x6a5d54 },
  snatcher: { name: 'Snatcher', hp: 25, speed: 6.6, dmg: 3, scale: 1.0, pts: 2, scrap: 2, goal: 'loot', color: 0x5c4c42 },
  gnaw: { name: 'Gnaw Pack', hp: 15, speed: 7.4, dmg: 4, scale: 0.85, pts: 1, scrap: 1, goal: 'purr', color: 0x4c4440 },
  chewer: { name: 'Chewer', hp: 60, speed: 3.7, dmg: 9, chew: 6.5, scale: 1.25, pts: 3, scrap: 3, goal: 'relay', color: 0x6e5a4a },
  spitter: { name: 'Acidbreath', hp: 43, speed: 3.5, dmg: 10, range: 8.5, scale: 1.12, pts: 3, scrap: 3, goal: 'relay', color: 0x57624a },
  jammer: { name: 'Jammer', hp: 57, speed: 3.3, dmg: 6, scale: 1.15, pts: 4, scrap: 4, goal: 'jam', color: 0x4e4a5c },
  bloater: { name: 'Bloater', hp: 57, speed: 2.9, dmg: 8, scale: 1.45, pts: 3, scrap: 3, goal: 'relay', color: 0x667a3e },
  guard: { name: 'Armored Chewer', hp: 125, speed: 3.1, dmg: 14, chew: 9, scale: 1.55, pts: 6, scrap: 6, goal: 'guard', armor: 0.45, color: 0x55504a },
};
export const RAT_KEYS = Object.keys(RAT_TYPES);

// Night composition weights per cycle (index 0 = night 1). (v58: the Jammers come on top of it, TUNE.jam)
export const NIGHT_MIX = [
  { nibbler: 60, snatcher: 28, chewer: 9, gnaw: 3 },
  { nibbler: 40, snatcher: 22, chewer: 16, gnaw: 12, spitter: 10 },
  { nibbler: 31, snatcher: 20, chewer: 15, gnaw: 12, spitter: 10, bloater: 5 },
  { nibbler: 27, snatcher: 18, chewer: 15, gnaw: 13, spitter: 11, bloater: 8 },
  { nibbler: 23, snatcher: 18, chewer: 15, gnaw: 14, spitter: 12, bloater: 9 },
];

// (v51) The King's five children: big rats in headsets that lead the attacks above ground. Night n brings children 1
// to n; the last night is NIGHT5's (every Royal still alive, up to four at a time, the fifth child last). Names: the
// owner's lines G-01, G-09, G-17, G-25 and G-33 (story.js); until then these labels. kind: the parent it takes after
// (two legs or four, and its attacks, at `dmg` times the damage). size: next to a grown Royal's model. at: when in the night each
// of children 1 to 4 comes up (share of the night). (v62, the owner) rest: their pauses are a third shorter; their speed is DIFF's `kid` (m/s).
export const KIDS = [
  { kind: 'king', name: 'Bratla', col: 0xe0483f, size: 0.8 },
  { kind: 'queen', name: 'Arata', col: 0xffdc5a, size: 0.76 },
  { kind: 'king', name: 'Hratu', col: 0xff4f93, size: 0.72 },
  { kind: 'queen', name: 'Greata', col: 0xd2692a, size: 0.8 },
  { kind: 'king', name: 'Drat', col: 0x7d6bff, size: 0.62 },
];
export const KID = { hp: 2500, dmg: 0.69, rest: 0.344, warn: 0.7, size: 0.68, at: [0.07, 0.19, 0.31, 0.43], first: 0.35 }; // (v76, the owner) first: Bratla on night 1, after 60 seconds

// (v51, 21 Dec) The Gnawer arsenal (arsenal.js; the owner's design and names): the weapons and traps of the King, the
// Queen and their children, each in a sewer-junk version and a node-tech (upgraded) one. kit: what each Royal carries,
// in the order of `kinds` (0 nothing, 1 the junk version, 2 the upgraded one, 3 both: the King and the Queen carry
// everything and take turns with all of it). Levels 1 to 5, like Purr's weapons: up one for every `per` nodes the rats
// wreck or carry down a grate; each level adds up.dmg to the damage, takes up.cd off the time between moves and adds
// up.fx to holds, reach, clouds, slicks and fires; levels 3 and 5 add a rivet, a cracker and a drone drop, level 4 a
// Sensor Net shot. Numbers here are level 1, before each Royal's own multipliers (a child does KID.dmg of it); hold:
// seconds a trap or shot holds Purr; cd: seconds between uses (a child waits 1.3 times as long); traps: most traps on a
// layer at once (perBoss: per Royal). hp: drones, nets and the ice of a freeze; beat: which of Purr's weapons can
// break each, from what level (the owner's rules; nothing else touches them, but his Dynamite still clears traps).
export const GNAW = {
  kinds: ['gun', 'net', 'flea', 'grease', 'crackers', 'sludge'],
  names: { gun: ['Rivet Gun', 'Volt Gun'], net: ['Tripwire Net', 'Sensor Net'], flea: ['Flea Bomb', 'Nano Fleas'], grease: ['Grease Trap', 'Grease Fire'], crackers: ['Rat-a-Tat', 'Bomb Drone'], sludge: ['Sludge Thrower', 'Cryo Sludge'] },
  kit: { c1: [1, 1, 0, 0, 0, 0], c2: [2, 2, 2, 0, 0, 0], c3: [2, 2, 2, 2, 1, 0], c4: [2, 2, 2, 2, 1, 1], c5: [2, 2, 2, 2, 2, 2], king: [3, 3, 3, 3, 3, 3], queen: [3, 3, 3, 3, 3, 3] },
  per: 3, up: { dmg: 0.08, cd: 0.04, fx: 0.05 },
  dmg: { rivet: 7.85, volt: 22.95, sludge: 3, bite: 1.5, bang: 9, dive: 20, net: 6, sensor: 10, fire: 5 }, // the children's (KID.dmg of it; v81, the owner: a rivet 6.5, the Volt Gun 19)
  big: { rivet: 10, volt: 21.67, sludge: 5, bite: 2.5, bang: 12.5, dive: 25, net: 7.5, sensor: 11.7, fire: 7.5 }, // (v77, the owner) the King's and the Queen's (v81: a rivet 12, the Volt Gun 26)
  hold: { volt: 0.7, net: 1.8, sensor: 2.2, ice: 1.2 },
  cd: { wpn: 2.6, gun: 4, flea: 7, crackers: 6, sludge: 9, trap: 11 },
  traps: 8, perBoss: 3, life: 40,
  drone: { drops: 3, every: 3, range: 20 },
  hp: { drone: 100, net: 50, sensor: 50, ice: 70 },
  beat: { drone: { laser: 3, static: 3 }, net: { shuriken: 2, laser: 2 }, sensor: { shuriken: 3, laser: 3 }, ice: { laser: 4 } },
};
// (v51, 21 Dec) Night 5 (the owner's design): the King, the Queen and every child still alive come up, in `order` at
// these shares of the night (`at`), at most `up` at once. Below half health one goes down to heal at its lair (`heal`:
// share of its health back per second) and comes up again healed; at 4 am (`am4`, the night being 10 pm to 6 am) they
// all go down. When Purr goes below, `follow` of the street rats follow him (at most `max`). After the night, the
// finale is fought below as before, every Royal at its lair (LAIRS, in the sewer's sections: gates.js).
export const NIGHT5 = { order: ['king', 'c1', 'queen', 'c2', 'c3', 'c4', 'c5'], at: [0.04, 0.09, 0.14, 0.19, 0.24, 0.29, 0.34], up: 4, heal: 0.012, am4: 0.75, follow: 0.7, max: 40 };
// The King and the fifth child at the King's nest, the Queen at hers, children 1 to 4 in the four sections without a
// ladder (the west and east tunnels, the middle tunnel's halves), so the ladders into the corner tunnels are safe ways in.
// (v51, 21 Dec, the owner's add-ons) "Get him!" (G-04, G-12, G-20; the King's G-43): the rats within r m of the Royal
// or Purr go for Purr for t seconds; the Queen back up after healing on night 5 brings a brood of this many (times the
// difficulty's rat count: Rookie 6, Normal 8, Hard 10)
export const SWARM = { r: 26, t: 22, brood: 8 };
export const LAIRS = { king: [8, -40], queen: [-8, 40], c1: [-76.5, -12], c2: [78.5, 12], c3: [2.5, -12], c4: [-2.5, 12], c5: [-8, -40] };
// (v51, 21 Dec) Sewer trap gates (gates.js): health, seconds a trap lasts at most, seconds before the same section can
// shut again. (v62, the owner) An Antimatter Treat of level `bomb` or more that goes off at a gate destroys it, a weaker one does nothing;
// the Laser Pointer melts one from level `laser` on, in so many seconds by level (melt), once Purr has pressed the button on the gate.
export const GATE = { hp: 400, hold: 45, rest: 15, bomb: 4, laser: 3, melt: [15, 11, 8.5, 6.5] };

// (v51, 21 Dec) the owner's names for the King and Queen (the names list's N-08 and N-09; the children's are G-01,
// G-09, G-17, G-25 and G-33, with KIDS' names, N-17, as the fallback)
export const BOSSES = {
  king: { name: 'Abratul', hp: 10000, speed: 0.9, rest: 0.83, dmg: 22, cistern: { x: 0, z: -34 }, nest: 'north', crown: PAL.gold, robe: 0xa3122f },
  queen: { name: 'Nrata', hp: 10000, speed: 0.85, rest: 0.83, dmg: 18, cistern: { x: 0, z: 34 }, nest: 'south', crown: 0xfff3d0, robe: PAL.cheese },
};

// Weapons: per-level values (index 0 = level 1). Level 6 = evolved.
export const WEAPONS = {
  kibble: { name: 'Kibble Blaster', evo: 'Twin Kibble Blasters', icon: 'KB', desc: 'Fast auto-aim kibble bolts.', cd: [0.46, 0.41, 0.36, 0.32, 0.28, 0.2], dmg: [10, 12, 14, 17, 20, 22], range: 17 },
  fishbone: { name: 'Fishbone Scatter', evo: 'Sardine Storm', icon: 'FS', desc: 'Close-range spread that knocks rats back.', cd: [1.25, 1.15, 1.05, 0.95, 0.85, 0.7], dmg: [9, 10, 12, 14, 16, 18], count: [5, 5, 6, 7, 8, 10], range: 7.5 },
  hairball: { name: 'Hairball Minigun', evo: 'Hairball Hurricane', icon: 'HM', desc: 'Rapid spray for thick swarms.', cd: [0.13, 0.12, 0.11, 0.1, 0.09, 0.06], dmg: [5, 6.7, 7.6, 9, 10, 12], range: 12 },
  laser: { name: 'Laser Pointer', evo: 'Red-Dot Death Ray', icon: 'LP', desc: 'Piercing beam that leaves a scorch trail.', cd: [1.7, 1.55, 1.4, 1.25, 1.1, 3.4], dmg: [26, 31, 37, 44, 52, 30], range: 18 },
  shuriken: { name: 'Shuriken Stars', evo: 'Razor Star Storm', icon: 'SS', desc: 'Spinning stars that pin rats and carry lightning.', cd: [1.5, 1.4, 1.3, 1.2, 1.1, 0.9], dmg: [14, 16, 19, 22, 25, 26], count: [3, 3, 4, 4, 5, 8], range: 13 },
  static: { name: 'Static Fur', evo: 'Thunder Fluff', icon: 'SF', desc: 'Chain lightning through rats, EVs and canals.', cd: [1.5, 1.4, 1.3, 1.2, 1.1, 0.9], dmg: [18, 21, 24, 28, 35, 36], jumps: [3, 4, 4, 5, 6, 9], range: 9 },
  yarn: { name: 'Yarn Field', evo: 'Wrecking Yarn', icon: 'YF', desc: 'His belt spins glowing force fields around him that knock rats out.', cd: [0, 0, 0, 0, 0, 0], dmg: [12, 14, 16, 19, 25, 32], count: [2, 2, 3, 3, 4, 5], range: 2.3 },
  bomb: { name: 'Antimatter Treat', evo: 'Antimatter Buffet', icon: 'AT', desc: 'Opens, pulls the rats in and bursts in a ring of plasma.', cd: [3.6, 3.3, 3.0, 2.7, 2.4, 2.6], dmg: [46, 54, 62, 72, 84, 84], radius: [3.4, 3.6, 3.8, 4.1, 4.4, 4.0], range: 12 },
};
export const WEAPON_KEYS = Object.keys(WEAPONS);

export const CORE_UPGRADES = {
  armor: { name: 'Fur Armor', max: 5, desc: (l) => `-${8 * l}% damage and knockback, +static capacity. Thicker fur that glows orange at level 5.` },
  // (v51, 23 Dec, the owner: Purr has his reflexes all the time) no recharge: each attack he could dodge, a chance by level
  reflex: { name: 'Reflex', max: 5, chance: [0.2, 0.3, 0.4, 0.5, 0.6], desc: (l) => `Always on: ${[20, 30, 40, 50, 60][l - 1]}% chance to dash clear of each attack. Leaner silhouette.` },
  health: { name: 'Health', max: 5, desc: (l) => `+${40 * l} max HP, ${(0.6 * l).toFixed(1)} HP/s regen.` }, // (v51) 40 a level: 300 at level 5
};
// Touch devices have no number keys: their trap descriptions point at the round belt buttons instead.
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const CAPS = {}; // (v60) what is written on the player's own keys (input.js sets .name)
const key = (n) => (TOUCH ? 'Its round button' : `Key ${CAPS.name(`i${n}`)}`);
const chg = (n) => `${n} charge${n > 1 ? 's' : ''}`;
export const PERKS = {
  glue: { name: 'Glue Pad', max: 3, desc: (l) => `Pounce landings drop ${l >= 3 ? 'two Glue Pads' : 'a Glue Pad'}. ${key(2)} plants one at will: ${chg(l + 1)}.` },
  snap: { name: 'Rat Displacer', max: 5, desc: (l) => (l > 1 ? `Up to ${l} at once, ${DISP.hp[l - 1]} health each${DISP.grip[l - 1] > 1 ? `, ${DISP.grip[l - 1]} rats at a time` : ''}. Those already out there are repaired and upgraded too.` : `A robot with a black hole inside: it patrols 10 by 10 m and pulls in rats within 2 m, one at a time. 50 health. ${key(3)} deploys one; so do Zoomies.`) },
  zapmat: { name: 'Zap Mat', max: 3, desc: (l) => `Fully repaired nodes drop a Zap Mat below them. ${key(4)} plants one at will: ${chg(l)}.` },
  cheese: { name: 'Litter Box', max: 3, desc: (l) => `A sentry gun unfolds beside weak nodes at night. ${key(5)} throws one at will: ${chg(l)}.` }, // (v58; the code keeps the key cheese)
};

export const RESIDENT_FIRST = ['Maria', 'Dev', 'June', 'Omar', 'Hana', 'Theo', 'Rosa', 'Kwame', 'Lena', 'Sam', 'Priya', 'Gus', 'Ivy', 'Marco', 'Nell', 'Ray', 'Ada', 'Leo', 'Tess', 'Bom', 'Mina', 'Hank', 'Zoe', 'Raj', 'Elsie', 'Cal', 'Noor', 'Fern'];
export const RESIDENT_LAST = ['Alvarez', 'Okafor', 'Park', 'Haddad', 'Novac', 'Brooks', 'Silva', 'Mensah', 'Ito', 'Price', 'Rao', 'Lindgren', 'Moreau', 'Reyes', 'Kowalski', 'Byrne', 'Osei', 'Vance', 'Tuinn', 'Duarte', 'Kim', 'Wolfe', 'Abara', 'Patel', 'Fischer', 'Monroe', 'Shah', 'Ortega'];
