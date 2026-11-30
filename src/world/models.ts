/**
 * 3D models for every non-animal library object, built from primitives.
 * Sizes are slightly exaggerated so food and toys read clearly on screen.
 * Each model's origin is at its base; `grip` is where a hand holds it.
 */
import * as THREE from "three";
import { MAT, Mesher, shade } from "./mesher.ts";

export interface Model {
  root: THREE.Group;
  /** Animated sub-parts (wheels, scoop, liquid, sail...). */
  parts: Record<string, THREE.Object3D>;
  /** Local anchor points (grip, saddle, pedals, handlebar...). */
  anchors: Record<string, THREE.Vector3>;
  height: number;
  radius: number;
}

function model(m: Mesher, height: number, radius: number, anchors: Record<string, THREE.Vector3> = {}): Model {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(m.build(), MAT.solid));
  return { root, parts: {}, anchors, height, radius };
}

function part(target: Model, name: string, m: Mesher, at = new THREE.Vector3()): THREE.Mesh {
  const mesh = new THREE.Mesh(m.build(), MAT.solid);
  mesh.position.copy(at);
  target.root.add(mesh);
  target.parts[name] = mesh;
  return mesh;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Sphere with a vertex colour function (stripes, patches). */
function paintedSphere(m: Mesher, r: number, color: string, at: Parameters<Mesher["add"]>[2], paint: (x: number, y: number, z: number, c: THREE.Color) => void, w = 12, h = 9): void {
  m.add(new THREE.SphereGeometry(r, w, h), color, at, paint);
}

const BUILDERS: Record<string, () => Model> = {
  apple() {
    const m = new Mesher();
    m.sphere(0.13, "#e0342f", { y: 0.12, sy: 0.92 }, 10, 8);
    m.cyl(0.012, 0.012, 0.07, 4, "#6b4226", { y: 0.25 });
    m.add(new THREE.SphereGeometry(0.05, 5, 3), "#4caf50", { x: 0.04, y: 0.26, sx: 1, sy: 0.25, sz: 0.5, rz: -0.5 });
    return model(m, 0.28, 0.13, { grip: V(0, 0.12, 0) });
  },
  banana() {
    const m = new Mesher();
    for (let i = 0; i < 7; i++) {
      const a = -0.9 + (i / 6) * 1.8;
      const r = 0.045 * (1 - Math.abs(a) * 0.35);
      m.sphere(r, "#ffd93b", { x: Math.sin(a) * 0.2, y: 0.08 + (1 - Math.cos(a)) * 0.17, sy: 1.2 }, 7, 5);
    }
    m.cyl(0.015, 0.02, 0.05, 5, "#6b5020", { x: Math.sin(-1.05) * 0.2, y: 0.08 + (1 - Math.cos(1.05)) * 0.17 });
    const mod = model(m, 0.35, 0.22, { grip: V(-0.15, 0.15, 0) });
    const peel = new Mesher();
    for (let k = 0; k < 3; k++) peel.box(0.05, 0.12, 0.012, "#ffd93b", { x: Math.cos((k * Math.PI * 2) / 3) * 0.04, y: 0.05, z: Math.sin((k * Math.PI * 2) / 3) * 0.04, ry: (k * Math.PI * 2) / 3, rz: 0.6 });
    peel.sphere(0.04, "#fff7d6", { y: 0.1 }, 6, 4);
    const p = part(mod, "peel", peel, V(Math.sin(0.9) * 0.2, 0.08 + (1 - Math.cos(0.9)) * 0.17, 0));
    p.visible = false;
    return mod;
  },
  grapes() {
    const m = new Mesher();
    const rows = [5, 4, 3, 2, 1];
    rows.forEach((n, row) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + row;
        const rr = n === 1 ? 0 : 0.05 + n * 0.008;
        m.sphere(0.045, row % 2 ? "#7b3fa0" : "#8e4bb8", { x: Math.cos(a) * rr, y: 0.3 - row * 0.06, z: Math.sin(a) * rr }, 6, 5);
      }
    });
    m.cyl(0.01, 0.012, 0.08, 4, "#6b4226", { y: 0.36 });
    m.add(new THREE.SphereGeometry(0.06, 5, 3), "#4caf50", { x: 0.05, y: 0.36, sy: 0.2 });
    return model(m, 0.4, 0.12, { grip: V(0, 0.33, 0) });
  },
  strawberry() {
    const m = new Mesher();
    m.cone(0.11, 0.2, 9, "#e8333a", { y: 0.1, rx: Math.PI });
    m.sphere(0.105, "#e8333a", { y: 0.19, sy: 0.45 }, 9, 5);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, y = 0.06 + (i % 4) * 0.035, rr = 0.03 + (y / 0.2) * 0.07;
      m.sphere(0.009, "#ffe066", { x: Math.cos(a) * rr, y, z: Math.sin(a) * rr }, 3, 2);
    }
    for (let i = 0; i < 5; i++) m.cone(0.03, 0.08, 3, "#3f9b3a", { x: Math.cos(i * 1.26) * 0.05, y: 0.23, z: Math.sin(i * 1.26) * 0.05, rx: Math.sin(i * 1.26) * 1.3, rz: -Math.cos(i * 1.26) * 1.3 });
    return model(m, 0.27, 0.11, { grip: V(0, 0.12, 0) });
  },
  pear() {
    const m = new Mesher();
    m.sphere(0.12, "#b5d334", { y: 0.12 }, 10, 8);
    m.sphere(0.08, "#b5d334", { y: 0.24 }, 9, 7);
    m.cyl(0.012, 0.012, 0.07, 4, "#6b4226", { y: 0.34 });
    return model(m, 0.37, 0.12, { grip: V(0, 0.14, 0) });
  },
  pineapple() {
    const m = new Mesher();
    m.add(new THREE.SphereGeometry(0.16, 10, 8), "#f2b33a", { y: 0.22, sy: 1.45 }, (x, y, z, c) => {
      if ((Math.round((Math.atan2(z, x) * 4) / Math.PI) + Math.round(y * 20)) % 2) c.offsetHSL(0, 0, -0.08);
    });
    for (let i = 0; i < 7; i++) m.cone(0.04, 0.22, 3, "#3f9b3a", { x: Math.cos(i * 0.9) * 0.03, y: 0.52, z: Math.sin(i * 0.9) * 0.03, rx: Math.sin(i * 0.9) * 0.5, rz: -Math.cos(i * 0.9) * 0.5 });
    return model(m, 0.65, 0.16, { grip: V(0, 0.22, 0) });
  },
  watermelon() {
    const m = new Mesher();
    paintedSphere(m, 0.3, "#3f9b3a", { y: 0.28, sx: 1.15 }, (x, _y, z, c) => {
      if (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 14) % 2) c.set("#2a6e2b");
    }, 14, 10);
    const mod = model(m, 0.58, 0.35, { grip: V(0, 0.28, 0) });
    const slice = new Mesher();
    slice.add(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 10, 1, false, 0, Math.PI), "#e94a4a", { rx: Math.PI / 2 });
    slice.add(new THREE.TorusGeometry(0.185, 0.025, 4, 10, Math.PI), "#3f9b3a", { rz: Math.PI });
    for (let i = 0; i < 6; i++) slice.sphere(0.012, "#222222", { x: Math.cos(0.4 + i * 0.4) * 0.1, y: -Math.sin(0.4 + i * 0.4) * 0.09, z: 0.028 }, 3, 2);
    const p = part(mod, "slice", slice, V(0, 0.3, 0));
    p.visible = false;
    return mod;
  },
  carrot() {
    const m = new Mesher();
    m.add(new THREE.ConeGeometry(0.07, 0.36, 8), "#f28c28", { y: 0.18, rx: Math.PI }, (_x, y, _z, c) => {
      if (Math.round(y * 30) % 4 === 0) c.offsetHSL(0, 0, -0.06);
    });
    for (let i = 0; i < 4; i++) m.cone(0.025, 0.16, 3, "#3f9b3a", { x: (i - 1.5) * 0.02, y: 0.42, rz: (i - 1.5) * 0.3 });
    const mod = model(m, 0.5, 0.08, { grip: V(0, 0.28, 0) });
    return mod;
  },
  broccoli() {
    const m = new Mesher();
    m.cyl(0.035, 0.05, 0.16, 6, "#8bc34a", { y: 0.08 });
    for (let i = 0; i < 3; i++) m.cyl(0.02, 0.025, 0.1, 5, "#8bc34a", { x: (i - 1) * 0.05, y: 0.19, rz: (1 - i) * 0.5 });
    const florets: [number, number, number, number][] = [[0, 0.27, 0, 0.09], [-0.08, 0.24, 0.02, 0.07], [0.08, 0.24, -0.01, 0.07], [0.02, 0.24, 0.08, 0.065], [-0.02, 0.24, -0.08, 0.065], [0.05, 0.31, 0.03, 0.06], [-0.05, 0.31, -0.02, 0.06]];
    for (const [x, y, z, r] of florets) m.ico(r, "#2e8b3a", { x, y, z }, 1);
    return model(m, 0.37, 0.15, { grip: V(0, 0.1, 0) });
  },
  potato() {
    const m = new Mesher();
    m.add(new THREE.IcosahedronGeometry(0.12, 1), "#b98a57", { y: 0.1, sx: 1.3, sy: 0.85 }, (x, y, z, c) => {
      if (Math.sin(x * 70 + z * 50 + y * 30) > 0.85) c.set("#7b5a36");
    });
    return model(m, 0.2, 0.15, { grip: V(0, 0.1, 0) });
  },
  onion() {
    const m = new Mesher();
    m.sphere(0.12, "#c98d4a", { y: 0.12 }, 10, 8);
    m.cone(0.05, 0.12, 6, "#c98d4a", { y: 0.27 });
    m.cyl(0.01, 0.01, 0.05, 4, "#4caf50", { y: 0.35 });
    return model(m, 0.36, 0.12, { grip: V(0, 0.12, 0) });
  },
  mushroom() {
    const m = new Mesher();
    m.cyl(0.05, 0.06, 0.16, 7, "#f3ead7", { y: 0.08 });
    m.add(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#a0623b", { y: 0.15 });
    for (let i = 0; i < 5; i++) m.sphere(0.02, "#f3ead7", { x: Math.cos(i * 1.3) * 0.09, y: 0.25, z: Math.sin(i * 1.3) * 0.09, sy: 0.4 }, 4, 3);
    return model(m, 0.3, 0.15, { grip: V(0, 0.08, 0) });
  },
  peas() {
    const m = new Mesher();
    m.add(new THREE.SphereGeometry(0.06, 8, 6), "#5fae3c", { y: 0.06, sx: 3.2, sy: 0.75 });
    for (let i = 0; i < 5; i++) m.sphere(0.035, "#7cd34b", { x: -0.14 + i * 0.07, y: 0.09 }, 6, 5);
    return model(m, 0.14, 0.2, { grip: V(0, 0.07, 0) });
  },
  bread() {
    const m = new Mesher();
    m.box(0.36, 0.1, 0.18, "#c98d4a", { y: 0.05 });
    m.add(new THREE.CylinderGeometry(0.09, 0.09, 0.36, 10, 1, false, 0, Math.PI), "#b5763a", { y: 0.1, rz: Math.PI / 2 });
    for (let i = 0; i < 3; i++) m.box(0.025, 0.02, 0.14, "#f0d29b", { x: -0.1 + i * 0.1, y: 0.19, rz: 0.4 });
    return model(m, 0.2, 0.18, { grip: V(0, 0.1, 0) });
  },
  cake() {
    const m = new Mesher();
    m.cyl(0.24, 0.24, 0.12, 14, "#fffaf0", { y: 0.06 });
    m.cyl(0.245, 0.245, 0.03, 14, "#f7b6c2", { y: 0.12 });
    m.cyl(0.24, 0.24, 0.1, 14, "#fffaf0", { y: 0.18 });
    for (let i = 0; i < 6; i++) m.cone(0.035, 0.06, 6, "#e8333a", { x: Math.cos(i * 1.05) * 0.16, y: 0.26, z: Math.sin(i * 1.05) * 0.16 });
    m.cyl(0.28, 0.28, 0.02, 16, "#ffffff", { y: 0.0 });
    const mod = model(m, 0.3, 0.28, { grip: V(0, 0.1, 0) });
    const slice = new Mesher();
    slice.add(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 6, 1, false, 0, Math.PI / 3.5), "#fffaf0", { y: 0.1 });
    slice.cone(0.03, 0.05, 6, "#e8333a", { x: 0.05, y: 0.22, z: 0.08 });
    const p = part(mod, "slice", slice, V(0, 0.05, 0));
    p.visible = false;
    return mod;
  },
  cookie() {
    const m = new Mesher();
    m.cyl(0.12, 0.12, 0.03, 12, "#c98d4a", { y: 0.015 });
    for (let i = 0; i < 6; i++) m.sphere(0.018, "#5a3420", { x: Math.cos(i * 1.1) * 0.07, y: 0.032, z: Math.sin(i * 1.1) * 0.07, sy: 0.5 }, 4, 3);
    return model(m, 0.05, 0.12, { grip: V(0, 0.015, 0) });
  },
  donut() {
    const m = new Mesher();
    m.torus(0.09, 0.05, "#d29a5b", { y: 0.05, rx: Math.PI / 2 }, 8, 14);
    m.add(new THREE.TorusGeometry(0.09, 0.05, 6, 14, Math.PI * 2), "#f48fb1", { y: 0.068, rx: Math.PI / 2, sz: 0.7 });
    const sprinkle = ["#ffffff", "#64b5f6", "#ffd54f", "#81c784"];
    for (let i = 0; i < 10; i++) m.box(0.025, 0.008, 0.008, sprinkle[i % 4], { x: Math.cos(i * 0.63) * 0.09, y: 0.1, z: Math.sin(i * 0.63) * 0.09, ry: i });
    return model(m, 0.12, 0.14, { grip: V(0, 0.05, 0) });
  },
  "ice cream"() {
    const m = new Mesher();
    m.add(new THREE.ConeGeometry(0.075, 0.24, 10), "#e3b26b", { y: 0.12, rx: Math.PI }, (x, y, _z, c) => {
      if (Math.round((x + y) * 40) % 2) c.offsetHSL(0, 0, -0.07);
    });
    const mod = model(m, 0.4, 0.09, { grip: V(0, 0.1, 0) });
    const scoop = new Mesher();
    scoop.sphere(0.09, "#fbe7ef", { y: 0 }, 10, 8);
    scoop.sphere(0.07, "#f8bbd0", { y: 0.09 }, 9, 7);
    scoop.cone(0.02, 0.04, 6, "#e8333a", { y: 0.17 });
    part(mod, "scoop", scoop, V(0, 0.26, 0));
    return mod;
  },
  pizza() {
    const m = new Mesher();
    m.cyl(0.3, 0.3, 0.03, 16, "#e9b45a", { y: 0.015 });
    m.cyl(0.27, 0.27, 0.035, 16, "#f6d36b", { y: 0.02 });
    for (let i = 0; i < 7; i++) m.cyl(0.04, 0.04, 0.04, 8, "#c0392b", { x: Math.cos(i * 0.9) * 0.16, y: 0.022, z: Math.sin(i * 0.9) * 0.16 });
    const mod = model(m, 0.05, 0.3, { grip: V(0, 0.02, 0) });
    const slice = new Mesher();
    slice.add(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 6, 1, false, 0, Math.PI / 4), "#f6d36b", {});
    slice.cyl(0.03, 0.03, 0.035, 6, "#c0392b", { x: 0.06, z: 0.1 });
    const p = part(mod, "slice", slice, V(0, 0.03, 0));
    p.visible = false;
    return mod;
  },
  hamburger() {
    const m = new Mesher();
    m.cyl(0.14, 0.13, 0.05, 12, "#d9a05b", { y: 0.025 });
    m.cyl(0.15, 0.15, 0.05, 12, "#6b3a22", { y: 0.075 });
    m.box(0.27, 0.012, 0.27, "#ffcf3f", { y: 0.105, ry: 0.4 });
    m.cyl(0.16, 0.16, 0.018, 12, "#5ebd45", { y: 0.115 });
    m.add(new THREE.SphereGeometry(0.145, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#e3a64f", { y: 0.12, sy: 0.75 });
    for (let i = 0; i < 6; i++) m.sphere(0.01, "#fff2cc", { x: Math.cos(i) * 0.07, y: 0.2, z: Math.sin(i) * 0.07, sy: 0.5 }, 3, 2);
    return model(m, 0.23, 0.15, { grip: V(0, 0.11, 0) });
  },
  "hot dog"() {
    const m = new Mesher();
    m.add(new THREE.CapsuleGeometry(0.06, 0.26, 4, 8), "#e3a64f", { y: 0.06, rz: Math.PI / 2, sy: 1, sz: 1.2 });
    m.add(new THREE.CapsuleGeometry(0.035, 0.3, 4, 8), "#b5432c", { y: 0.11, rz: Math.PI / 2 });
    for (let i = 0; i < 6; i++) m.box(0.05, 0.012, 0.015, "#ffd23f", { x: -0.13 + i * 0.052, y: 0.15, ry: i % 2 ? 0.5 : -0.5 });
    return model(m, 0.17, 0.2, { grip: V(0, 0.08, 0) });
  },
  sandwich() {
    const m = new Mesher();
    const tri: [number, number][] = [[-0.15, -0.1], [0.15, -0.1], [-0.15, 0.15]];
    m.flat(tri, "#fff6e0", { y: 0 }, 0.04);
    m.flat(tri, "#5ebd45", { y: 0.04, sx: 1.05, sz: 1.05 }, 0.015);
    m.flat(tri, "#f4a3a3", { y: 0.055 }, 0.02);
    m.flat(tri, "#fff6e0", { y: 0.075 }, 0.04);
    return model(m, 0.12, 0.18, { grip: V(0, 0.06, 0) });
  },
  lollipop() {
    const m = new Mesher();
    m.cyl(0.008, 0.008, 0.25, 5, "#ffffff", { y: 0.125 });
    m.add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 16), "#ff6fa1", { y: 0.33, rx: Math.PI / 2 }, (x, _y, z, c) => {
      if (Math.floor(Math.hypot(x, z) * 60 + Math.atan2(z, x) * 1.5) % 2) c.set("#fff0f6");
    });
    return model(m, 0.43, 0.1, { grip: V(0, 0.05, 0) });
  },
  juice() {
    const m = new Mesher();
    m.add(new THREE.CylinderGeometry(0.085, 0.065, 0.22, 12, 1, true), "#e0f4ff", { y: 0.11 });
    m.cyl(0.066, 0.066, 0.01, 12, "#cfe9f7", { y: 0.005 });
    m.cyl(0.005, 0.005, 0.28, 4, "#ff5d8f", { x: 0.03, y: 0.2, rz: 0.2 });
    const mod = model(m, 0.25, 0.09, { grip: V(0, 0.1, 0) });
    const liquid = new Mesher();
    liquid.cyl(0.078, 0.064, 0.18, 12, "#ffa726", { y: 0.09 });
    const l = part(mod, "liquid", liquid, V(0, 0.005, 0));
    l.scale.set(1, 1, 1);
    return mod;
  },
  bicycle() {
    const m = new Mesher();
    const red = "#e8473f";
    const tube = (x0: number, y0: number, x1: number, y1: number, r = 0.022) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      m.cyl(r, r, len, 5, red, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rz: Math.atan2(x1 - x0, y1 - y0) * -1 });
    };
    const rw = -0.48, fw = 0.48, wy = 0.32;
    tube(rw, wy, -0.02, 0.36);
    tube(-0.02, 0.36, 0.38, 0.72);
    tube(-0.02, 0.36, -0.12, 0.78);
    tube(-0.12, 0.74, 0.38, 0.72);
    tube(rw, wy, -0.12, 0.74);
    tube(0.38, 0.72, fw, wy);
    tube(0.38, 0.72, 0.36, 0.95, 0.02);
    m.cyl(0.014, 0.014, 0.5, 5, "#333333", { x: 0.35, y: 0.95, rx: Math.PI / 2 });
    m.box(0.22, 0.05, 0.12, "#333333", { x: -0.14, y: 0.8 });
    const mod = model(m, 1.0, 0.8, {
      saddle: V(-0.14, 0.82, 0),
      handleL: V(0.33, 0.95, 0.2),
      handleR: V(0.33, 0.95, -0.2),
      crank: V(-0.02, 0.36, 0)
    });
    for (const [name, x] of [["wheelR", rw], ["wheelF", fw]] as const) {
      const w = new Mesher();
      w.torus(0.3, 0.035, "#2b2b2b", {}, 5, 16);
      for (let i = 0; i < 4; i++) w.box(0.58, 0.012, 0.012, "#bdbdbd", { rz: (i * Math.PI) / 4 });
      w.cyl(0.04, 0.04, 0.06, 6, "#999999", { rx: Math.PI / 2 });
      part(mod, name, w, V(x, wy, 0));
    }
    const crank = new Mesher();
    crank.box(0.03, 0.3, 0.03, "#555555");
    crank.box(0.1, 0.03, 0.06, "#222222", { y: 0.15, z: 0.08 });
    crank.box(0.1, 0.03, 0.06, "#222222", { y: -0.15, z: -0.08 });
    part(mod, "crank", crank, V(-0.02, 0.36, 0));
    return mod;
  },
  skateboard() {
    const m = new Mesher();
    m.box(0.8, 0.04, 0.24, "#3d8bd9", { y: 0.12 });
    m.box(0.12, 0.04, 0.24, "#3d8bd9", { x: 0.44, y: 0.15, rz: 0.4 });
    m.box(0.12, 0.04, 0.24, "#3d8bd9", { x: -0.44, y: 0.15, rz: -0.4 });
    m.box(0.6, 0.005, 0.2, "#2b2b2b", { y: 0.142 });
    for (const x of [-0.28, 0.28]) {
      m.box(0.06, 0.04, 0.2, "#9aa3ad", { x, y: 0.08 });
      for (const z of [-0.11, 0.11]) m.cyl(0.04, 0.04, 0.04, 8, "#fff2a8", { x, y: 0.04, z, rx: Math.PI / 2 });
    }
    return model(m, 0.18, 0.5, { deck: V(0, 0.14, 0) });
  },
  car() {
    const m = new Mesher();
    m.box(2.6, 0.55, 1.35, "#e8473f", { y: 0.55 });
    m.box(1.5, 0.5, 1.25, "#e8473f", { x: -0.15, y: 1.07 });
    m.box(1.38, 0.38, 1.27, "#bfe6ff", { x: -0.15, y: 1.08 });
    m.box(0.06, 0.38, 1.27, "#e8473f", { x: -0.15, y: 1.08 });
    for (const z of [-0.5, 0.5]) {
      m.box(0.05, 0.14, 0.24, "#fff6c2", { x: 1.3, y: 0.6, z });
      m.box(0.05, 0.12, 0.22, "#d32f2f", { x: -1.3, y: 0.6, z });
    }
    const mod = model(m, 1.35, 1.4, { seat: V(0.1, 0.55, 0.3) });
    for (const [x, z] of [[0.85, 0.68], [0.85, -0.68], [-0.85, 0.68], [-0.85, -0.68]]) {
      const w = new Mesher();
      w.cyl(0.3, 0.3, 0.22, 12, "#2b2b2b", { rx: Math.PI / 2 });
      w.cyl(0.15, 0.15, 0.23, 8, "#c0c6cf", { rx: Math.PI / 2 });
      part(mod, `wheel${x}${z}`, w, V(x, 0.3, z));
    }
    return mod;
  },
  sailboat() {
    const m = new Mesher();
    m.add(new THREE.CylinderGeometry(0.5, 0.5, 2.0, 10, 1, false, Math.PI / 2, Math.PI), "#ffffff", { y: 0.35, rz: Math.PI / 2, sy: 1, sz: 0.55 });
    m.box(2.0, 0.06, 1.0, "#b07a4f", { y: 0.35 });
    m.box(2.02, 0.12, 0.08, "#3d8bd9", { y: 0.2, z: 0.5 });
    m.box(2.02, 0.12, 0.08, "#3d8bd9", { y: 0.2, z: -0.5 });
    m.cyl(0.04, 0.05, 2.4, 6, "#8a5a33", { x: 0.1, y: 1.5 });
    const mod = model(m, 2.7, 1.1, { seat: V(-0.6, 0.38, 0) });
    const sail = new Mesher();
    sail.flat([[0, 0], [1.1, 0], [0, 1.9]], "#fff7e6", { rx: Math.PI / 2 });
    sail.flat([[0, 0], [1.1, 0], [0, 1.9]], "#fff7e6", { rx: -Math.PI / 2, sz: -1 });
    part(mod, "sail", sail, V(0.15, 0.6, 0));
    return mod;
  },
  "soccer ball"() {
    const m = new Mesher();
    const g = new THREE.IcosahedronGeometry(0.16, 1);
    const pos = g.getAttribute("position");
    const colors: string[] = [];
    for (let i = 0; i < pos.count; i += 3) {
      const cx = pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2);
      const cy = pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2);
      const cz = pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2);
      const n = new THREE.Vector3(cx, cy, cz).normalize();
      const dark = [[0, 1, 1.618], [0, -1, 1.618], [0, 1, -1.618], [0, -1, -1.618], [1, 1.618, 0], [-1, 1.618, 0], [1, -1.618, 0], [-1, -1.618, 0], [1.618, 0, 1], [-1.618, 0, 1], [1.618, 0, -1], [-1.618, 0, -1]]
        .some(([x, y, z]) => n.dot(new THREE.Vector3(x, y, z).normalize()) > 0.93);
      colors.push(dark ? "#222222" : "#ffffff");
    }
    let tri = 0;
    m.add(g, "#ffffff", { y: 0.16 }, (_x, _y, _z, c) => {
      c.set(colors[Math.floor(tri++ / 3)]);
    });
    return model(m, 0.32, 0.16, { grip: V(0, 0.16, 0) });
  },
  basketball() {
    const m = new Mesher();
    m.sphere(0.17, "#f2792b", { y: 0.17 }, 12, 9);
    m.torus(0.172, 0.006, "#2b2b2b", { y: 0.17 }, 3, 16);
    m.torus(0.172, 0.006, "#2b2b2b", { y: 0.17, ry: Math.PI / 2 }, 3, 16);
    m.torus(0.172, 0.006, "#2b2b2b", { y: 0.17, rx: Math.PI / 2 }, 3, 16);
    return model(m, 0.34, 0.17, { grip: V(0, 0.17, 0) });
  },
  baseball() {
    const m = new Mesher();
    m.sphere(0.1, "#fbfbf5", { y: 0.1 }, 10, 8);
    m.torus(0.1, 0.008, "#d32f2f", { y: 0.1, ry: 0.6, rx: 0.5 }, 3, 14, Math.PI * 1.2);
    m.torus(0.1, 0.008, "#d32f2f", { y: 0.1, ry: -2.4, rx: -0.5 }, 3, 14, Math.PI * 1.2);
    return model(m, 0.2, 0.1, { grip: V(0, 0.1, 0) });
  },
  bat() {
    const m = new Mesher();
    m.cyl(0.055, 0.022, 0.75, 8, "#c98d4a", { y: 0.4 });
    m.cyl(0.03, 0.03, 0.03, 8, "#8a5a33", { y: 0.02 });
    return model(m, 0.8, 0.06, { grip: V(0, 0.1, 0) });
  },
  racket() {
    const m = new Mesher();
    m.cyl(0.02, 0.022, 0.28, 6, "#333333", { y: 0.14 });
    m.add(new THREE.TorusGeometry(0.14, 0.015, 4, 16), "#e8473f", { y: 0.44, sy: 1.25 });
    for (let i = -3; i <= 3; i++) {
      m.box(0.004, 0.32, 0.004, "#f5f5f5", { x: i * 0.035, y: 0.44 });
      m.box(0.26, 0.004, 0.004, "#f5f5f5", { y: 0.44 + i * 0.04 });
    }
    return model(m, 0.62, 0.15, { grip: V(0, 0.08, 0) });
  },
  guitar() {
    const m = new Mesher();
    m.sphere(0.2, "#c8803c", { y: 0.22, sz: 0.35 }, 12, 8);
    m.sphere(0.15, "#c8803c", { y: 0.47, sz: 0.35 }, 10, 8);
    m.add(new THREE.CircleGeometry(0.06, 10), "#3a2416", { y: 0.38, z: 0.072 });
    m.box(0.07, 0.55, 0.04, "#5a3a22", { y: 0.82, z: 0.02 });
    m.box(0.1, 0.14, 0.04, "#3a2416", { y: 1.14, z: 0.02 });
    m.box(0.12, 0.03, 0.03, "#3a2416", { y: 0.15, z: 0.07 });
    for (let i = 0; i < 6; i++) m.box(0.004, 0.95, 0.004, "#eeeeee", { x: -0.025 + i * 0.01, y: 0.62, z: 0.08 });
    return model(m, 1.2, 0.2, { grip: V(0, 0.82, 0), body: V(0, 0.3, 0) });
  },
  "teddy bear"() {
    const m = new Mesher();
    const b = "#a8743f";
    m.sphere(0.14, b, { y: 0.17, sy: 1.1 }, 9, 7);
    m.sphere(0.075, "#e7c49a", { y: 0.17, z: 0.1, sy: 1.2 }, 7, 5);
    m.sphere(0.12, b, { y: 0.38 }, 9, 7);
    m.sphere(0.05, "#e7c49a", { y: 0.36, z: 0.1 }, 6, 5);
    m.sphere(0.015, "#2b1a10", { y: 0.38, z: 0.15 }, 4, 3);
    for (const sx of [-1, 1]) {
      m.sphere(0.045, b, { x: sx * 0.09, y: 0.48 }, 6, 5);
      m.sphere(0.014, "#2b1a10", { x: sx * 0.045, y: 0.41, z: 0.11 }, 4, 3);
      m.sphere(0.05, b, { x: sx * 0.15, y: 0.22, sy: 1.5, rz: sx * 0.5 }, 6, 5);
      m.sphere(0.055, b, { x: sx * 0.07, y: 0.05, z: 0.06, sz: 1.4 }, 6, 5);
    }
    m.box(0.12, 0.04, 0.04, "#e8473f", { y: 0.29, z: 0.1 });
    return model(m, 0.53, 0.17, { grip: V(0, 0.25, 0) });
  },
  flower() {
    const m = new Mesher();
    m.cyl(0.012, 0.012, 0.4, 4, "#3f9b3a", { y: 0.2 });
    m.add(new THREE.SphereGeometry(0.05, 5, 3), "#4caf50", { x: 0.04, y: 0.15, sx: 1.2, sy: 0.25, sz: 0.5, rz: 0.5 });
    for (let i = 0; i < 6; i++) m.sphere(0.045, "#ff6b8b", { x: Math.cos(i * 1.05) * 0.055, y: 0.42, z: Math.sin(i * 1.05) * 0.055, sy: 0.5 }, 6, 4);
    m.sphere(0.035, "#ffd23f", { y: 0.43 }, 6, 4);
    return model(m, 0.46, 0.1, { grip: V(0, 0.08, 0) });
  },
  umbrella() {
    const m = new Mesher();
    m.cyl(0.012, 0.012, 0.85, 5, "#555555", { y: 0.42 });
    m.torus(0.04, 0.012, "#8a5a33", { y: 0.02, rx: Math.PI / 2 }, 4, 8, Math.PI);
    const mod = model(m, 1.0, 0.45, { grip: V(0, 0.1, 0) });
    const canopy = new Mesher();
    canopy.add(new THREE.ConeGeometry(0.55, 0.28, 8, 1, true), "#3d8bd9", {}, (x, _y, z, c) => {
      if (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8 + 0.5) % 2) c.set("#ffffff");
    });
    canopy.add(new THREE.ConeGeometry(0.55, 0.28, 8, 1, true).scale(1, -1, 1), "#2f6fae", {});
    part(mod, "canopy", canopy, V(0, 0.75, 0));
    return mod;
  },
  hat() {
    const m = new Mesher();
    m.cyl(0.26, 0.26, 0.02, 14, "#3d6fd9", { y: 0.01 });
    m.cyl(0.15, 0.17, 0.18, 12, "#3d6fd9", { y: 0.1 });
    m.cyl(0.172, 0.172, 0.045, 12, "#ffd23f", { y: 0.04 });
    return model(m, 0.2, 0.26, { grip: V(0, 0.1, 0) });
  },
  crown() {
    const m = new Mesher();
    m.add(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 14, 1, true), "#f4c430", { y: 0.05 });
    for (let i = 0; i < 6; i++) {
      m.cone(0.045, 0.12, 4, "#f4c430", { x: Math.cos(i * 1.05) * 0.155, y: 0.15, z: Math.sin(i * 1.05) * 0.155 });
      m.sphere(0.02, ["#e53935", "#1e88e5", "#43a047"][i % 3], { x: Math.cos(i * 1.05 + 0.5) * 0.162, y: 0.05, z: Math.sin(i * 1.05 + 0.5) * 0.162 }, 4, 3);
    }
    return model(m, 0.22, 0.17, { grip: V(0, 0.05, 0) });
  },
  book() {
    const m = new Mesher();
    m.box(0.26, 0.06, 0.34, "#3d6fd9", { y: 0.03 });
    m.box(0.24, 0.045, 0.32, "#ffffff", { x: 0.012, y: 0.03 });
    const mod = model(m, 0.06, 0.2, { grip: V(0, 0.03, 0) });
    const open = new Mesher();
    for (const sx of [-1, 1]) {
      open.box(0.25, 0.012, 0.33, "#3d6fd9", { x: sx * 0.13, ry: 0, rz: sx * -0.12 });
      open.box(0.23, 0.02, 0.31, "#ffffff", { x: sx * 0.125, y: 0.015, rz: sx * -0.12 });
    }
    const p = part(mod, "open", open, V(0, 0.03, 0));
    p.visible = false;
    return mod;
  }
};

export function hasModel(id: string): boolean {
  return id in BUILDERS;
}

export function makeModel(id: string): Model {
  const b = BUILDERS[id];
  if (!b) throw new Error(`no model for ${id}`);
  const mod = b();
  mod.root.name = id;
  mod.root.userData.objectId = id;
  return mod;
}

/** Colour variant for things that come in many colours (cars, hats, flowers). */
export function tint(mod: Model, hueShift: number): void {
  mod.root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const c = o.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
      if (!c) return;
      const col = new THREE.Color();
      for (let i = 0; i < c.count; i++) {
        col.setRGB(c.getX(i), c.getY(i), c.getZ(i));
        const hsl = { h: 0, s: 0, l: 0 };
        col.getHSL(hsl);
        if (hsl.s > 0.35) col.setHSL((hsl.h + hueShift) % 1, hsl.s, hsl.l);
        c.setXYZ(i, col.r, col.g, col.b);
      }
      c.needsUpdate = true;
    }
  });
}

export { shade };
