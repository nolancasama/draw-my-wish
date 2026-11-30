/**
 * The town and the Sato house interior: static, merged into a few chunk meshes
 * (one shared material), plus the colliders and named anchors the game uses.
 */
import * as THREE from "three";
import { LAYOUT } from "../data/layout.ts";
import { MAT, Mesher, shade } from "./mesher.ts";

export type Collider = { kind: "box"; x0: number; x1: number; z0: number; z1: number } | { kind: "circle"; x: number; z: number; r: number } | { kind: "ellipse"; x: number; z: number; rx: number; rz: number };

export interface Built {
  group: THREE.Group;
  colliders: Collider[];
  anchors: Record<string, THREE.Vector3>;
  objects: Record<string, THREE.Object3D>;
  update(dt: number, t: number): void;
}

/** Small seeded random generator (deterministic layout). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const GRASS = "#8fcf6a";
const PARK = "#9edc78";
const PATH = "#e9dbab";
const ROAD = "#70747c";
const WALK = "#d8d2c4";
const WOOD = "#b07a4f";

class Chunks {
  private map = new Map<string, Mesher>();
  constructor(private size: number) {}
  at(x: number, z: number): Mesher {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
    let m = this.map.get(key);
    if (!m) {
      m = new Mesher();
      this.map.set(key, m);
    }
    return m;
  }
  meshes(): THREE.Mesh[] {
    return [...this.map.values()].map((m) => new THREE.Mesh(m.build(), MAT.solid));
  }
}

function tree(m: Mesher, x: number, z: number, kind: number, s = 1): void {
  if (kind === 0) {
    m.cyl(0.18 * s, 0.25 * s, 1.4 * s, 6, "#7a5236", { x, z }, true);
    m.ico(1.25 * s, "#4f9e48", { x, y: 2.3 * s, z }, 0);
    m.ico(0.9 * s, "#62b356", { x: x + 0.5 * s, y: 2.9 * s, z: z + 0.2 * s }, 0);
  } else if (kind === 1) {
    m.cyl(0.15 * s, 0.22 * s, 1.0 * s, 6, "#6e4a30", { x, z }, true);
    m.cone(1.2 * s, 2.0 * s, 7, "#3f8a4a", { x, y: 1.0 * s, z }, true);
    m.cone(0.9 * s, 1.6 * s, 7, "#4d9c55", { x, y: 2.1 * s, z }, true);
  } else {
    m.cyl(0.17 * s, 0.24 * s, 1.3 * s, 6, "#7a5236", { x, z }, true);
    m.sphere(1.3 * s, "#f3a6c0", { x, y: 2.4 * s, z, sy: 0.85 }, 8, 6);
    m.sphere(0.8 * s, "#f8c2d4", { x: x - 0.6 * s, y: 2.7 * s, z: z + 0.3 * s }, 7, 5);
  }
}

function bench(m: Mesher, x: number, z: number, ry: number): void {
  const c = Math.cos(ry), s = Math.sin(ry);
  const p = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  m.box(1.8, 0.08, 0.5, WOOD, { ...p(0, 0), y: 0.45, ry });
  m.box(1.8, 0.4, 0.07, WOOD, { ...p(0, -0.24), y: 0.72, ry });
  for (const lx of [-0.75, 0.75]) m.box(0.08, 0.45, 0.45, "#5c5c66", { ...p(lx, 0), y: 0.22, ry });
}

function lamp(m: Mesher, x: number, z: number): void {
  m.cyl(0.07, 0.09, 3.2, 6, "#4a4f5a", { x, z }, true);
  m.sphere(0.25, "#fff4c2", { x, y: 3.3, z }, 6, 5);
}

function flowers(m: Mesher, x: number, z: number, w: number, d: number, r: () => number): void {
  m.box(w, 0.18, d, "#7a5a3c", { x, y: 0.09, z });
  const colors = ["#ff6b8b", "#ffd23f", "#ffffff", "#c77dff", "#ff9f40"];
  const n = Math.round(w * d * 5);
  for (let i = 0; i < n; i++) {
    const fx = x + (r() - 0.5) * (w - 0.2);
    const fz = z + (r() - 0.5) * (d - 0.2);
    m.cyl(0.02, 0.02, 0.3, 4, "#3f8a4a", { x: fx, y: 0.3, z: fz });
    m.sphere(0.1, colors[Math.floor(r() * colors.length)], { x: fx, y: 0.48, z: fz }, 5, 4);
  }
}

function fence(m: Mesher, x0: number, z0: number, x1: number, z1: number, color = "#ffffff"): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ry = -Math.atan2(z1 - z0, x1 - x0);
  const n = Math.max(1, Math.round(len / 0.45));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    m.box(0.09, 0.75, 0.09, color, { x: x0 + (x1 - x0) * t, y: 0.375, z: z0 + (z1 - z0) * t });
  }
  m.box(len, 0.07, 0.05, color, { x: (x0 + x1) / 2, y: 0.55, z: (z0 + z1) / 2, ry });
  m.box(len, 0.07, 0.05, color, { x: (x0 + x1) / 2, y: 0.25, z: (z0 + z1) / 2, ry });
}

function gableRoof(m: Mesher, x: number, z: number, w: number, d: number, y: number, color: string): void {
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.35, 0), new THREE.Vector2(d / 2 + 0.35, 0), new THREE.Vector2(0, d * 0.42)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: w + 0.5, bevelEnabled: false });
  g.translate(0, 0, -(w + 0.5) / 2);
  g.rotateY(Math.PI / 2);
  m.add(g, color, { x, y, z });
}

function house(m: Mesher, h: { x: number; z: number; w: number; d: number; wall: string; roof: string }, door: string): void {
  const H = 2.7;
  m.box(h.w, H, h.d, h.wall, { x: h.x, y: H / 2, z: h.z });
  m.box(h.w + 0.1, 0.25, h.d + 0.1, shade(h.wall, -0.18), { x: h.x, y: 0.12, z: h.z });
  gableRoof(m, h.x, h.z, h.w, h.d, H, h.roof);
  m.box(0.5, 1.0, 0.5, shade(h.roof, -0.1), { x: h.x + h.w * 0.25, y: H + h.d * 0.32, z: h.z - h.d * 0.15 });
  const front = h.z + h.d / 2;
  m.box(1.0, 1.9, 0.12, door, { x: h.x, y: 0.95, z: front + 0.02 });
  m.sphere(0.06, "#ffd84d", { x: h.x + 0.32, y: 0.95, z: front + 0.1 }, 5, 4);
  m.box(1.3, 0.12, 0.6, shade(h.roof, -0.05), { x: h.x, y: 2.05, z: front + 0.3 });
  for (const sx of [-1, 1]) {
    const wx = h.x + sx * h.w * 0.3;
    m.box(1.3, 1.0, 0.1, "#ffffff", { x: wx, y: 1.55, z: front + 0.02 });
    m.box(1.1, 0.8, 0.12, "#9fd3f0", { x: wx, y: 1.55, z: front + 0.03 });
    m.box(0.06, 0.8, 0.14, "#ffffff", { x: wx, y: 1.55, z: front + 0.04 });
    m.box(1.4, 0.1, 0.25, shade(h.wall, -0.2), { x: wx, y: 1.0, z: front + 0.1 });
  }
  m.box(1.1, 0.04, 0.6, "#c0563f", { x: h.x, y: 0.02, z: front + 0.45 });
}

export function buildTown(): Built {
  const L = LAYOUT;
  const group = new THREE.Group();
  group.name = "town";
  const colliders: Collider[] = [];
  const anchors: Record<string, THREE.Vector3> = {};
  const objects: Record<string, THREE.Object3D> = {};
  const ch = new Chunks(32);
  const r = rng(7);
  const box = (x0: number, x1: number, z0: number, z1: number) => colliders.push({ kind: "box", x0, x1, z0, z1 });
  const circle = (x: number, z: number, rad: number) => colliders.push({ kind: "circle", x, z, r: rad });

  // Ground, split per chunk for culling.
  for (let x = -96; x < 96; x += 32) {
    for (let z = -96; z < 64; z += 32) {
      ch.at(x + 1, z + 1).box(32, 0.2, 32, GRASS, { x: x + 16, y: -0.1, z: z + 16 });
    }
  }
  // Road and sidewalks.
  for (let x = L.road.x0; x < L.road.x1; x += 16) {
    const m = ch.at(x + 8, 9);
    m.box(16, 0.04, L.road.z1 - L.road.z0, ROAD, { x: x + 8, y: 0.02, z: (L.road.z0 + L.road.z1) / 2 });
    m.box(16, 0.08, 2, WALK, { x: x + 8, y: 0.04, z: 5 });
    m.box(16, 0.08, 2, WALK, { x: x + 8, y: 0.04, z: 13 });
    for (let dx = 1; dx < 16; dx += 4) m.box(2, 0.05, 0.18, "#f4f1e8", { x: x + dx + 1, y: 0.045, z: 9 });
  }
  for (let x = L.road.x0 + 6; x < L.road.x1; x += 16) {
    lamp(ch.at(x, 13.6), x, 13.6);
    circle(x, 13.6, 0.25);
  }
  // South side of the road: a hedge and trees closing the town.
  for (let x = -62; x < 62; x += 2) ch.at(x, 15).box(2.1, 0.9, 1.0, "#3f8a4a", { x: x + 1, y: 0.45, z: 15.2 });
  box(-70, 70, 14.6, 16);
  for (let x = -60; x < 62; x += 7 + r() * 5) tree(ch.at(x, 19), x, 18.5 + r() * 3, Math.floor(r() * 2), 1.1 + r() * 0.4);

  // Houses (front doors face the road, toward the camera).
  for (const h of L.houses) {
    const m = ch.at(h.x, h.z);
    house(m, h, h.id === "sato" ? "#8a4b2e" : "#6b4a3a");
    box(h.x - h.w / 2 - 0.1, h.x + h.w / 2 + 0.1, h.z - h.d / 2 - 0.1, h.z + h.d / 2 + 0.15);
    const front = h.z + h.d / 2;
    // Front yard: a path to the door, a fence with a gate.
    m.box(1.2, 0.05, 3.5, "#cfc6b4", { x: h.x, y: 0.03, z: front + 1.75 });
    if (h.id === "kenta") {
      m.box(h.w, 0.42, 0.32, "#b9b2a6", { x: h.x - 0.8, y: 0.21, z: 4.1 });
      box(h.x - h.w / 2 - 0.8, h.x + h.w / 2 - 0.8, 3.9, 4.3);
    } else {
      fence(m, h.x - h.w / 2, 4.0, h.x - 0.8, 4.0);
      fence(m, h.x + 0.8, 4.0, h.x + h.w / 2, 4.0);
      box(h.x - h.w / 2, h.x - 0.75, 3.9, 4.1);
      box(h.x + 0.75, h.x + h.w / 2, 3.9, 4.1);
    }
    // Mailbox.
    m.cyl(0.05, 0.05, 1.0, 5, "#555555", { x: h.x + 1.4, z: 4.6 }, true);
    m.box(0.35, 0.28, 0.5, "#d94f4f", { x: h.x + 1.4, y: 1.1, z: 4.6 });
    circle(h.x + 1.4, 4.6, 0.25);
    flowers(m, h.x - h.w / 2 + 1.3, front + 1.2, 1.8, 1.0, r);
    flowers(m, h.x + h.w / 2 - 1.3, front + 1.2, 1.8, 1.0, r);
    box(h.x - h.w / 2 + 0.4, h.x - h.w / 2 + 2.2, front + 0.7, front + 1.7);
    box(h.x + h.w / 2 - 2.2, h.x + h.w / 2 - 0.4, front + 0.7, front + 1.7);
    anchors[`door_${h.id}`] = new THREE.Vector3(h.x, 0, front + 0.2);
  }
  // Kenta's empty bike stand (a clue: nothing to ride).
  {
    const m = ch.at(-15.5, 4.8);
    for (let i = 0; i < 3; i++) m.torus(0.35, 0.03, "#9aa3ad", { x: -16.3 + i * 0.6, y: 0.35, z: 4.85, ry: Math.PI / 2 }, 4, 10, Math.PI);
    m.box(1.8, 0.04, 0.08, "#9aa3ad", { x: -15.7, y: 0.02, z: 4.85 });
    box(-16.8, -14.6, 4.6, 5.1);
    anchors.bikeStand = new THREE.Vector3(-15.7, 0, 5.4);
  }
  // Shops: closed for now ("coming soon").
  for (const s of L.shops) {
    const m = ch.at(s.x, s.z);
    house(m, { ...s }, "#6d6d6d");
    const front = s.z + s.d / 2;
    for (let i = 0; i < 8; i++) m.box(s.w / 8, 0.08, 1.1, i % 2 ? "#ffffff" : s.awning, { x: s.x - s.w / 2 + (i + 0.5) * (s.w / 8), y: 2.35, z: front + 0.5, rx: 0.35 });
    m.box(1.3, 1.0, 0.08, "#f4ecd8", { x: s.x + 2.2, y: 0.5, z: front + 1.6, rx: -0.15 });
    m.box(1.3, 1.0, 0.08, "#f4ecd8", { x: s.x + 2.2, y: 0.5, z: front + 1.85, rx: 0.15 });
    box(s.x - s.w / 2 - 0.1, s.x + s.w / 2 + 0.1, s.z - s.d / 2 - 0.1, front + 0.2);
    box(s.x + 1.5, s.x + 2.9, front + 1.4, front + 2.05);
    anchors[`shop_${s.id}`] = new THREE.Vector3(s.x, 0, front);
  }

  // ---- Park -------------------------------------------------------------------
  const P = L.park;
  {
    const m = ch.at(40, -25);
    m.box(P.x1 - P.x0, 0.03, P.z1 - P.z0, PARK, { x: (P.x0 + P.x1) / 2, y: 0.015, z: (P.z0 + P.z1) / 2 });
  }
  // Hedge along the road with a gate.
  for (let x = P.x0; x < P.x1; x += 2) {
    if (x >= P.gateX - 2 && x < P.gateX + 2) continue;
    ch.at(x, 3).box(2.05, 0.8, 0.8, "#4f9e48", { x: x + 1, y: 0.4, z: 2.8 });
  }
  box(P.x0, P.gateX - 2, 2.3, 3.3);
  box(P.gateX + 2, P.x1, 2.3, 3.3);
  for (const gx of [P.gateX - 2.1, P.gateX + 2.1]) {
    ch.at(gx, 3).box(0.4, 1.8, 0.4, "#d9c9a3", { x: gx, y: 0.9, z: 2.8 });
    circle(gx, 2.8, 0.3);
  }
  // Paths.
  const path = (x0: number, z0: number, x1: number, z1: number, w = 2) => {
    const m = ch.at((x0 + x1) / 2, (z0 + z1) / 2);
    const len = Math.hypot(x1 - x0, z1 - z0);
    m.box(len + w * 0.5, 0.04, w, PATH, { x: (x0 + x1) / 2, y: 0.035, z: (z0 + z1) / 2, ry: -Math.atan2(z1 - z0, x1 - x0) });
  };
  path(P.gateX, 3, P.gateX, -52);
  path(P.gateX, -2, 58, -2);
  path(58, -2, 58, -52);
  path(P.gateX, -52, 58, -52);
  path(P.gateX, -33, 58, -33, 1.6);
  path(P.gateX, -10, 36, -10, 1.6);
  path(36, -33, 36, -39, 1.6);
  // Picnic area.
  {
    const { x, z } = L.picnic;
    const m = ch.at(x, z);
    m.box(2.4, 0.08, 1.1, WOOD, { x, y: 0.75, z });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.08, 0.75, 0.08, "#7a5236", { x: x + sx * 1.0, y: 0.375, z: z + sz * 0.4 });
    for (const sz of [-1, 1]) m.box(2.4, 0.06, 0.35, WOOD, { x, y: 0.45, z: z + sz * 0.85 });
    box(x - 1.3, x + 1.3, z - 1.1, z + 1.1);
    // Picnic blanket (checked).
    const bx = x + 4.5, bz = z - 1.5;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) m.box(0.5, 0.02, 0.5, (i + j) % 2 ? "#e4574e" : "#fbf3e4", { x: bx - 1.25 + i * 0.5, y: 0.045, z: bz - 1.25 + j * 0.5 });
    anchors.blanket = new THREE.Vector3(bx, 0.06, bz);
    // Parasol.
    m.cyl(0.04, 0.04, 2.4, 5, "#dddddd", { x: x - 1.6, z: z - 0.2 }, true);
    m.cone(1.6, 0.6, 10, "#f6d55c", { x: x - 1.6, y: 2.3, z: z - 0.2 }, true);
    // Empty cooler (a clue for Ms. Rio).
    m.box(0.7, 0.5, 0.45, "#4fa3d8", { x: x + 1.6, y: 0.25, z: z + 1.3 });
    m.box(0.74, 0.08, 0.49, "#ffffff", { x: x + 1.6, y: 0.53, z: z + 1.3 });
    box(x + 1.2, x + 2.0, z + 1.05, z + 1.55);
    anchors.picnicTable = new THREE.Vector3(x, 0.8, z);
  }
  // Soccer field.
  {
    const F = L.field;
    const m = ch.at(F.x, F.z);
    m.box(F.w, 0.03, F.d, "#76c75c", { x: F.x, y: 0.04, z: F.z });
    for (let i = 0; i < 6; i++) m.box(F.w / 6, 0.031, F.d, i % 2 ? "#6fbf55" : "#7ccc62", { x: F.x - F.w / 2 + (i + 0.5) * (F.w / 6), y: 0.045, z: F.z });
    const line = (x: number, z: number, w: number, d: number) => m.box(w, 0.035, d, "#ffffff", { x, y: 0.05, z });
    line(F.x, F.z - F.d / 2, F.w, 0.1);
    line(F.x, F.z + F.d / 2, F.w, 0.1);
    line(F.x - F.w / 2, F.z, 0.1, F.d);
    line(F.x + F.w / 2, F.z, 0.1, F.d);
    line(F.x, F.z, 0.1, F.d);
    m.torus(2.0, 0.05, "#ffffff", { x: F.x, y: 0.06, z: F.z, rx: Math.PI / 2 }, 3, 24);
    for (const side of [-1, 1]) {
      const gx = F.x + side * F.w / 2;
      for (const sz of [-1.6, 1.6]) {
        m.cyl(0.06, 0.06, 1.5, 6, "#ffffff", { x: gx, z: F.z + sz }, true);
        circle(gx, F.z + sz, 0.15);
      }
      m.cyl(0.06, 0.06, 3.3, 6, "#ffffff", { x: gx, y: 1.5, z: F.z, rx: Math.PI / 2 });
      m.box(0.04, 1.4, 3.2, "#f2f2f2", { x: gx + side * 0.9, y: 0.7, z: F.z });
      m.box(0.9, 0.04, 3.2, "#f2f2f2", { x: gx + side * 0.45, y: 1.45, z: F.z });
      anchors[side < 0 ? "goalW" : "goalE"] = new THREE.Vector3(gx, 0, F.z);
      box(Math.min(gx, gx + side * 0.95), Math.max(gx, gx + side * 0.95), F.z - 1.7, F.z + 1.7);
    }
    anchors.fieldCenter = new THREE.Vector3(F.x, 0, F.z);
  }
  // Basketball hoop.
  {
    const { x, z } = L.hoop;
    const m = ch.at(x, z);
    m.box(5, 0.03, 5, "#c7c3bb", { x: x + 2.2, y: 0.04, z });
    m.cyl(0.08, 0.1, 3.0, 6, "#555b66", { x: x - 0.3, z }, true);
    m.box(0.08, 1.0, 1.5, "#ffffff", { x: x - 0.1, y: 3.2, z });
    m.torus(0.24, 0.03, "#ff7a1a", { x: x + 0.22, y: 3.0, z, rx: Math.PI / 2 }, 4, 12);
    circle(x - 0.3, z, 0.3);
    anchors.hoop = new THREE.Vector3(x + 0.22, 3.0, z);
  }
  // Stage (bandstand).
  {
    const S = L.stage;
    const m = ch.at(S.x, S.z);
    m.cyl(S.r, S.r + 0.15, S.h, 16, "#c9a06e", { x: S.x, z: S.z }, true);
    m.cyl(S.r + 0.02, S.r + 0.02, 0.06, 16, "#8f6b44", { x: S.x, y: S.h, z: S.z });
    // Back shell on the north side, behind the performer (theta pi/2..3pi/2 is z <= 0).
    m.add(new THREE.CylinderGeometry(S.r, S.r, 3.4, 16, 1, true, Math.PI * 0.5, Math.PI), "#f4e6c8", { x: S.x, y: S.h + 1.7, z: S.z });
    for (let i = 0; i < 3; i++) m.box(1.4, 0.15, 0.4, "#b48b5c", { x: S.x, y: 0.07 + i * 0.18, z: S.z + S.r + 0.35 - i * 0.25 });
    const flagColors = ["#ff6b6b", "#ffd23f", "#4fc3f7", "#81c784", "#ba68c8"];
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (i / 12);
      m.cone(0.16, 0.3, 3, flagColors[i % 5], { x: S.x + Math.cos(a) * S.r * 0.95, y: S.h + 3.1, z: S.z - Math.sin(a) * S.r * 0.95, rx: Math.PI });
    }
    for (const sx of [-1, 1]) m.box(0.6, 0.9, 0.5, "#2d2d33", { x: S.x + sx * (S.r - 0.8), y: S.h + 0.45, z: S.z - 1.5 });
    colliders.push({ kind: "circle", x: S.x, z: S.z, r: S.r + 0.1 });
    anchors.stage = new THREE.Vector3(S.x, S.h, S.z);
  }
  // Park benches, lamps, trees, flowers.
  const parkBenches: [number, number, number][] = [[30, 0.6, Math.PI], [44, -12.6, 0], [50, -12.6, 0], [30, -37, Math.PI / 2], [42, -36, 0], [54, -45, -Math.PI / 2]];
  for (const [x, z, ry] of parkBenches) {
    bench(ch.at(x, z), x, z, ry);
    circle(x, z, 0.9);
  }
  for (const [x, z] of [[24, -12], [24, -30], [57, -14], [57, -40], [40, -50]] as [number, number][]) {
    lamp(ch.at(x, z), x, z);
    circle(x, z, 0.2);
  }
  const parkTrees: [number, number][] = [[24, -6], [57, -7], [24, -45], [57, -28], [31, -49], [50, -49], [29, -25], [53, -33], [45, -46]];
  for (const [x, z] of parkTrees) {
    tree(ch.at(x, z), x, z, Math.floor(r() * 3), 1.0 + r() * 0.3);
    circle(x, z, 0.45);
  }
  flowers(ch.at(P.gateX + 4, 1.0), P.gateX + 4, 1.0, 3, 1.2, r);
  box(P.gateX + 2.5, P.gateX + 5.5, 0.4, 1.6);

  // ---- Pond -------------------------------------------------------------------
  const W = L.pond;
  {
    const m = ch.at(W.x, W.z);
    m.add(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), "#e6d7a3", { x: W.x, y: 0.02, z: W.z, sx: W.rx + 1.8, sz: W.rz + 1.8 });
    m.add(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), "#3c7f9e", { x: W.x, y: 0.025, z: W.z, sx: W.rx + 0.2, sz: W.rz + 0.2 });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + r() * 0.2;
      const rx = (W.rx + 1.1) * Math.cos(a), rz = (W.rz + 1.1) * Math.sin(a);
      if (Math.abs(a - Math.PI / 2) < 0.25) continue;
      m.ico(0.35 + r() * 0.35, r() > 0.5 ? "#a9a9a0" : "#8f8f88", { x: W.x + rx, y: 0.12, z: W.z + rz, sy: 0.6 }, 0);
    }
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2;
      const rx = (W.rx - 0.6) * Math.cos(a), rz = (W.rz - 0.6) * Math.sin(a);
      if (rz > W.rz * 0.6) continue;
      for (let k = 0; k < 4; k++) m.cone(0.06, 1.0 + r() * 0.6, 4, "#5c8f3d", { x: W.x + rx + (r() - 0.5) * 0.5, y: 0.05, z: W.z + rz + (r() - 0.5) * 0.5 }, true);
    }
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2, d = 0.3 + r() * 0.5;
      m.add(new THREE.CircleGeometry(0.45, 7, 0.4, Math.PI * 1.8).rotateX(-Math.PI / 2), "#5fae4c", { x: W.x + Math.cos(a) * W.rx * d, y: 0.075, z: W.z + Math.sin(a) * W.rz * d });
    }
    // Ume's bench, facing the pond.
    bench(m, W.x - W.rx - 2.3, W.z + 3, Math.PI / 2 - 0.35);
    circle(W.x - W.rx - 2.3, W.z + 3, 0.8);
    for (const [x, z] of [[W.x - 16, W.z - 9], [W.x + 15, W.z - 8], [W.x - 4, W.z - 13], [W.x + 9, W.z - 12], [W.x - 15, W.z + 9]] as [number, number][]) {
      tree(ch.at(x, z), x, z, 0, 1.2);
      circle(x, z, 0.5);
    }
  }
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), MAT.water);
  water.scale.set(W.rx, 1, W.rz);
  water.position.set(W.x, 0.06, W.z);
  water.name = "water";
  group.add(water);
  colliders.push({ kind: "ellipse", x: W.x, z: W.z, rx: W.rx + 0.3, rz: W.rz + 0.3 });
  anchors.pond = new THREE.Vector3(W.x, 0.06, W.z);
  // Pond paths: from the road between the houses, and across the meadow to the park.
  path(L.pondPathX, 4.2, L.pondPathX, -20);
  path(L.pondPathX, -20, -21, -26);
  path(-21, L.meadowZ, P.x0 + 1, L.meadowZ);
  for (let x = -16; x < 20; x += 9) {
    tree(ch.at(x, L.meadowZ - 5), x + r() * 3, L.meadowZ - 5 - r() * 4, Math.floor(r() * 3), 1 + r() * 0.3);
    tree(ch.at(x, L.meadowZ + 6), x + 3 + r() * 3, L.meadowZ + 6 + r() * 3, Math.floor(r() * 3), 1 + r() * 0.3);
  }
  // Mrs. Kato's flower garden by the blue house.
  flowers(ch.at(-50, 2.6), -50, 2.6, 5, 1.0, r);
  // Forest border to the north and west.
  for (let x = -62; x < 62; x += 6 + r() * 4) {
    const z = -57 - r() * 3;
    tree(ch.at(x, z), x, z, Math.floor(r() * 2), 1.3 + r() * 0.5);
  }
  for (let z = -54; z < 12; z += 6 + r() * 4) {
    tree(ch.at(-62, z), -62 - r() * 2, z, 1, 1.3 + r() * 0.4);
    tree(ch.at(62, z), 62 + r() * 2, z, 0, 1.3 + r() * 0.4);
  }
  box(-80, 80, -80, -55);
  box(-80, -61, -80, 20);
  box(61, 80, -80, 20);
  // Between the houses and the park: gardens and trees fill gaps.
  for (const [x, z] of [[-42, -9], [-26.5, -10], [-10, -8], [5, -9], [18, -9], [-58, -6]] as [number, number][]) {
    tree(ch.at(x, z), x, z, Math.floor(r() * 3), 1.1);
    circle(x, z, 0.45);
  }

  for (const mesh of ch.meshes()) group.add(mesh);

  // Shop signs (one small texture).
  const signs = makeSigns();
  for (const s of L.shops) {
    const front = s.z + s.d / 2;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), signs.material(s.sign === "BAKERY" ? 0 : 1));
    plate.position.set(s.x, 3.0, front + 0.06);
    group.add(plate);
    const soon = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), signs.material(2));
    soon.position.set(s.x + 2.2, 0.55, front + 2.02);
    soon.rotation.x = -0.15;
    group.add(soon);
  }

  let time = 0;
  return {
    group,
    colliders,
    anchors,
    objects,
    update(dt: number) {
      time += dt;
      water.position.y = 0.06 + Math.sin(time * 0.8) * 0.006;
    }
  };
}

function makeSigns() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 384;
  const g = c.getContext("2d")!;
  const rows = [
    { text: "BAKERY", bg: "#7a4a2a", fg: "#fff3d6" },
    { text: "CAFE", bg: "#3b6e72", fg: "#f2fbff" },
    { text: "COMING SOON", bg: "#f4ecd8", fg: "#7a5a3c" }
  ];
  rows.forEach((row, i) => {
    g.fillStyle = row.bg;
    g.fillRect(0, i * 128, 512, 128);
    g.fillStyle = row.fg;
    g.font = `bold ${i === 2 ? 64 : 84}px Nunito, Arial Rounded MT Bold, Arial, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(row.text, 256, i * 128 + 66);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mats: THREE.MeshBasicMaterial[] = [];
  return {
    material(i: number) {
      if (!mats[i]) {
        const t = tex.clone();
        t.needsUpdate = true;
        t.repeat.set(1, 1 / 3);
        t.offset.set(0, 1 - (i + 1) / 3);
        mats[i] = new THREE.MeshBasicMaterial({ map: t });
      }
      return mats[i];
    }
  };
}

// ---------------------------------------------------------------------------
// Interior (the Sato house), built far away and shown instead of the town.
// ---------------------------------------------------------------------------

export function buildInterior(): Built {
  const I = LAYOUT.interior;
  const ox = I.origin.x, oz = I.origin.z;
  const group = new THREE.Group();
  group.name = "interior";
  const colliders: Collider[] = [];
  const anchors: Record<string, THREE.Vector3> = {};
  const objects: Record<string, THREE.Object3D> = {};
  const m = new Mesher();
  const hw = I.w / 2, hd = I.d / 2;
  const box = (x0: number, x1: number, z0: number, z1: number) => colliders.push({ kind: "box", x0: ox + x0, x1: ox + x1, z0: oz + z0, z1: oz + z1 });
  // Floor (planks) and rug.
  for (let i = 0; i < 14; i++) m.box(I.w / 14, 0.1, I.d, i % 2 ? "#d8b48a" : "#cfa97e", { x: ox - hw + (i + 0.5) * (I.w / 14), y: -0.05, z: oz });
  m.box(3.6, 0.02, 2.6, "#7fb3d5", { x: ox - 3, y: 0.01, z: oz });
  m.box(3.2, 0.025, 2.2, "#a8d0e6", { x: ox - 3, y: 0.012, z: oz });
  // Walls: back and sides tall; front wall low with a doorway (the camera looks over it).
  const wall = "#f6ead2";
  m.box(I.w, 3, 0.2, wall, { x: ox, y: 1.5, z: oz - hd });
  m.box(I.w, 0.25, 0.22, "#e2cfa9", { x: ox, y: 0.12, z: oz - hd + 0.02 });
  m.box(0.2, 3, I.d, shade(wall, -0.04), { x: ox - hw, y: 1.5, z: oz });
  m.box(0.2, 3, I.d, shade(wall, -0.04), { x: ox + hw, y: 1.5, z: oz });
  for (const [x0, x1] of [[-hw, -1], [1, hw]] as [number, number][]) m.box(x1 - x0, 0.5, 0.2, shade(wall, -0.08), { x: ox + (x0 + x1) / 2, y: 0.25, z: oz + hd });
  box(-hw - 1, hw + 1, -hd - 1, -hd + 0.15);
  box(-hw - 1, -hw + 0.15, -hd - 1, hd + 1);
  box(hw - 0.15, hw + 1, -hd - 1, hd + 1);
  box(-hw, -1, hd - 0.15, hd + 1);
  box(1, hw, hd - 0.15, hd + 1);
  // Window and picture on the back wall.
  m.box(2.2, 1.4, 0.06, "#ffffff", { x: ox - 3, y: 1.8, z: oz - hd + 0.12 });
  m.box(2.0, 1.2, 0.07, "#bfe6fb", { x: ox - 3, y: 1.8, z: oz - hd + 0.13 });
  m.box(0.06, 1.2, 0.08, "#ffffff", { x: ox - 3, y: 1.8, z: oz - hd + 0.14 });
  m.box(0.9, 0.7, 0.05, "#8a5a33", { x: ox - 0.6, y: 1.9, z: oz - hd + 0.12 });
  m.box(0.75, 0.55, 0.06, "#ffd27f", { x: ox - 0.6, y: 1.9, z: oz - hd + 0.13 });
  // Kitchen: counter, sink, stove, fridge.
  m.box(3.8, 0.9, 0.75, "#ffffff", { x: ox + 2.6, y: 0.45, z: oz - hd + 0.5 });
  m.box(3.9, 0.06, 0.8, "#9a9fa8", { x: ox + 2.6, y: 0.93, z: oz - hd + 0.5 });
  m.box(0.7, 0.05, 0.45, "#c5ccd6", { x: ox + 1.6, y: 0.95, z: oz - hd + 0.5 });
  m.box(0.8, 0.04, 0.6, "#2d2d33", { x: ox + 3.4, y: 0.96, z: oz - hd + 0.5 });
  for (const [dx, dz] of [[-0.18, -0.12], [0.18, 0.12]]) m.torus(0.12, 0.02, "#555555", { x: ox + 3.4 + dx, y: 0.99, z: oz - hd + 0.5 + dz, rx: Math.PI / 2 }, 3, 10);
  m.box(3.8, 0.7, 0.4, "#f2c96b", { x: ox + 2.6, y: 2.1, z: oz - hd + 0.3 });
  box(0.6, 4.6, -hd, -hd + 0.95);
  const F = I.fridge;
  m.box(1.1, 2.0, 0.8, "#e9f1f7", { x: ox + F.x, y: 1.0, z: oz + F.z + 0.1 });
  m.box(0.95, 1.85, 0.05, "#ffffff", { x: ox + F.x, y: 1.0, z: oz + F.z + 0.46 });
  for (const sy of [0.6, 1.25]) m.box(0.95, 0.04, 0.6, "#cfe3ef", { x: ox + F.x, y: sy, z: oz + F.z + 0.15 });
  box(F.x - 0.6, F.x + 0.6, F.z - 0.4, F.z + 0.55);
  // Dining table and chairs.
  const T = I.table;
  m.box(2.2, 0.08, 1.2, "#b07a4f", { x: ox + T.x, y: 0.72, z: oz + T.z });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.08, 0.72, 0.08, "#7a5236", { x: ox + T.x + sx * 0.98, y: 0.36, z: oz + T.z + sz * 0.5 });
  for (const [cx, cz, back] of [[T.x, T.z - 0.95, -1], [T.x - 0.55, T.z + 0.95, 1], [T.x + 0.55, T.z + 0.95, 1]] as [number, number, number][]) {
    m.box(0.45, 0.06, 0.45, "#c98b5a", { x: ox + cx, y: 0.45, z: oz + cz });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.05, 0.45, 0.05, "#7a5236", { x: ox + cx + sx * 0.19, y: 0.22, z: oz + cz + sz * 0.19 });
    m.box(0.45, 0.55, 0.05, "#c98b5a", { x: ox + cx, y: 0.75, z: oz + cz + back * 0.22 });
  }
  box(T.x - 1.2, T.x + 1.2, T.z - 1.3, T.z + 1.25);
  // Empty plate and fork in front of Hana (the clue).
  m.cyl(0.2, 0.17, 0.03, 14, "#ffffff", { x: ox + T.x, y: 0.775, z: oz + T.z - 0.32 });
  m.cyl(0.13, 0.13, 0.032, 14, "#eef3f7", { x: ox + T.x, y: 0.777, z: oz + T.z - 0.32 });
  m.box(0.03, 0.01, 0.2, "#c0c6cf", { x: ox + T.x + 0.28, y: 0.77, z: oz + T.z - 0.32 });
  anchors.plate = new THREE.Vector3(ox + T.x, 0.8, oz + T.z - 0.32);
  // Shelf, plant, sofa.
  m.box(0.4, 1.8, 1.6, "#9b6b43", { x: ox - hw + 0.3, y: 0.9, z: oz - 2.6 });
  for (let i = 0; i < 4; i++) m.box(0.3, 0.32, 0.12, ["#e4574e", "#4f8fd0", "#f2c94c", "#6fbf73"][i], { x: ox - hw + 0.32, y: 0.5 + Math.floor(i / 2) * 0.6, z: oz - 3.0 + (i % 2) * 0.5 });
  box(-hw, -hw + 0.55, -3.5, -1.7);
  m.cyl(0.25, 0.2, 0.45, 8, "#c0563f", { x: ox - hw + 0.6, z: oz + hd - 0.8 }, true);
  m.ico(0.5, "#4f9e48", { x: ox - hw + 0.6, y: 0.85, z: oz + hd - 0.8 }, 0);
  m.box(2.4, 0.45, 0.9, "#6c8ebf", { x: ox + 4.8, y: 0.3, z: oz + 2.6 });
  m.box(2.4, 0.6, 0.25, "#5b7cad", { x: ox + 4.8, y: 0.75, z: oz + 3.0 });
  box(3.5, 6.1, 2.1, 3.2);
  box(-hw, -hw + 1.0, hd - 1.2, hd - 0.4);
  // Door mat (exit).
  m.box(1.6, 0.03, 0.7, "#c0563f", { x: ox, y: 0.015, z: oz + hd - 0.2 });
  anchors.exit = new THREE.Vector3(ox, 0, oz + hd - 0.2);
  anchors.enter = new THREE.Vector3(ox, 0, oz + hd - 1.2);
  const mesh = new THREE.Mesh(m.build(), MAT.solid);
  group.add(mesh);
  // Fridge door (opens for Grandpa's scene).
  const doorMesh = new Mesher();
  doorMesh.box(1.0, 1.9, 0.08, "#f5f9fc", { x: 0.5, y: 0.95 });
  doorMesh.box(0.05, 0.6, 0.06, "#9aa3ad", { x: 0.85, y: 1.1, z: 0.07 });
  const door = new THREE.Mesh(doorMesh.build(), MAT.solid);
  const hinge = new THREE.Group();
  hinge.position.set(ox + F.x - 0.5, 0.05, oz + F.z + 0.52);
  hinge.add(door);
  group.add(hinge);
  objects.fridgeDoor = hinge;
  // A soft warm light inside the house is just the shared lights; no extra lights.
  return {
    group,
    colliders,
    anchors,
    objects,
    update() {}
  };
}
