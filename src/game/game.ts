/**
 * The game: exploring, talking, drawing, and the scenes that follow.
 * Owns the flow; the truth comes from conversation/, the motion from
 * world/ and game/scenes.ts, the pixels from ui/view.ts.
 */
import * as THREE from "three";
import { LAYOUT, SATO_DOOR } from "../data/layout.ts";
import { NPCS, PICNIC_PIECES, npc as npcDef, type NpcDef } from "../data/npcs.ts";
import { aName, labelName, maybeObj, obj, objectForLabel, type ObjectDef } from "../data/objects.ts";
import { begin, canvasOpen, draw, newRecord, noteHint, say, type EncounterRecord, type Via } from "../conversation/encounter.ts";
import { hintTopics, type HintTopic } from "../conversation/hints.ts";
import { bestParse } from "../conversation/nlu.ts";
import type { Emotion } from "../conversation/engine.ts";
import { Recognizer } from "../recognition/recognizer.ts";
import { identify } from "../recognition/policy.ts";
import { talkThing } from "../conversation/lexicon.ts";
import { SpeechInput } from "../speech/input.ts";
import { requestMicPermission } from "../speech/recognition.ts";
import { tts } from "../speech/tts.ts";
import { sfx } from "../audio/sfx.ts";
import { Engine } from "../world/engine.ts";
import { Effects } from "../world/effects.ts";
import { CameraRig } from "../world/camera.ts";
import { buildInterior, buildTown } from "../world/town.ts";
import { DrawPad } from "../ui/drawpad.ts";
import { View } from "../ui/view.ts";
import { WORLD } from "./config.ts";
import { clearSave, loadSave, writeSave, type SaveData, type Settings } from "./save.ts";
import { Scenes, type Entity } from "./scenes.ts";
import { Creature, Prop, Resident, World, angleTo } from "./world.ts";
import type { P } from "../world/nav.ts";

type Mode = "title" | "explore" | "talk" | "cinematic";

interface Talk {
  id: string;
  npc: NpcDef;
  rec: EncounterRecord;
  resident?: Resident;
  creature?: Creature;
}

type Action = { kind: "talk"; resident?: Resident; creature?: Creature } | { kind: "enter" } | { kind: "exit" };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface GameOptions {
  test: boolean;
  fakeMic: boolean;
}

export class Game {
  readonly engine: Engine;
  readonly fx = new Effects();
  readonly world: World;
  readonly scenes: Scenes;
  readonly rig: CameraRig;
  readonly view = new View();
  readonly pad: DrawPad;
  readonly speech: SpeechInput;
  recognizer: Recognizer | null = null;
  mode: Mode = "title";
  talk: Talk | null = null;
  records = new Map<string, EncounterRecord>();
  score = 0;
  accepted: Record<string, string> = {};
  partyDone = false;
  settings: Settings = { slow: false, sound: true, typeOnly: false };
  private keys = new Set<string>();
  private hintLevels = new Map<string, number>();
  private speechQueue: Promise<void> = Promise.resolve();
  private currentLine: { id: string; text: string; until: number } | null = null;
  private ambientLines = new Map<string, { text: string; until: number; who: Resident | Creature }>();
  private action: Action | null = null;
  private pendingTalk: Resident | Creature | null = null;
  private drawingBusy = false;
  private moveHintUntil = 0;
  timeScale = 1;
  private instantVoice: boolean;
  private pets: Creature[] = [];

