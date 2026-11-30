/**
 * Animals from a few parameterised templates, each a single rigidly skinned
 * mesh: root, body, head, four limbs (or segments), tail and two wings.
 * Locomotion is procedural (walk, run, swim, fly, jump, climb, idle, eat).
 */
import * as THREE from "three";
import { MAT, Mesher, shade } from "./mesher.ts";

export type Motion = "idle" | "walk" | "run" | "swim" | "fly" | "jump" | "climb" | "eat" | "float";

const B = { root: 0, body: 1, head: 2, fl: 3, fr: 4, bl: 5, br: 6, tail: 7, wl: 8, wr: 9 } as const;

interface Rig {
  m: Mesher;
  pos: THREE.Vector3[];
  /** Model height (for bubbles, framing). */
  height: number;
  length: number;
  /** Rider seat (rideable animals). */
  saddle?: THREE.Vector3;
  template: Template;
  /** Swim depth: how far the body sinks below the water line. */
  swimDepth: number;
}

type Template = "quad" | "biped" | "bird" | "upright" | "fish" | "frog" | "turtle" | "snake" | "snail" | "crab" | "octopus" | "bug" | "spider";

const EYE = "#1d1a22";

function eyes(m: Mesher, x: number, y: number, z: number, r: number, white = false): void {
  for (const sx of [-1, 1]) {
    if (white) m.sphere(r * 1.6, "#ffffff", { x: sx * x, y, z: z - r * 0.4 }, 6, 5);
    m.sphere(r, EYE, { x: sx * x, y, z }, 6, 5);
    m.sphere(r * 0.35, "#ffffff", { x: sx * x + r * 0.3, y: y + r * 0.35, z: z + r * 0.6 }, 3, 2);
  }
}

interface Quad {
  bodyLen: number; bodyR: number; legLen: number; legR: number; headR: number;
  neck?: number; neckUp?: number; snout?: number; snoutR?: number;
  ears?: "pointy" | "round" | "long" | "floppy" | "big" | "none" | "small"; earSize?: number;
  tail?: "thin" | "tuft" | "short" | "fluffy" | "curly" | "long" | "none"; tailLen?: number;
  body: string; belly?: string; head?: string; legs?: string; snoutColor?: string; ear?: string;
  stripes?: string; spots?: string; mane?: string; trunk?: boolean; horn?: boolean; hump?: boolean; wool?: boolean;
  whiskers?: boolean; nose?: string; mask?: string; low?: boolean;
}

function paintPattern(q: Quad) {
  return (x: number, y: number, z: number, c: THREE.Color) => {
    if (q.stripes && Math.sin(z * 26 + Math.sin(y * 9) * 1.2) > 0.45) c.set(q.stripes);
    if (q.spots && Math.sin(x * 23) * Math.sin(z * 19) * Math.sin(y * 17 + 1) > 0.18) c.set(q.spots);
  };
}

