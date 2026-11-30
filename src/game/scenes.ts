/**
 * What things DO: idle gestures that tell each resident's story, ambient
 * routes, the magic of creation, every object's use (eat, drink, ride, kick,
 * play, wear...), lasting routines after a success, creature demonstrations,
 * and the picnic finale. Shared building blocks, not per-encounter scripts.
 */
import * as THREE from "three";
import { LAYOUT } from "../data/layout.ts";
import { obj, type Ability, type Can, type ObjectDef } from "../data/objects.ts";
import { npcDislikes, npcLikes } from "../conversation/engine.ts";
import { sfx } from "../audio/sfx.ts";
import { WORLD } from "./config.ts";
import type { Effects } from "../world/effects.ts";
import { Creature, Prop, Resident, World, angleTo, type Pose } from "./world.ts";
import type { P } from "../world/nav.ts";
import type { Area } from "../data/npcs.ts";

export type Entity = Prop | Creature;

interface Attachment {
  prop: Prop;
  owner: Resident;
  anchor: "chest" | "head" | "hands";
  offset: THREE.Vector3;
  rot: THREE.Euler;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class Scenes {
  private attachments: Attachment[] = [];
  /** Per-frame hooks for running scenes (drinking tilt, ride IK...). */
  private hooks = new Set<(dt: number) => void>();
  soccer: { ball: Prop; players: Resident[]; cooldown: Map<string, number>; celebrate: number } | null = null;
  /** Where the camera should look during a scene (set by scenes, read by the game). */
  focus: THREE.Vector3 | null = null;
  private guitarT = 0;
  private guitarBar = 0;
  onSay: (who: Resident | Creature, text: string) => void = () => {};

  constructor(readonly world: World, readonly fx: Effects) {}

  get clock() {
    return this.world.clock;
  }

  // -------------------------------------------------------------------------
  // Waiting scenes: each resident shows their situation.
  // -------------------------------------------------------------------------

  waitingIdle(r: Resident): ((t: number) => Pose) | null {
    const phase = (t: number, len: number) => (t % len) / len;
    switch (r.id) {
      case "hana":
        return (t) => ({ base: "sit", arms: phase(t, 7) > 0.6 ? "rub" : "rest", expression: "sad" });
      case "jiro":
        return (t) => ({ base: "stand", arms: phase(t, 8) > 0.55 ? "rub" : "chin", expression: phase(t, 8) > 0.55 ? "sad" : "think" });
      case "kenta":
        return (t) => ({ base: "sit", arms: phase(t, 9) > 0.5 ? "chin" : "cross", expression: "sad" });
      case "mei":
        return (t) => (phase(t, 6) > 0.85 ? { base: "kick", arms: "rest", expression: "sad" } : { base: "stand", arms: "cross", expression: "sad" });
      case "riku":
        return (t) => ({ base: "stand", arms: phase(t, 7) > 0.6 ? "shrug" : "rest", expression: "sad" });
      case "yui":
        return (t) => ({ base: "stand", arms: phase(t, 8) > 0.6 ? "shrug" : "rest", expression: "sad" });
      case "rio":
        return () => ({ base: "stand", arms: "fan", expression: "sad" });
      case "sora":
        return (t) => ({ base: "crouch", arms: phase(t, 10) > 0.7 ? "chin" : "rest", expression: "think" });
      case "ume":
        return (t) => ({ base: "sit", arms: phase(t, 12) > 0.8 ? "rest" : "holdBoth", expression: "happy" });
    }
    return null;
  }

  happyIdle(r: Resident): (t: number) => Pose {
    const seated = r.def.place.pose === "sit" && r.mount === null;
    return (t) => ({ base: seated ? "sit" : r.def.place.pose === "crouch" ? "stand" : "stand", arms: (t % 9) > 7.5 ? "wave" : "rest", expression: "happy" });
  }

  // -------------------------------------------------------------------------
  // Ambient routes.
  // -------------------------------------------------------------------------

  startRoute(r: Resident): void {
    const route = r.def.route;
    if (!route?.length) return;
    let i = 0;
    let waiting = 0;
    let started = false;
    let snacking = false;
    r.routine = (dt) => {
      if (snacking) return;
      if (waiting > 0) {
        waiting -= dt;
        if (waiting <= 0) r.setPose("stand", "rest");
        return;
      }
      if (r.walking()) return;
      if (started) {
        const wp = route[i];
        if (wp.wait) {
          waiting = wp.wait;
          const act = wp.act;
          r.setPose("stand", act === "water" ? "water" : act === "post" ? "post" : act === "stretch" ? "cheer" : "rest", "happy");
          if (act === "look") r.ch.gaze = null;
        }
        i = (i + 1) % route.length;
      }
      started = true;
      // A tasty leftover nearby? Go and eat it.
      const snack = this.findSnack(r);
      if (snack) {
        snacking = true;
        void this.eatLeftover(r, snack).finally(() => {
          snacking = false;
        });
        return;
      }
      r.running = r.id === "ben";
      r.speed = r.id === "ben" ? 1.6 : WORLD.npcWalkSpeed;
      void this.world.walkTo(r, route[i], r.id === "ben");
    };
  }

  private findSnack(r: Resident): Prop | null {
    for (const p of this.world.props) {
      if (!p.leftover || p.holder || p.area !== r.area || (p.def.kind !== "food" && p.def.kind !== "drink")) continue;
      if (!npcLikes(r.def, p.def.id) || npcDislikes(r.def, p.def.id)) continue;
      if (Math.hypot(p.x - r.x, p.z - r.z) < 9) return p;
    }
    return null;
  }

  private async eatLeftover(r: Resident, p: Prop): Promise<void> {
    p.leftover = false;
    await this.world.walkTo(r, { x: p.x + 0.5, z: p.z + 0.5 });
    r.heading = angleTo(r.pos, p.pos);
    this.onSay(r, `Oh! ${p.def.name === p.def.plural ? cap(p.def.name) : `${cap(p.def.article)} ${p.def.name}`}! Yum!`);
    await this.eat(r, p);
  }

  // -------------------------------------------------------------------------
  // Creation.
  // -------------------------------------------------------------------------

  /** Make a drawn thing appear with a little magic. */
  async materialize(def: ObjectDef, at: P & { y?: number }, area: Area, face = 0): Promise<Entity> {
    const pos = V(at.x, (at.y ?? 0) + 0.4, at.z);
    this.fx.burst("sparkle", pos, 26, 0.9);
    this.fx.burst("star", pos, 6, 0.6);
    sfx.magic();
    await this.clock.wait(0.35);
    let e: Entity;
    if (def.kind === "animal") {
      const c = this.world.spawnCreature(def, at, area);
      c.heading = face;
      c.busy = true;
      e = c;
    } else {
      const p = this.world.spawnProp(def, at, area);
      p.heading = face;
      e = p;
    }
    const obj3 = e.object;
    const target = obj3.scale.x;
    const t0 = this.clock.t;
    sfx.pop();
    await this.clock.until(() => {
      const k = Math.min(1, (this.clock.t - t0) / 0.45);
      const s = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - ((k - 0.7) / 0.3) * 0.15;
      obj3.scale.setScalar(Math.max(0.01, s) * target);
      return k >= 1;
    }, 2);
    obj3.scale.setScalar(target);
    if (e instanceof Creature) e.busy = false;
    return e;
  }

  vanish(e: Entity): void {
    const p = e.object.position.clone();
    p.y += 0.3;
    this.fx.burst("poof", p, 10, 1);
    sfx.poof();
    if (e instanceof Prop) this.world.removeProp(e);
    else this.world.removeCreature(e);
  }

  /** Keep the world tidy: unwanted creations beyond the cap fade away, oldest first. */
  pruneLeftovers(): void {
    const left: Entity[] = [...this.world.props.filter((p) => p.leftover && !p.holder && !p.rider), ...this.world.creatures.filter((c) => !c.owner)];
    left.sort((a, b) => born(a) - born(b));
    while (left.length > WORLD.maxLeftovers) this.vanish(left.shift()!);
    const pond = this.world.creatures.filter((c) => c.owner === "pond");
    while (pond.length > WORLD.maxPondAnimals) {
      const c = pond.shift()!;
      this.vanish(c);
    }
  }

  // -------------------------------------------------------------------------
  // Using things.
  // -------------------------------------------------------------------------

  /** A resident uses a thing in its natural way (the reward animation). */
  async use(r: Resident, e: Entity): Promise<void> {
    if (e instanceof Creature) return this.petAnimal(r, e);
    const id = e.def.id;
    const uses = e.def.uses;
    if (uses.includes("eat") || uses.includes("drink")) return this.eat(r, e);
    if (uses.includes("ride")) return this.ride(r, e);
    if (id === "guitar") return this.playGuitar(r, e, 6);
    if (uses.includes("wear")) return this.wear(r, e);
    if (uses.includes("hug")) return this.holdScene(r, e, "hug", 3, "heart");
    if (uses.includes("smell")) return this.holdScene(r, e, "smell", 2.5, "heart");
    if (uses.includes("open")) return this.umbrella(r, e);
    if (uses.includes("read")) return this.read(r, e);
    if (uses.includes("kick")) return this.kickAround(r, e);
    if (uses.includes("shoot")) return this.dribble(r, e);
    if (uses.includes("throw")) return this.tossCatch(r, e);
    if (uses.includes("hit")) return this.holdScene(r, e, "swing", 3, "star");
    if (uses.includes("drive") || uses.includes("sail")) {
      e.leftover = true;
      return;
    }
  }

  async eat(r: Resident, p: Prop): Promise<void> {
    const style = p.def.eatStyle ?? "bite";
    const base = r.ch.base === "sit" || r.ch.base === "sitGround" ? r.ch.base : "stand";
    r.busy = true;
    // Big things (watermelon, cake, pizza, pineapple) stay put; a slice goes to the hand.
    let eaten = p;
    let whole: Prop | null = null;
    if (style === "slice" && p.model.parts.slice) {
      whole = p;
      eaten = this.world.spawnProp(p.def, { x: p.x, z: p.z, y: p.y }, p.area);
      for (const child of eaten.model.root.children) child.visible = false;
      eaten.model.parts.slice.visible = true;
      eaten.model.parts.slice.position.set(0, 0, 0);
      eaten.model.anchors.grip = V(0, 0.02, 0);
      // The magic serves a slice; the rest sparkles away.
      this.fx.burst("sparkle", p.object.position.clone().add(V(0, 0.3, 0)), 14, 0.6);
      this.world.removeProp(p);
      whole = null;
    }
    this.world.hold(r, eaten);
    r.setPose(base, "hold", "happy");
    await this.clock.wait(0.7);
    if (style === "peel" && eaten.model.parts.peel) {
      eaten.model.parts.peel.visible = true;
      sfx.pop();
    }
    const sip = style === "sip";
    r.setPose(base, sip ? "drink" : "eat", "happy");
    r.ch.doArms(sip ? "drink" : "eat");
    const hook = () => {
      const cyc = (r.ch.armsT % 1.6) / 1.6;
      const up = cyc < 0.55 ? Math.sin((cyc / 0.55) * Math.PI) : 0;
      eaten.tilt = sip ? -1.1 * up : -0.35 * up;
    };
    this.hooks.add(hook);
    const bites = 4;
    for (let i = 0; i < bites; i++) {
      await this.clock.wait(i === 0 ? 0.45 : 1.6);
      eaten.amount = 1 - (i + 1) / bites;
      const mouth = new THREE.Vector3();
      r.ch.mouthAnchor.getWorldPosition(mouth);
      if (sip) {
        sfx.slurp();
        const liquid = eaten.model.parts.liquid;
        if (liquid) liquid.scale.y = Math.max(0.02, eaten.amount);
      } else if (style === "lick" && eaten.model.parts.scoop) {
        sfx.slurp();
        eaten.model.parts.scoop.scale.setScalar(Math.max(0.05, 0.3 + eaten.amount * 0.7));
        if (i === bites - 1) eaten.object.scale.setScalar(0.6);
      } else {
        sfx.bite();
        this.fx.burst("crumb", mouth, 8, 0.6);
        eaten.object.scale.setScalar(Math.max(0.2, 0.35 + eaten.amount * 0.65));
      }
      r.ch.setExpression("happy");
    }
    await this.clock.wait(1.0);
    this.hooks.delete(hook);
    this.world.hold(r, null);
    this.world.removeProp(eaten);
    if (whole) this.world.removeProp(whole);
    const head = r.headWorld();
    this.fx.burst("heart", head, 6, 1);
    r.setPose(base, "rub", "excited");
    await this.clock.wait(1.8);
    r.setPose(base, "rest", "happy");
    r.busy = false;
  }

  private async holdScene(r: Resident, p: Prop, arms: "hug" | "smell" | "swing", seconds: number, fx: "heart" | "star"): Promise<void> {
    r.busy = true;
    this.world.hold(r, p);
    if (arms === "hug") {
      this.attach(p, r, "chest", V(0, -0.15, 0.08), new THREE.Euler());
      this.world.hold(r, null);
    }
    r.setPose(r.ch.base === "sit" ? "sit" : "stand", arms, "excited");
    for (let i = 0; i < seconds; i++) {
      await this.clock.wait(1);
      if (i % 2 === 0) this.fx.burst(fx, r.headWorld(), 4, 0.8);
    }
    r.setPose(r.ch.base === "sit" ? "sit" : "stand", arms === "swing" ? "hold" : arms, "happy");
    r.busy = false;
  }

  async wear(r: Resident, p: Prop): Promise<void> {
    r.busy = true;
    this.world.hold(r, p);
    r.setPose("stand", "offer", "happy");
    await this.clock.wait(0.8);
    this.world.hold(r, null);
    this.attach(p, r, "head", V(0, -0.02, 0), new THREE.Euler());
    sfx.pop();
    this.fx.burst("sparkle", r.headWorld(), 14, 0.8);
    r.setPose("stand", "cheer", "excited");
    await this.clock.wait(2);
    r.setPose(r.def.place.pose === "sit" ? "sit" : "stand", "rest", "happy");
    r.busy = false;
  }

  private async umbrella(r: Resident, p: Prop): Promise<void> {
    r.busy = true;
    this.world.hold(r, p);
    const canopy = p.model.parts.canopy;
    if (canopy) canopy.scale.set(0.2, 1.4, 0.2);
    r.setPose("stand", "umbrella", "happy");
    await this.clock.wait(0.8);
    const t0 = this.clock.t;
    await this.clock.until(() => {
      const k = Math.min(1, (this.clock.t - t0) / 0.5);
      if (canopy) canopy.scale.set(0.2 + k * 0.8, 1.4 - k * 0.4, 0.2 + k * 0.8);
      return k >= 1;
    });
    sfx.pop();
    await this.clock.wait(3);
    r.busy = false;
  }

  private async read(r: Resident, p: Prop): Promise<void> {
    r.busy = true;
    this.attach(p, r, "hands", V(0, 0, 0), new THREE.Euler(-0.9, 0, 0));
    for (const c of p.model.root.children) c.visible = false;
    if (p.model.parts.open) p.model.parts.open.visible = true;
    r.setPose(r.ch.base === "sit" ? "sit" : "stand", "read", "think");
    await this.clock.wait(3.5);
    r.setPose(r.ch.base === "sit" ? "sit" : "stand", "read", "happy");
    r.busy = false;
  }

  private async kickAround(r: Resident, ball: Prop): Promise<void> {
    r.busy = true;
    ball.physics = true;
    for (let i = 0; i < 3; i++) {
      await this.world.walkTo(r, { x: ball.x - Math.sin(r.heading) * 0.4, z: ball.z - Math.cos(r.heading) * 0.4 }, true);
      r.heading = angleTo(r.pos, ball.pos);
      r.setPose("kick", "rest", "excited");
      r.ch.armsT = 0;
      await this.clock.wait(0.2);
      sfx.kick();
      ball.vel.set(Math.sin(r.heading) * 3.5, 2, Math.cos(r.heading) * 3.5);
      await this.clock.wait(1.3);
      r.setPose("stand", "rest", "happy");
    }
    ball.leftover = true;
    r.busy = false;
  }

  private async dribble(r: Resident, ball: Prop): Promise<void> {
    r.busy = true;
    const hoop = this.world.town.anchors.hoop;
    const nearHoop = r.area === "town" && hoop && Math.hypot(r.x - hoop.x, r.z - hoop.z) < 20;
    this.world.hold(r, null);
    ball.physics = false;
    r.setPose("stand", "dribble", "excited");
    const hook = () => {
      const hand = new THREE.Vector3();
      r.ch.handR.getWorldPosition(hand);
      const t = this.clock.t;
      ball.x = hand.x + Math.sin(r.heading) * 0.15;
      ball.z = hand.z + Math.cos(r.heading) * 0.15;
      ball.y = Math.abs(Math.sin(t * 7)) * Math.max(0, hand.y - 0.35);
    };
    this.hooks.add(hook);
    if (nearHoop) {
      await this.world.walkTo(r, { x: hoop.x + 3, z: hoop.z + 0.5 });
      r.heading = angleTo(r.pos, hoop);
    } else await this.clock.wait(2.5);
    this.hooks.delete(hook);
    r.setPose("stand", "throw", "excited");
    r.ch.armsT = 0;
    await this.clock.wait(0.35);
    const to = nearHoop ? hoop : new THREE.Vector3(r.x + Math.sin(r.heading) * 3, 2.5, r.z + Math.cos(r.heading) * 3);
    await this.arc(ball, to, 1.0);
    if (nearHoop) {
      sfx.cheer();
      this.fx.burst("confetti", to, 30, 0.8);
    }
    ball.physics = true;
    ball.vel.set(0, 0, 0);
    ball.leftover = true;
    r.setPose("stand", "cheer", "excited");
    await this.clock.wait(1.5);
    r.setPose("stand", "rest", "happy");
    r.busy = false;
  }

  private async tossCatch(r: Resident, ball: Prop): Promise<void> {
    r.busy = true;
    this.world.hold(r, ball);
    r.setPose("stand", "hold", "happy");
    for (let i = 0; i < 3; i++) {
      await this.clock.wait(0.5);
      this.world.hold(r, null);
      const hand = new THREE.Vector3();
      r.ch.handR.getWorldPosition(hand);
      await this.arc(ball, hand.clone().add(V(0, 0.01, 0)), 0.9, 1.8);
      this.world.hold(r, ball);
    }
    ball.leftover = true;
    r.busy = false;
  }

  /** Throw a prop along a parabola to a point. */
  async arc(p: Prop, to: THREE.Vector3, seconds: number, peak = 1.5): Promise<void> {
    const from = V(p.x, p.y, p.z);
    p.physics = false;
    const t0 = this.clock.t;
    await this.clock.until(() => {
      const k = Math.min(1, (this.clock.t - t0) / seconds);
      p.x = from.x + (to.x - from.x) * k;
      p.z = from.z + (to.z - from.z) * k;
      p.y = from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * peak;
      return k >= 1;
    }, seconds + 1);
  }

  async petAnimal(r: Resident, c: Creature): Promise<void> {
    r.busy = true;
    c.busy = true;
    c.path = [];
    r.heading = angleTo(r.pos, c.pos);
    c.heading = angleTo(c.pos, r.pos);
    r.setPose("crouch", "pat", "excited");
    c.animal.motion = "idle";
    for (let i = 0; i < 3; i++) {
      await this.clock.wait(0.9);
      this.fx.burst("heart", c.object.position.clone().add(V(0, c.animal.height, 0)), 4, 0.8);
    }
    r.setPose(r.def.place.pose === "sit" ? "sit" : "stand", "rest", "happy");
    c.busy = false;
    r.busy = false;
  }

  attach(p: Prop, owner: Resident, anchor: Attachment["anchor"], offset: THREE.Vector3, rot: THREE.Euler): void {
    this.detach(p);
    this.attachments.push({ prop: p, owner, anchor, offset, rot });
    p.leftover = false;
  }

  detach(p: Prop): void {
    this.attachments = this.attachments.filter((a) => a.prop !== p);
  }

  // -------------------------------------------------------------------------
  // Riding.
  // -------------------------------------------------------------------------

  /** Get on a bicycle, skateboard or rideable animal, then ride a loop to the park. */
  async ride(r: Resident, mount: Entity, route = this.parkLoop()): Promise<void> {
    r.busy = true;
    const target = mount instanceof Creature ? mount.pos : { x: mount.x, z: mount.z };
    await this.world.walkTo(r, { x: target.x - 0.6, z: target.z + 0.3 });
    r.heading = angleTo(r.pos, target);
    r.setPose("stand", "cheer", "excited");
    await this.clock.wait(0.6);
    // Hop on.
    r.mount = mount;
    if (mount instanceof Creature) {
      mount.rider = r;
      mount.busy = true;
    } else mount.rider = r;
    sfx.pop();
    this.hooks.add(this.rideHook(r));
    await this.clock.wait(0.5);
    r.busy = false;
    this.rideRoutine(r, route);
  }

  parkLoop(): P[] {
    const Pk = LAYOUT.park;
    return [{ x: Pk.gateX, z: 5 }, { x: Pk.gateX, z: -2 }, { x: 57.5, z: -2 }, { x: 57.5, z: -51.5 }, { x: Pk.gateX + 0.5, z: -51.5 }, { x: Pk.gateX, z: -33 }, { x: Pk.gateX, z: -2 }];
  }

  private rideHook(r: Resident): (dt: number) => void {
    return () => {
      const m = r.mount;
      if (!m) return;
      const ch = r.ch;
      if (m instanceof Creature) {
        const s = m.animal.saddleWorld();
        r.x = s.x;
        r.z = s.z;
        ch.seat = 0;
        ch.lift = s.y;
        ch.base = "rideHorse";
        ch.doArms("hold");
        ch.armTargets = {};
        ch.legTargets = {};
      } else if (m.def.id === "skateboard") {
        ch.seat = 0;
        ch.lift = 0.14;
        ch.base = "skate";
        ch.doArms("skateArms");
        ch.armTargets = {};
        ch.legTargets = {};
      } else {
        const saddle = m.object.localToWorld(m.model.anchors.saddle.clone());
        ch.seat = 0;
        ch.lift = saddle.y;
        ch.base = "rideBike";
        ch.doArms("handlebar");
        this.world.rideTargets(r, m);
      }
    };
  }

  /** Ride the route on a loop forever (the lasting change). */
  rideRoutine(r: Resident, route: P[]): void {
    const m = r.mount;
    if (!m) return;
    let i = 0;
    const speed = m instanceof Creature ? (m.def.id === "horse" ? 2.6 : 1.3) : m.def.id === "bicycle" ? 3.2 : 2.2;
    r.routine = () => {
      if (r.busy) return;
      if (m instanceof Creature) {
        if (!m.walking()) {
          m.speed = speed;
          m.running = false;
          m.path = [route[i]];
          i = (i + 1) % route.length;
        }
        m.animal.motion = "walk";
      } else if (!m.path.length) {
        m.speed = speed;
        m.path = [route[i]];
        i = (i + 1) % route.length;
      }
    };
  }

  dismount(r: Resident): Entity | null {
    const m = r.mount;
    if (!m) return null;
    r.mount = null;
    if (m instanceof Creature) {
      m.rider = null;
      m.busy = false;
      m.path = [];
      m.home = m.pos;
    } else {
      m.rider = null;
      m.path = [];
    }
    r.ch.lift = 0;
    r.ch.seat = r.def.place.seat ?? 0.45;
    r.ch.armTargets = {};
    r.ch.legTargets = {};
    r.x += 0.7;
    r.routine = null;
    return m;
  }

  // -------------------------------------------------------------------------
  // Soccer (Mei, Riku, and Kenta once he arrives).
  // -------------------------------------------------------------------------

  startSoccer(ball: Prop, players: Resident[]): void {
    ball.physics = true;
    ball.leftover = false;
    this.soccer = { ball, players, cooldown: new Map(), celebrate: 0 };
    for (const p of players) {
      p.routine = null;
      p.idle = null;
      p.busy = false;
    }
  }

  private soccerTick(dt: number): void {
    const s = this.soccer;
    if (!s) return;
    const F = LAYOUT.field;
    const ball = s.ball;
    // Keep the ball on the field.
    const hx = F.w / 2 - 0.3, hz = F.d / 2 - 0.3;
    if (ball.x < F.x - hx - 1.2 || ball.x > F.x + hx + 1.2) {
      const scored = Math.abs(ball.z - F.z) < 1.5;
      if (scored && s.celebrate <= 0) {
        s.celebrate = 3;
        sfx.cheer();
        this.fx.burst("confetti", V(ball.x, 1.5, ball.z), 40, 1);
        for (const p of s.players) p.setPose("stand", "cheer", "excited");
      }
      ball.vel.x *= -0.6;
      ball.x = THREE.MathUtils.clamp(ball.x, F.x - hx - 1.2, F.x + hx + 1.2);
    }
    if (ball.z < F.z - hz || ball.z > F.z + hz) {
      ball.vel.z *= -0.7;
      ball.z = THREE.MathUtils.clamp(ball.z, F.z - hz, F.z + hz);
    }
    if (s.celebrate > 0) {
      s.celebrate -= dt;
      if (s.celebrate <= 0) {
        ball.x = F.x;
        ball.z = F.z;
        ball.vel.set(0, 0, 0);
        for (const p of s.players) p.setPose("stand", "rest", "happy");
      }
      return;
    }
    // The nearest free player chases the ball; the others spread out.
    const active = s.players.filter((p) => !p.talkingToPlayer && !p.mount && !p.busy);
    let chaser: Resident | null = null;
    let best = Infinity;
    for (const p of active) {
      const d = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (d < best) {
        best = d;
        chaser = p;
      }
    }
    active.forEach((p, i) => {
      const cd = (s.cooldown.get(p.id) ?? 0) - dt;
      s.cooldown.set(p.id, cd);
      if (p === chaser) {
        if (best < 0.55 && cd <= 0) {
          const others = active.filter((o) => o !== p);
          const goal = Math.random() < 0.3 || !others.length;
          const target = goal ? (p.x < F.x ? this.world.town.anchors.goalE : this.world.town.anchors.goalW) : others[Math.floor(Math.random() * others.length)];
          const tx = "x" in target ? target.x : 0;
          const tz = "z" in target ? target.z : 0;
          const dir = Math.atan2(tx - ball.x, tz - ball.z);
          p.heading = dir;
          p.path = [];
          p.setPose("kick", "rest", "excited");
          p.ch.armsT = 0;
          const power = goal ? 9 : 6 + Math.random() * 2;
          ball.vel.set(Math.sin(dir) * power, goal ? 1.5 : 0.6, Math.cos(dir) * power);
          sfx.kick();
          s.cooldown.set(p.id, 1.2);
          void this.clock.wait(0.4).then(() => p.setPose("stand", "rest", "happy"));
        } else if (cd <= 0.6) {
          const behind = Math.atan2(ball.x - F.x, ball.z - F.z);
          p.path = [{ x: ball.x - Math.sin(behind) * 0.35, z: ball.z - Math.cos(behind) * 0.35 }];
          p.running = true;
          p.speed = 1.7;
        }
      } else if (!p.walking()) {
        const spot = { x: F.x + (i - 1) * 6 + Math.sin(this.clock.t * 0.3 + i) * 2, z: F.z + (i % 2 ? 3 : -3) };
        if (Math.hypot(spot.x - p.x, spot.z - p.z) > 1.5) {
          p.path = [spot];
          p.running = false;
          p.speed = 1.4;
        }
        p.heading = angleTo(p.pos, ball.pos);
      }
    });
  }

  /** Kenta rides over to the field and joins the game. */
  async joinSoccer(r: Resident): Promise<void> {
    if (!this.soccer || this.soccer.players.includes(r)) return;
    r.busy = true;
    const F = LAYOUT.field;
    const m = r.mount;
    if (m) {
      r.routine = null;
      const spot = { x: F.x - F.w / 2 - 2.5, z: F.z + F.d / 2 + 1.5 };
      if (m instanceof Creature) {
        m.path = this.world.townNav.path(m.pos, spot);
        await this.clock.until(() => !m.walking(), 60);
      } else {
        m.path = this.world.townNav.path(m.pos, spot);
        await this.clock.until(() => !m.path.length, 60);
      }
      this.dismount(r);
    }
    r.busy = false;
    this.soccer.players.push(r);
  }

  // -------------------------------------------------------------------------
  // Guitar (Yui on the stage).
  // -------------------------------------------------------------------------

  async playGuitar(r: Resident, g: Prop, seconds: number): Promise<void> {
    r.busy = true;
    this.attach(g, r, "chest", V(0.02, -0.32, 0.12), new THREE.Euler(0, 0, -1.1));
    r.setPose("stand", "strum", "excited");
    const t0 = this.clock.t;
    while (this.clock.t - t0 < seconds) {
      await this.clock.wait(0.5);
      this.fx.burst("note", g.object.position.clone().add(V(0, 0.8, 0)), 2, 1);
    }
    r.busy = false;
  }

  guitarRoutine(r: Resident, g: Prop): void {
    this.attach(g, r, "chest", V(0.02, -0.32, 0.12), new THREE.Euler(0, 0, -1.1));
    r.idle = (t) => ({ base: "stand", arms: "strum", expression: (t % 6) < 4 ? "happy" : "excited" });
    let noteT = 0;
    r.routine = (dt) => {
      noteT -= dt;
      if (noteT <= 0 && r.area === this.world.area) {
        noteT = 0.7;
        this.fx.burst("note", r.headWorld().add(V(0.3, 0.1, 0.2)), 1, 1);
      }
      // Music the player can hear when near the stage.
      const d = Math.hypot(this.world.player.x - r.x, this.world.player.z - r.z);
      this.guitarT -= dt;
      if (this.guitarT <= 0 && d < 28 && this.world.player.area === "town") {
        const vol = 0.3 * Math.max(0.15, 1 - d / 28);
        this.guitarT = sfx.guitarBar(this.guitarBar++, vol);
      }
    };
  }

  // -------------------------------------------------------------------------
  // Animals: demonstrations, pond life.
  // -------------------------------------------------------------------------

  /** Show an ability ("Can you swim?" "Yes, I can!" - and it swims). */
  async demonstrate(c: Creature, ability: Ability, can: Can): Promise<void> {
    if (c.busy) return;
    c.busy = true;
    const a = c.animal;
    const home = c.pos;
    const t0 = this.clock.t;
    try {
      if (!can) {
        // Try, and fail, kindly.
        a.motion = ability === "fly" ? "jump" : "idle";
        for (let i = 0; i < 2; i++) {
          const s = this.clock.t;
          await this.clock.until(() => {
            const k = Math.min(1, (this.clock.t - s) / 0.45);
            a.lift = Math.sin(k * Math.PI) * 0.15;
            return k >= 1;
          });
        }
        a.lift = 0;
        a.motion = "idle";
        return;
      }
      switch (ability) {
        case "swim": {
          c.inWater = true;
          const edge = this.world.pondPoint(0.35);
          await this.world.walkTo(c, edge, true);
          sfx.splash();
          this.fx.burst("splash", V(c.x, 0.1, c.z), 16, 1);
          for (let i = 0; i < 2; i++) {
            c.path = [this.world.pondPoint(0.6)];
            c.speed = 1.2;
            await this.clock.until(() => !c.walking(), 8);
          }
          break;
        }
        case "fly": {
          a.motion = "fly";
          const s = this.clock.t;
          await this.clock.until(() => {
            const k = (this.clock.t - s) / 4;
            a.lift = Math.min(1, k * 3) * 2.5 * (k > 0.8 ? (1 - k) * 5 : 1);
            c.x = home.x + Math.sin(k * Math.PI * 2) * 2;
            c.z = home.z + (1 - Math.cos(k * Math.PI * 2)) * 1.2;
            c.heading = k * Math.PI * 2 + Math.PI / 2;
            return k >= 1;
          }, 6);
          a.lift = 0;
          break;
        }
        case "jump": {
          for (let i = 0; i < 3; i++) {
            a.motion = "jump";
            const s = this.clock.t;
            sfx.pop();
            await this.clock.until(() => {
              const k = Math.min(1, (this.clock.t - s) / 0.55);
              a.lift = Math.sin(k * Math.PI) * (c.def.id === "kangaroo" || c.def.id === "frog" || c.def.id === "dolphin" ? 0.9 : 0.4);
              return k >= 1;
            });
          }
          a.lift = 0;
          break;
        }
        case "run":
        case "walk": {
          const r = 2;
          const pts = [0, 1, 2, 3].map((i) => ({ x: home.x + Math.cos((i * Math.PI) / 2) * r, z: home.z + Math.sin((i * Math.PI) / 2) * r }));
          c.running = ability === "run";
          for (const p of pts) {
            c.path = [p];
            await this.clock.until(() => !c.walking(), 5);
          }
          c.running = false;
          break;
        }
        case "climb": {
          a.motion = "climb";
          const s = this.clock.t;
          await this.clock.until(() => {
            const k = (this.clock.t - s) / 3;
            a.lift = Math.sin(Math.min(1, k) * Math.PI) * 1.6;
            return k >= 1;
          });
          a.lift = 0;
          break;
        }
        case "talk":
          this.onSay(c, "Hello! Hello!");
          await this.clock.wait(1.2);
          break;
        case "sing":
          sfx.chirp();
          this.fx.burst("note", c.object.position.clone().add(V(0, c.animal.height, 0)), 4, 1);
          await this.clock.wait(1.2);
          break;
        default:
          await this.clock.wait(0.5);
      }
    } finally {
      a.motion = "idle";
      c.busy = false;
      if (this.clock.t - t0 > 0) this.fx.burst("star", c.object.position.clone().add(V(0, c.animal.height, 0)), 6, 0.6);
    }
  }

  /** A water animal created away from the pond floats there in a bubble. */
  async toPond(c: Creature): Promise<void> {
    if (this.world.inPond(c.pos)) return;
    c.busy = true;
    const from = V(c.x, 0, c.z);
    const to = this.world.pondPoint(0.5);
    const t0 = this.clock.t;
    this.fx.burst("sparkle", from.clone().add(V(0, 0.5, 0)), 16, 1);
    if (c.area !== "town") {
      this.vanishTo(c, to);
      return;
    }
    await this.clock.until(() => {
      const k = Math.min(1, (this.clock.t - t0) / 2.5);
      c.x = from.x + (to.x - from.x) * k;
      c.z = from.z + (to.z - from.z) * k;
      c.animal.lift = Math.sin(k * Math.PI) * 3;
      return k >= 1;
    }, 4);
    c.animal.lift = 0;
    sfx.splash();
    this.fx.burst("splash", V(c.x, 0.1, c.z), 16, 1);
    c.inWater = true;
    c.home = c.pos;
    c.busy = false;
  }

  private vanishTo(c: Creature, to: P): void {
    this.fx.burst("poof", c.object.position.clone().add(V(0, 0.3, 0)), 10, 1);
    c.area = "town";
    c.x = to.x;
    c.z = to.z;
    c.home = to;
    c.inWater = true;
    c.busy = false;
  }

  // -------------------------------------------------------------------------
  // Frame update for running scenes.
  // -------------------------------------------------------------------------

  update(dt: number): void {
    for (const h of this.hooks) h(dt);
    this.soccerTick(dt);
    for (const a of this.attachments) {
      const ch = a.owner.ch;
      const p = a.prop;
      p.area = a.owner.area;
      const base = new THREE.Vector3();
      if (a.anchor === "head") ch.headTop.getWorldPosition(base);
      else if (a.anchor === "chest") ch.chest.getWorldPosition(base);
      else {
        const l = new THREE.Vector3();
        const r = new THREE.Vector3();
        ch.handL.getWorldPosition(l);
        ch.handR.getWorldPosition(r);
        base.copy(l).add(r).multiplyScalar(0.5);
      }
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a.owner.heading, 0));
      p.object.position.copy(base).add(a.offset.clone().applyQuaternion(q));
      p.object.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(a.rot));
      p.x = p.object.position.x;
      p.z = p.object.position.z;
      p.y = p.object.position.y;
      p.object.visible = a.owner.object.visible;
      p.shadow.visible = false;
    }
  }

  isAttached(p: Prop): boolean {
    return this.attachments.some((a) => a.prop === p);
  }
}

function born(e: Entity): number {
  return e.born;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function defOf(id: string): ObjectDef {
  return obj(id);
}
