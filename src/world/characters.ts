/**
 * Chibi residents: one rigidly skinned mesh per character (one draw call),
 * posed procedurally. Arms and legs use a two-bone IK solver, so a hand
 * really reaches the mouth, a handlebar or a guitar neck, and feet stay on
 * pedals. Faces use four morph targets (open mouth, frown, neutral line, blink).
 *
 * Characters face +Z at heading 0; `group` sits at the feet.
 */
import * as THREE from "three";
import type { Look } from "../data/npcs.ts";
import { MAT, Mesher, shade } from "./mesher.ts";

export type Base = "stand" | "walk" | "run" | "sit" | "crouch" | "sitGround" | "rideBike" | "rideHorse" | "skate" | "jump" | "kick";
export type Expression = "neutral" | "happy" | "sad" | "surprised" | "think" | "excited";
export type Arms =
  | "rest" | "eat" | "drink" | "hold" | "holdBoth" | "wave" | "cheer" | "fan" | "chin" | "rub" | "strum" | "hug"
  | "clap" | "point" | "shrug" | "handlebar" | "reins" | "pat" | "throw" | "swing" | "dribble" | "read" | "umbrella"
  | "smell" | "offer" | "skateArms" | "cross" | "water" | "post";

const B = { root: 0, hips: 1, spine: 2, head: 3, shL: 4, elL: 5, shR: 6, elR: 7, hipL: 8, knL: 9, hipR: 10, knR: 11 } as const;

export interface Dims {
  h: number;
  R: number;
  L: number;
  thigh: number;
  shin: number;
  T: number;
  sw: number;
  upper: number;
  fore: number;
  hipW: number;
}