function quad(q: Quad): Rig {
  const m = new Mesher();
  const bodyY = q.legLen + q.bodyR * 0.7;
  const pos: THREE.Vector3[] = [];
  pos[B.root] = new THREE.Vector3(0, 0, 0);
  pos[B.body] = new THREE.Vector3(0, bodyY, 0);
  const hx = 0, hy = bodyY + q.bodyR * 0.35, hz = q.bodyLen * 0.42;
  pos[B.head] = new THREE.Vector3(hx, hy, hz);
  const lx = q.bodyR * 0.55, lz = q.bodyLen * 0.32;
  const legTop = bodyY - q.bodyR * 0.25;
  pos[B.fl] = new THREE.Vector3(lx, legTop, lz);
  pos[B.fr] = new THREE.Vector3(-lx, legTop, lz);
  pos[B.bl] = new THREE.Vector3(lx, legTop, -lz);
  pos[B.br] = new THREE.Vector3(-lx, legTop, -lz);
  pos[B.tail] = new THREE.Vector3(0, bodyY + q.bodyR * 0.25, -q.bodyLen * 0.5);
  pos[B.wl] = pos[B.body].clone();
  pos[B.wr] = pos[B.body].clone();
  // Body.
  m.bone = B.body;
  m.add(new THREE.SphereGeometry(q.bodyR, 12, 9), q.body, { y: bodyY, sz: q.bodyLen / (2 * q.bodyR), sy: q.low ? 0.7 : 1 }, paintPattern(q));
  if (q.belly) m.sphere(q.bodyR * 0.8, q.belly, { y: bodyY - q.bodyR * 0.32, sz: (q.bodyLen / (2 * q.bodyR)) * 0.85, sy: 0.55 }, 10, 6);
  if (q.hump) m.sphere(q.bodyR * 0.6, q.body, { y: bodyY + q.bodyR * 0.85, sz: 1.3 }, 9, 7);
  if (q.wool) for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, b = (i % 4) / 4;
    m.sphere(q.bodyR * 0.42, "#fbfbf3", { x: Math.cos(a) * q.bodyR * 0.75, y: bodyY + Math.sin(a) * q.bodyR * 0.6 + 0.05, z: (b - 0.4) * q.bodyLen * 0.75 }, 6, 5);
  }
  if (q.mane && !q.neck) m.torus(q.headR * 1.05, q.headR * 0.45, q.mane, { y: hy + (q.neckUp ?? 0), z: hz + q.headR * 0.4 }, 6, 12);
  // Head (+ neck).
  m.bone = B.head;
  const neck = q.neck ?? 0;
  const neckUp = q.neckUp ?? 0;
  const headP = new THREE.Vector3(0, hy + neckUp, hz + neck + q.headR * 0.6);
  if (neck > 0 || neckUp > 0.2) {
    const len = Math.hypot(neck, neckUp);
    m.add(new THREE.CylinderGeometry(q.headR * 0.45, q.headR * 0.6, len, 8), q.head ?? q.body, { y: hy + neckUp / 2, z: hz + neck / 2, rx: Math.atan2(neck, neckUp) }, paintPattern(q));
    if (q.mane) for (let i = 0; i < 5; i++) m.box(q.headR * 0.25, q.headR * 0.4, len / 5, q.mane, { y: hy + (neckUp * (i + 0.5)) / 5 + q.headR * 0.35, z: hz + (neck * (i + 0.5)) / 5 - q.headR * 0.15, rx: Math.atan2(neck, neckUp) - Math.PI / 2 });
  }
  if (q.mane && neck === 0) m.torus(q.headR * 1.05, q.headR * 0.45, q.mane, { y: headP.y, z: headP.z - q.headR * 0.25 }, 6, 12);
  m.add(new THREE.SphereGeometry(q.headR, 10, 8), q.head ?? q.body, { x: headP.x, y: headP.y, z: headP.z }, q.stripes ? paintPattern(q) : undefined);
  if (q.mask) for (const sx of [-1, 1]) m.sphere(q.headR * 0.28, q.mask, { x: sx * q.headR * 0.42, y: headP.y + q.headR * 0.1, z: headP.z + q.headR * 0.72, sy: 1.3 }, 6, 5);
  const sn = q.snout ?? q.headR * 0.5;
  const snR = q.snoutR ?? q.headR * 0.55;
  m.sphere(snR, q.snoutColor ?? q.head ?? q.body, { y: headP.y - q.headR * 0.25, z: headP.z + q.headR * 0.6 + sn * 0.5, sz: 1 + sn / snR * 0.4 }, 8, 6);
  m.sphere(snR * 0.35, q.nose ?? "#2b1a1a", { y: headP.y - q.headR * 0.12, z: headP.z + q.headR * 0.6 + sn + snR * 0.4 }, 5, 4);
  eyes(m, q.headR * 0.45, headP.y + q.headR * 0.18, headP.z + q.headR * 0.82, q.headR * 0.15);
  const er = (q.earSize ?? 1) * q.headR;
  switch (q.ears ?? "round") {
    case "pointy":
      for (const sx of [-1, 1]) m.cone(er * 0.35, er * 0.7, 4, q.ear ?? q.head ?? q.body, { x: sx * q.headR * 0.55, y: headP.y + q.headR * 0.85, z: headP.z - q.headR * 0.1, rz: -sx * 0.3 });
      break;
    case "round":
      for (const sx of [-1, 1]) m.sphere(er * 0.32, q.ear ?? q.head ?? q.body, { x: sx * q.headR * 0.65, y: headP.y + q.headR * 0.75, z: headP.z - q.headR * 0.1, sz: 0.5 }, 7, 5);
      break;
    case "small":
      for (const sx of [-1, 1]) m.sphere(er * 0.2, q.ear ?? q.head ?? q.body, { x: sx * q.headR * 0.6, y: headP.y + q.headR * 0.8, z: headP.z - q.headR * 0.2 }, 5, 4);
      break;
    case "long":
      for (const sx of [-1, 1]) m.sphere(er * 0.3, q.ear ?? q.head ?? q.body, { x: sx * q.headR * 0.4, y: headP.y + q.headR * 1.3, z: headP.z - q.headR * 0.2, sy: 2.6, sz: 0.6, rz: -sx * 0.15 }, 7, 5);
      break;
    case "floppy":
      for (const sx of [-1, 1]) m.sphere(er * 0.35, q.ear ?? shade(q.body, -0.12), { x: sx * q.headR * 0.85, y: headP.y + q.headR * 0.1, z: headP.z - q.headR * 0.1, sy: 1.8, sx: 0.5 }, 7, 5);
      break;
    case "big":
      for (const sx of [-1, 1]) m.sphere(er * 0.9, q.ear ?? q.body, { x: sx * q.headR * 0.95, y: headP.y + q.headR * 0.1, z: headP.z - q.headR * 0.25, sx: 0.18, sy: 1.1, ry: sx * 0.35 }, 9, 7);
      break;
  }
  if (q.trunk) {
    for (let i = 0; i < 5; i++) m.cyl(snR * (0.75 - i * 0.1), snR * (0.7 - i * 0.1), q.headR * 0.45, 7, q.head ?? q.body, { y: headP.y - q.headR * 0.4 - i * q.headR * 0.38, z: headP.z + q.headR * 0.95 + i * 0.03 });
  }
  if (q.horn) {
    m.cone(snR * 0.5, q.headR * 0.9, 6, "#efe6d2", { y: headP.y + q.headR * 0.15, z: headP.z + q.headR * 0.6 + sn, rx: 0.5 });
    m.cone(snR * 0.3, q.headR * 0.45, 6, "#efe6d2", { y: headP.y + q.headR * 0.35, z: headP.z + q.headR * 0.5 + sn * 0.4, rx: 0.4 });
  }
  if (q.whiskers) for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) m.box(q.headR * 0.8, 0.006, 0.006, "#333333", { x: sx * q.headR * 0.5, y: headP.y - q.headR * (0.2 + i * 0.1), z: headP.z + q.headR * 0.6 + sn, rz: sx * (0.15 - i * 0.3) });
  // Legs.
  const legColor = q.legs ?? q.body;
  for (const [bone, sx, sz] of [[B.fl, 1, 1], [B.fr, -1, 1], [B.bl, 1, -1], [B.br, -1, -1]] as const) {
    m.bone = bone;
    m.cyl(q.legR, q.legR * 0.9, legTop, 7, legColor, { x: sx * lx, y: legTop / 2, z: sz * lz }, false);
    m.cyl(q.legR * 1.05, q.legR * 1.1, q.legR * 0.8, 7, shade(legColor, -0.15), { x: sx * lx, y: q.legR * 0.4, z: sz * lz });
  }
  // Tail.
  m.bone = B.tail;
  const tl = q.tailLen ?? q.bodyLen * 0.4;
  const tp = pos[B.tail];
  switch (q.tail ?? "thin") {
    case "thin":
      m.cyl(q.legR * 0.25, q.legR * 0.35, tl, 5, q.body, { y: tp.y - tl * 0.3, z: tp.z - tl * 0.4, rx: 0.9 });
      break;
    case "tuft":
      m.cyl(q.legR * 0.2, q.legR * 0.3, tl, 5, q.body, { y: tp.y - tl * 0.35, z: tp.z - tl * 0.35, rx: 0.8 });
      m.sphere(q.legR * 0.6, q.mane ?? shade(q.body, -0.25), { y: tp.y - tl * 0.7, z: tp.z - tl * 0.72 }, 6, 5);
      break;
    case "short":
      m.sphere(q.legR * 0.6, q.body, { y: tp.y, z: tp.z - q.legR * 0.3 }, 6, 5);
      break;
    case "fluffy":
      m.sphere(q.legR * 1.2, q.belly ?? "#ffffff", { y: tp.y, z: tp.z - q.legR * 0.5 }, 7, 5);
      break;
    case "curly":
      m.torus(q.legR * 0.8, q.legR * 0.25, q.body, { y: tp.y + q.legR * 0.6, z: tp.z - q.legR * 0.5, ry: Math.PI / 2 }, 4, 10);
      break;
    case "long":
      m.cone(q.legR * 1.4, tl, 7, q.body, { y: tp.y - q.bodyR * 0.3, z: tp.z - tl * 0.48, rx: -Math.PI / 2 - 0.15 }, false);
      break;
  }
  const height = headP.y + q.headR * (q.ears === "long" ? 2.2 : 1.2);
  const r: Rig = { m, pos, height, length: q.bodyLen + q.headR * 2 + (q.neck ?? 0), template: "quad", swimDepth: bodyY * 0.85 };
  r.saddle = new THREE.Vector3(0, bodyY + q.bodyR * (q.hump ? 1.15 : 0.85), -q.bodyLen * 0.05);
  return r;
}

interface Bird {
  bodyR: number; bodyLen: number; headR: number; legLen: number; neck?: number; upright?: boolean;
  body: string; belly?: string; head?: string; wing?: string; beak: string; legs?: string; tail?: string;
  beakLen?: number; tufts?: boolean; bigEyes?: boolean; longTail?: boolean; flipper?: boolean; crest?: string;
}

