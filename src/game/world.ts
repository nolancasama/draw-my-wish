/**
 * The living world: residents, created animals and objects, the player, and
 * the clock that scripted scenes wait on. Knows nothing about conversation
 * rules; scenes.ts decides what happens, this file makes it move.
 */
import * as THREE from "three";
import type { Area, NpcDef } from "../data/npcs.ts";
import { maybeObj, type Ability, type ObjectDef } from "../data/objects.ts";
import { LAYOUT } from "../data/layout.ts";
import { WORLD } from "./config.ts";
import { Animal, hasAnimal, type Motion } from "../world/animals.ts";
import { Character, blobShadow, type Arms, type Base, type Expression } from "../world/characters.ts";
import { makeModel, type Model } from "../world/models.ts";
import { Nav, type P } from "../world/nav.ts";
import type { Engine } from "../world/engine.ts";
import type { Built } from "../world/town.ts";

export class Clock {
  t = 0;
  private waits: { at: number; resolve: () => void }[] = [];
  tick(dt: number): void {
    this.t += dt;
    if (!this.waits.length) return;
    const due = this.waits.filter((w) => w.at <= this.t);
    this.waits = this.waits.filter((w) => w.at > this.t);
    for (const w of due) w.resolve();
  }
  wait(seconds: number): Promise<void> {
    return new Promise((resolve) => this.waits.push({ at: this.t + seconds, resolve }));
  }
  /** Resolve when `cond` is true (checked every tick), or after `timeout` seconds. */
  async until(cond: () => boolean, timeout = 30): Promise<boolean> {
    const end = this.t + timeout;
    while (!cond()) {
      if (this.t > end) return false;
      await this.wait(0.05);
    }
    return true;
  }
}

const angleTo = (from: P, to: P) => Math.atan2(to.x - from.x, to.z - from.z);
function turnToward(current: number, target: number, maxStep: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}

/** Something that walks: a resident, the player, or an animal. */
abstract class Mover {
  x = 0;
  z = 0;
  heading = 0;
  area: Area = "town";
  path: P[] = [];
  speed = WORLD.npcWalkSpeed;
  running = false;
  arrived: (() => void) | null = null;
  radius = 0.3;
  abstract readonly object: THREE.Object3D;
  get pos(): P {
    return { x: this.x, z: this.z };
  }
  walking(): boolean {
    return this.path.length > 0;
  }
  /** Step along the path; returns distance moved. */
  stepPath(dt: number, nav: Nav | null): number {
    if (!this.path.length) return 0;
    const target = this.path[0];
    const dx = target.x - this.x;
    const dz = target.z - this.z;
    const dist = Math.hypot(dx, dz);
    const step = (this.running ? this.speed * 2.2 : this.speed) * dt;
    if (dist <= step + 0.02) {
      this.x = target.x;
      this.z = target.z;
      this.path.shift();
      if (!this.path.length) {
        const done = this.arrived;
        this.arrived = null;
        done?.();
      }
      return dist;
    }
    this.heading = turnToward(this.heading, Math.atan2(dx, dz), dt * 8);
    const nx = (dx / dist) * step, nz = (dz / dist) * step;
    if (nav && this.radius > 0) {
      const p = nav.move(this.pos, nx, nz, this.radius * 0.6);
      const moved = Math.hypot(p.x - this.x, p.z - this.z);
      this.x = p.x;
      this.z = p.z;
      if (moved < step * 0.2) {
        this.stuck += dt;
        if (this.stuck > 1.2) {
          // Give up on this waypoint rather than pushing into a wall forever.
          this.path.shift();
          this.stuck = 0;
          if (!this.path.length) {
            const done = this.arrived;
            this.arrived = null;
            done?.();
          }
        }
      } else this.stuck = 0;
      return moved;
    }
    this.x += nx;
    this.z += nz;
    return step;
  }
  stuck = 0;
}

export type Pose = { base: Base; arms: Arms; expression?: Expression };

