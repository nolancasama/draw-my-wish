/**
 * Visual QA page (lineup.html): renders models and poses in fixed views so
 * they can be screenshotted and reviewed. ?view=town|chars|poses|interior|objects|animals
 */
import * as THREE from "three";
import { Engine } from "../world/engine.ts";
import { buildInterior, buildTown } from "../world/town.ts";
import { Character, type Arms, type Base } from "../world/characters.ts";
import { NPCS } from "../data/npcs.ts";
import { LAYOUT } from "../data/layout.ts";
import { OBJECTS } from "../data/objects.ts";
import { Animal, type Motion } from "../world/animals.ts";
import { makeModel } from "../world/models.ts";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "chars";
const engine = new Engine(document.getElementById("c") as HTMLCanvasElement);
const label = document.getElementById("label")!;
label.textContent = view;
const chars: Character[] = [];

async function main() {
  if (view === "town") {
    const town = buildTown();
    engine.scene.add(town.group);
    const [cx, cy, cz, tx, tz] = (params.get("cam") ?? "0,95,40,0,-22").split(",").map(Number);
    engine.camera.position.set(cx, cy, cz);
    engine.camera.lookAt(tx, 0, tz);
    engine.scene.fog = null;
    engine.camera.far = 400;
    engine.camera.updateProjectionMatrix();
    for (const n of NPCS) {
      if (n.place.area !== "town") continue;
      const c = new Character(n.look);
      c.group.position.set(n.place.x, 0, n.place.z);
      c.heading = n.place.facing;
      c.base = n.place.pose === "sit" ? "sit" : n.place.pose === "crouch" ? "crouch" : "stand";
      c.seat = n.place.seat ?? 0.45;
      engine.scene.add(c.group);
      chars.push(c);
    }
  } else if (view === "interior") {
    const room = buildInterior();
    engine.scene.add(room.group);
    const o = LAYOUT.interior.origin;
    engine.camera.position.set(o.x, 8.5, o.z + 10);
    engine.camera.lookAt(o.x, 0, o.z - 0.5);
    for (const n of NPCS.filter((x) => x.place.area === "house")) {
      const c = new Character(n.look);
      c.group.position.set(n.place.x, 0, n.place.z);
      c.heading = n.place.facing;
      c.base = n.place.pose === "sit" ? "sit" : "stand";
      c.seat = n.place.seat ?? 0.45;
      engine.scene.add(c.group);
      chars.push(c);
    }
  } else if (view === "chars" || view === "poses") {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 20).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#8fcf6a" }));
    engine.scene.add(ground);
    const list = view === "chars" ? NPCS : NPCS.slice(0, 1);
    const poses: [Base, Arms, string][] = [
      ["stand", "rest", "neutral"], ["walk", "rest", "happy"], ["sit", "eat", "happy"], ["crouch", "rest", "think"], ["stand", "wave", "happy"],
      ["stand", "cheer", "excited"], ["stand", "fan", "sad"], ["stand", "chin", "think"], ["stand", "rub", "sad"], ["stand", "strum", "happy"],
      ["stand", "hold", "neutral"], ["stand", "hug", "happy"], ["run", "rest", "excited"], ["stand", "read", "neutral"], ["stand", "smell", "happy"]
    ];
    const n = view === "chars" ? list.length : poses.length;
    for (let i = 0; i < n; i++) {
      const def = view === "chars" ? list[i] : NPCS[Number(params.get("who") ?? 0)];
      const c = new Character(def.look);
      c.group.position.set((i - (n - 1) / 2) * 1.1, 0, 0);
      if (view === "poses") {
        const [b, a, e] = poses[i];
        c.base = b;
        c.doArms(a);
        c.setExpression(e as never);
        c.speed = 1.4;
      }
      engine.scene.add(c.group);
      chars.push(c);
    }
    engine.camera.position.set(0, 1.6, view === "chars" ? 11 : 13);
    engine.camera.lookAt(0, 0.8, 0);
  }
  const animals: Animal[] = [];
  if (view === "objects" || view === "animals") {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#8fcf6a" }));
    engine.scene.add(ground);
    const ids = OBJECTS.filter((o) => (view === "animals" ? o.kind === "animal" : o.kind !== "animal")).map((o) => o.id);
    const cols = view === "animals" ? 8 : 9;
    const gap = view === "animals" ? 2.6 : 1.3;
    ids.forEach((id, i) => {
      const x = ((i % cols) - (cols - 1) / 2) * gap;
      const z = Math.floor(i / cols) * gap * 0.95 - (Math.ceil(ids.length / cols) - 1) * gap * 0.45;
      if (view === "animals") {
        const scale = Math.min(1, 1.8 / Math.max(new Animal(id).height, new Animal(id).length * 0.6));
        const a = new Animal(id, scale);
        a.group.position.set(x, 0, z);
        a.heading = 0.6;
        a.motion = (params.get("motion") as Motion) ?? "idle";
        engine.scene.add(a.group);
        animals.push(a);
      } else {
        const mod = makeModel(id);
        const big = Math.max(mod.height, mod.radius * 2);
        mod.root.scale.setScalar(Math.min(1, 1.0 / big) * (big < 0.4 ? 2 : 1));
        mod.root.position.set(x, 0, z);
        mod.root.rotation.y = 0.5;
        engine.scene.add(mod.root);
      }
    });
    const far = view === "animals" ? 26 : 13;
    engine.camera.position.set(0, far * 0.75, far);
    engine.camera.lookAt(0, 0, -1);
  }
  engine.onTick((dt) => {
    for (const c of chars) c.update(dt);
    for (const a of animals) a.update(dt);
  });
  engine.start();
  (window as unknown as { __ready: boolean }).__ready = true;
}

void main();