function bird(q: Bird): Rig {
  const m = new Mesher();
  const pos: THREE.Vector3[] = [];
  const bodyY = q.legLen + q.bodyR * (q.upright ? 1.25 : 0.85);
  pos[B.root] = new THREE.Vector3();
  pos[B.body] = new THREE.Vector3(0, bodyY, 0);
  const neck = q.neck ?? 0;
  const headP = q.upright ? new THREE.Vector3(0, bodyY + q.bodyR * 1.15 + q.headR * 0.6, q.bodyR * 0.1) : new THREE.Vector3(0, bodyY + q.bodyR * 0.6 + neck + q.headR * 0.4, q.bodyLen * 0.45 - (neck > 0 ? q.bodyLen * 0.1 : 0));
  pos[B.head] = new THREE.Vector3(0, q.upright ? bodyY + q.bodyR * 0.9 : bodyY + q.bodyR * 0.4, q.upright ? 0 : q.bodyLen * 0.35);
  pos[B.bl] = new THREE.Vector3(q.bodyR * 0.35, q.legLen, 0);
  pos[B.br] = new THREE.Vector3(-q.bodyR * 0.35, q.legLen, 0);
  pos[B.fl] = pos[B.body].clone();
  pos[B.fr] = pos[B.body].clone();
  pos[B.tail] = new THREE.Vector3(0, bodyY, q.upright ? -q.bodyR * 0.8 : -q.bodyLen * 0.48);
  pos[B.wl] = new THREE.Vector3(q.bodyR * 0.85, bodyY + q.bodyR * 0.3, q.upright ? 0 : q.bodyLen * 0.05);
  pos[B.wr] = new THREE.Vector3(-q.bodyR * 0.85, bodyY + q.bodyR * 0.3, q.upright ? 0 : q.bodyLen * 0.05);
  m.bone = B.body;
  m.add(new THREE.SphereGeometry(q.bodyR, 12, 9), q.body, { y: bodyY, sz: q.upright ? 0.85 : q.bodyLen / (2 * q.bodyR), sy: q.upright ? q.bodyLen / (2 * q.bodyR) : 0.85 }, q.belly ? (_x, y, z, c) => {
    if (q.upright ? z > q.bodyR * 0.25 : y < -q.bodyR * 0.25) c.set(q.belly!);
  } : undefined);
  m.bone = B.head;
  if (neck > 0) m.add(new THREE.CylinderGeometry(q.headR * 0.4, q.headR * 0.55, neck + q.bodyR * 0.6, 7), q.head ?? q.body, { y: bodyY + (neck + q.bodyR * 0.6) / 2 + q.bodyR * 0.2, z: headP.z - 0.02, rx: -0.1 });
  m.sphere(q.headR, q.head ?? q.body, { y: headP.y, z: headP.z }, 10, 8);
  const bl = q.beakLen ?? q.headR * 0.8;
  m.cone(q.headR * 0.35, bl, 6, q.beak, { y: headP.y - q.headR * 0.15, z: headP.z + q.headR * 0.85 + bl / 2, rx: Math.PI / 2, sx: 1.2, sz: 0.7 });
  eyes(m, q.headR * 0.5, headP.y + q.headR * 0.2, headP.z + q.headR * 0.75, q.headR * (q.bigEyes ? 0.3 : 0.15), q.bigEyes);
  if (q.tufts) for (const sx of [-1, 1]) m.cone(q.headR * 0.25, q.headR * 0.6, 4, q.body, { x: sx * q.headR * 0.55, y: headP.y + q.headR * 0.95, z: headP.z, rz: -sx * 0.3 });
  if (q.crest) m.cone(q.headR * 0.3, q.headR * 0.8, 4, q.crest, { y: headP.y + q.headR * 1.0, z: headP.z - q.headR * 0.2, rx: -0.5 });
  for (const [bone, sx] of [[B.wl, 1], [B.wr, -1]] as const) {
    m.bone = bone;
    const wp = pos[bone];
    m.sphere(q.bodyR * 0.55, q.wing ?? shade(q.body, -0.08), { x: wp.x + sx * q.bodyR * 0.1, y: wp.y - q.bodyR * 0.25, z: wp.z - q.bodyR * 0.1, sx: q.flipper ? 0.18 : 0.25, sy: q.flipper ? 1.3 : 0.75, sz: q.flipper ? 0.6 : 1.5 }, 8, 6);
  }
  for (const [bone, sx] of [[B.bl, 1], [B.br, -1]] as const) {
    m.bone = bone;
    m.cyl(0.012 + q.bodyR * 0.04, 0.012 + q.bodyR * 0.04, q.legLen + q.bodyR * 0.2, 5, q.legs ?? q.beak, { x: sx * q.bodyR * 0.35, y: (q.legLen + q.bodyR * 0.2) / 2 });
    m.box(q.bodyR * 0.35, 0.02, q.bodyR * 0.45, q.legs ?? q.beak, { x: sx * q.bodyR * 0.35, y: 0.01, z: q.bodyR * 0.15 });
  }
  m.bone = B.tail;
  const tp = pos[B.tail];
  if (q.longTail) m.box(q.bodyR * 0.3, 0.02, q.bodyLen * 0.9, q.tail ?? q.body, { y: tp.y - q.bodyR * 0.2, z: tp.z - q.bodyLen * 0.4, rx: 0.4 });
  else m.cone(q.bodyR * 0.45, q.bodyR * 0.8, 4, q.tail ?? q.body, { y: tp.y + q.bodyR * 0.1, z: tp.z - q.bodyR * 0.25, rx: -Math.PI / 2 - (q.upright ? 0.6 : 0.3), sx: 1.2, sz: 0.4 });
  const height = headP.y + q.headR * (q.tufts ? 1.5 : 1.1);
  return { m, pos, height, length: q.bodyLen + q.headR * 2, template: q.upright ? "upright" : "bird", swimDepth: bodyY - q.bodyR * 0.2 };
}

interface Fish {
  len: number; r: number; body: string; belly?: string; fin?: string; dorsal?: number; snout?: number; flukes?: boolean; eyeBig?: boolean;
}

function fish(q: Fish): Rig {
  const m = new Mesher();
  const pos: THREE.Vector3[] = [];
  const y = q.r * 1.05;
  pos[B.root] = new THREE.Vector3();
  pos[B.body] = new THREE.Vector3(0, y, 0);
  pos[B.head] = new THREE.Vector3(0, y, q.len * 0.3);
  pos[B.tail] = new THREE.Vector3(0, y, -q.len * 0.32);
  for (const b of [B.fl, B.fr, B.bl, B.br]) pos[b] = pos[B.body].clone();
  pos[B.wl] = new THREE.Vector3(q.r * 0.8, y - q.r * 0.3, q.len * 0.1);
  pos[B.wr] = new THREE.Vector3(-q.r * 0.8, y - q.r * 0.3, q.len * 0.1);
  m.bone = B.body;
  m.add(new THREE.SphereGeometry(q.r, 12, 9), q.body, { y, sz: (q.len * 0.38) / q.r }, q.belly ? (_x, yy, _z, c) => { if (yy < -q.r * 0.2) c.set(q.belly!); } : undefined);
  if (q.dorsal) m.cone(q.r * 0.45, q.r * q.dorsal, 4, q.fin ?? shade(q.body, -0.1), { y: y + q.r * 0.9, z: -q.len * 0.02, rx: -0.35, sx: 0.25 });
  m.bone = B.head;
  m.sphere(q.r * 0.92, q.body, { y, z: q.len * 0.3, sz: 1.1 }, 10, 8);
  if (q.snout) m.cone(q.r * 0.35, q.r * q.snout, 7, q.body, { y: y - q.r * 0.15, z: q.len * 0.3 + q.r * 0.9 + (q.r * q.snout) / 2, rx: Math.PI / 2 });
  eyes(m, q.r * 0.62, y + q.r * 0.25, q.len * 0.3 + q.r * 0.6, q.r * (q.eyeBig ? 0.22 : 0.11), q.eyeBig);
  m.bone = B.tail;
  const tp = pos[B.tail];
  m.cone(q.r * 0.55, q.len * 0.25, 6, q.body, { y, z: tp.z - q.len * 0.08, rx: -Math.PI / 2 });
  if (q.flukes) m.box(q.r * 2.2, q.r * 0.12, q.r * 0.6, q.fin ?? q.body, { y, z: tp.z - q.len * 0.22 });
  else m.cone(q.r * 0.6, q.r * 0.8, 3, q.fin ?? shade(q.body, -0.1), { y, z: tp.z - q.len * 0.24, rx: Math.PI / 2, sx: 0.2, sz: 1.4 });
  for (const [bone, sx] of [[B.wl, 1], [B.wr, -1]] as const) {
    m.bone = bone;
    m.cone(q.r * 0.25, q.r * 0.6, 3, q.fin ?? shade(q.body, -0.1), { x: sx * q.r * 0.95, y: y - q.r * 0.35, z: q.len * 0.08, rz: sx * 1.9, sy: 1, sz: 0.3 });
  }
  return { m, pos, height: y + q.r * (1 + (q.dorsal ?? 0)), length: q.len, template: "fish", swimDepth: y };
}