export class Resident extends Mover {
  readonly ch: Character;
  readonly shadow = blobShadow(0.32);
  readonly object: THREE.Group;
  /** Prop in the right hand. */
  holding: Prop | null = null;
  /** Ridden thing. */
  mount: Prop | Creature | null = null;
  /** Scripted scene running (routine paused). */
  busy = false;
  /** In conversation with the player. */
  talkingToPlayer = false;
  /** Idle gesture loop for the current situation. */
  idle: ((t: number) => Pose) | null = null;
  /** Looping behaviour (ambient route, riding, soccer...). */
  routine: ((dt: number, t: number) => void) | null = null;
  pose: Pose = { base: "stand", arms: "rest" };
  constructor(readonly def: NpcDef) {
    super();
    this.ch = new Character(def.look);
    this.object = this.ch.group;
    this.x = def.place.x;
    this.z = def.place.z;
    this.heading = def.place.facing;
    this.area = def.place.area;
    this.radius = 0.32;
    this.ch.seat = def.place.seat ?? 0.45;
  }
  get id(): string {
    return this.def.id;
  }
  setPose(base: Base, arms: Arms = "rest", expression?: Expression): void {
    this.pose = { base, arms, expression };
  }
  headWorld(out = new THREE.Vector3()): THREE.Vector3 {
    this.ch.headTop.getWorldPosition(out);
    return out;
  }
}

export class Player extends Mover {
  readonly ch: Character;
  readonly shadow = blobShadow(0.32);
  readonly object: THREE.Group;
  /** Moved by keys this frame. */
  walkingKeys = false;
  constructor() {
    super();
    this.ch = new Character({ skin: "#f0c39b", hair: "#2a1d14", hairStyle: "short", shirt: "#ffcc33", pants: "#3b5bdb", shoes: "#ff6b6b", height: 1.3, extras: ["cap"], accent: "#3b5bdb" });
    this.object = this.ch.group;
    this.speed = WORLD.playerSpeed;
    this.radius = 0.3;
  }
}

export class Creature extends Mover {
  readonly animal: Animal;
  readonly shadow: THREE.Mesh;
  readonly object: THREE.Group;
  /** Home spot (wanders near it). */
  home: P;
  owner: string | null = null;
  /** Follows this mover (pets). */
  follow: Mover | null = null;
  motion: Motion = "idle";
  /** In the pond. */
  inWater = false;
  busy = false;
  rider: Resident | null = null;
  private nextThink = 1 + Math.random() * 3;
  readonly uid: string;
  /** Clock time it was created (oldest leftovers fade first). */
  born = 0;
  constructor(readonly def: ObjectDef, scale: number, at: P, uid: string) {
    super();
    this.animal = new Animal(def.id, scale);
    this.object = this.animal.group;
    this.shadow = blobShadow(Math.max(0.15, this.animal.length * 0.35));
    this.x = at.x;
    this.z = at.z;
    this.home = { ...at };
    this.speed = def.id === "snail" || def.id === "turtle" ? 0.35 : WORLD.npcWalkSpeed * 0.9;
    this.radius = Math.min(0.6, this.animal.length * 0.25);
    this.uid = uid;
  }
  can(a: Ability): boolean {
    const v = this.def.can[a];
    return v === true || v === "some";
  }
  /** Wander / swim decisions when idle. */
  think(dt: number, world: World): void {
    if (this.busy || this.rider) return;
    if (this.follow) {
      const d = Math.hypot(this.follow.x - this.x, this.follow.z - this.z);
      if (d > 2.2 && !this.walking()) {
        const a = angleTo(this.follow.pos, this.pos) ;
        this.path = [{ x: this.follow.x + Math.sin(a) * 1.3, z: this.follow.z + Math.cos(a) * 1.3 }];
        this.running = d > 6;
      }
      if (this.follow.area !== this.area) {
        this.area = this.follow.area;
        this.x = this.follow.x + 1;
        this.z = this.follow.z + 0.5;
        this.path = [];
      }
      return;
    }
    this.nextThink -= dt;
    if (this.nextThink > 0 || this.walking()) return;
    this.nextThink = 3 + Math.random() * 5;
    const pond = LAYOUT.pond;
    if (this.def.needsWater || (this.inWater && Math.random() < 0.7)) {
      const p = world.pondPoint(0.75);
      this.path = [p];
      this.inWater = true;
      return;
    }
    if (this.can("swim") && Math.hypot(this.x - pond.x, this.z - pond.z) < pond.rx + 8 && Math.random() < 0.4) {
      this.path = [world.pondPoint(0.6)];
      this.inWater = true;
      return;
    }
    this.inWater = false;
    const r = 2 + Math.random() * 3;
    const a = Math.random() * Math.PI * 2;
    const target = { x: this.home.x + Math.cos(a) * r, z: this.home.z + Math.sin(a) * r };
    const nav = world.navFor(this.area);
    if (!nav.blocked(target.x, target.z, this.radius)) this.path = [target];
  }
}

export interface PropState {
  /** Ball physics. */
  vel?: THREE.Vector3;
  y?: number;
}

