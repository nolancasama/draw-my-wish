/**
 * Town layout (metres). The exploration camera looks north (-Z), so buildings
 * and waiting residents face south (+Z) toward it. One place to move things.
 */
export const LAYOUT = {
  bounds: { x0: -64, x1: 64, z0: -60, z1: 22 },
  road: { x0: -64, x1: 64, z0: 6, z1: 12 },
  sidewalk: { z0: 4, z1: 6 },
  houses: [
    { id: "blue", x: -50, z: -3, w: 9, d: 7, wall: "#9cc3e6", roof: "#41618f", enterable: false },
    { id: "sato", x: -34, z: -3, w: 11, d: 8, wall: "#f4e3c1", roof: "#c8553d", enterable: true },
    { id: "kenta", x: -18, z: -3, w: 9, d: 7, wall: "#d9ecc8", roof: "#5b8c51", enterable: false }
  ],
  shops: [
    { id: "bakery", x: -1, z: -3, w: 9, d: 7, wall: "#f7d6a8", roof: "#9b5b34", sign: "BAKERY", awning: "#e86f5c" },
    { id: "cafe", x: 12, z: -3, w: 9, d: 7, wall: "#e9d1e9", roof: "#6a4c7d", sign: "CAFE", awning: "#4fa3a5" }
  ],
  park: { x0: 22, x1: 60, z0: -54, z1: 3, gateX: 26 },
  picnic: { x: 32, z: -7 },
  field: { x: 44, z: -22, w: 24, d: 14 },
  hoop: { x: 26, z: -21 },
  stage: { x: 36, z: -43, r: 4.5, h: 0.6 },
  pond: { x: -34, z: -31, rx: 13, rz: 9 },
  /** Path from the road up between the houses to the pond. */
  pondPathX: -26,
  /** Path across the meadow from the pond to the park. */
  meadowZ: -30,
  start: { x: -34, z: 5.2 },
  interior: {
    origin: { x: 300, z: 0 },
    w: 14,
    d: 10,
    door: { x: 0, z: 5 },
    table: { x: -3, z: 0 },
    fridge: { x: 5.6, z: -4.4 }
  }
} as const;

/** The Sato house front door (outside). */
export const SATO_DOOR = { x: -34, z: 1.2 };