function basePos(y: number, len: number): THREE.Vector3[] {
  const p: THREE.Vector3[] = [];
  p[B.root] = new THREE.Vector3();
  p[B.body] = new THREE.Vector3(0, y, 0);
  p[B.head] = new THREE.Vector3(0, y, len * 0.4);
  p[B.fl] = new THREE.Vector3(0.1, y, len * 0.2);
  p[B.fr] = new THREE.Vector3(-0.1, y, len * 0.2);
  p[B.bl] = new THREE.Vector3(0.1, y, -len * 0.2);
  p[B.br] = new THREE.Vector3(-0.1, y, -len * 0.2);
  p[B.tail] = new THREE.Vector3(0, y, -len * 0.45);
  p[B.wl] = new THREE.Vector3(0.05, y, 0);
  p[B.wr] = new THREE.Vector3(-0.05, y, 0);
  return p;
}

const SPECIAL: Record<string, () => Rig> = {
  frog() {
    const m = new Mesher();
    const pos = basePos(0.12, 0.3);
    const g = "#5cbf4a";
    m.bone = B.body;
    m.sphere(0.13, g, { y: 0.13, sz: 1.2, sy: 0.75 }, 10, 8);
    m.sphere(0.1, "#d9f2a6", { y: 0.1, z: 0.04, sy: 0.6 }, 8, 6);
    m.bone = B.head;
    m.sphere(0.11, g, { y: 0.17, z: 0.1, sy: 0.7, sx: 1.2 }, 10, 7);
    for (const sx of [-1, 1]) {
      m.sphere(0.05, g, { x: sx * 0.07, y: 0.25, z: 0.11 }, 7, 5);
      m.sphere(0.03, "#ffffff", { x: sx * 0.07, y: 0.26, z: 0.145 }, 6, 4);
      m.sphere(0.018, EYE, { x: sx * 0.07, y: 0.262, z: 0.17 }, 5, 4);
    }
    m.box(0.12, 0.006, 0.01, "#2f6b2a", { y: 0.14, z: 0.205 });
    for (const [bone, sx, front] of [[B.fl, 1, 1], [B.fr, -1, 1], [B.bl, 1, 0], [B.br, -1, 0]] as const) {
      m.bone = bone;
      if (front) m.cyl(0.02, 0.02, 0.12, 5, g, { x: sx * 0.09, y: 0.06, z: 0.12 });
      else m.sphere(0.06, g, { x: sx * 0.13, y: 0.07, z: -0.05, sz: 1.8, sy: 0.6 }, 7, 5);
      m.box(0.07, 0.01, 0.06, shade(g, -0.1), { x: sx * (front ? 0.09 : 0.14), y: 0.005, z: front ? 0.15 : 0.03 });
    }
    return { m, pos, height: 0.3, length: 0.35, template: "frog", swimDepth: 0.1 };
  },
  turtle() {
    const m = new Mesher();
    const pos = basePos(0.15, 0.6);
    m.bone = B.body;
    m.add(new THREE.SphereGeometry(0.3, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), "#4f8a3a", { y: 0.1, sz: 1.2, sy: 0.75 }, (x, y, z, c) => {
      if (Math.sin(x * 22) * Math.sin(z * 22) > 0.3 && y > 0.05) c.set("#6aa84f");
    });
    m.cyl(0.31, 0.31, 0.05, 12, "#c9b27a", { y: 0.1, sz: 1.2 });
    m.bone = B.head;
    m.sphere(0.09, "#8fbf6a", { y: 0.16, z: 0.42, sz: 1.2 }, 8, 6);
    eyes(m, 0.045, 0.19, 0.5, 0.015);
    for (const [bone, sx, sz] of [[B.fl, 1, 1], [B.fr, -1, 1], [B.bl, 1, -1], [B.br, -1, -1]] as const) {
      m.bone = bone;
      m.sphere(0.07, "#8fbf6a", { x: sx * 0.27, y: 0.08, z: sz * 0.22, sx: 1.8, sy: 0.4 }, 6, 4);
    }
    m.bone = B.tail;
    m.cone(0.03, 0.08, 5, "#8fbf6a", { y: 0.1, z: -0.4, rx: -Math.PI / 2 });
    return { m, pos, height: 0.35, length: 0.85, template: "turtle", swimDepth: 0.12 };
  },
  snake() {
    const m = new Mesher();
    const pos = basePos(0.06, 1.2);
    const segs = [B.head, B.fl, B.body, B.bl, B.tail];
    const zs = [0.55, 0.3, 0, -0.3, -0.55];
    segs.forEach((bone, i) => {
      pos[bone] = new THREE.Vector3(0, 0.06, zs[i]);
      m.bone = bone;
      if (i === 0) {
        m.sphere(0.08, "#4caf50", { y: 0.07, z: zs[i] + 0.05, sz: 1.3, sy: 0.75 }, 9, 7);
        eyes(m, 0.04, 0.1, zs[i] + 0.12, 0.014);
        m.box(0.012, 0.004, 0.08, "#e53935", { y: 0.06, z: zs[i] + 0.18 });
      } else {
        const r = 0.065 - (i > 2 ? (i - 2) * 0.015 : 0);
        m.add(new THREE.SphereGeometry(r, 8, 6), "#4caf50", { y: 0.06, z: zs[i], sz: 2.4 }, (_x, y, z, c) => { if (Math.sin(z * 60) > 0.6 && y > 0) c.set("#ffd23f"); });
      }
    });
    for (const b of [B.fr, B.br, B.wl, B.wr]) pos[b] = pos[B.body].clone();
    return { m, pos, height: 0.18, length: 1.3, template: "snake", swimDepth: 0.05 };
  },
  snail() {
    const m = new Mesher();
    const pos = basePos(0.06, 0.3);
    m.bone = B.body;
    m.sphere(0.06, "#d9c49a", { y: 0.05, sz: 3, sy: 0.7 }, 9, 6);
    m.torus(0.08, 0.05, "#a0623b", { y: 0.15, z: -0.03, ry: Math.PI / 2 }, 6, 12);
    m.sphere(0.06, "#8a5a33", { y: 0.15, z: -0.03, sx: 0.9 }, 7, 5);
    m.bone = B.head;
    m.sphere(0.055, "#d9c49a", { y: 0.08, z: 0.15 }, 8, 6);
    for (const sx of [-1, 1]) {
      m.cyl(0.008, 0.008, 0.1, 4, "#d9c49a", { x: sx * 0.025, y: 0.16, z: 0.17, rz: -sx * 0.2 });
      m.sphere(0.018, EYE, { x: sx * 0.035, y: 0.21, z: 0.17 }, 4, 3);
    }
    return { m, pos, height: 0.25, length: 0.4, template: "snail", swimDepth: 0.05 };
  },
  crab() {
    const m = new Mesher();
    const pos = basePos(0.12, 0.3);
    const red = "#e5533c";
    m.bone = B.body;
    m.sphere(0.15, red, { y: 0.13, sy: 0.55, sz: 0.8 }, 10, 7);
    for (const sx of [-1, 1]) {
      m.cyl(0.012, 0.012, 0.08, 4, red, { x: sx * 0.05, y: 0.2, z: 0.07 });
      m.sphere(0.025, "#ffffff", { x: sx * 0.05, y: 0.25, z: 0.07 }, 5, 4);
      m.sphere(0.012, EYE, { x: sx * 0.05, y: 0.255, z: 0.09 }, 4, 3);
    }
    for (const [bone, sx] of [[B.fl, 1], [B.fr, -1]] as const) {
      m.bone = bone;
      m.cyl(0.02, 0.02, 0.12, 5, red, { x: sx * 0.17, y: 0.13, z: 0.1, rz: sx * 1.0 });
      m.sphere(0.055, red, { x: sx * 0.24, y: 0.16, z: 0.16, sz: 1.4 }, 7, 5);
      m.box(0.02, 0.02, 0.07, shade(red, -0.1), { x: sx * 0.26, y: 0.17, z: 0.24, ry: sx * 0.3 });
    }
    pos[B.fl] = new THREE.Vector3(0.12, 0.13, 0.08);
    pos[B.fr] = new THREE.Vector3(-0.12, 0.13, 0.08);
    for (const [bone, sx] of [[B.bl, 1], [B.br, -1]] as const) {
      m.bone = bone;
      for (let i = 0; i < 4; i++) m.cyl(0.012, 0.01, 0.16, 4, red, { x: sx * 0.17, y: 0.07, z: -0.07 + i * 0.05, rz: sx * 0.9 });
    }
    pos[B.bl] = new THREE.Vector3(0.12, 0.1, 0);
    pos[B.br] = new THREE.Vector3(-0.12, 0.1, 0);
    return { m, pos, height: 0.27, length: 0.4, template: "crab", swimDepth: 0.12 };
  },
  octopus() {
    const m = new Mesher();
    const pos = basePos(0.35, 0.5);
    const red = "#e2553f";
    m.bone = B.head;
    pos[B.head] = new THREE.Vector3(0, 0.3, 0);
    m.sphere(0.24, red, { y: 0.5, sy: 1.25 }, 12, 9);
    eyes(m, 0.1, 0.42, 0.21, 0.04, true);
    const groups = [B.fl, B.fr, B.bl, B.br];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      m.bone = groups[i % 4];
      m.cone(0.06, 0.4, 6, red, { x: Math.cos(a) * 0.17, y: 0.17, z: Math.sin(a) * 0.17, rx: Math.PI - Math.sin(a) * 0.6, rz: Math.cos(a) * 0.6 });
    }
    for (let i = 0; i < 4; i++) pos[groups[i]] = new THREE.Vector3(Math.cos(i * 1.6) * 0.12, 0.28, Math.sin(i * 1.6) * 0.12);
    return { m, pos, height: 0.85, length: 0.6, template: "octopus", swimDepth: 0.4 };
  },
  butterfly() {
    const m = new Mesher();
    const pos = basePos(0.3, 0.2);
    m.bone = B.body;
    m.sphere(0.025, "#3b2a20", { y: 0.3, sz: 4 }, 6, 5);
    m.bone = B.head;
    m.sphere(0.03, "#3b2a20", { y: 0.3, z: 0.11 }, 6, 5);
    for (const sx of [-1, 1]) m.cyl(0.004, 0.004, 0.1, 3, "#3b2a20", { x: sx * 0.02, y: 0.36, z: 0.14, rx: 0.6, rz: -sx * 0.3 });
    for (const [bone, sx] of [[B.wl, 1], [B.wr, -1]] as const) {
      m.bone = bone;
      m.sphere(0.12, "#ffa726", { x: sx * 0.12, y: 0.3, z: 0.04, sy: 0.08, sz: 0.9 }, 8, 5);
      m.sphere(0.08, "#ffd54f", { x: sx * 0.1, y: 0.3, z: -0.1, sy: 0.08, sz: 0.9 }, 7, 5);
      m.sphere(0.03, "#3b2a20", { x: sx * 0.15, y: 0.31, z: 0.06, sy: 0.12 }, 5, 3);
    }
    pos[B.wl] = new THREE.Vector3(0.02, 0.3, 0);
    pos[B.wr] = new THREE.Vector3(-0.02, 0.3, 0);
    return { m, pos, height: 0.42, length: 0.3, template: "bug", swimDepth: 0 };
  },
  bee() {
    const m = new Mesher();
    const pos = basePos(0.3, 0.2);
    m.bone = B.body;
    m.add(new THREE.SphereGeometry(0.08, 10, 8), "#ffd23f", { y: 0.3, sz: 1.4 }, (_x, _y, z, c) => { if (Math.sin(z * 75) > 0.3) c.set("#2b2b2b"); });
    m.cone(0.015, 0.05, 4, "#2b2b2b", { y: 0.3, z: -0.13, rx: -Math.PI / 2 });
    m.bone = B.head;
    m.sphere(0.055, "#2b2b2b", { y: 0.31, z: 0.12 }, 8, 6);
    eyes(m, 0.03, 0.33, 0.16, 0.012);
    for (const sx of [-1, 1]) m.cyl(0.004, 0.004, 0.08, 3, "#2b2b2b", { x: sx * 0.02, y: 0.38, z: 0.15, rz: -sx * 0.4 });
    for (const [bone, sx] of [[B.wl, 1], [B.wr, -1]] as const) {
      m.bone = bone;
      m.sphere(0.07, "#e3f6ff", { x: sx * 0.07, y: 0.39, z: 0, sy: 0.1, sz: 0.6 }, 7, 4);
    }
    pos[B.wl] = new THREE.Vector3(0.02, 0.37, 0);
    pos[B.wr] = new THREE.Vector3(-0.02, 0.37, 0);
    return { m, pos, height: 0.45, length: 0.3, template: "bug", swimDepth: 0 };
  },
  spider() {
    const m = new Mesher();
    const pos = basePos(0.12, 0.3);
    m.bone = B.body;
    m.sphere(0.1, "#2b2b2b", { y: 0.14, z: -0.08, sz: 1.2 }, 9, 7);
    m.bone = B.head;
    m.sphere(0.06, "#3a3a3a", { y: 0.12, z: 0.06 }, 8, 6);
    eyes(m, 0.025, 0.14, 0.11, 0.014, true);
    const groups = [B.fl, B.fr, B.bl, B.br];
    for (let i = 0; i < 8; i++) {
      const sx = i < 4 ? 1 : -1;
      const k = i % 4;
      m.bone = groups[(sx > 0 ? 0 : 1) + (k >= 2 ? 2 : 0)];
      m.cyl(0.008, 0.006, 0.2, 3, "#2b2b2b", { x: sx * 0.1, y: 0.1, z: 0.08 - k * 0.05, rz: sx * 1.1, ry: (k - 1.5) * 0.3 * sx });
    }
    return { m, pos, height: 0.24, length: 0.3, template: "spider", swimDepth: 0 };
  }
};

