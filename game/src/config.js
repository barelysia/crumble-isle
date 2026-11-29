// Every tuning number for Crumble Isle in one place: the island's size and layers, its block
// palette, the walker's body and reach, and the rim-crumble timings that give the twist its bite.
// The unit of length is one block; the unit of time is one second.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The island's voxel box and the shape it is carved from. */
export const WORLD = {
  sx: 44,
  sy: 32,
  sz: 44,
  radius: 18,
  top: 18,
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
 */
export const BLOCKS = [
  { name: 'Air', solid: false, ground: false, top: 0, side: 0, bottom: 0 },
  { name: 'Turf', solid: true, ground: true, top: 0x74b455, side: 0x83603c, bottom: 0x6b4c2e },
  { name: 'Loam', solid: true, ground: true, top: 0x916844, side: 0x845c3b, bottom: 0x6d4a2e },
  { name: 'Slate', solid: true, ground: true, top: 0x8b99a6, side: 0x77848f, bottom: 0x5f6b75 },
  { name: 'Sunstone', solid: true, ground: true, top: 0xe0ad5c, side: 0xa8875a, bottom: 0x7c6344 },
  { name: 'Driftwood', solid: true, ground: false, top: 0xc09a66, side: 0x8f6a44, bottom: 0xb08a58 },
  { name: 'Canopy', solid: true, ground: false, top: 0x5aa565, side: 0x4a8f54, bottom: 0x3d7946 },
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
  reach: 5.6,
  lookSpeed: 0.0022,
};

/** The twist: how close a walker must come, how long the warning lasts, how fast blocks fall. */
export const CRUMBLE = {
  warnTime: 2.4,
  warnRadius: 3.6,
  fallGravity: 22,
  respawnY: -9,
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
