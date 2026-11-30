/**
 * Lightweight particles (one THREE.Points per burst, shared textures):
 * magic sparkles, poofs, hearts, music notes, crumbs, splashes, confetti.
 */
import * as THREE from "three";

type Kind = "sparkle" | "poof" | "heart" | "note" | "crumb" | "splash" | "confetti" | "star";

function texture(draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let TEX: Record<string, THREE.Texture> | null = null;
function textures(): Record<string, THREE.Texture> {
  if (TEX) return TEX;
  TEX = {
    dot: texture((g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      r.addColorStop(0, "rgba(255,255,255,1)");
      r.addColorStop(0.4, "rgba(255,255,255,0.8)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }),
    star: texture((g) => {
      g.fillStyle = "#ffffff";
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 12 : 30;
        g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
      }
      g.fill();
    }),
    heart: texture((g) => {
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.moveTo(32, 54);
      g.bezierCurveTo(4, 34, 10, 6, 32, 20);
      g.bezierCurveTo(54, 6, 60, 34, 32, 54);
      g.fill();
    }),
    note: texture((g) => {
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(22, 46, 11, 8, -0.4, 0, Math.PI * 2);
      g.fill();
      g.fillRect(30, 10, 5, 38);
      g.fillRect(30, 10, 20, 6);
    }),
    puff: texture((g) => {
      const r = g.createRadialGradient(32, 32, 4, 32, 32, 30);
      r.addColorStop(0, "rgba(255,255,255,0.95)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.beginPath();
      g.arc(32, 32, 30, 0, Math.PI * 2);
      g.fill();
    })
  };
  return TEX;
}

interface Burst {
  points: THREE.Points;
  vel: Float32Array;
  life: number;
  age: number;
  gravity: number;
  drag: number;
  spin: boolean;
}

const PALETTE: Record<Kind, string[]> = {
  sparkle: ["#fff6a8", "#ffd1f2", "#b8f0ff", "#ffffff"],
  star: ["#ffe066", "#ffffff"],
  poof: ["#ffffff", "#f2f2f2"],
  heart: ["#ff6b8b", "#ff8fab"],
  note: ["#6c5ce7", "#e84393", "#0984e3", "#00b894"],
  crumb: ["#d9a05b", "#f3d38a"],
  splash: ["#d7f3ff", "#ffffff"],
  confetti: ["#ff6b6b", "#ffd23f", "#4fc3f7", "#81c784", "#ba68c8"]
};

export class Effects {
  readonly group = new THREE.Group();
  private bursts: Burst[] = [];

  burst(kind: Kind, at: THREE.Vector3, count = 20, spread = 1): void {
    const tex = textures();
    const map = kind === "heart" ? tex.heart : kind === "note" ? tex.note : kind === "poof" || kind === "splash" ? tex.puff : kind === "star" || kind === "sparkle" ? tex.star : tex.dot;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const c = new THREE.Color();
    const pal = PALETTE[kind];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = at.x + (Math.random() - 0.5) * 0.2 * spread;
      pos[i * 3 + 1] = at.y + (Math.random() - 0.5) * 0.2 * spread;
      pos[i * 3 + 2] = at.z + (Math.random() - 0.5) * 0.2 * spread;
      const a = Math.random() * Math.PI * 2;
      const up = kind === "note" || kind === "heart" ? 0.8 + Math.random() * 0.6 : kind === "crumb" ? Math.random() * 0.5 : 1 + Math.random() * 2;
      const out = (kind === "note" || kind === "heart" ? 0.3 : kind === "poof" ? 1.2 : 2) * spread * (0.4 + Math.random());
      vel[i * 3] = Math.cos(a) * out;
      vel[i * 3 + 1] = up * (kind === "confetti" ? 2.5 : 1);
      vel[i * 3 + 2] = Math.sin(a) * out;
      c.set(pal[i % pal.length]);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const size = kind === "poof" ? 0.9 : kind === "note" || kind === "heart" ? 0.35 : kind === "confetti" ? 0.18 : kind === "crumb" ? 0.06 : 0.28;
    const m = new THREE.PointsMaterial({ size: size * spread, map, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, opacity: 1 });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    this.group.add(points);
    const life = kind === "note" || kind === "heart" ? 2.2 : kind === "poof" ? 0.9 : kind === "confetti" ? 3 : 1.3;
    this.bursts.push({ points, vel, life, age: 0, gravity: kind === "confetti" ? 2.5 : kind === "crumb" ? 6 : kind === "splash" ? 5 : kind === "note" || kind === "heart" ? -0.2 : 1.5, drag: kind === "poof" ? 3 : 1, spin: false });
  }

  update(dt: number): void {
    for (let b = this.bursts.length - 1; b >= 0; b--) {
      const burst = this.bursts[b];
      burst.age += dt;
      const p = burst.points.geometry.getAttribute("position") as THREE.BufferAttribute;
      const v = burst.vel;
      const k = Math.exp(-burst.drag * dt);
      for (let i = 0; i < p.count; i++) {
        v[i * 3] *= k;
        v[i * 3 + 2] *= k;
        v[i * 3 + 1] -= burst.gravity * dt;
        p.setXYZ(i, p.getX(i) + v[i * 3] * dt, Math.max(0.02, p.getY(i) + v[i * 3 + 1] * dt), p.getZ(i) + v[i * 3 + 2] * dt);
      }
      p.needsUpdate = true;
      const mat = burst.points.material as THREE.PointsMaterial;
      mat.opacity = Math.max(0, 1 - Math.pow(burst.age / burst.life, 2));
      if (burst.age >= burst.life) {
        burst.points.geometry.dispose();
        mat.dispose();
        burst.points.removeFromParent();
        this.bursts.splice(b, 1);
      }
    }
  }

  get count(): number {
    return this.bursts.length;
  }
}