/** Biped template (monkey, kangaroo): upright body, arms on fl/fr, legs on bl/br. */
function biped(q: { body: string; face: string; h: number; arms: number; legs: number; tail: number; ears: "round" | "long"; kangaroo?: boolean }): Rig {
  const m = new Mesher();
  const pos: THREE.Vector3[] = [];
  const hipY = q.legs;
  const bodyH = q.h * 0.38;
  const headR = q.h * 0.13;
  pos[B.root] = new THREE.Vector3();
  pos[B.body] = new THREE.Vector3(0, hipY, 0);
  pos[B.head] = new THREE.Vector3(0, hipY + bodyH, q.kangaroo ? 0.05 : 0);
  pos[B.fl] = new THREE.Vector3(bodyH * 0.35, hipY + bodyH * 0.85, 0.02);
  pos[B.fr] = new THREE.Vector3(-bodyH * 0.35, hipY + bodyH * 0.85, 0.02);
  pos[B.bl] = new THREE.Vector3(bodyH * 0.25, hipY, 0);
  pos[B.br] = new THREE.Vector3(-bodyH * 0.25, hipY, 0);
  pos[B.tail] = new THREE.Vector3(0, hipY + 0.05, -bodyH * 0.3);
  pos[B.wl] = pos[B.body].clone();
  pos[B.wr] = pos[B.body].clone();
  m.bone = B.body;
  m.sphere(bodyH * 0.55, q.body, { y: hipY + bodyH * 0.45, sy: 1.15, rx: q.kangaroo ? 0.3 : 0 }, 10, 8);
  m.sphere(bodyH * 0.38, q.face, { y: hipY + bodyH * 0.4, z: bodyH * 0.2, sy: 1.1 }, 8, 6);
  m.bone = B.head;
  const hy = hipY + bodyH + headR * 0.9;
  m.sphere(headR, q.body, { y: hy, z: q.kangaroo ? 0.08 : 0 }, 10, 8);
  m.sphere(headR * 0.7, q.face, { y: hy - headR * 0.15, z: headR * 0.6 + (q.kangaroo ? 0.12 : 0), sz: q.kangaroo ? 1.6 : 0.8 }, 8, 6);
  eyes(m, headR * 0.38, hy + headR * 0.2, headR * 0.85 + (q.kangaroo ? 0.08 : 0), headR * 0.13);
  m.sphere(headR * 0.12, "#2b1a1a", { y: hy - headR * 0.1, z: headR * 1.15 + (q.kangaroo ? 0.2 : 0) }, 4, 3);
  for (const sx of [-1, 1]) {
    if (q.ears === "long") m.sphere(headR * 0.3, q.body, { x: sx * headR * 0.4, y: hy + headR * 1.2, sy: 2.2, sz: 0.6 }, 6, 5);
    else m.sphere(headR * 0.35, q.face, { x: sx * headR * 1.0, y: hy + headR * 0.1, sx: 0.5 }, 6, 5);
  }
  for (const [bone, sx] of [[B.fl, 1], [B.fr, -1]] as const) {
    m.bone = bone;
    const p = pos[bone];
    m.cyl(headR * 0.22, headR * 0.18, q.arms, 6, q.body, { x: p.x + sx * 0.02, y: p.y - q.arms / 2, z: p.z });
    m.sphere(headR * 0.25, q.face, { x: p.x + sx * 0.02, y: p.y - q.arms, z: p.z }, 5, 4);
  }
  for (const bone of [B.bl, B.br]) {
    m.bone = bone;
    const p = pos[bone];
    m.cyl(headR * (q.kangaroo ? 0.45 : 0.28), headR * 0.22, q.legs, 6, q.body, { x: p.x, y: q.legs / 2, z: p.z });
    m.box(headR * 0.5, headR * 0.2, headR * (q.kangaroo ? 1.8 : 0.8), shade(q.body, -0.1), { x: p.x, y: headR * 0.1, z: headR * (q.kangaroo ? 0.6 : 0.2) });
  }
  m.bone = B.tail;
  if (q.kangaroo) m.cone(headR * 0.55, q.tail, 7, q.body, { y: hipY * 0.6, z: -q.tail * 0.45, rx: -Math.PI / 2 - 0.45 });
  else m.torus(q.tail * 0.3, headR * 0.12, q.body, { y: hipY + q.tail * 0.2, z: -bodyH * 0.45, ry: Math.PI / 2 }, 4, 10, Math.PI * 1.5);
  return { m, pos, height: hy + headR * (q.ears === "long" ? 2 : 1.1), length: bodyH, template: "biped", swimDepth: hipY + bodyH * 0.3 };
}