export class Prop {
  readonly model: Model;
  readonly object: THREE.Group;
  readonly shadow: THREE.Mesh;
  x = 0;
  z = 0;
  y = 0;
  heading = 0;
  area: Area = "town";
  holder: Resident | null = null;
  rider: Resident | null = null;
  /** A leftover (not used by anyone). */
  leftover = false;
  vel = new THREE.Vector3();
  physics = false;
  /** 0..1 how much is left (food, drink). */
  amount = 1;
  /** Held orientation: tilt toward the mouth, spin around the hand. */
  tilt = 0;
  spin = 0;
  /** Long things left lying around rest on their side. */
  lie = false;
  readonly born: number;
  /** Path for vehicles. */
  path: P[] = [];
  speed = 3;
  readonly uid: string;
  constructor(readonly def: ObjectDef, uid: string, born: number) {
    this.model = makeModel(def.id);
    this.object = this.model.root;
    this.shadow = blobShadow(Math.max(0.12, this.model.radius * 0.9));
    this.uid = uid;
    this.born = born;
  }
  get pos(): P {
    return { x: this.x, z: this.z };
  }
}

export class World {
  readonly residents = new Map<string, Resident>();
  readonly creatures: Creature[] = [];
  readonly props: Prop[] = [];
  readonly player = new Player();
  readonly clock = new Clock();
  readonly townNav: Nav;
  readonly houseNav: Nav;
  area: Area = "town";
  private uid = 0;
  /** The camera's focus (for level of detail). */
  focus = new THREE.Vector3();
  private frame = 0;
  readonly effects = new THREE.Group();

  constructor(readonly engine: Engine, readonly town: Built, readonly house: Built, defs: NpcDef[]) {
    const B = LAYOUT.bounds;
    this.townNav = new Nav(town.colliders, B.x0, B.z0, B.x1, B.z1, 0.5, 0.35);
    const I = LAYOUT.interior;
    this.houseNav = new Nav(house.colliders, I.origin.x - I.w / 2 - 1, I.origin.z - I.d / 2 - 1, I.origin.x + I.w / 2 + 1, I.origin.z + I.d / 2 + 2, 0.25, 0.28);
    const scene = engine.scene;
    scene.add(town.group, house.group, this.effects);
    house.group.visible = false;
    for (const d of defs) {
      const r = new Resident(d);
      this.residents.set(d.id, r);
      scene.add(r.object, r.shadow);
    }
    scene.add(this.player.object, this.player.shadow);
    this.player.x = LAYOUT.start.x;
    this.player.z = LAYOUT.start.z;
    this.player.heading = Math.PI;
  }

  nextUid(prefix: string): string {
    return `${prefix}${++this.uid}`;
  }

  navFor(area: Area): Nav {
    return area === "house" ? this.houseNav : this.townNav;
  }

  resident(id: string): Resident {
    const r = this.residents.get(id);
    if (!r) throw new Error(`no resident ${id}`);
    return r;
  }

  /** A random point in the pond (fraction of the radii). */
  pondPoint(frac = 0.7): P {
    const W = LAYOUT.pond;
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * frac;
    return { x: W.x + Math.cos(a) * W.rx * d, z: W.z + Math.sin(a) * W.rz * d };
  }

  inPond(p: P, margin = 0): boolean {
    const W = LAYOUT.pond;
    const dx = (p.x - W.x) / (W.rx - margin);
    const dz = (p.z - W.z) / (W.rz - margin);
    return dx * dx + dz * dz < 1;
  }

  setArea(area: Area): void {
    this.area = area;
    this.town.group.visible = area === "town";
    this.house.group.visible = area === "house";
  }

  /** Walk a mover to a point along a route; resolves on arrival. */
  walkTo(m: Mover, to: P, run = false): Promise<void> {
    const nav = this.navFor(m.area);
    const route = m instanceof Creature && m.inWater ? [to] : nav.path(m.pos, to);
    m.running = run;
    if (!route.length) {
      m.path = [to];
    } else m.path = route;
    return new Promise((resolve) => {
      m.arrived = resolve;
    });
  }

  spawnProp(def: ObjectDef, at: P & { y?: number }, area: Area): Prop {
    const p = new Prop(def, this.nextUid("p"), this.clock.t);
    p.x = at.x;
    p.z = at.z;
    p.y = at.y ?? 0;
    p.area = area;
    this.props.push(p);
    this.engine.scene.add(p.object, p.shadow);
    return p;
  }

