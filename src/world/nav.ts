/**
 * Collision and pathfinding over the static colliders of an area (town or
 * interior): exact circle tests for movement (with sliding along walls) and
 * a coarse grid A* with line-of-sight smoothing for routes and tap-to-move.
 */
import type { Collider } from "./town.ts";

export interface P {
  x: number;
  z: number;
}

export class Nav {
  private readonly cell: number;
  private readonly w: number;
  private readonly h: number;
  private readonly grid: Uint8Array;
  /** Extra dynamic obstacles (parked cars, big creations), refreshed by the game. */
  dynamic: Collider[] = [];

  constructor(readonly colliders: Collider[], readonly x0: number, readonly z0: number, readonly x1: number, readonly z1: number, cell = 0.5, private radius = 0.35) {
    this.cell = cell;
    this.w = Math.ceil((x1 - x0) / cell);
    this.h = Math.ceil((z1 - z0) / cell);
    this.grid = new Uint8Array(this.w * this.h);
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const x = x0 + (i + 0.5) * cell;
        const z = z0 + (j + 0.5) * cell;
        if (this.hits(x, z, radius, colliders)) this.grid[j * this.w + i] = 1;
      }
    }
  }

  private hits(x: number, z: number, r: number, list: Collider[]): boolean {
    for (const c of list) {
      if (c.kind === "box") {
        const cx = Math.max(c.x0, Math.min(c.x1, x));
        const cz = Math.max(c.z0, Math.min(c.z1, z));
        if ((cx - x) ** 2 + (cz - z) ** 2 < r * r) return true;
      } else if (c.kind === "circle") {
        if ((c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + r) ** 2) return true;
      } else {
        const dx = (x - c.x) / (c.rx + r);
        const dz = (z - c.z) / (c.rz + r);
        if (dx * dx + dz * dz < 1) return true;
      }
    }
    return false;
  }

  blocked(x: number, z: number, r = this.radius): boolean {
    if (x < this.x0 + r || x > this.x1 - r || z < this.z0 + r || z > this.z1 - r) return true;
    return this.hits(x, z, r, this.colliders) || (this.dynamic.length > 0 && this.hits(x, z, r, this.dynamic));
  }

  /** Move toward (tx, tz) by at most `step`, sliding along obstacles. Returns the new position. */
  move(from: P, dx: number, dz: number, r = this.radius): P {
    const nx = from.x + dx;
    const nz = from.z + dz;
    if (!this.blocked(nx, nz, r)) return { x: nx, z: nz };
    if (Math.abs(dx) > 1e-4 && !this.blocked(from.x + dx, from.z, r)) return { x: from.x + dx, z: from.z };
    if (Math.abs(dz) > 1e-4 && !this.blocked(from.x, from.z + dz, r)) return { x: from.x, z: from.z + dz };
    // Try small turns either way (rounds corners).
    const len = Math.hypot(dx, dz);
    const a = Math.atan2(dz, dx);
    for (const t of [0.4, -0.4, 0.8, -0.8]) {
      const tx = from.x + Math.cos(a + t) * len * 0.8;
      const tz = from.z + Math.sin(a + t) * len * 0.8;
      if (!this.blocked(tx, tz, r)) return { x: tx, z: tz };
    }
    return { x: from.x, z: from.z };
  }

  private idx(x: number, z: number): [number, number] {
    return [Math.floor((x - this.x0) / this.cell), Math.floor((z - this.z0) / this.cell)];
  }

  private free(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < this.w && j < this.h && this.grid[j * this.w + i] === 0;
  }

  /** Nearest free cell centre to a point (for targets inside obstacles). */
  nearestFree(p: P): P {
    const [i0, j0] = this.idx(p.x, p.z);
    if (this.free(i0, j0)) return p;
    for (let r = 1; r < 30; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          if (this.free(i0 + di, j0 + dj)) return { x: this.x0 + (i0 + di + 0.5) * this.cell, z: this.z0 + (j0 + dj + 0.5) * this.cell };
        }
      }
    }
    return p;
  }

  private los(a: P, b: P): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.ceil(d / (this.cell * 0.5));
    for (let k = 1; k < n; k++) {
      const [i, j] = this.idx(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n);
      if (!this.free(i, j)) return false;
    }
    return true;
  }

  /** A* route; empty if unreachable. The first point is after `from`; the last is `to` (or nearest free). */
  path(from: P, to: P): P[] {
    const start = this.nearestFree(from);
    const goal = this.nearestFree(to);
    const [si, sj] = this.idx(start.x, start.z);
    const [gi, gj] = this.idx(goal.x, goal.z);
    if (this.los(start, goal)) return [goal];
    const W = this.w;
    const N = this.w * this.h;
    const g = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open: number[] = [];
    const f = new Float32Array(N).fill(Infinity);
    const s = sj * W + si;
    const goalId = gj * W + gi;
    g[s] = 0;
    f[s] = Math.hypot(gi - si, gj - sj);
    open.push(s);
    let iterations = 0;
    while (open.length && iterations++ < 60000) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goalId) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const ci = cur % W, cj = (cur / W) | 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di, nj = cj + dj;
          if (!this.free(ni, nj)) continue;
          if (di && dj && (!this.free(ci + di, cj) || !this.free(ci, cj + dj))) continue;
          const n = nj * W + ni;
          if (closed[n]) continue;
          const cost = g[cur] + (di && dj ? 1.4142 : 1);
          if (cost < g[n]) {
            g[n] = cost;
            f[n] = cost + Math.hypot(gi - ni, gj - nj);
            came[n] = cur;
            open.push(n);
          }
        }
      }
    }
    if (came[goalId] < 0 && goalId !== s) return [];
    const cells: P[] = [];
    for (let c = goalId; c !== s && c >= 0; c = came[c]) cells.push({ x: this.x0 + ((c % W) + 0.5) * this.cell, z: this.z0 + (((c / W) | 0) + 0.5) * this.cell });
    cells.reverse();
    cells[cells.length - 1] = goal;
    // String pulling.
    const out: P[] = [];
    let anchor = start;
    let k = 0;
    while (k < cells.length) {
      let far = k;
      for (let m = cells.length - 1; m > k; m--) {
        if (this.los(anchor, cells[m])) {
          far = m;
          break;
        }
      }
      out.push(cells[far]);
      anchor = cells[far];
      k = far + 1;
    }
    return out;
  }
}