const SPECS: Record<string, () => Rig> = {
  lion: () => quad({ bodyLen: 1.4, bodyR: 0.38, legLen: 0.55, legR: 0.1, headR: 0.3, ears: "round", tail: "tuft", tailLen: 0.8, body: "#e0a94a", mane: "#a4612b", snoutColor: "#f2d19a", whiskers: true }),
  tiger: () => quad({ bodyLen: 1.4, bodyR: 0.36, legLen: 0.52, legR: 0.1, headR: 0.28, ears: "round", tail: "thin", tailLen: 0.85, body: "#f08a24", belly: "#fff3e0", stripes: "#2b2b2b", snoutColor: "#fff3e0", whiskers: true }),
  elephant: () => quad({ bodyLen: 2.0, bodyR: 0.75, legLen: 0.85, legR: 0.22, headR: 0.5, ears: "big", earSize: 1.0, tail: "thin", tailLen: 0.6, body: "#9aa3ad", snout: 0.2, snoutR: 0.18, trunk: true }),
  giraffe: () => quad({ bodyLen: 1.4, bodyR: 0.42, legLen: 1.35, legR: 0.08, headR: 0.2, neck: 0.25, neckUp: 1.25, ears: "small", tail: "tuft", tailLen: 0.6, body: "#f2c14e", spots: "#a5682a", snoutColor: "#f7dc8f" }),
  zebra: () => quad({ bodyLen: 1.4, bodyR: 0.38, legLen: 0.8, legR: 0.08, headR: 0.22, neck: 0.25, neckUp: 0.35, snout: 0.25, ears: "pointy", tail: "tuft", tailLen: 0.6, body: "#f8f8f8", stripes: "#222222", mane: "#222222", snoutColor: "#444444" }),
  horse: () => quad({ bodyLen: 1.5, bodyR: 0.4, legLen: 0.85, legR: 0.09, headR: 0.22, neck: 0.3, neckUp: 0.4, snout: 0.3, ears: "pointy", tail: "tuft", tailLen: 0.7, body: "#9b5d33", mane: "#3a2416", snoutColor: "#7a4526" }),
  camel: () => quad({ bodyLen: 1.5, bodyR: 0.45, legLen: 1.0, legR: 0.09, headR: 0.2, neck: 0.45, neckUp: 0.25, snout: 0.25, ears: "small", tail: "tuft", tailLen: 0.5, body: "#d9a865", hump: true }),
  cow: () => quad({ bodyLen: 1.5, bodyR: 0.45, legLen: 0.6, legR: 0.11, headR: 0.25, snout: 0.15, snoutR: 0.18, ears: "round", tail: "tuft", tailLen: 0.7, body: "#ffffff", spots: "#222222", snoutColor: "#f5b5c0", legs: "#ffffff" }),
  pig: () => quad({ bodyLen: 0.9, bodyR: 0.3, legLen: 0.22, legR: 0.07, headR: 0.22, snout: 0.08, snoutR: 0.1, ears: "pointy", earSize: 0.8, tail: "curly", body: "#f5a3b5", nose: "#e07a90" }),
  sheep: () => quad({ bodyLen: 0.95, bodyR: 0.32, legLen: 0.35, legR: 0.05, headR: 0.17, snout: 0.1, ears: "floppy", earSize: 0.8, tail: "short", body: "#f5f5ef", head: "#3a3a3a", legs: "#3a3a3a", wool: true, snoutColor: "#3a3a3a" }),
  cat: () => quad({ bodyLen: 0.55, bodyR: 0.14, legLen: 0.18, legR: 0.035, headR: 0.14, snout: 0.03, snoutR: 0.06, ears: "pointy", earSize: 0.9, tail: "thin", tailLen: 0.4, body: "#f0a04b", stripes: "#c96f22", snoutColor: "#fff3e0", whiskers: true, nose: "#f48fb1" }),
  dog: () => quad({ bodyLen: 0.7, bodyR: 0.19, legLen: 0.25, legR: 0.05, headR: 0.16, snout: 0.12, snoutR: 0.08, ears: "floppy", tail: "thin", tailLen: 0.3, body: "#c98d4a", belly: "#fff3e0", snoutColor: "#fff3e0" }),
  mouse: () => quad({ bodyLen: 0.32, bodyR: 0.09, legLen: 0.05, legR: 0.02, headR: 0.08, snout: 0.05, snoutR: 0.04, ears: "round", earSize: 1.5, ear: "#f5b5c0", tail: "thin", tailLen: 0.35, body: "#9e9e9e", whiskers: true, nose: "#f48fb1" }),
  rabbit: () => quad({ bodyLen: 0.4, bodyR: 0.15, legLen: 0.08, legR: 0.04, headR: 0.12, snout: 0.03, snoutR: 0.05, ears: "long", tail: "fluffy", body: "#f8f8f8", belly: "#ffffff", ear: "#f5c6d0", nose: "#f48fb1", whiskers: true }),
  panda: () => quad({ bodyLen: 1.0, bodyR: 0.4, legLen: 0.3, legR: 0.12, headR: 0.3, snout: 0.08, snoutR: 0.12, ears: "round", ear: "#222222", tail: "short", body: "#ffffff", legs: "#222222", mask: "#222222", snoutColor: "#ffffff" }),
  bear: () => quad({ bodyLen: 1.2, bodyR: 0.42, legLen: 0.4, legR: 0.13, headR: 0.3, snout: 0.12, snoutR: 0.13, ears: "round", tail: "short", body: "#8a5a33", snoutColor: "#c99a6b" }),
  rhinoceros: () => quad({ bodyLen: 1.6, bodyR: 0.5, legLen: 0.5, legR: 0.15, headR: 0.3, snout: 0.25, snoutR: 0.2, ears: "pointy", earSize: 0.6, tail: "thin", tailLen: 0.4, body: "#9aa3ad", horn: true }),
  crocodile: () => quad({ bodyLen: 1.6, bodyR: 0.22, legLen: 0.1, legR: 0.06, headR: 0.16, snout: 0.45, snoutR: 0.12, ears: "none", tail: "long", tailLen: 1.0, body: "#4f8a3a", low: true, spots: "#3d6e2d", snoutColor: "#4f8a3a" }),
  monkey: () => biped({ body: "#8a5a33", face: "#e7c49a", h: 0.85, arms: 0.32, legs: 0.25, tail: 0.5, ears: "round" }),
  kangaroo: () => biped({ body: "#c08a55", face: "#e7c49a", h: 1.4, arms: 0.25, legs: 0.42, tail: 0.85, ears: "long", kangaroo: true }),
  penguin: () => bird({ bodyR: 0.2, bodyLen: 0.6, headR: 0.13, legLen: 0.05, upright: true, body: "#2b2b33", belly: "#ffffff", beak: "#ffa726", legs: "#ffa726", flipper: true }),
  duck: () => bird({ bodyR: 0.16, bodyLen: 0.45, headR: 0.11, legLen: 0.08, body: "#ffffff", beak: "#ffa726", legs: "#ffa726", tail: "#ffffff", beakLen: 0.11 }),
  swan: () => bird({ bodyR: 0.22, bodyLen: 0.65, headR: 0.09, legLen: 0.08, neck: 0.35, body: "#ffffff", beak: "#ff7043", legs: "#3a3a3a" }),
  flamingo: () => bird({ bodyR: 0.18, bodyLen: 0.5, headR: 0.08, legLen: 0.75, neck: 0.35, body: "#f78fb3", beak: "#3a3a3a", legs: "#f06292", beakLen: 0.1 }),
  owl: () => bird({ bodyR: 0.17, bodyLen: 0.42, headR: 0.14, legLen: 0.04, upright: true, body: "#9b6b43", belly: "#e7c49a", beak: "#ffb74d", legs: "#ffb74d", tufts: true, bigEyes: true }),
  parrot: () => bird({ bodyR: 0.12, bodyLen: 0.4, headR: 0.09, legLen: 0.08, upright: true, body: "#43a047", head: "#e53935", wing: "#1e88e5", beak: "#f5f5f5", legs: "#757575", longTail: true, tail: "#ffd23f", crest: "#e53935" }),
  bird: () => bird({ bodyR: 0.1, bodyLen: 0.28, headR: 0.075, legLen: 0.06, body: "#42a5f5", belly: "#fff3e0", beak: "#ffb300", legs: "#8d6e63", tail: "#1e88e5" }),
  fish: () => fish({ len: 0.4, r: 0.1, body: "#ff8a3d", belly: "#ffd9b3", fin: "#ff6a00", dorsal: 0.6, eyeBig: true }),
  shark: () => fish({ len: 2.2, r: 0.32, body: "#8c9aa8", belly: "#f2f2f2", dorsal: 1.6, snout: 0.6 }),
  dolphin: () => fish({ len: 1.9, r: 0.28, body: "#7fa7c9", belly: "#e9f2fa", dorsal: 1.0, snout: 1.0, flukes: true }),
  whale: () => fish({ len: 4.0, r: 0.75, body: "#3f6ea8", belly: "#dfe9f5", dorsal: 0.3, flukes: true }),
  ...SPECIAL
};