  constructor(readonly opts: GameOptions) {
    this.engine = new Engine(document.getElementById("scene") as HTMLCanvasElement);
    this.engine.scene.add(this.fx.group);
    const town = buildTown();
    const house = buildInterior();
    this.world = new World(this.engine, town, house, NPCS);
    this.scenes = new Scenes(this.world, this.fx);
    this.scenes.onSay = (who, text) => this.ambientSay(who, text);
    this.rig = new CameraRig(this.engine.camera);
    this.pad = new DrawPad(this.view.padHost);
    this.speech = new SpeechInput(opts.fakeMic);
    this.instantVoice = opts.test;
    this.speech.onState((s) => {
      this.view.setMic(s);
      if (s === "listening" || s === "starting") this.view.hideHints();
      // The student wants to speak: drop any lines still queued, so the game never talks over them.
      if (s === "starting") this.speechGen++;
    });
    this.speech.onResult = (alts) => this.utter(alts, "voice");
    tts.onSpeakingChange((on) => sfx.setDuck(on));
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------

  async boot(): Promise<void> {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "./";
    this.recognizer = await Recognizer.load(`${base}models/sketch-model.bin`);
    const save = loadSave();
    if (save) this.restore(save);
    else this.setupFresh();
    this.wireUI();
    this.view.setScore(this.score);
    this.refreshPicnic();
    this.view.setMic(this.speech.state);
    this.engine.onTick((dt) => this.tick(dt));
    this.rig.follow(V(this.world.player.x, 0, this.world.player.z), true);
    this.engine.start();
    const start = document.getElementById("startBtn") as HTMLButtonElement;
    start.disabled = false;
    start.querySelector(".en")!.textContent = save ? "Continue" : "Start";
    start.querySelector(".ja")!.textContent = save ? "つづきから" : "はじめる";
    document.getElementById("newBtn")!.classList.toggle("hidden", !save);
  }

  private setupFresh(): void {
    for (const r of this.world.residents.values()) this.setupResident(r);
    this.spawnPet();
  }

  private setupResident(r: Resident): void {
    // Yui stands up on the stage.
    if (r.id === "yui") r.ch.lift = LAYOUT.stage.h;
    if (r.def.challenge && this.records.get(r.id)?.status !== "done") r.idle = this.scenes.waitingIdle(r);
    else if (r.def.route) this.scenes.startRoute(r);
    else if (r.id === "riku" && this.records.get("mei")?.status !== "done") r.idle = this.scenes.waitingIdle(r);
    else r.idle = this.scenes.happyIdle(r);
    if (r.id === "jiro") {
      const door = this.world.house.objects.fridgeDoor;
      if (door) door.rotation.y = this.records.get("jiro")?.status === "done" ? 0 : -1.9;
    }
  }

  private spawnPet(): void {
    const aya = this.world.resident("aya");
    const dog = this.world.spawnCreature(obj("dog"), { x: aya.x + 1, z: aya.z + 0.5 }, "town");
    dog.owner = "aya";
    dog.follow = aya;
  }

  private restore(s: SaveData): void {
    for (const [id, r] of Object.entries(s.records)) this.records.set(id, r);
    this.score = s.score;
    this.accepted = s.accepted ?? {};
    this.partyDone = s.partyDone;
    this.settings = { ...this.settings, ...s.settings };
    this.applySettings();
    this.setupFresh();
    for (const [npcId, objectId] of Object.entries(this.accepted)) this.applyCompleted(npcId, objectId, null);
    for (const l of s.leftovers ?? []) {
      const def = maybeObj(l.id);
      if (!def) continue;
      if (def.kind === "animal") {
        const c = this.world.spawnCreature(def, l, l.area);
        if (def.needsWater) c.inWater = true;
      } else {
        const p = this.world.spawnProp(def, l, l.area);
        p.leftover = true;
        if (def.tags.includes("ball")) p.physics = true;
      }
    }
    for (const a of s.pondAnimals ?? []) {
      const def = maybeObj(a.id);
      if (!def) continue;
      const c = this.world.spawnCreature(def, a, "town");
      c.owner = "pond";
      c.inWater = this.world.inPond(a);
    }
    if (this.partyDone) this.afterParty();
  }

  private applySettings(): void {
    tts.setRate(this.settings.slow ? 0.78 : 1);
    sfx.setMuted(!this.settings.sound);
    if (this.settings.typeOnly) this.speech.markUnavailable("settings");
    (document.getElementById("setSlow") as HTMLInputElement).checked = this.settings.slow;
    (document.getElementById("setSound") as HTMLInputElement).checked = this.settings.sound;
    (document.getElementById("setTypeOnly") as HTMLInputElement).checked = this.settings.typeOnly;
  }

  save(): void {
    const leftovers: SaveData["leftovers"] = [];
    for (const p of this.world.props) if (p.leftover && !p.holder && !this.scenes.isAttached(p)) leftovers.push({ id: p.def.id, x: p.x, z: p.z, area: p.area });
    for (const c of this.world.creatures) if (!c.owner) leftovers.push({ id: c.def.id, x: c.x, z: c.z, area: c.area });
    const pondAnimals = this.world.creatures.filter((c) => c.owner === "pond").map((c) => ({ id: c.def.id, x: c.x, z: c.z }));
    writeSave({ v: 1, records: Object.fromEntries(this.records), score: this.score, accepted: this.accepted, leftovers, pondAnimals, partyDone: this.partyDone, settings: this.settings });
  }

  // -------------------------------------------------------------------------
  // UI wiring
  // -------------------------------------------------------------------------

  private wireUI(): void {
    const $ = (id: string) => document.getElementById(id)!;
    $("startBtn").addEventListener("click", () => void this.start());
    $("newBtn").addEventListener("click", () => {
      clearSave();
      location.reload();
    });
    this.view.actionBtn.addEventListener("click", () => this.doAction());
    this.view.micBtn.addEventListener("click", () => {
      sfx.unlock();
      if (this.view.hintsOpen) this.view.hideHints();
      this.speech.toggle();
    });
    $("hintBtn").addEventListener("click", () => this.toggleHints());
    $("hintsClose").addEventListener("click", () => this.view.hideHints());
    this.view.makeBtn.addEventListener("click", () => void this.make());
    $("undoBtn").addEventListener("click", () => this.pad.undo());
    $("clearBtn").addEventListener("click", () => this.pad.clear());
    $("eraseBtn").addEventListener("click", () => {
      this.pad.erasing = !this.pad.erasing;
      $("eraseBtn").classList.toggle("on", this.pad.erasing);
      this.pad.canvas.classList.toggle("erasing", this.pad.erasing);
    });
    this.pad.onChange = () => {
      this.view.makeBtn.disabled = this.pad.empty || this.pad.locked;
    };
    $("leaveBtn").addEventListener("click", () => void this.endTalk());
    this.view.typeRow.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = this.view.typeInput.value.trim();
      if (!text) return;
      this.view.typeInput.value = "";
      this.utter([text], "typed");
    });
    $("keysBtn").addEventListener("click", () => {
      this.view.typeRow.classList.toggle("collapsed");
      if (!this.view.typeRow.classList.contains("collapsed")) this.view.typeInput.focus();
    });
    if (this.speech.available && !this.settings.typeOnly) this.view.typeRow.classList.add("collapsed");
    $("journalBtn").addEventListener("click", () => this.openJournal());
    $("journalClose").addEventListener("click", () => $("journal").classList.add("hidden"));
    $("settingsBtn").addEventListener("click", () => $("settings").classList.remove("hidden"));
    $("settingsClose").addEventListener("click", () => $("settings").classList.add("hidden"));
    $("setSlow").addEventListener("change", (e) => {
      this.settings.slow = (e.target as HTMLInputElement).checked;
      this.applySettings();
      this.save();
    });
    $("setSound").addEventListener("change", (e) => {
      this.settings.sound = (e.target as HTMLInputElement).checked;
      this.applySettings();
      this.save();
    });
    $("setTypeOnly").addEventListener("change", (e) => {
      this.settings.typeOnly = (e.target as HTMLInputElement).checked;
      this.save();
      location.reload();
    });
    $("resetBtn").addEventListener("click", () => {
      if (!confirm("Start over? / 最初からやり直しますか？")) return;
      clearSave();
      location.reload();
    });
    window.addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      this.keys.add(e.key.toLowerCase());
      if ((e.key === " " || e.key === "Enter") && this.mode === "explore") {
        e.preventDefault();
        this.doAction();
      }
      if (e.key === "Escape" && this.mode === "talk") void this.endTalk();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());
    this.engine.canvas.addEventListener("pointerdown", (e) => this.tap(e));
  }

  async start(): Promise<void> {
    sfx.unlock();
    document.getElementById("title")!.classList.add("hidden");
    this.view.hud.classList.remove("hidden");
    this.mode = "explore";
    this.moveHintUntil = this.world.clock.t + 9;
    if (!this.opts.fakeMic && this.speech.available && !this.settings.typeOnly) {
      const perm = await requestMicPermission(8000);
      if (perm === "denied" || perm === "unavailable") {
        this.speech.markUnavailable(perm);
        this.view.toast("マイクなしモード: 英語を入力して話そう / No microphone: type to talk", 4000);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------

  private tick(rawDt: number): void {
    const dt = rawDt * this.timeScale;
    if (this.mode === "explore") this.updateExplore(dt);
    this.world.update(dt);
    this.scenes.update(dt);
    this.fx.update(dt);
    if (this.mode === "explore" || this.mode === "title") this.rig.follow(V(this.world.player.x, 0, this.world.player.z));
    this.rig.update(rawDt);
    this.world.focus.copy(this.rig.target);
    this.world.player.object.visible = this.mode === "explore" || this.mode === "title";
    this.world.player.shadow.visible = this.world.player.object.visible;
    this.updateOverlays();
    if (Math.floor(this.world.clock.t) % 5 === 0 && Math.floor(this.world.clock.t - dt) % 5 !== 0) this.periodic();
  }

  /** Slow checks: tidy leftovers, the car, follow pets. */
  private periodic(): void {
    this.scenes.pruneLeftovers();
    this.maybeDriveCar();
  }

  private updateExplore(dt: number): void {
    const pl = this.world.player;
    let dx = 0, dz = 0;
    const k = this.keys;
    if (k.has("arrowup") || k.has("w")) dz -= 1;
    if (k.has("arrowdown") || k.has("s")) dz += 1;
    if (k.has("arrowleft") || k.has("a")) dx -= 1;
    if (k.has("arrowright") || k.has("d")) dx += 1;
    if (dx || dz) {
      const len = Math.hypot(dx, dz);
      const step = pl.speed * dt;
      const np = this.world.navFor(pl.area).move(pl.pos, (dx / len) * step, (dz / len) * step, 0.3);
      pl.x = np.x;
      pl.z = np.z;
      pl.heading = Math.atan2(dx, dz);
      pl.path = [];
      pl.walkingKeys = true;
      this.pendingTalk = null;
    }
    // Arrived at a tapped resident?
    if (this.pendingTalk && !pl.walking()) {
      const t = this.pendingTalk;
      this.pendingTalk = null;
      if (Math.hypot(t.x - pl.x, t.z - pl.z) < WORLD.talkRange + 0.8) void this.startTalk(t instanceof Resident ? { resident: t } : { creature: t });
    }
    this.action = this.findAction();
    if (this.action?.kind === "talk") {
      const name = this.action.resident ? this.action.resident.def.name : cap(this.action.creature!.def.name);
      this.view.showAction(`Talk to ${name}`, "話しかける");
    } else if (this.action?.kind === "enter") this.view.showAction("Go in", "入る");
    else if (this.action?.kind === "exit") this.view.showAction("Go out", "出る");
    else this.view.hideAction();
    document.getElementById("hint-move")!.classList.toggle("hidden", this.world.clock.t > this.moveHintUntil || Boolean(this.action));
  }

  private findAction(): Action | null {
    const pl = this.world.player;
    let best: Action | null = null;
    let bestD = WORLD.talkRange;
    for (const r of this.world.residents.values()) {
      if (r.area !== pl.area || r.mount) continue;
      const d = Math.hypot(r.x - pl.x, r.z - pl.z);
      if (d < bestD) {
        bestD = d;
        best = { kind: "talk", resident: r };
      }
    }
    for (const c of this.world.creatures) {
      if (c.area !== pl.area || c.rider || c.inWater) continue;
      const d = Math.hypot(c.x - pl.x, c.z - pl.z) - c.animal.length * 0.3;
      if (d < bestD) {
        bestD = d;
        best = { kind: "talk", creature: c };
      }
    }
    if (best) return best;
    if (pl.area === "town" && Math.hypot(pl.x - SATO_DOOR.x, pl.z - SATO_DOOR.z) < 1.8) return { kind: "enter" };
    if (pl.area === "house") {
      const ex = this.world.house.anchors.exit;
      if (Math.hypot(pl.x - ex.x, pl.z - ex.z) < 1.3) return { kind: "exit" };
    }
    return null;
  }

  private doAction(): void {
    if (this.mode !== "explore") return;
    // Decide from where the player is now, not from the last frame's button.
    const a = this.findAction();
    if (!a) return;
    if (a.kind === "talk") void this.startTalk(a);
    else if (a.kind === "enter") void this.changeArea("house");
    else void this.changeArea("town");
  }

  /** Tap/click: walk there, or walk to the tapped resident and talk. */
  private tap(e: PointerEvent): void {
    if (this.mode !== "explore") return;
    const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.engine.camera);
    const pl = this.world.player;
    // Tapped someone?
    let target: Resident | Creature | null = null;
    let bestD = Infinity;
    const candidates: (Resident | Creature)[] = [...[...this.world.residents.values()].filter((r) => r.area === pl.area && !r.mount), ...this.world.creatures.filter((c) => c.area === pl.area)];
    for (const c of candidates) {
      const h = c instanceof Resident ? c.ch.height : c.animal.height;
      const center = V(c.x, h * 0.55, c.z);
      const d = ray.ray.distanceToPoint(center);
      if (d < Math.max(0.5, h * 0.45) && d < bestD) {
        bestD = d;
        target = c;
      }
    }
    if (target) {
      const d = Math.hypot(target.x - pl.x, target.z - pl.z);
      if (d < WORLD.talkRange) {
        void this.startTalk(target instanceof Resident ? { resident: target } : { creature: target });
        return;
      }
      const a = angleTo(target.pos, pl.pos);
      void this.world.walkTo(pl, { x: target.x + Math.sin(a) * 1.4, z: target.z + Math.cos(a) * 1.4 });
      this.pendingTalk = target;
      return;
    }
    const plane = new THREE.Plane(V(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (ray.ray.intersectPlane(plane, hit)) {
      this.pendingTalk = null;
      void this.world.walkTo(pl, { x: hit.x, z: hit.z });
      this.fx.burst("star", hit.clone().add(V(0, 0.1, 0)), 4, 0.3);
    }
  }

  async changeArea(area: "town" | "house"): Promise<void> {
    if (this.mode !== "explore") return;
    this.mode = "cinematic";
    this.view.hideAction();
    sfx.door();
    this.view.fade(true);
    await this.world.clock.wait(0.4);
    const pl = this.world.player;
    pl.path = [];
    pl.area = area;
    if (area === "house") {
      const p = this.world.house.anchors.enter;
      pl.x = p.x;
      pl.z = p.z;
      pl.heading = Math.PI;
      this.rig.followOffset.set(0, 7.2, 8.2);
    } else {
      pl.x = SATO_DOOR.x;
      pl.z = SATO_DOOR.z + 1.6;
      pl.heading = 0;
      this.rig.followOffset.set(0, 10.5, 12.5);
    }
    for (const p of this.pets) {
      p.area = area;
      p.x = pl.x + 1;
      p.z = pl.z + 0.6;
      p.path = [];
    }
    this.world.setArea(area);
    this.rig.follow(V(pl.x, 0, pl.z), true);
    await this.world.clock.wait(0.2);
    this.view.fade(false);
    this.mode = "explore";
  }

  // -------------------------------------------------------------------------
  // Talking
  // -------------------------------------------------------------------------

  private creatureNpc(c: Creature): NpcDef {
    const d = c.def;
    return {
      id: `creature:${c.uid}`, name: cap(d.name), age: "child", speaksAs: "i",
      look: npcDef("hana").look, voice: { pitch: 1.6, rate: 1.0 }, place: { area: c.area, x: c.x, z: c.z, facing: 0, pose: "stand" },
      feeling: "happy",
      likes: { food: d.eats ?? [], drink: [], animal: [], sports: [], color: [], subject: [], activity: [], instrument: [] },
      dislikes: {}, can: [], cannot: [], has: [], intro: `I'm ${aName(d)}!`, chat: []
    };
  }

  recordFor(id: string, feeling: string): EncounterRecord {
    let r = this.records.get(id);
    if (!r) {
      r = newRecord(id, feeling);
      this.records.set(id, r);
    }
    return r;
  }

  async startTalk(a: { resident?: Resident; creature?: Creature }): Promise<void> {
    if (this.mode !== "explore") return;
    this.mode = "talk";
    this.view.hideAction();
    document.getElementById("hint-move")!.classList.add("hidden");
    const pl = this.world.player;
    pl.path = [];
    this.pendingTalk = null;
    let t: Talk;
    if (a.resident) {
      const r = a.resident;
      const def = r.def;
      t = { id: def.id, npc: def, rec: this.recordFor(def.id, def.feeling), resident: r };
      r.talkingToPlayer = true;
      r.path = [];
      // Keep sitting (Hana at the table, Kenta on his wall); just stop the idle gestures.
      if (r.idle && !r.mount) {
        const p = r.idle(this.world.clock.t);
        r.setPose(p.base === "kick" ? "stand" : p.base, "rest", p.expression);
      }
      const seated = r.ch.base === "sit" || r.ch.base === "crouch";
      if (!seated && !r.busy) r.heading = angleTo(r.pos, pl.pos);
      if (r.id === "sora") {
        r.setPose("stand", "rest", "happy");
        r.idle = null;
        r.heading = angleTo(r.pos, pl.pos);
      }
      r.ch.gaze = V(pl.x, 1.1, pl.z);
    } else {
      const c = a.creature!;
      const def = this.creatureNpc(c);
      t = { id: def.id, npc: def, rec: this.recordFor(def.id, "happy"), creature: c };
      c.path = [];
      c.heading = angleTo(c.pos, pl.pos);
    }
    this.talk = t;
    pl.heading = angleTo(pl.pos, a.resident?.pos ?? a.creature!.pos);
    this.hintLevels.clear();
    const lines = begin(t.rec, t.npc, t.creature?.def);
    this.view.openEncounter(t.npc.name);
    this.view.renderHistory(t.rec.history, (text) => this.replay(text));
    const open = canvasOpen(t.rec, t.npc, t.creature?.def);
    this.pad.clear();
    this.pad.locked = !open;
    this.view.setLock(!open);
    this.view.makeBtn.disabled = true;
    this.view.setMic(this.speech.state === "success" || this.speech.state === "nospeech" ? "ready" : this.speech.state);
    if (this.speech.state === "success" || this.speech.state === "nospeech") this.speech.abort();
    requestAnimationFrame(() => this.frameTalk());
    await this.speakLines(lines);
  }

  /** Camera frames the resident inside the free area between the panels. */
  frameTalk(wide = false): void {
    const t = this.talk;
    if (!t) return;
    const region = this.view.freeRegion();
    const screen = { w: window.innerWidth, h: window.innerHeight };
    if (t.resident) {
      const r = t.resident;
      const seated = r.ch.base === "sit" || r.ch.base === "crouch";
      const height = r.ch.height * (seated ? 0.85 : 1);
      const baseY = r.id === "yui" ? LAYOUT.stage.h : 0;
      this.rig.frame(V(r.x, baseY, r.z), r.heading, height, wide ? { left: 0, right: screen.w, top: 40, bottom: screen.h } : region, screen, { side: r.area === "house" ? 0.12 : 0.3, minDistance: r.area === "house" ? 2.4 : 2.8 });
    } else if (t.creature) {
      const c = t.creature;
      this.rig.frame(V(c.x, 0, c.z), c.heading, Math.max(0.8, c.animal.height), region, screen, { side: 0.35, minDistance: 2.6 + c.animal.length * 0.5 });
    }
  }

  async endTalk(): Promise<void> {
    const t = this.talk;
    if (!t || this.drawingBusy) return;
    this.speech.closeMic();
    tts.cancel();
    this.currentLine = null;
    this.view.closeEncounter();
    if (t.resident) {
      t.resident.talkingToPlayer = false;
      t.resident.ch.gaze = null;
      t.resident.ch.talking = false;
      if (t.resident.id === "sora" && t.rec.status !== "done") t.resident.idle = this.scenes.waitingIdle(t.resident);
    }
    this.talk = null;
    this.mode = "explore";
    this.save();
  }

  /** Something the student said (voice, typed, or a hint they chose). */
  utter(alternatives: string[], via: Via): void {
    const t = this.talk;
    if (!t || this.mode !== "talk" || this.drawingBusy) return;
    const names = [t.npc.name, ...t.npc.name.split(" ")];
    const parsed = bestParse(alternatives, { names });
    const before = t.rec.history.length;
    const res = say(t.rec, t.npc, parsed, via, t.creature?.def);
    for (const it of t.rec.history.slice(before)) this.view.appendHistory(it, (text) => this.replay(text));
    const gained = (res.gained.communication ?? 0) + (res.gained.discovery ?? 0);
    if (gained > 0) this.addScore(gained);
    if (res.opened) {
      this.pad.locked = false;
      this.view.setLock(false, true);
      this.view.makeBtn.disabled = this.pad.empty;
      this.view.system("You can draw now!", "描けるようになったよ！");
      sfx.pop();
    }
    this.react(res.reply.emotion);
    void this.speakLines(res.reply.lines).then(() => {
      if (res.reply.end) void this.endTalk();
    });
    const demo = res.reply.demonstrate;
    if (demo && t.creature) void this.world.clock.wait(0.6).then(() => this.scenes.demonstrate(t.creature!, demo.ability, demo.can));
    this.save();
  }

  private react(e: Emotion): void {
    const t = this.talk;
    const ch = t?.resident?.ch;
    if (!ch) return;
    const map: Record<Emotion, Parameters<typeof ch.setExpression>[0]> = {
      happy: "happy", sad: "sad", think: "think", surprised: "surprised", neutral: "neutral", excited: "excited", no: "neutral", yes: "happy", laugh: "excited"
    };
    ch.setExpression(map[e], 3);
    if (e === "yes") ch.nod(true);
    if (e === "no") ch.nod(false);
  }

  // -------------------------------------------------------------------------
  // Voices and bubbles
  // -------------------------------------------------------------------------

  private speechGen = 0;

  private speakLines(lines: string[]): Promise<void> {
    const t = this.talk;
    const gen = this.speechGen;
    this.speechQueue = this.speechQueue.then(async () => {
      for (const line of lines) {
        if (this.talk !== t || this.speechGen !== gen) return;
        await this.speakOne(line);
      }
    });
    return this.speechQueue;
  }

  private async speakOne(text: string): Promise<void> {
    const t = this.talk;
    if (!t) return;
    const id = t.resident?.id ?? t.creature?.uid ?? "";
    this.currentLine = { id, text, until: Infinity };
    const ch = t.resident?.ch;
    if (ch) ch.talking = true;
    const voice = t.npc.voice;
    const micBusy = this.speech.state === "starting" || this.speech.state === "listening";
    if (this.instantVoice || micBusy) await new Promise((r) => setTimeout(r, 60));
    else await tts.speak(text, { pitch: voice.pitch, rate: voice.rate });
    if (ch) ch.talking = false;
    if (this.currentLine?.text === text) this.currentLine.until = this.world.clock.t + 5;
    await new Promise((r) => setTimeout(r, this.instantVoice ? 10 : 180));
  }

  private replay(text: string): void {
    tts.cancel();
    if (this.speech.state === "listening") return;
    void this.speakOne(text);
  }

  private ambientSay(who: Resident | Creature, text: string): void {
    const id = who instanceof Resident ? who.id : who.uid;
    this.ambientLines.set(id, { text, until: this.world.clock.t + 3.5, who });
  }

  private project(p: THREE.Vector3): { x: number; y: number; on: boolean } {
    const v = p.clone().project(this.engine.camera);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight, on: v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2 };
  }

  private updateOverlays(): void {
    const now = this.world.clock.t;
    const t = this.talk;
    const head = new THREE.Vector3();
    // The talk bubble.
    if (t && this.currentLine && now < this.currentLine.until) {
      if (t.resident) t.resident.headWorld(head);
      else if (t.creature) head.set(t.creature.x, t.creature.animal.height + t.creature.animal.lift + 0.2, t.creature.z);
      head.y += 0.15;
      const s = this.project(head);
      const text = this.currentLine.text;
      this.view.bubble("talk", s.on ? text : null, s.x, s.y, false, () => this.replay(text));
    } else this.view.bubble("talk", null);
    // Short remarks from others.
    for (const [id, l] of this.ambientLines) {
      if (now > l.until || l.who.area !== this.world.area) {
        this.view.bubble(`amb-${id}`, null);
        this.ambientLines.delete(id);
        continue;
      }
      if (l.who instanceof Resident) l.who.headWorld(head);
      else head.set(l.who.x, l.who.animal.height + 0.3, l.who.z);
      const s = this.project(head);
      this.view.bubble(`amb-${id}`, s.on ? l.text : null, s.x, s.y, true);
    }
    // "..." over people who need help (only while exploring).
    for (const r of this.world.residents.values()) {
      const rec = this.records.get(r.id);
      const needs = Boolean(r.def.challenge) && rec?.status !== "done" && this.mode === "explore" && r.area === this.world.area;
      if (!needs) {
        this.view.mark(r.id, null);
        continue;
      }
      r.headWorld(head);
      head.y += 0.25;
      const s = this.project(head);
      const d = Math.hypot(r.x - this.world.player.x, r.z - this.world.player.z);
      this.view.mark(r.id, s.on && d < 34 ? (rec?.status === "active" ? "…?" : "…") : null, s.x, s.y);
    }
    if (this.speech.state === "listening") this.view.drawWave(this.speech.meter.wave());
  }

  // -------------------------------------------------------------------------
  // Hints
  // -------------------------------------------------------------------------

  private toggleHints(): void {
    const t = this.talk;
    if (!t) return;
    if (this.view.hintsOpen) {
      this.view.hideHints();
      return;
    }
    // Reading hints must not be heard as speech: stop the microphone first.
    if (this.speech.state === "listening" || this.speech.state === "starting" || this.speech.state === "processing") this.speech.abort();
    this.renderHints();
  }

  private renderHints(): void {
    const t = this.talk;
    if (!t) return;
    const topics = hintTopics(t.rec, t.npc, t.creature?.def);
    this.view.showHints(
      topics,
      this.hintLevels,
      (topic) => this.moreHint(topic),
      (topic) => {
        this.view.hideHints();
        this.utter([topic.full], "hint");
      }
    );
  }

  private moreHint(topic: HintTopic): void {
    const t = this.talk;
    if (!t) return;
    const lv = Math.min(4, (this.hintLevels.get(topic.id) ?? 1) + 1);
    this.hintLevels.set(topic.id, lv);
    if (lv === 4) noteHint(t.rec, topic.full);
    this.renderHints();
  }

  // -------------------------------------------------------------------------
  // Drawing
  // -------------------------------------------------------------------------

  readonly canonical = (label: string) => objectForLabel(label)?.id ?? label;

  async make(): Promise<void> {
    const t = this.talk;
    if (!t || !this.recognizer || this.pad.empty || this.pad.locked || this.drawingBusy) return;
    const rec = this.recognizer.recognize(this.pad.strokes);
    const id = identify(rec, this.canonical);
    if (id.kind === "unclear") {
      this.view.shakePad();
      sfx.unsure();
      if (id.reason === "empty") this.view.system("Draw a little more!", "もう少し描いてみよう");
      else if (id.reason === "shape") this.view.system("Hmm, what is it? Add some details!", "なにかな？もう少し描き足そう");
      else this.view.system("I can't tell what it is. Try again!", "何かわからないよ。もう一度描いてみよう");
      return;
    }
    if (id.kind === "choose") {
      sfx.unsure();
      this.view.showChooser(
        id.options.map((o) => ({ label: o.label, en: this.nameFor(o.label), ja: maybeObj(o.label)?.ja ?? objectForLabel(o.label)?.ja ?? "" })),
        (label) => void this.proceed(label),
        () => {
          this.view.system("OK! Draw it again.", "もう一度描いてみよう");
        }
      );
      return;
    }
    await this.proceed(id.label);
  }

  private nameFor(label: string): string {
    const o = maybeObj(label) ?? objectForLabel(label);
    if (o) return aName(o);
    const t = talkThing(label.replace(/-/g, " "));
    return t ? `${/^[aeiou]/.test(t.word) ? "an" : "a"} ${t.word}` : labelName(label);
  }

  /** Where a creation appears for this resident. */
  private spawnPoint(t: Talk, def: ObjectDef | undefined): P & { y?: number } {
    const holdable = def && (def.kind === "food" || def.kind === "drink" || ["guitar", "teddy bear", "flower", "book", "hat", "crown", "umbrella", "bat", "racket", "baseball"].includes(def.id));
    if (t.resident) {
      const r = t.resident;
      if (r.id === "hana" && def && (def.kind === "food" || def.kind === "drink")) {
        const plate = this.world.house.anchors.plate;
        return { x: plate.x, z: plate.z, y: plate.y };
      }
      const dist = def && (def.kind === "vehicle" || def.size === "big") ? 1.9 : def?.kind === "animal" ? 1.6 : 0.9;
      const x = r.x + Math.sin(r.heading) * dist;
      const z = r.z + Math.cos(r.heading) * dist;
      const baseY = r.id === "yui" ? LAYOUT.stage.h : 0;
      return { x, z, y: holdable && def?.kind !== "animal" ? baseY + 0.85 : baseY };
    }
    const c = t.creature!;
    return { x: c.x + Math.sin(c.heading) * (0.5 + c.animal.length * 0.5), z: c.z + Math.cos(c.heading) * (0.5 + c.animal.length * 0.5), y: 0 };
  }

  async proceed(label: string): Promise<void> {
    const t = this.talk;
    if (!t || this.drawingBusy) return;
    this.drawingBusy = true;
    try {
      this.speech.abort();
      this.view.hideHints();
      const def = maybeObj(label) ?? objectForLabel(label);
      const thumb = this.pad.thumbnail();
      const name = this.nameFor(label);
      this.view.retract(true);
      const at = this.spawnPoint(t, def);
      const screen = this.project(V(at.x, (at.y ?? 0) + 0.3, at.z));
      await this.view.flyer(thumb, name, this.pad.rect(), screen);
      let entity: Entity | null = null;
      const area = t.resident?.area ?? t.creature?.area ?? "town";
      const face = t.resident ? angleTo(at, t.resident.pos) : 0;
      if (def) entity = await this.scenes.materialize(def, at, area, face);
      else {
        this.fx.burst("sparkle", V(at.x, (at.y ?? 0) + 0.5, at.z), 20, 1);
        this.fx.burst("poof", V(at.x, (at.y ?? 0) + 0.5, at.z), 8, 1);
        sfx.poof();
      }
      const before = t.rec.history.length;
      const result = draw(t.rec, t.npc, { o: def, label }, thumb, t.creature?.def);
      for (const it of t.rec.history.slice(before)) this.view.appendHistory(it, (text) => this.replay(text));
      this.react(result.verdict.emotion);
      if (!def) this.view.system("My magic can't make that yet.", "まだ作れないみたい");
      if (result.solved && entity && t.resident) {
        sfx.success();
        this.pad.clear();
        await this.speakLines(result.verdict.lines);
        await this.success(t, entity);
        return;
      }
      if (result.verdict.accept && entity) {
        await this.speakLines(result.verdict.lines);
        if (t.resident) await this.scenes.use(t.resident, entity);
        else if (t.creature && entity instanceof Prop) await this.feed(t.creature, entity);
        else if (entity instanceof Creature) entity.home = entity.pos;
        if (entity instanceof Prop && entity.amount > 0 && !this.scenes.isAttached(entity) && !entity.holder) entity.leftover = true;
      } else {
        sfx.no();
        await this.speakLines(result.verdict.lines);
        if (entity) await this.leftover(entity, t);
      }
      this.scenes.pruneLeftovers();
      this.pad.clear();
      this.view.retract(false);
      requestAnimationFrame(() => this.frameTalk());
    } finally {
      this.drawingBusy = false;
      this.save();
    }
  }

  /** An unwanted creation stays in the world (within limits). */
  private async leftover(e: Entity, t: Talk): Promise<void> {
    if (e instanceof Prop && e.def.long && !e.def.tags.includes("rideable") && e.def.id !== "skateboard") e.lie = true;
    if (e instanceof Creature) {
      e.owner = null;
      if (e.def.needsWater) {
        await this.scenes.toPond(e);
        this.view.system(`The ${e.def.name} went to the pond!`, "池へ行ったよ");
      } else if (e.def.tags.includes("pet") && this.pets.length < 2) {
        e.follow = this.world.player;
        e.owner = "player";
        this.pets.push(e);
        this.view.system(`The ${e.def.name} likes you! It follows you.`, "あなたについてくるよ");
      } else e.home = e.pos;
      return;
    }
    e.leftover = true;
    // Food on the table, everything else on the ground beside the resident.
    if (t.resident?.id === "hana" && (e.def.kind === "food" || e.def.kind === "drink")) {
      const table = LAYOUT.interior;
      const n = this.world.props.filter((p) => p.leftover && p.area === "house").length;
      const spot = { x: table.origin.x + table.table.x - 0.7 + (n % 4) * 0.45, z: table.origin.z + table.table.z + 0.25, y: 0.78 + (e.lie ? e.model.radius * 0.9 : 0) };
      await this.glide(e, spot, 0.6);
      return;
    }
    const r = t.resident ?? null;
    const side = r ? r.heading + Math.PI / 2 : 0;
    const base = r ? { x: r.x, z: r.z } : { x: e.x, z: e.z };
    const n = this.world.props.filter((p) => p.leftover).length;
    const spot = { x: base.x + Math.sin(side) * (1.2 + (n % 3) * 0.5), z: base.z + Math.cos(side) * (1.2 + (n % 3) * 0.5), y: r?.id === "yui" ? LAYOUT.stage.h : 0 };
    if (e.def.id === "sailboat") {
      await this.glide(e, { ...this.world.pondPoint(0.4), y: 0.1 }, 2.2, 3);
      e.path = [this.world.pondPoint(0.5), this.world.pondPoint(0.5), this.world.pondPoint(0.5)];
      e.speed = 0.6;
      return;
    }
    if (e.lie) spot.y += e.model.radius * 0.9;
    await this.glide(e, spot, 0.6);
    if (e.def.tags.includes("ball")) e.physics = true;
  }

  private async glide(p: Prop, to: P & { y?: number }, seconds: number, hop = 0.3): Promise<void> {
    const from = { x: p.x, y: p.y, z: p.z };
    const t0 = this.world.clock.t;
    await this.world.clock.until(() => {
      const k = Math.min(1, (this.world.clock.t - t0) / seconds);
      p.x = from.x + (to.x - from.x) * k;
      p.z = from.z + (to.z - from.z) * k;
      p.y = from.y + ((to.y ?? 0) - from.y) * k + Math.sin(k * Math.PI) * hop;
      return k >= 1;
    }, seconds + 1);
  }

  private async feed(c: Creature, food: Prop): Promise<void> {
    c.busy = true;
    c.heading = angleTo(c.pos, food.pos);
    c.animal.motion = "eat";
    for (let i = 0; i < 3; i++) {
      await this.world.clock.wait(0.8);
      sfx.bite();
      food.amount = 1 - (i + 1) / 3;
      food.object.scale.setScalar(Math.max(0.2, 0.3 + food.amount * 0.7));
      this.fx.burst("crumb", food.object.position.clone().add(V(0, 0.1, 0)), 6, 0.5);
    }
    this.world.removeProp(food);
    this.fx.burst("heart", V(c.x, c.animal.height + 0.3, c.z), 6, 1);
    c.animal.motion = "idle";
    c.busy = false;
  }

  // -------------------------------------------------------------------------
  // Success and lasting change
  // -------------------------------------------------------------------------

  private async success(t: Talk, e: Entity): Promise<void> {
    const r = t.resident!;
    this.mode = "cinematic";
    this.currentLine = null;
    this.speech.abort();
    r.talkingToPlayer = false;
    r.ch.gaze = null;
    r.idle = null;
    this.accepted[r.id] = e.def.id;
    this.fx.burst("star", r.headWorld(), 14, 1);
    // A gentle arc in front of the resident (never behind walls or the stage).
    const orbit = (radius: number, height: number) => this.rig.orbitAround(V(r.x, r.id === "yui" ? LAYOUT.stage.h : 0, r.z), radius, height, 0.3, r.heading, 0.55);
    switch (r.id) {
      case "hana":
      case "jiro":
      case "rio": {
        orbit(r.area === "house" ? 3.2 : 4.2, r.area === "house" ? 2.4 : 2.6);
        if (e instanceof Prop) {
          if (r.id === "jiro") {
            const door = this.world.house.objects.fridgeDoor;
            if (door) door.rotation.y = 0;
          }
          await this.scenes.eat(r, e);
        }
        break;
      }
      case "kenta": {
        const follow = () => {
          const m = r.mount;
          if (m) this.rig.shot(V(m.x + 5, 4.5, m.z + 7), V(m.x, 0.8, m.z), 2);
        };
        await this.scenes.ride(r, e);
        const t0 = this.world.clock.t;
        await this.world.clock.until(() => {
          follow();
          return this.world.clock.t - t0 > 7;
        }, 9);
        if (this.records.get("mei")?.status === "done") void this.scenes.joinSoccer(r);
        break;
      }
      case "mei": {
        const F = LAYOUT.field;
        this.rig.shot(V(F.x, 9, F.z + 15), V(F.x, 0, F.z), 1.6);
        if (e instanceof Prop) {
          const riku = this.world.resident("riku");
          riku.idle = null;
          this.scenes.startSoccer(e, [r, riku]);
          const kenta = this.world.resident("kenta");
          if (this.records.get("kenta")?.status === "done") void this.scenes.joinSoccer(kenta);
        }
        await this.world.clock.wait(7);
        break;
      }
      case "yui": {
        orbit(5.5, 2.8);
        if (e instanceof Prop) {
          this.world.hold(r, null);
          await this.scenes.playGuitar(r, e, 6);
          this.scenes.guitarRoutine(r, e);
        }
        break;
      }
      case "sora":
      case "ume": {
        if (e instanceof Creature) {
          e.owner = "pond";
          r.setPose(r.def.place.pose === "sit" ? "sit" : "stand", "cheer", "excited");
          // Follow the new animal, keeping its friend in view.
          let watching = true;
          const track = async () => {
            while (watching) {
              const mid = V((e.x + r.x) / 2, 0.4, (e.z + r.z) / 2);
              const spread = Math.min(9, Math.hypot(e.x - r.x, e.z - r.z));
              this.rig.shot(V(mid.x + 2, 3.5 + spread * 0.5, mid.z + 6 + spread * 0.6), mid, 2);
              await this.world.clock.wait(0.05);
            }
          };
          void track();
          if (e.def.needsWater) await this.scenes.toPond(e);
          else {
            await this.scenes.demonstrate(e, "walk", true);
            if (e.can("swim")) await this.scenes.demonstrate(e, "swim", true);
          }
          e.home = e.pos;
          await this.world.clock.wait(1.5);
          watching = false;
        }
        break;
      }
    }
    sfx.success();
    this.applyCompleted(r.id, e.def.id, e);
    const points = t.rec.points;
    this.addScore(points.solution + points.efficiency, false);
    this.view.setScore(this.score, true);
    this.refreshPicnic();
    this.save();
    await this.view.scoreCard(points);
    await this.closeAfterSuccess();
    if (!this.partyDone && PICNIC_PIECES.every((p) => this.records.get(p.npc)?.status === "done")) await this.party();
  }

  private async closeAfterSuccess(): Promise<void> {
    this.drawingBusy = false;
    this.speech.closeMic();
    this.view.closeEncounter();
    if (this.talk?.resident) this.talk.resident.talkingToPlayer = false;
    this.talk = null;
    this.mode = "explore";
    this.rig.follow(V(this.world.player.x, 0, this.world.player.z));
  }

  /** The lasting change after someone is helped (also rebuilt when loading). */
  applyCompleted(npcId: string, objectId: string, e: Entity | null): void {
    const r = this.world.resident(npcId);
    const def = obj(objectId);
    switch (npcId) {
      case "hana":
      case "jiro":
      case "rio":
        r.idle = this.scenes.happyIdle(r);
        if (npcId === "jiro") {
          const door = this.world.house.objects.fridgeDoor;
          if (door) door.rotation.y = 0;
        }
        break;
      case "kenta":
        if (!e) {
          const start = this.scenes.parkLoop()[1];
          const mount: Entity = def.kind === "animal" ? this.world.spawnCreature(def, start, "town") : this.world.spawnProp(def, start, "town");
          if (mount instanceof Creature) mount.owner = "kenta";
          r.x = start.x;
          r.z = start.z;
          r.mount = mount;
          mount.rider = r;
          if (mount instanceof Creature) mount.busy = true;
          void this.scenes.ride(r, mount).catch(() => {});
        } else if (e instanceof Creature) e.owner = "kenta";
        break;
      case "mei": {
        const riku = this.world.resident("riku");
        riku.idle = null;
        if (!e) {
          const F = LAYOUT.field;
          const ball = this.world.spawnProp(def, { x: F.x, z: F.z }, "town");
          this.scenes.startSoccer(ball, [r, riku]);
          if (this.accepted.kenta) void this.world.clock.wait(3).then(() => this.scenes.joinSoccer(this.world.resident("kenta")));
        }
        break;
      }
      case "yui":
        if (!e) {
          const g = this.world.spawnProp(def, { x: r.x, z: r.z, y: 1 }, "town");
          this.scenes.guitarRoutine(r, g);
        }
        break;
      case "sora":
        r.idle = (t) => ({ base: "stand", arms: t % 8 > 6.5 ? "clap" : "rest", expression: "happy" });
        r.heading = Math.PI;
        if (e instanceof Creature) e.owner = "pond";
        break;
      case "ume":
        r.idle = (t) => ({ base: "sit", arms: t % 9 > 7 ? "clap" : "holdBoth", expression: "happy" });
        if (e instanceof Creature) e.owner = "pond";
        break;
    }
  }

  private refreshPicnic(): void {
    this.view.setPicnic(PICNIC_PIECES.map((p) => ({ name: npcDef(p.npc).name.replace(/^(Grandpa|Grandma|Ms\.) /, ""), done: this.records.get(p.npc)?.status === "done" })));
  }

  private addScore(n: number, float = true): void {
    if (n <= 0) return;
    this.score += n;
    this.view.setScore(this.score, true);
    if (float) this.view.floatPoints(n);
  }

  /** A leftover car gets a driver: Mr. Mori now delivers by car. */
  private maybeDriveCar(): void {
    const car = this.world.props.find((p) => p.def.id === "car" && p.leftover && !p.rider && p.area === "town");
    const mori = this.world.resident("mori");
    if (!car || mori.mount || mori.busy || mori.talkingToPlayer || this.mode === "cinematic") return;
    car.leftover = false;
    mori.busy = true;
    void this.world.walkTo(mori, { x: car.x - 1, z: car.z + 1 }).then(() => {
      mori.mount = car;
      car.rider = mori;
      mori.ch.lift = 0.35;
      mori.ch.seat = 0;
      mori.ch.base = "sit";
      mori.busy = false;
      const loop: P[] = [{ x: car.x, z: 8 }, { x: 60, z: 8 }, { x: 60, z: 10 }, { x: -60, z: 10 }, { x: -60, z: 8 }];
      let i = 0;
      mori.routine = () => {
        mori.ch.base = "sit";
        mori.ch.lift = 0.35;
        mori.ch.doArms("hold");
        if (!car.path.length) {
          car.speed = 5;
          car.path = [loop[i]];
          i = (i + 1) % loop.length;
          if (i === 0) i = 1;
        }
      };
    });
  }

  // -------------------------------------------------------------------------
  // The picnic party
  // -------------------------------------------------------------------------

  async party(): Promise<void> {
    this.mode = "cinematic";
    await this.view.banner("Everyone is happy!", "みんな、うれしそう！", 1800);
    await this.view.banner("Picnic Party!", "ピクニックパーティー！", 2200);
    this.view.fade(true);
    await this.world.clock.wait(0.5);
    const pl = this.world.player;
    if (pl.area !== "town") {
      pl.area = "town";
      this.world.setArea("town");
    }
    const Pc = LAYOUT.picnic;
    const blanket = this.world.town.anchors.blanket;
    pl.x = Pc.x - 1;
    pl.z = Pc.z + 3.5;
    pl.heading = Math.PI;
    const place = (id: string, x: number, z: number, heading: number) => {
      const r = this.world.resident(id);
      r.area = "town";
      r.path = [];
      r.x = x;
      r.z = z;
      r.heading = heading;
      return r;
    };
    // Hana and Grandpa bring their favourite (accepted) food to the blanket.
    const hana = place("hana", blanket.x - 0.7, blanket.z + 0.4, Math.PI * 0.85);
    const jiro = place("jiro", blanket.x + 0.8, blanket.z + 0.5, -Math.PI * 0.8);
    hana.idle = null;
    jiro.idle = null;
    hana.setPose("sitGround", "rest", "happy");
    jiro.setPose("sitGround", "rest", "happy");
    for (const id of ["ben", "kato", "mori", "aya"]) {
      const r = this.world.resident(id);
      if (r.mount) continue;
      r.routine = null;
      r.busy = false;
    }
    place("ben", Pc.x + 2.5, Pc.z + 2.5, Math.PI).idle = (t) => ({ base: "stand", arms: t % 4 > 2 ? "clap" : "cheer", expression: "excited" });
    place("kato", Pc.x - 2.5, Pc.z + 2.2, Math.PI * 0.9).idle = (t) => ({ base: "stand", arms: t % 5 > 2.5 ? "clap" : "rest", expression: "happy" });
    if (!this.world.resident("mori").mount) place("mori", Pc.x + 4, Pc.z, -Math.PI / 2).idle = (t) => ({ base: "stand", arms: t % 6 > 3 ? "wave" : "clap", expression: "happy" });
    place("aya", Pc.x - 3.5, Pc.z - 1, Math.PI / 2).idle = (t) => ({ base: "stand", arms: t % 5 > 3 ? "cheer" : "clap", expression: "excited" });
    const rio = this.world.resident("rio");
    rio.idle = (t) => ({ base: "stand", arms: t % 4 > 2 ? "cheer" : "clap", expression: "excited" });
    this.rig.shot(V(Pc.x + 6, 4.5, Pc.z + 8), V(Pc.x + 1.5, 0.6, Pc.z - 0.5), 10);
    this.rig.snap();
    this.view.fade(false);
    sfx.fanfare();
    this.fx.burst("confetti", V(Pc.x + 2, 2.5, Pc.z), 60, 1.6);
    const foodFor = async (r: Resident) => {
      const id = this.accepted[r.id];
      if (!id) return;
      const p = this.world.spawnProp(obj(id), { x: r.x, z: r.z, y: 0.5 }, "town");
      await this.scenes.eat(r, p);
      r.setPose("sitGround", "clap", "excited");
    };
    void foodFor(hana);
    void foodFor(jiro);
    this.rig.orbitAround(V(Pc.x + 2, 0, Pc.z - 0.5), 8, 4.5, 0.16);
    await this.world.clock.wait(7);
    const S = LAYOUT.stage;
    this.rig.shot(V(S.x + 3, 3.4, S.z + 8), V(S.x, 1.4, S.z), 1.5);
    await this.world.clock.wait(4.5);
    const F = LAYOUT.field;
    this.rig.shot(V(F.x - 4, 7, F.z + 12), V(F.x, 0.5, F.z), 1.5);
    await this.world.clock.wait(4.5);
    const kenta = this.world.resident("kenta");
    const t0 = this.world.clock.t;
    await this.world.clock.until(() => {
      this.rig.shot(V(kenta.x + 4, 3.5, kenta.z + 6), V(kenta.x, 1, kenta.z), 2);
      return this.world.clock.t - t0 > 4;
    }, 6);
    const W = LAYOUT.pond;
    this.rig.shot(V(W.x + 4, 9, W.z + W.rz + 12), V(W.x, 0, W.z + 1), 1.3);
    await this.world.clock.wait(5);
    this.rig.shot(V(Pc.x + 2, 9, Pc.z + 14), V(Pc.x + 2, 0.5, Pc.z - 1), 1.3);
    await this.world.clock.wait(2);
    sfx.fanfare();
    this.fx.burst("confetti", V(Pc.x + 2, 3, Pc.z), 80, 2);
    this.partyDone = true;
    this.save();
    await this.view.banner("Thank you! The town is full of smiles!", `ありがとう！ スコア ${Math.round(this.score)}`, 4200);
    this.afterParty();
    this.mode = "explore";
  }

  /** After the party the gathering stays: friends relax at the picnic. */
  private afterParty(): void {
    const blanket = this.world.town.anchors.blanket;
    for (const id of ["hana", "jiro"]) {
      const r = this.world.resident(id);
      r.area = "town";
      r.x = blanket.x + (id === "hana" ? -0.7 : 0.8);
      r.z = blanket.z + 0.4;
      r.heading = id === "hana" ? Math.PI * 0.85 : -Math.PI * 0.8;
      r.idle = (t) => ({ base: "sitGround", arms: t % 10 > 8 ? "wave" : "rest", expression: "happy" });
    }
    for (const id of ["ben", "kato", "mori", "aya"]) {
      const r = this.world.resident(id);
      if (r.mount) continue;
      r.idle = null;
      this.scenes.startRoute(r);
    }
  }

  // -------------------------------------------------------------------------
  // Journal
  // -------------------------------------------------------------------------

  private openJournal(): void {
    const entries = [];
    for (const [id, rec] of this.records) {
      if (id.startsWith("creature:")) continue;
      const def = npcDef(id);
      const lines = rec.history.filter((h) => h.who !== "drawing").slice(-6).map((h) => (h.who === "player" ? `You: ${h.text}` : h.who === "npc" ? `${def.name}: ${h.text}` : h.text));
      const thumbs = rec.history.filter((h) => h.thumb).map((h) => h.thumb!);
      entries.push({ name: def.name, status: rec.status === "done" ? "Helped! ★" : def.challenge ? "Still needs help" : "Friend", lines, thumbs });
    }
    this.view.journal(entries);
  }

  // -------------------------------------------------------------------------
  // Test and debug API
  // -------------------------------------------------------------------------

  testApi() {
    const game = this;
    const rect = (el: Element | null) => {
      const r = el?.getBoundingClientRect();
      return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null;
    };
    return {
      state() {
        const t = game.talk;
        const info = game.engine.renderer_info;
        return {
          mode: game.mode,
          area: game.world.area,
          player: { x: game.world.player.x, z: game.world.player.z },
          talking: t?.id ?? null,
          canvasOpen: t ? !game.pad.locked : null,
          score: game.score,
          mic: game.speech.state,
          records: Object.fromEntries([...game.records].map(([id, r]) => [id, { status: r.status, unlocked: r.unlocked, points: r.points, wrong: r.wrong, history: r.history.length }])),
          props: game.world.props.map((p) => ({ id: p.def.id, x: p.x, z: p.z, y: p.y, leftover: p.leftover, area: p.area })),
          creatures: game.world.creatures.map((c) => ({ id: c.def.id, x: c.x, z: c.z, owner: c.owner, inWater: c.inWater })),
          residents: Object.fromEntries([...game.world.residents].map(([id, r]) => [id, { x: r.x, z: r.z, area: r.area, base: r.ch.base, arms: r.ch.arms, mount: r.mount?.def.id ?? null }])),
          drawCalls: info.calls,
          triangles: info.triangles,
          fps: game.engine.fps,
          scale: game.engine.scale,
          action: game.action ? game.action.kind : null,
          soccer: Boolean(game.scenes.soccer),
          partyDone: game.partyDone
        };
      },
      rects() {
        return { draw: rect(document.getElementById("drawPanel")), talk: rect(document.getElementById("talkPanel")), pad: rect(game.pad.canvas), make: rect(game.view.makeBtn), mic: rect(game.view.micBtn) };
      },
      /** Screen box (CSS px) of a resident from feet to head top. */
      npcBox(id: string) {
        const r = game.world.residents.get(id);
        if (!r) return null;
        const pts: THREE.Vector3[] = [];
        const top = new THREE.Vector3();
        r.ch.headTop.getWorldPosition(top);
        const feet = r.ch.group.position.clone();
        for (const dx of [-0.25, 0.25]) for (const dz of [-0.25, 0.25]) {
          pts.push(V(feet.x + dx, Math.max(0, feet.y), feet.z + dz), V(top.x + dx, top.y, top.z + dz));
        }
        const s = pts.map((p) => game.project(p));
        return { left: Math.min(...s.map((p) => p.x)), right: Math.max(...s.map((p) => p.x)), top: Math.min(...s.map((p) => p.y)), bottom: Math.max(...s.map((p) => p.y)) };
      },
      /** Fraction of sample points on the resident (feet to head) hidden by scenery from the camera. */
      npcOcclusion(id: string) {
        const r = game.world.residents.get(id);
        if (!r) return 1;
        const cam = game.engine.camera.position.clone();
        const scenery = (game.world.area === "house" ? game.world.house.group : game.world.town.group).children.filter((o) => o instanceof THREE.Mesh);
        const top = new THREE.Vector3();
        r.ch.headTop.getWorldPosition(top);
        const feetY = r.ch.group.position.y;
        let hidden = 0;
        const n = 6;
        for (let i = 0; i < n; i++) {
          const p = V(r.x, feetY + 0.15 + ((top.y - feetY - 0.2) * i) / (n - 1), r.z);
          const dir = p.clone().sub(cam);
          const dist = dir.length();
          const ray = new THREE.Raycaster(cam, dir.normalize(), 0.05, dist - 0.3);
          if (ray.intersectObjects(scenery, false).length) hidden++;
        }
        return hidden / n;
      },
      teleport(x: number, z: number, area: "town" | "house" = "town") {
        const pl = game.world.player;
        pl.area = area;
        game.world.setArea(area);
        game.rig.followOffset.set(0, area === "house" ? 7.2 : 10.5, area === "house" ? 8.2 : 12.5);
        pl.x = x;
        pl.z = z;
        pl.path = [];
        game.rig.follow(V(x, 0, z), true);
      },
      goTo(id: string) {
        const r = game.world.residents.get(id);
        if (!r) return false;
        const a = r.heading;
        this.teleport(r.x + Math.sin(a) * 1.5, r.z + Math.cos(a) * 1.5, r.area);
        return true;
      },
      talk(id: string) {
        const r = game.world.residents.get(id);
        if (!r || game.mode !== "explore") return false;
        void game.startTalk({ resident: r });
        return true;
      },
      talkCreature(objectId: string) {
        const c = game.world.creatures.find((x) => x.def.id === objectId && !x.rider);
        if (!c || game.mode !== "explore") return false;
        this.teleport(c.x + 1.5, c.z + 1.5, c.area);
        void game.startTalk({ creature: c });
        return true;
      },
      say(text: string, via: Via = "typed") {
        game.utter([text], via);
      },
      leave() {
        void game.endTalk();
      },
      fakeSpeech(script: Window["__dmwFakeSpeech"]) {
        window.__dmwFakeSpeech = script;
      },
      setTimeScale(s: number) {
        game.timeScale = s;
      },
      busy() {
        return game.drawingBusy || game.mode === "cinematic";
      },
      /** Largest waveform swing seen over `ms` (the fake test microphone beeps once a second). */
      async micWave(ms = 2500) {
        let range = 0;
        const end = performance.now() + ms;
        while (performance.now() < end) {
          const w = game.speech.meter.wave();
          if (w) {
            let min = 255, max = 0;
            for (const v of w) {
              min = Math.min(min, v);
              max = Math.max(max, v);
            }
            range = Math.max(range, max - min);
          }
          await new Promise((r) => setTimeout(r, 30));
        }
        return range;
      },
      party() {
        void game.party();
      },
      /** Recognise what is on the canvas now (diagnostics). */
      identifyPad() {
        if (!game.recognizer) return null;
        const rec = game.recognizer.recognize(game.pad.strokes);
        return { identity: identify(rec, game.canonical), ranked: rec.ranked.slice(0, 5), ink: rec.ink, size: rec.size, points: game.pad.strokes.reduce((a, s) => a + s.length, 0) };
      },
      saveNow() {
        game.save();
      }
    };
  }
}
