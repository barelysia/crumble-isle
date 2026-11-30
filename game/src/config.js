// Every tuning number for Crumble Isle in one place: the island's size and layers, its block
// palette, the walker's body and reach, the rim-crumble timings that give the twist its bite,
// and the colours the preview and the warning pass use. Length is one block, time one second.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The island's voxel box and the shape it is carved from. */
export const WORLD = {
  sx: 44,
  sy: 32,
  sz: 44,
  radius: 18,
  top: 18,
  trees: 6,
  oreVeins: 11,
};

export const BLOCK = {
  AIR: 0,
  TURF: 1,
  LOAM: 2,
  SLATE: 3,
  SUNSTONE: 4,
  WOOD: 5,
  CANOPY: 6,
};

/**
 * Every block kind: its display name, whether it stops the walker, whether it is part of the
 * island's rim (only ground crumbles), and the three face colours the mesher shades from.
 * Tops are lighter than sides, sides lighter than undersides, so a step or a ledge reads at once.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, ground: false, top: 0, side: 0, bottom: 0 },
  { name: 'Turf', solid: true, ground: true, top: 0x79bd58, side: 0x7d5a37, bottom: 0x5f4329 },
  { name: 'Loam', solid: true, ground: true, top: 0xa0734b, side: 0x87603d, bottom: 0x67482c },
  { name: 'Slate', solid: true, ground: true, top: 0x9dabb8, side: 0x7f8d99, bottom: 0x5d6974 },
  { name: 'Sunstone', solid: true, ground: true, top: 0xe6b45f, side: 0xa98a5c, bottom: 0x7d6344 },
  { name: 'Driftwood', solid: true, ground: false, top: 0xc9a36d, side: 0x8d6944, bottom: 0xa98354 },
  { name: 'Canopy', solid: true, ground: false, top: 0x5fb36c, side: 0x4a9356, bottom: 0x3a7044 },
];

/** What a fresh walker starts with: a handful of loam so the first bridge is always possible. */
export const STARTING_BLOCKS = { [BLOCK.LOAM]: 6 };

/** The blocks the number keys pick, in HUD order. */
export const HOTBAR = [BLOCK.LOAM, BLOCK.SLATE, BLOCK.TURF, BLOCK.WOOD, BLOCK.CANOPY, BLOCK.SUNSTONE];

export const PLAYER = {
  width: 0.6,
  height: 1.78,
  eye: 1.62,
  speed: 5.4,
  sprint: 7.4,
  jump: 8.6,
  gravity: 26,
  reach: 5.6, // how far the crosshair reaches for a face to mine or a cell to build against
  lookSpeed: 0.0022,
};

/** The twist: how close a walker must come, how long the warning lasts, how fast blocks fall. */
export const CRUMBLE = {
  warnTime: 2.4,
  warnRadius: 3.6,
  fallGravity: 22,
  // Below this line the walker is past saving and the run ends on the fail card; nothing respawns.
  respawnY: -9,
  hotFraction: 0.42,
};

/** The two read-outs drawn in the world: the mining outline and the placement ghost. */
export const PREVIEW = {
  outline: 0xf7efdc,
  outlineOpacity: 0.88,
  ghost: 0x63e6ff,
  ghostOpacity: 0.18,
  ghostEdgeOpacity: 0.9,
  ghostPulse: 0.03,
};

/** The warning pass: a bold amber frame and dark cracks that intensify as the block lets go. */
export const CRUMBLE_VISUAL = {
  edge: 0xffb13c,
  hot: 0xff3d1a,
  crack: 0x2b1206,
  fillOpacity: 0.07,
  edgeThickness: 0.018,
  pulseHz: 9,
};

/** The first-person tool: how long each action's swing lasts and how far the idle sways. */
export const HAND = {
  mineDuration: 0.24,
  placeDuration: 0.18,
  idleSway: 0.012,
};

/** Palette for the sky, the fog and the cloud sea far below the island. */
export const SKY = {
  top: 0x9fd4ea,
  horizon: 0xd9eef4,
  fog: 0xc7e6ef,
  cloudSea: 0xeaf6fa,
  sun: 0xfff3d6,
};

/** The best-score key used by the title screen. */
export const BEST_KEY = 'crumble-isle-best';