export function hasAnimal(id: string): boolean {
  return id in SPECS;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();

export class Animal {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones: THREE.Bone[];
  readonly height: number;
  readonly length: number;
  readonly template: Template;
  readonly saddle?: THREE.Vector3;
  readonly swimDepth: number;
  motion: Motion = "idle";
  heading = 0;
  speed = 0;
  /** Extra height (jump arcs, flight, water line). */
  lift = 0;
  private t = Math.random() * 10;
  private gait = 0;

  constructor(readonly id: string, scale = 1) {
    const rig = SPECS[id]();
    this.template = rig.template;
    this.height = rig.height * scale;
    this.length = rig.length * scale;
    this.saddle = rig.saddle?.clone().multiplyScalar(scale);
    this.swimDepth = rig.swimDepth * scale;
    const parents: Record<number, number> = { [B.body]: B.root, [B.head]: B.body, [B.fl]: B.body, [B.fr]: B.body, [B.bl]: B.body, [B.br]: B.body, [B.tail]: B.body, [B.wl]: B.body, [B.wr]: B.body };
    const bones: THREE.Bone[] = [];
    for (let i = 0; i <= B.wr; i++) bones.push(new THREE.Bone());
    for (let i = 0; i <= B.wr; i++) {
      const p = rig.pos[i] ?? new THREE.Vector3();
      const parent = parents[i];
      const pp = parent === undefined ? new THREE.Vector3() : rig.pos[parent] ?? new THREE.Vector3();
      bones[i].position.copy(p).sub(pp);
      if (parent !== undefined) bones[parent].add(bones[i]);
    }
    this.bones = bones;
    this.mesh = new THREE.SkinnedMesh(rig.m.build(), MAT.solid);
    this.mesh.add(bones[B.root]);
    this.mesh.bind(new THREE.Skeleton(bones));
    if (this.mesh.geometry.boundingSphere) this.mesh.geometry.boundingSphere.radius *= 1.6;
    this.mesh.scale.setScalar(scale);
    this.group.add(this.mesh);
  }

  /** World-space rider seat. */
  saddleWorld(out = new THREE.Vector3()): THREE.Vector3 {
    if (!this.saddle) return out.copy(this.group.position);
    this.group.updateMatrixWorld();
    return out.copy(this.saddle).applyMatrix4(this.group.matrixWorld);
  }

  update(dt: number, full = true): void {
    this.t += dt;
    this.group.rotation.y = this.heading;
    this.group.position.y = this.lift;
    if (!full) return;
    const t = this.t;
    const b = this.bones;
    const set = (i: number, x: number, y = 0, z = 0) => {
      _q.setFromEuler(_e.set(x, y, z));
      b[i].quaternion.slerp(_q, Math.min(1, dt * 14));
    };
    const moving = this.motion === "walk" || this.motion === "run";
    const rate = this.motion === "run" ? 2.6 : this.motion === "swim" ? 1.4 : 1.6;
    this.gait += dt * rate * Math.PI * 2 * (moving ? Math.max(0.7, this.speed / (this.motion === "run" ? 3 : 1.2)) : 1);
    const s = Math.sin(this.gait);
    const c = Math.cos(this.gait);
    const amp = this.motion === "run" ? 0.7 : moving ? 0.45 : 0;
    let bodyX = 0, bodyZ = 0, bodyY = 0, headX = 0, headY = 0, tailY = Math.sin(t * 2) * 0.25, tailX = 0;
    let wing = 0;
    let legs = [0, 0, 0, 0];
    switch (this.template) {
      case "quad":
      case "turtle":
      case "frog":
      case "crab":
      case "spider": {
        legs = [s * amp, -s * amp, -s * amp, s * amp];
        if (this.motion === "swim") legs = [s * 0.8, -s * 0.8, -s * 0.8, s * 0.8];
        if (this.motion === "jump") legs = [-0.6, -0.6, 0.9, 0.9];
        if (this.template === "crab") legs = [legs[0] * 0.3, legs[1] * 0.3, 0, 0];
        bodyY = moving ? Math.abs(c) * 0.05 : 0;
        if (this.motion === "eat") headX = 0.5 + Math.sin(t * 6) * 0.12;
        if (this.motion === "idle") headY = Math.sin(t * 0.7) * 0.35;
        if (this.motion === "climb") bodyX = -1.2;
        break;
      }
      case "biped": {
        legs = [-s * amp * 0.6, s * amp * 0.6, s * amp, -s * amp];
        if (this.motion === "jump" || (this.id === "kangaroo" && moving)) legs = [0.3, 0.3, Math.max(0, s) * 1.0, Math.max(0, s) * 1.0];
        if (this.motion === "climb") legs = [-2.8 + s * 0.5, -2.8 - s * 0.5, s * 0.4, -s * 0.4];
        break;
      }
      case "bird":
      case "upright": {
        legs = [0, 0, s * amp, -s * amp];
        bodyZ = moving ? s * 0.12 : 0;
        if (this.motion === "fly") wing = Math.sin(t * 16) * 0.9;
        else if (this.motion === "swim" || this.motion === "float") bodyZ = Math.sin(t * 2) * 0.05;
        else if (this.id === "penguin" && this.motion === "jump") wing = 0.8;
        if (this.motion === "eat") headX = 0.6 + Math.sin(t * 7) * 0.2;
        if (this.motion === "idle") headY = Math.sin(t * 0.9) * 0.5;
        break;
      }
      case "fish":
        tailY = Math.sin(t * (this.motion === "idle" ? 4 : 8)) * 0.45;
        headY = -tailY * 0.25;
        if (this.id === "whale" || this.id === "dolphin") { tailX = Math.sin(t * 4) * 0.3; tailY = 0; }
        if (this.motion === "jump") bodyX = -0.6 + Math.min(1.2, this.lift);
        break;
      case "snake": {
        const k = Math.sin(t * 5);
        set(B.head, 0, k * 0.4);
        set(B.fl, 0, -k * 0.5);
        set(B.bl, 0, k * 0.5);
        set(B.tail, 0, -k * 0.6);
        set(B.body, 0, 0);
        return;
      }
      case "snail":
        set(B.body, 0, 0);
        set(B.head, Math.sin(t * 1.5) * 0.1, Math.sin(t * 0.8) * 0.2);
        this.mesh.scale.z = this.mesh.scale.x * (1 + (moving ? Math.sin(t * 4) * 0.06 : 0));
        return;
      case "octopus": {
        const k = this.motion === "swim" ? 0.4 : 0.2;
        set(B.fl, Math.sin(t * 4) * k, 0, 0);
        set(B.fr, Math.sin(t * 4 + 1) * k, 0, 0);
        set(B.bl, Math.sin(t * 4 + 2) * k, 0, 0);
        set(B.br, Math.sin(t * 4 + 3) * k, 0, 0);
        set(B.head, 0, 0, Math.sin(t * 1.3) * 0.1);
        return;
      }
      case "bug":
        wing = Math.sin(t * (this.id === "bee" ? 40 : 12)) * (this.id === "bee" ? 0.5 : 0.9);
        break;
    }
    set(B.body, bodyX, 0, bodyZ);
    this.group.position.y = this.lift + bodyY;
    set(B.head, headX, headY);
    set(B.fl, legs[0]);
    set(B.fr, legs[1]);
    set(B.bl, legs[2]);
    set(B.br, legs[3]);
    set(B.tail, tailX, tailY);
    set(B.wl, 0, 0, -wing);
    set(B.wr, 0, 0, wing);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.group.removeFromParent();
  }
}

export const ANIMAL_BONES = B;