export function dims(height: number): Dims {
  const h = height;
  const R = Math.max(0.18, Math.min(0.215, 0.215 - (h - 1.25) * 0.08));
  const L = 0.36 * h;
  const T = h - L - 2 * R - 0.03;
  const sw = h < 1.45 ? 0.155 : 0.19;
  const A = 0.85 * T + 0.06;
  return { h, R, L, thigh: L * 0.5, shin: L * 0.5, T, sw, upper: A * 0.48, fore: A * 0.52, hipW: h < 1.45 ? 0.07 : 0.085 };
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mat = new THREE.Matrix4();

/** Two-bone IK in the parent space of `upper`. Rest direction of both bones is -Y; the joint bends about local X. */
export function solveLimb(upper: THREE.Bone, _lower: THREE.Bone, a: number, b: number, target: THREE.Vector3, pole: THREE.Vector3, outUpper: THREE.Quaternion, outLower: THREE.Quaternion): void {
  const S = upper.position;
  const toT = _v.copy(target).sub(S);
  let d = toT.length();
  const min = Math.abs(a - b) + 1e-3;
  const max = a + b - 1e-3;
  d = Math.max(min, Math.min(max, d));
  const dir = toT.normalize();
  const alpha = Math.acos(THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const beta = Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  const bend = Math.PI - beta;
  const perp = _v2.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (perp.lengthSq() < 1e-8) perp.set(0, 0, 1).addScaledVector(dir, -dir.z);
  perp.normalize();
  const u = new THREE.Vector3().copy(dir).multiplyScalar(Math.cos(alpha)).addScaledVector(perp, Math.sin(alpha)).normalize();
  // Lower bone direction, from the joint toward the (reachable) target.
  const E = new THREE.Vector3().copy(u).multiplyScalar(a);
  const T2 = new THREE.Vector3().copy(dir).multiplyScalar(d);
  const f = T2.sub(E).normalize();
  const Y = u.clone().negate();
  let Zv = f.clone().addScaledVector(u, -f.dot(u));
  if (Zv.lengthSq() < 1e-8) Zv = perp.clone().negate();
  Zv.normalize().negate();
  const X = new THREE.Vector3().crossVectors(Y, Zv).normalize();
  Zv.crossVectors(X, Y).normalize();
  _mat.makeBasis(X, Y, Zv);
  outUpper.setFromRotationMatrix(_mat);
  outLower.setFromAxisAngle(_v.set(1, 0, 0), bend);
}

function hairColorFor(look: Look): string {
  return look.hair;
}

interface Built {
  geo: THREE.BufferGeometry;
  mouth: { range: { start: number; count: number }; center: THREE.Vector3 };
  eyes: { start: number; count: number; center: THREE.Vector3 }[];
}

function buildBody(look: Look, d: Dims): Built {
  const m = new Mesher();
  const skin = look.skin;
  const shirt = look.shirt;
  const pants = look.pants;
  const hair = hairColorFor(look);
  const { R, L, T, sw, upper, fore, thigh, shin, hipW } = d;
  const hipY = L;
  const torsoBottom = hipY + 0.02;
  const headBase = torsoBottom + T + 0.03;
  const headC = headBase + R * 0.92;
  const torsoRB = sw * 0.95;
  const torsoRT = sw * 0.82;

  // Hips: shorts/pelvis, skirt.
  m.bone = B.hips;
  m.cyl(torsoRB * 0.98, torsoRB * 0.9, 0.13, 8, pants, { y: hipY + 0.01 });
  if (look.skirt) m.cone(torsoRB * 1.45, 0.2, 10, pants, { y: hipY - 0.02 });

  // Torso.
  m.bone = B.spine;
  m.cyl(torsoRT, torsoRB, T, 8, shirt, { y: torsoBottom + T / 2 });
  m.cyl(0.045, 0.05, 0.06, 6, skin, { y: torsoBottom + T + 0.02 });
  if (look.accent) m.cyl(torsoRT * 1.02, torsoRT * 1.02, 0.035, 8, look.accent, { y: torsoBottom + T - 0.03 });
  if (look.extras?.includes("apron")) m.box(torsoRB * 1.5, T * 0.85, 0.02, look.accent ?? "#ffffff", { y: torsoBottom + T * 0.42, z: torsoRB * 0.86 });
  if (look.extras?.includes("bag")) {
    m.box(0.2, 0.16, 0.07, "#8a5a33", { x: -torsoRB - 0.04, y: torsoBottom + T * 0.25 });
    m.box(0.03, T * 0.9, 0.03, "#6e4626", { x: 0, y: torsoBottom + T * 0.55, z: torsoRB * 0.9, rz: 0.75 });
  }

  // Head.
  m.bone = B.head;
  m.add(new THREE.SphereGeometry(R, 12, 10), skin, { y: headC, sx: 1.04, sz: 0.98 });
  // Face.
  const fz = R * 0.93;
  const eyes: Built["eyes"] = [];
  for (const sx of [-1, 1]) {
    const c = new THREE.Vector3(sx * R * 0.36, headC + R * 0.02, fz - 0.01);
    const r = m.add(new THREE.SphereGeometry(R * 0.11, 6, 5), "#1d1a22", { x: c.x, y: c.y, z: c.z, sy: 1.35, sz: 0.6 });
    eyes.push({ ...r, center: c });
    m.sphere(R * 0.035, "#ffffff", { x: c.x + R * 0.03, y: c.y + R * 0.05, z: c.z + R * 0.05 }, 4, 3);
    m.add(new THREE.CircleGeometry(R * 0.11, 8), "#f59a9a", { x: sx * R * 0.58, y: headC - R * 0.22, z: fz - 0.035, ry: sx * 0.55 });
  }
  m.sphere(R * 0.06, shade(skin, -0.06), { y: headC - R * 0.12, z: fz + 0.01 }, 5, 4);
  // Mouth: a small dark half-disc (a smile), flat side up.
  const mouthC = new THREE.Vector3(0, headC - R * 0.36, fz - 0.025);
  const mg = new THREE.CircleGeometry(R * 0.16, 8, Math.PI, Math.PI);
  const mouth = m.add(mg, "#6b2e2e", { x: mouthC.x, y: mouthC.y, z: mouthC.z, rx: -0.15 });
  // Hair.
  const cap = (sy: number, cut: number, wider = 1.06) => {
    const g = new THREE.SphereGeometry(R * wider, 12, 8, 0, Math.PI * 2, 0, cut);
    m.add(g, hair, { y: headC + R * 0.02, sy });
  };
  switch (look.hairStyle) {
    case "bald":
      cap(1, Math.PI * 0.18, 1.02);
      break;
    case "short":
      cap(1, Math.PI * 0.42);
      m.add(new THREE.SphereGeometry(R * 1.05, 10, 6, Math.PI * 0.8, Math.PI * 1.4, Math.PI * 0.3, Math.PI * 0.32), hair, { y: headC });
      break;
    case "spiky":
      cap(1, Math.PI * 0.44);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        m.cone(R * 0.22, R * 0.5, 4, hair, { x: Math.cos(a) * R * 0.55, y: headC + R * 0.78, z: Math.sin(a) * R * 0.55 - R * 0.1, rx: Math.sin(a) * 0.6, rz: -Math.cos(a) * 0.6 });
      }
      break;
    case "bob":
      cap(1.05, Math.PI * 0.62, 1.1);
      m.box(R * 1.6, R * 0.35, R * 0.4, hair, { y: headC + R * 0.62, z: R * 0.72 });
      break;
    case "long":
      cap(1.05, Math.PI * 0.55, 1.1);
      m.box(R * 2.0, R * 1.8, R * 0.5, hair, { y: headC - R * 0.4, z: -R * 0.65 });
      m.box(R * 1.5, R * 0.3, R * 0.35, hair, { y: headC + R * 0.66, z: R * 0.74 });
      break;
    case "pigtails":
      cap(1.02, Math.PI * 0.5, 1.08);
      m.box(R * 1.5, R * 0.3, R * 0.35, hair, { y: headC + R * 0.66, z: R * 0.74 });
      for (const sx of [-1, 1]) m.sphere(R * 0.38, hair, { x: sx * R * 1.08, y: headC - R * 0.05, z: -R * 0.15 }, 7, 5);
      break;
    case "bun":
      cap(1.02, Math.PI * 0.5, 1.08);
      m.sphere(R * 0.42, hair, { y: headC + R * 0.95, z: -R * 0.25 }, 8, 6);
      break;
    case "ponytail":
      cap(1.02, Math.PI * 0.52, 1.08);
      m.box(R * 1.5, R * 0.3, R * 0.35, hair, { y: headC + R * 0.66, z: R * 0.74 });
      m.cone(R * 0.32, R * 1.3, 6, hair, { y: headC - R * 0.15, z: -R * 1.05, rx: Math.PI + 0.35 });
      break;
  }
  const ex = look.extras ?? [];
  if (ex.includes("glasses")) {
    for (const sx of [-1, 1]) m.torus(R * 0.2, R * 0.03, "#2b2b2b", { x: sx * R * 0.36, y: headC + R * 0.02, z: fz + 0.02 }, 4, 10);
    m.box(R * 0.25, R * 0.04, R * 0.04, "#2b2b2b", { y: headC + R * 0.05, z: fz + 0.02 });
  }
  if (ex.includes("beard")) m.add(new THREE.SphereGeometry(R * 0.55, 8, 6, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), shade(hair, 0.05), { y: headC - R * 0.18, z: R * 0.45, sz: 0.7 });
  if (ex.includes("cap")) {
    m.add(new THREE.SphereGeometry(R * 1.1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), look.accent ?? "#e8473f", { y: headC + R * 0.05 });
    m.box(R * 1.2, R * 0.06, R * 0.8, look.accent ?? "#e8473f", { y: headC + R * 0.48, z: R * 0.95 });
  }
  if (ex.includes("sunhat")) {
    m.cyl(R * 1.9, R * 1.9, 0.02, 14, look.accent ?? "#f6d55c", { y: headC + R * 0.55 });
    m.cyl(R * 0.85, R * 1.0, R * 0.5, 12, look.accent ?? "#f6d55c", { y: headC + R * 0.78 });
  }
  if (ex.includes("headband")) m.torus(R * 1.02, R * 0.07, look.accent ?? "#ffffff", { y: headC + R * 0.32, rx: Math.PI / 2 }, 4, 14);
  if (ex.includes("bow")) for (const sx of [-1, 1]) m.cone(R * 0.2, R * 0.35, 4, look.accent ?? "#ffd84d", { x: sx * R * 0.25, y: headC + R * 0.95, rz: sx * Math.PI / 2 });

  // Arms (sleeve on the upper bone, skin and hand on the lower bone).
  const shY = torsoBottom + T - 0.05;
  for (const [sx, sh, el] of [[1, B.shL, B.elL], [-1, B.shR, B.elR]] as const) {
    m.bone = sh;
    m.cyl(0.048, 0.045, upper, 6, shirt, { x: sx * sw, y: shY - upper / 2 });
    m.sphere(0.052, shirt, { x: sx * sw, y: shY }, 6, 4);
    m.bone = el;
    m.cyl(0.04, 0.036, fore - 0.05, 6, skin, { x: sx * sw, y: shY - upper - (fore - 0.05) / 2 });
    m.sphere(0.05, skin, { x: sx * sw, y: shY - upper - fore + 0.03 }, 6, 5);
  }
  // Legs.
  const legColor = look.skirt ? skin : pants;
  for (const [sx, hp, kn] of [[1, B.hipL, B.knL], [-1, B.hipR, B.knR]] as const) {
    m.bone = hp;
    m.cyl(0.062, 0.055, thigh, 6, legColor, { x: sx * hipW, y: hipY - thigh / 2 });
    m.bone = kn;
    m.cyl(0.052, 0.045, shin - 0.06, 6, look.skirt ? "#ffffff" : legColor, { x: sx * hipW, y: hipY - thigh - (shin - 0.06) / 2 });
    m.box(0.11, 0.07, 0.19, look.shoes, { x: sx * hipW, y: 0.035, z: 0.035 });
  }
  return { geo: m.build(), mouth: { range: mouth, center: mouthC }, eyes };
}

function addMorphs(b: Built): void {
  const pos = b.geo.getAttribute("position") as THREE.BufferAttribute;
  const n = pos.count;
  const make = () => new Float32Array(n * 3);
  const open = make();
  const sad = make();
  const flat = make();
  const blink = make();
  const { range, center } = b.mouth;
  for (let i = range.start; i < range.start + range.count; i++) {
    const y = pos.getY(i) - center.y;
    open[i * 3 + 1] = y * 1.3 - 0.004;
    sad[i * 3 + 1] = -2 * y - 0.012;
    flat[i * 3 + 1] = -y * 0.72;
  }
  for (const e of b.eyes) {
    for (let i = e.start; i < e.start + e.count; i++) blink[i * 3 + 1] = (e.center.y - pos.getY(i)) * 0.88;
  }
  b.geo.morphAttributes.position = [
    new THREE.Float32BufferAttribute(open, 3),
    new THREE.Float32BufferAttribute(sad, 3),
    new THREE.Float32BufferAttribute(flat, 3),
    new THREE.Float32BufferAttribute(blink, 3)
  ];
  b.geo.morphTargetsRelative = true;
}

const M_OPEN = 0, M_SAD = 1, M_FLAT = 2, M_BLINK = 3;

export interface ArmTargets {
  /** Targets in the character's model space (feet origin, facing +Z). */
  left?: THREE.Vector3;
  right?: THREE.Vector3;
}

export class Character {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones: THREE.Bone[];
  readonly d: Dims;
  readonly handL = new THREE.Object3D();
  readonly handR = new THREE.Object3D();
  readonly headTop = new THREE.Object3D();
  readonly mouthAnchor = new THREE.Object3D();
  readonly chest = new THREE.Object3D();
  /** Heading (radians). */
  heading = 0;
  base: Base = "stand";
  arms: Arms = "rest";
  armsT = 0;
  expression: Expression = "neutral";
  talking = false;
  speed = 0;
  /** Seat height for sitting bases. */
  seat = 0.45;
  /** World point to look at, or null. */
  gaze: THREE.Vector3 | null = null;
  /** Extra vertical offset (jumps, riding). */
  lift = 0;
  /** Head gesture (yes / no) and its remaining time. */
  gesture: "nod" | "shake" | null = null;
  private gestureT = 0;
  /** Per-frame arm IK overrides (riding, holding objects), in model space. */
  armTargets: ArmTargets = {};
  /** Per-frame leg IK targets (pedals), in model space. */
  legTargets: ArmTargets = {};
  private phase = Math.random() * 10;
  private blinkIn = 2 + Math.random() * 3;
  private blinkT = 0;
  private exprUntil = 0;
  private time = 0;
  private readonly tq: THREE.Quaternion[];
  private rootY = 0;

  constructor(readonly look: Look) {
    this.d = dims(look.height);
    const built = buildBody(look, this.d);
    addMorphs(built);
    const d = this.d;
    const mk = (x: number, y: number, z: number) => {
      const b = new THREE.Bone();
      b.position.set(x, y, z);
      return b;
    };
    const torsoBottom = d.L + 0.02;
    const shY = torsoBottom + d.T - 0.05;
    const root = mk(0, 0, 0);
    const hips = mk(0, d.L, 0);
    const spine = mk(0, 0.02, 0);
    const head = mk(0, d.T + 0.03, 0);
    const shL = mk(d.sw, shY - torsoBottom, 0);
    const elL = mk(0, -d.upper, 0);
    const shR = mk(-d.sw, shY - torsoBottom, 0);
    const elR = mk(0, -d.upper, 0);
    const hipL = mk(d.hipW, 0, 0);
    const knL = mk(0, -d.thigh, 0);
    const hipR = mk(-d.hipW, 0, 0);
    const knR = mk(0, -d.thigh, 0);
    root.add(hips);
    hips.add(spine, hipL, hipR);
    spine.add(head, shL, shR);
    shL.add(elL);
    shR.add(elR);
    hipL.add(knL);
    hipR.add(knR);
    this.bones = [root, hips, spine, head, shL, elL, shR, elR, hipL, knL, hipR, knR];
    this.tq = this.bones.map(() => new THREE.Quaternion());
    this.mesh = new THREE.SkinnedMesh(built.geo, MAT.solid);
    this.mesh.add(root);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.morphTargetInfluences = [0, 0, 0.6, 0];
    if (this.mesh.geometry.boundingSphere) this.mesh.geometry.boundingSphere.radius *= 1.8;
    this.mesh.frustumCulled = true;
    elL.add(this.handL);
    this.handL.position.set(0, -d.fore + 0.03, 0);
    elR.add(this.handR);
    this.handR.position.set(0, -d.fore + 0.03, 0);
    head.add(this.headTop);
    this.headTop.position.set(0, d.R * 2.05, 0);
    head.add(this.mouthAnchor);
    this.mouthAnchor.position.set(0, d.R * 0.55, d.R * 1.05);
    spine.add(this.chest);
    this.chest.position.set(0, d.T * 0.55, d.sw * 0.9);
    this.group.add(this.mesh);
  }

  get height(): number {
    return this.d.h;
  }

  /** Model-space point of the mouth (bind pose), for eating. */
  mouthPoint(): THREE.Vector3 {
    const d = this.d;
    return new THREE.Vector3(0, d.L + 0.02 + d.T + 0.03 + d.R * 0.55, d.R * 1.02);
  }

  setExpression(e: Expression, seconds = 0): void {
    this.expression = e;
    this.exprUntil = seconds > 0 ? this.time + seconds : 0;
  }

  nod(yes: boolean): void {
    this.gesture = yes ? "nod" : "shake";
    this.gestureT = 0;
  }

  doArms(a: Arms): void {
    if (this.arms !== a) this.armsT = 0;
    this.arms = a;
  }

  /** World position of a model-space point under the current group transform. */
  toWorld(p: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(p).applyMatrix4(this.group.matrixWorld);
  }

  toModel(world: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    this.group.updateMatrixWorld();
    return out.copy(world).applyMatrix4(_mat.copy(this.group.matrixWorld).invert());
  }

  update(dt: number, full = true): void {
    this.time += dt;
    this.armsT += dt;
    this.group.rotation.y = this.heading;
    if (!full) {
      this.group.position.y = this.rootY + this.lift;
      return;
    }
    const d = this.d;
    const t = this.time;
    for (const q of this.tq) q.identity();
    const q = this.tq;
    const e = new THREE.Euler();
    const set = (i: number, x: number, y = 0, z = 0) => q[i].setFromEuler(e.set(x, y, z));
    let rootY = 0;
    let spineX = 0;
    let spineY = 0;
    let hipLx = 0, hipRx = 0, knLx = 0, knRx = 0, hipLz = 0, hipRz = 0;
    let armSwing = 0;
    let shLz = 0.12, shRz = -0.12, shLx = 0, shRx = 0, elLx = 0.15, elRx = 0.15;
    const breathe = Math.sin(t * 2.1 + this.phase) * 0.015;
    switch (this.base) {
      case "walk":
      case "run": {
        const run = this.base === "run";
        const f = (run ? 2.2 : 1.55) * Math.max(0.6, this.speed / (run ? 3.5 : 1.4));
        this.phase += dt * f * Math.PI * 2;
        const s = Math.sin(this.phase);
        const amp = run ? 0.8 : 0.5;
        hipLx = s * amp;
        hipRx = -s * amp;
        knLx = Math.max(0, -Math.cos(this.phase)) * (run ? 1.4 : 0.6);
        knRx = Math.max(0, Math.cos(this.phase)) * (run ? 1.4 : 0.6);
        armSwing = s * (run ? 0.9 : 0.45);
        elLx = elRx = run ? 1.3 : 0.25;
        rootY = Math.abs(Math.cos(this.phase)) * (run ? 0.05 : 0.025);
        spineX = run ? 0.25 : 0.05;
        break;
      }
      case "sit":
        hipLx = hipRx = -Math.PI / 2;
        knLx = knRx = Math.PI / 2;
        rootY = this.seat + 0.05 - d.L;
        hipLz = 0.06; hipRz = -0.06;
        break;
      case "sitGround":
        hipLx = hipRx = -Math.PI / 2 + 0.1;
        knLx = knRx = 0.2;
        rootY = 0.06 - d.L;
        spineX = -0.1;
        break;
      case "crouch":
        hipLx = hipRx = -2.0;
        knLx = knRx = 2.35;
        spineX = 0.45;
        rootY = -d.L * 0.58;
        hipLz = 0.25; hipRz = -0.25;
        break;
      case "rideBike":
        rootY = this.seat + 0.05 - d.L;
        spineX = 0.35;
        hipLx = hipRx = -1.3;
        knLx = knRx = 1.2;
        break;
      case "rideHorse":
        rootY = this.seat + 0.05 - d.L;
        hipLx = hipRx = -1.0;
        hipLz = 0.55; hipRz = -0.55;
        knLx = knRx = 1.4;
        spineX = 0.08;
        break;
      case "skate":
        hipLx = 0.1; hipRx = -0.15;
        knLx = knRx = 0.35;
        rootY = -0.04 + this.seat;
        spineY = 0.9;
        break;
      case "jump": {
        const k = Math.sin(Math.min(1, this.armsT * 1.4) * Math.PI);
        hipLx = hipRx = -0.5 * k;
        knLx = knRx = 0.9 * k;
        break;
      }
      case "kick": {
        const k = Math.sin(Math.min(1, this.armsT * 3) * Math.PI);
        hipRx = -1.1 * k;
        knRx = 0.6 * (1 - k);
        hipLx = 0.15 * k;
        spineX = -0.1 * k;
        break;
      }
      default:
        rootY = 0;
    }
    // Arms by action (angles; IK below overrides when targets exist).
    const at = this.armsT;
    shLx = armSwing;
    shRx = -armSwing;
    const wobble = Math.sin(t * 6) * 0.3;
    const armIK: ArmTargets = { ...this.armTargets };
    const torsoTop = d.L + 0.02 + d.T;
    const chestP = (x: number, y: number, z: number) => new THREE.Vector3(x, torsoTop + y, z);
    switch (this.arms) {
      case "wave":
        shRz = -2.6; shRx = 0; elRx = 0.3 + Math.sin(t * 9) * 0.35;
        break;
      case "cheer":
        shLz = 2.7 + Math.sin(t * 8) * 0.15; shRz = -2.7 - Math.sin(t * 8) * 0.15; elLx = elRx = 0.2;
        break;
      case "fan":
        armIK.right = chestP(-0.05, 0.22 + Math.sin(t * 10) * 0.03, d.R * 1.25 + 0.12);
        break;
      case "chin":
        armIK.right = chestP(0, 0.08, d.R * 0.8 + 0.08);
        shLz = 0.3; elLx = 1.3; shLx = -0.6;
        break;
      case "rub": {
        const c = Math.sin(t * 5) * 0.05;
        armIK.right = chestP(-0.03 + c, -d.T * 0.6, d.sw * 0.95 + 0.04);
        armIK.left = chestP(0.06, -d.T * 0.45, d.sw * 0.95 + 0.04);
        break;
      }
      case "eat":
      case "drink": {
        const cyc = (at % 1.6) / 1.6;
        const up = cyc < 0.55 ? Math.sin((cyc / 0.55) * Math.PI) : 0;
        const mouth = this.mouthPoint();
        const rest = chestP(-0.08, -d.T * 0.42, d.sw + 0.2);
        armIK.right = rest.lerp(mouth.add(new THREE.Vector3(-0.02, -0.03, 0.07)), Math.min(1, up * 1.25));
        armIK.left = chestP(0.1, -d.T * 0.4, d.sw + 0.1);
        break;
      }
      case "hold":
        armIK.right = chestP(-0.12, -d.T * 0.38, d.sw + 0.22);
        break;
      case "offer":
        armIK.right = chestP(-0.08, -d.T * 0.3, d.sw + 0.32);
        armIK.left = chestP(0.08, -d.T * 0.3, d.sw + 0.32);
        break;
      case "holdBoth":
      case "hug":
        armIK.right = chestP(-0.07, -d.T * 0.35, d.sw + 0.12);
        armIK.left = chestP(0.07, -d.T * 0.35, d.sw + 0.12);
        break;
      case "clap": {
        const c = Math.abs(Math.sin(t * 7)) * 0.08;
        armIK.right = chestP(-0.02 - c, -d.T * 0.15, d.sw + 0.25);
        armIK.left = chestP(0.02 + c, -d.T * 0.15, d.sw + 0.25);
        break;
      }
      case "point":
        shRx = -1.5; shRz = -0.2; elRx = 0;
        break;
      case "shrug":
        shLz = 0.9; shRz = -0.9; elLx = elRx = 1.6; shLx = shRx = -0.4;
        break;
      case "strum":
        armIK.right = chestP(-0.02, -d.T * 0.5 + Math.sin(t * 11) * 0.05, d.sw + 0.16);
        armIK.left = chestP(0.34, -d.T * 0.22, d.sw + 0.18);
        break;
      case "pat":
        armIK.right = chestP(-0.06, -d.T * 0.3 + Math.abs(Math.sin(t * 6)) * 0.06, d.sw + 0.38);
        break;
      case "throw": {
        const k = Math.min(1, at / 0.5);
        shRx = THREE.MathUtils.lerp(0.9, -2.4, k); elRx = THREE.MathUtils.lerp(1.6, 0.2, k);
        break;
      }
      case "swing": {
        const k = (Math.sin(at * 3.5) + 1) / 2;
        armIK.right = chestP(THREE.MathUtils.lerp(0.25, -0.35, k), -d.T * 0.3, d.sw + 0.2);
        armIK.left = chestP(THREE.MathUtils.lerp(0.28, -0.3, k), -d.T * 0.32, d.sw + 0.17);
        spineY = THREE.MathUtils.lerp(0.5, -0.5, k);
        break;
      }
      case "dribble":
        armIK.right = chestP(-0.15, -d.T * 0.62 - Math.abs(Math.sin(t * 7)) * 0.06, d.sw + 0.28);
        break;
      case "read":
        armIK.right = chestP(-0.11, -d.T * 0.12, d.sw + 0.26);
        armIK.left = chestP(0.11, -d.T * 0.12, d.sw + 0.26);
        break;
      case "umbrella":
        armIK.right = chestP(-0.05, d.R * 2.1, 0.12);
        break;
      case "smell":
        armIK.right = this.mouthPoint().add(new THREE.Vector3(-0.02, 0.03, 0.09));
        break;
      case "skateArms":
        shLz = 1.2 + wobble * 0.3; shRz = -1.2 + wobble * 0.3; elLx = elRx = 0.3;
        break;
      case "cross":
        armIK.right = chestP(0.08, -d.T * 0.35, d.sw + 0.1);
        armIK.left = chestP(-0.08, -d.T * 0.32, d.sw + 0.12);
        break;
      case "water":
        armIK.right = chestP(-0.15, -d.T * 0.35, d.sw + 0.35);
        armIK.left = chestP(0.0, -d.T * 0.3, d.sw + 0.3);
        spineX += 0.2;
        break;
      case "post":
        armIK.right = chestP(-0.05, -d.T * 0.1, d.sw + 0.45);
        break;
      case "handlebar":
      case "reins":
      case "rest":
      default:
        break;
    }
    // Base angles.
    set(B.hips, 0, spineY * 0.3, 0);
    set(B.spine, spineX + breathe, spineY * 0.7, 0);
    set(B.shL, shLx, 0, shLz);
    set(B.shR, shRx, 0, shRz);
    set(B.elL, -elLx);
    set(B.elR, -elRx);
    set(B.hipL, hipLx, 0, hipLz);
    set(B.hipR, hipRx, 0, hipRz);
    set(B.knL, knLx);
    set(B.knR, knRx);
    // Head: look target, nods, think tilt.
    let hx = 0, hy = 0, hz = 0;
    if (this.gaze) {
      this.group.updateMatrixWorld();
      const lp = this.toModel(this.gaze, new THREE.Vector3());
      const headY = d.L + 0.02 + d.T + 0.03 + d.R;
      hy = THREE.MathUtils.clamp(Math.atan2(lp.x, Math.max(0.05, lp.z)), -1.0, 1.0) - spineY * 0.7;
      hx = THREE.MathUtils.clamp(-Math.atan2(lp.y - headY, Math.hypot(lp.x, lp.z)), -0.45, 0.45);
    }
    if (this.expression === "think") hz = 0.18;
    if (this.gesture) {
      this.gestureT += dt;
      const g = Math.sin(this.gestureT * 13) * Math.max(0, 1 - this.gestureT / 0.9);
      if (this.gesture === "nod") hx += g * 0.32;
      else hy += g * 0.42;
      if (this.gestureT > 0.9) {
        this.gesture = null;
        this.gestureT = 0;
      }
    }
    if (this.talking) hx += Math.sin(t * 7) * 0.04;
    if (this.base === "sit" || this.base === "rideBike") hx -= spineX * 0.6;
    set(B.head, hx - spineX * 0.4, hy, hz);

    // IK (model space -> each limb's parent space).
    this.group.updateMatrixWorld();
    const solveArm = (target: THREE.Vector3 | undefined, sh: number, el: number, side: number) => {
      if (!target) return;
      // Parent of the shoulder is the spine: transform target from model space into spine space using target rotations.
      const spineM = new THREE.Matrix4().compose(new THREE.Vector3(0, d.L, 0), q[B.hips], new THREE.Vector3(1, 1, 1))
        .multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, 0.02, 0), q[B.spine], new THREE.Vector3(1, 1, 1)));
      const local = target.clone().applyMatrix4(spineM.invert());
      const pole = new THREE.Vector3(side * 0.6, -0.4, -1);
      solveLimb(this.bones[sh], this.bones[el], d.upper, d.fore - 0.03, local, pole, q[sh], q[el]);
    };
    solveArm(armIK.left, B.shL, B.elL, 1);
    solveArm(armIK.right, B.shR, B.elR, -1);
    const solveLeg = (target: THREE.Vector3 | undefined, hp: number, kn: number) => {
      if (!target) return;
      const hipsM = new THREE.Matrix4().compose(new THREE.Vector3(0, d.L, 0), q[B.hips], new THREE.Vector3(1, 1, 1));
      const local = target.clone().applyMatrix4(hipsM.invert());
      solveLimb(this.bones[hp], this.bones[kn], d.thigh, d.shin - 0.04, local, new THREE.Vector3(0, 0.3, 1), q[hp], q[kn]);
    };
    solveLeg(this.legTargets.left, B.hipL, B.knL);
    solveLeg(this.legTargets.right, B.hipR, B.knR);

    // Smoothly approach targets.
    const k = 1 - Math.exp(-dt * 14);
    for (let i = 1; i < this.bones.length; i++) this.bones[i].quaternion.slerp(q[i], k);
    this.rootY += (rootY - this.rootY) * Math.min(1, k * 1.2);
    this.group.position.y = this.rootY + this.lift;

    // Face.
    if (this.exprUntil && this.time > this.exprUntil) {
      this.expression = "neutral";
      this.exprUntil = 0;
    }
    const inf = this.mesh.morphTargetInfluences!;
    const want = [0, 0, 0.6, 0];
    switch (this.expression) {
      case "happy": want[M_FLAT] = 0; want[M_OPEN] = 0.15; break;
      case "excited": want[M_FLAT] = 0; want[M_OPEN] = 0.75; break;
      case "sad": want[M_FLAT] = 0; want[M_SAD] = 1; break;
      case "surprised": want[M_FLAT] = 0; want[M_OPEN] = 1; break;
      case "think": want[M_FLAT] = 1; break;
    }
    if (this.talking) {
      want[M_OPEN] = Math.max(want[M_OPEN], (Math.sin(t * 17) * 0.5 + 0.5) * 0.85);
      want[M_FLAT] *= 0.4;
    }
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkT = 0.14;
      this.blinkIn = 2 + Math.random() * 3.5;
    }
    if (this.blinkT > 0) {
      this.blinkT -= dt;
      want[M_BLINK] = 1;
    }
    for (let i = 0; i < 4; i++) inf[i] += (want[i] - inf[i]) * Math.min(1, dt * (i === M_BLINK ? 40 : 14));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.group.removeFromParent();
  }
}

/** A soft round shadow under something (shared geometry). */
const SHADOW_GEO = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
export function blobShadow(radius: number): THREE.Mesh {
  const m = new THREE.Mesh(SHADOW_GEO, MAT.shadow);
  m.scale.setScalar(radius);
  m.position.y = 0.02;
  m.renderOrder = 1;
  return m;
}

/** Bone index map (for tests and behaviours). */
export const BONES = B;
export const morphIndex = { open: M_OPEN, sad: M_SAD, flat: M_FLAT, blink: M_BLINK };