  spawnCreature(def: ObjectDef, at: P, area: Area): Creature {
    const scale = def.id === "whale" ? 0.6 : def.id === "elephant" || def.id === "giraffe" ? 0.85 : 1;
    const c = new Creature(def, scale, at, this.nextUid("c"));
    c.area = area;
    c.born = this.clock.t;
    this.creatures.push(c);
    this.engine.scene.add(c.object, c.shadow);
    return c;
  }

  removeProp(p: Prop): void {
    const i = this.props.indexOf(p);
    if (i >= 0) this.props.splice(i, 1);
    if (p.holder?.holding === p) p.holder.holding = null;
    p.object.removeFromParent();
    p.shadow.removeFromParent();
  }

  removeCreature(c: Creature): void {
    const i = this.creatures.indexOf(c);
    if (i >= 0) this.creatures.splice(i, 1);
    c.animal.dispose();
    c.shadow.removeFromParent();
  }

  hold(r: Resident, p: Prop | null): void {
    if (r.holding && r.holding !== p) r.holding.holder = null;
    r.holding = p;
    if (p) p.holder = r;
  }

  update(dt: number): void {
    this.clock.tick(dt);
    this.frame++;
    const t = this.clock.t;
    const camFocus = this.focus;
    for (const r of this.residents.values()) {
      const nav = this.navFor(r.area);
      if (!r.busy && r.routine && !r.talkingToPlayer) r.routine(dt, t);
      const moved = r.mount ? 0 : r.stepPath(dt, nav);
      const ch = r.ch;
      const visible = r.area === this.area;
      r.object.visible = visible;
      r.shadow.visible = visible && !r.mount;
      if (r.mount) {
        // Rider follows the mount.
        const m = r.mount;
        r.x = m.x;
        r.z = m.z;
        r.heading = m.heading;
      } else if (moved > 0) {
        ch.base = r.running ? "run" : "walk";
        ch.speed = moved / Math.max(dt, 1e-3);
      } else {
        const idle = !r.busy && !r.talkingToPlayer && r.idle ? r.idle(t) : null;
        const pose = idle ?? r.pose;
        ch.base = pose.base;
        if (ch.arms !== pose.arms) ch.doArms(pose.arms);
        if (pose.expression && ch.expression !== pose.expression && (idle || !r.talkingToPlayer)) ch.setExpression(pose.expression);
      }
      if (moved > 0 && !r.holding) ch.doArms("rest");
      ch.heading = r.heading;
      r.object.position.x = r.x;
      r.object.position.z = r.z;
      r.shadow.position.set(r.x, 0.02, r.z);
      const far = Math.hypot(r.x - camFocus.x, r.z - camFocus.z) > WORLD.farDistance;
      ch.update(dt, visible && (!far || this.frame % 4 === 0));
    }
    // Player.
    const pl = this.player;
    const plMoved = pl.stepPath(dt, this.navFor(pl.area));
    if (plMoved > 0 || pl.walkingKeys) {
      pl.ch.base = "walk";
      pl.ch.speed = pl.speed;
    } else if (pl.ch.base === "walk" || pl.ch.base === "run") pl.ch.base = "stand";
    pl.walkingKeys = false;
    pl.ch.heading = pl.heading;
    pl.object.position.set(pl.x, 0, pl.z);
    pl.shadow.position.set(pl.x, 0.02, pl.z);
    pl.ch.update(dt);
    // Creatures.
    for (const c of this.creatures) {
      c.think(dt, this);
      const nav = c.inWater || c.def.needsWater ? null : this.navFor(c.area);
      const moved = c.rider ? 0 : c.stepPath(dt, nav);
      const water = this.inPond(c.pos, -0.2) && c.area === "town";
      if (!c.busy) {
        if (water && c.can("swim")) c.animal.motion = moved > 0 ? "swim" : "float";
        else if (moved > 0) c.animal.motion = c.running ? "run" : "walk";
        else if (c.animal.motion !== "eat" && c.animal.motion !== "fly") c.animal.motion = "idle";
      }
      c.animal.speed = moved / Math.max(dt, 1e-3);
      const sink = water && c.can("swim") ? Math.min(c.animal.swimDepth, c.animal.height * 0.55) : 0;
      if (!c.busy) c.animal.lift = water ? 0.06 - sink : 0;
      c.animal.heading = c.heading;
      c.object.position.x = c.x;
      c.object.position.z = c.z;
      const visible = c.area === this.area;
      c.object.visible = visible;
      c.shadow.visible = visible && !water && c.animal.lift < 0.5;
      c.shadow.position.set(c.x, 0.02, c.z);
      const far = Math.hypot(c.x - camFocus.x, c.z - camFocus.z) > WORLD.farDistance;
      c.animal.update(dt, visible && (!far || this.frame % 4 === 0));
    }
    // Props: held things follow hands; balls roll; vehicles drive.
    for (const p of this.props) {
      const visible = p.area === this.area && p.amount > 0.001;
      p.object.visible = visible;
      p.shadow.visible = visible && !p.holder;
      if (p.holder) {
        const ch = p.holder.ch;
        const hand = new THREE.Vector3();
        ch.handR.getWorldPosition(hand);
        const grip = p.model.anchors.grip ?? new THREE.Vector3();
        p.object.rotation.set(p.tilt, p.holder.heading + p.spin, 0, "YXZ");
        const off = grip.clone().multiply(p.object.scale).applyEuler(p.object.rotation);
        p.object.position.copy(hand).sub(off);
        p.x = p.object.position.x;
        p.z = p.object.position.z;
        continue;
      }
      if (p.physics) {
        p.vel.y -= 9.8 * dt;
        p.x += p.vel.x * dt;
        p.z += p.vel.z * dt;
        p.y += p.vel.y * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vel.y = Math.abs(p.vel.y) > 1 ? -p.vel.y * 0.45 : 0;
          const f = Math.max(0, 1 - dt * 1.1);
          p.vel.x *= f;
          p.vel.z *= f;
        }
        const nav = this.navFor(p.area);
        if (nav.blocked(p.x, p.z, 0.15) && !this.inPond(p.pos)) {
          p.vel.x *= -0.5;
          p.vel.z *= -0.5;
          p.x += p.vel.x * dt * 2;
          p.z += p.vel.z * dt * 2;
        }
        if (this.inPond(p.pos, 0.3)) {
          p.y = 0;
          p.vel.multiplyScalar(0.9);
        }
        const r = p.model.radius;
        const sp = Math.hypot(p.vel.x, p.vel.z);
        if (sp > 0.05 && r > 0) {
          p.object.rotateOnWorldAxis(new THREE.Vector3(p.vel.z, 0, -p.vel.x).normalize(), (sp * dt) / r);
        }
      }
      if (p.path.length) {
        const target = p.path[0];
        const d = Math.hypot(target.x - p.x, target.z - p.z);
        const step = p.speed * dt;
        if (d < step + 0.05) p.path.shift();
        else {
          const want = Math.atan2(target.x - p.x, target.z - p.z);
          p.heading = turnToward(p.heading, want, dt * 3);
          p.x += Math.sin(p.heading) * step;
          p.z += Math.cos(p.heading) * step;
        }
        for (const [name, part] of Object.entries(p.model.parts)) if (name.startsWith("wheel")) part.rotation.z -= (step / 0.3) * (p.def.id === "car" ? 1 : 1);
        const crank = p.model.parts.crank;
        if (crank) crank.rotation.z -= step / 0.32;
      }
      p.object.position.set(p.x, p.y, p.z);
      if (!p.physics) p.object.rotation.set(0, p.heading - (p.def.id === "bicycle" || p.def.id === "skateboard" || p.def.id === "car" || p.def.id === "sailboat" ? Math.PI / 2 : 0), p.lie ? Math.PI / 2 : 0, "YXZ");
      p.shadow.position.set(p.x, 0.02, p.z);
    }
    this.town.update(dt, t);
  }

  /** Where in a resident's model space the bicycle's handlebar and pedals are (for IK). */
  rideTargets(r: Resident, p: Prop): void {
    const ch = r.ch;
    const anchors = p.model.anchors;
    const toModel = (local: THREE.Vector3) => ch.toModel(p.object.localToWorld(local.clone()));
    if (p.def.id === "bicycle") {
      ch.armTargets = { left: toModel(anchors.handleL), right: toModel(anchors.handleR) };
      const crank = p.model.parts.crank;
      const a = crank ? crank.rotation.z : 0;
      const c = anchors.crank;
      const pedal = (phase: number, side: number) => toModel(new THREE.Vector3(c.x + Math.sin(-a + phase) * 0.15, c.y - Math.cos(-a + phase) * 0.15 + 0.03, side * 0.12));
      ch.legTargets = { left: pedal(0, 1), right: pedal(Math.PI, -1) };
    } else {
      ch.armTargets = {};
      ch.legTargets = {};
    }
  }
}

export function isAnimalId(id: string): boolean {
  return hasAnimal(id) && maybeObj(id)?.kind === "animal";
}

export { angleTo, turnToward };
