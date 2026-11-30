/**
 * Builds one merged, vertex-coloured, flat-shaded geometry from many simple
 * parts. Everything in the world uses it, so a whole character, animal or
 * town chunk is a single draw call with one shared material.
 *
 * Parts can be bound rigidly to a bone (skinIndex), which turns a merged
 * model into a SkinnedMesh that is posed by rotating bones - no skinning
 * blends, no animation files.
 */
import * as THREE from "three";

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  /** Uniform scale (multiplies sx/sy/sz). */
  s?: number;
}

export interface Range {
  start: number;
  count: number;
}

export class Mesher {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private skin: number[] = [];
  private bones = false;
  /** Bone used by parts added next (rigid binding). */
  bone = 0;

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  /** Add any geometry, transformed and painted one colour (or per-vertex colours via `paint`). */
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: Place = {}, paint?: (x: number, y: number, z: number, c: THREE.Color) => void): Range {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const s = at.s ?? 1;
    _s.set((at.sx ?? 1) * s, (at.sy ?? 1) * s, (at.sz ?? 1) * s);
    _q.setFromEuler(_e.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0));
    _p.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    _m.compose(_p, _q, _s);
    const p = g.getAttribute("position");
    const start = this.vertexCount;
    _c.set(color);
    const base = _c.clone();
    const v = new THREE.Vector3();
    const local = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      local.set(p.getX(i), p.getY(i), p.getZ(i));
      v.copy(local).applyMatrix4(_m);
      this.pos.push(v.x, v.y, v.z);
      const c = paint ? base.clone() : base;
      if (paint) paint(local.x, local.y, local.z, c);
      this.col.push(c.r, c.g, c.b);
      this.skin.push(this.bone);
    }
    // Flat normals per triangle (computed after transform so mirrored scales stay correct).
    for (let i = start * 3; i < this.pos.length; i += 9) {
      const ax = this.pos[i], ay = this.pos[i + 1], az = this.pos[i + 2];
      const bx = this.pos[i + 3], by = this.pos[i + 4], bz = this.pos[i + 5];
      const cx = this.pos[i + 6], cy = this.pos[i + 7], cz = this.pos[i + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const wx = cx - ax, wy = cy - ay, wz = cz - az;
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      this.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    if (g !== geo) g.dispose();
    if (this.bone) this.bones = true;
    return { start, count: this.vertexCount - start };
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, at: Place = {}): Range {
    return this.add(new THREE.BoxGeometry(w, h, d), color, at);
  }

  /** Cylinder standing on its base when `base` (y = bottom), centred otherwise. */
  cyl(rTop: number, rBottom: number, h: number, seg: number, color: THREE.ColorRepresentation, at: Place = {}, base = false): Range {
    const g = new THREE.CylinderGeometry(rTop, rBottom, h, seg);
    if (base) g.translate(0, h / 2, 0);
    return this.add(g, color, at);
  }

  sphere(r: number, color: THREE.ColorRepresentation, at: Place = {}, wSeg = 8, hSeg = 6): Range {
    return this.add(new THREE.SphereGeometry(r, wSeg, hSeg), color, at);
  }

  ico(r: number, color: THREE.ColorRepresentation, at: Place = {}, detail = 0): Range {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, at);
  }

  cone(r: number, h: number, seg: number, color: THREE.ColorRepresentation, at: Place = {}, base = false): Range {
    const g = new THREE.ConeGeometry(r, h, seg);
    if (base) g.translate(0, h / 2, 0);
    return this.add(g, color, at);
  }

  torus(r: number, tube: number, color: THREE.ColorRepresentation, at: Place = {}, radial = 6, tubular = 12, arc = Math.PI * 2): Range {
    return this.add(new THREE.TorusGeometry(r, tube, radial, tubular, arc), color, at);
  }

  /** Flat shape in the XZ plane (y up), from a 2D outline. */
  flat(points: [number, number][], color: THREE.ColorRepresentation, at: Place = {}, depth = 0): Range {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = depth > 0 ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    return this.add(g, color, at);
  }

  /** Recolour a range of vertices already added. */
  recolor(range: Range, color: THREE.ColorRepresentation): void {
    _c.set(color);
    for (let i = range.start; i < range.start + range.count; i++) {
      this.col[i * 3] = _c.r;
      this.col[i * 3 + 1] = _c.g;
      this.col[i * 3 + 2] = _c.b;
    }
  }

  /** Read back a vertex position (for morph targets). */
  position(i: number): THREE.Vector3 {
    return new THREE.Vector3(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (this.bones) {
      const n = this.vertexCount;
      const idx = new Uint16Array(n * 4);
      const w = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        idx[i * 4] = this.skin[i];
        w[i * 4] = 1;
      }
      g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(idx, 4));
      g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(w, 4));
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Shared materials: one flat-shaded vertex-colour material serves almost everything. */
export const MAT = {
  solid: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  /** Faintly glowing (magic effects, highlights). */
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }),
  water: new THREE.MeshLambertMaterial({ color: "#4fb3dd", transparent: true, opacity: 0.82, flatShading: false }),
  shadow: new THREE.MeshBasicMaterial({ color: "#20301c", transparent: true, opacity: 0.22, depthWrite: false })
};

export function solidMesh(m: Mesher): THREE.Mesh {
  const mesh = new THREE.Mesh(m.build(), MAT.solid);
  mesh.matrixAutoUpdate = true;
  return mesh;
}

/** Lighten/darken a colour (for simple shading variation). */
export function shade(color: string, amount: number): string {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return `#${c.getHexString()}`;
}
