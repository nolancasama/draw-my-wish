/**
 * Camera: a fixed-angle follow camera while exploring (up on screen = north,
 * so arrow keys never change meaning), encounter framing that keeps the
 * resident head-to-feet inside the free area beside the conversation, and
 * smooth cinematic shots. Every move is damped; nothing cuts.
 */
import * as THREE from "three";

export interface Region {
  /** Free screen region (CSS px) the subject should sit in. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const rigidBounds = new WeakMap<THREE.BufferGeometry, Map<number, THREE.Box3>>();

/** Bound visible meshes, including the current pose of the town's rigid skins. */
export function visibleBounds(root: THREE.Object3D, bounds: THREE.Box3): THREE.Box3 {
  const part = new THREE.Box3();
  const transform = new THREE.Matrix4();
  bounds.makeEmpty();
  root.updateWorldMatrix(true, true);
  root.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const { geometry } = object;
    if (!(object instanceof THREE.SkinnedMesh)) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (geometry.boundingBox) bounds.union(part.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld));
      return;
    }
    let boxes = rigidBounds.get(geometry);
    if (!boxes) {
      // Every vertex in our skins has weight 1 on a single bone. Cache its
      // bind-pose box so fitting a reward only visits bones each frame.
      boxes = new Map();
      const positions = geometry.getAttribute("position");
      const indices = geometry.getAttribute("skinIndex");
      const point = new THREE.Vector3();
      for (let i = 0; i < positions.count; i++) {
        const bone = indices.getX(i);
        let box = boxes.get(bone);
        if (!box) boxes.set(bone, box = new THREE.Box3());
        box.expandByPoint(point.fromBufferAttribute(positions, i));
      }
      rigidBounds.set(geometry, boxes);
    }
    const { bones, boneInverses } = object.skeleton;
    for (const [i, box] of boxes) {
      transform.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]).multiply(object.bindMatrix);
      bounds.union(part.copy(box).applyMatrix4(transform));
    }
  });
  return bounds;
}

export class CameraRig {
  mode: "follow" | "frame" | "shot" = "follow";
  readonly target = new THREE.Vector3();
  readonly pos = new THREE.Vector3();
  private wantTarget = new THREE.Vector3();
  private wantPos = new THREE.Vector3();
  private wantFilmOffset = 0;
  private rewardDistance = 0;
  /** Follow offset (town vs interior). */
  followOffset = new THREE.Vector3(0, 10.5, 12.5);
  stiffness = 3.5;
  private orbit: { center: THREE.Vector3; radius: number; height: number; speed: number; angle: number; start: number; sweep: number; t: number } | null = null;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  follow(p: THREE.Vector3, snap = false): void {
    this.mode = "follow";
    this.orbit = null;
    this.wantFilmOffset = 0;
    this.wantTarget.set(p.x, p.y + 0.8, p.z);
    this.wantPos.copy(this.wantTarget).add(this.followOffset);
    this.stiffness = 4;
    if (snap) this.snap();
  }

  /** Look at a point from a position. */
  shot(pos: THREE.Vector3, look: THREE.Vector3, stiffness = 2.2): void {
    this.mode = "shot";
    this.orbit = null;
    this.wantFilmOffset = 0;
    this.wantPos.copy(pos);
    this.wantTarget.copy(look);
    this.stiffness = stiffness;
  }

  /**
   * Slowly circle a point (success moments, the party). With `sweep`, the
   * camera only swings back and forth that far either side of `startAngle`,
   * so it never ends up behind a wall or the stage.
   */
  orbitAround(center: THREE.Vector3, radius: number, height: number, speed = 0.15, startAngle?: number, sweep = 0): void {
    this.mode = "shot";
    this.wantFilmOffset = 0;
    const a = startAngle ?? Math.atan2(this.pos.x - center.x, this.pos.z - center.z);
    this.orbit = { center: center.clone(), radius, height, speed, angle: a, start: a, sweep, t: 0 };
    this.stiffness = 1.6;
  }

  /**
   * Frame a standing/sitting character so their whole body (plus room for the
   * speech bubble) fits the free region, seen from the front.
   */
  frame(subject: THREE.Vector3, facing: number, height: number, region: Region, screen: { w: number; h: number }, opts: { side?: number; elevation?: number; minDistance?: number; occlusion?: (position: THREE.Vector3) => number } = {}): void {
    this.mode = "frame";
    this.orbit = null;
    const cam = this.camera;
    const fovV = THREE.MathUtils.degToRad(cam.fov);
    const regionH = Math.max(120, region.bottom - region.top);
    const regionW = Math.max(160, region.right - region.left);
    // World height we need to show: body + bubble space above + a little below the feet.
    const need = height + 1.05;
    const frac = regionH / screen.h;
    let dist = need / (2 * Math.tan(fovV / 2) * frac * 0.92);
    const aspectFrac = regionW / screen.w;
    const fovH = 2 * Math.atan(Math.tan(fovV / 2) * (screen.w / screen.h));
    const needW = 1.6;
    dist = Math.max(dist, needW / (2 * Math.tan(fovH / 2) * aspectFrac), opts.minDistance ?? 2.6);
    const side = opts.side ?? 0.28;
    const elevation = opts.elevation ?? 0.32;
    const mid = subject.clone().add(new THREE.Vector3(0, height * 0.5 + 0.35, 0));
    // Move the projection center horizontally while keeping the camera in front
    // of the resident, especially in the narrow Sato house.
    const worldPerPx = (2 * dist * Math.tan(fovV / 2)) / screen.h;
    const cx = (region.left + region.right) / 2 - screen.w / 2;
    const cy = (region.top + region.bottom) / 2 - screen.h / 2;
    this.wantFilmOffset = -cx * worldPerPx * cam.getFilmWidth() / dist;
    const look = mid.clone().add(new THREE.Vector3(0, cy * worldPerPx, 0));
    this.wantTarget.copy(look);
    const positionAt = (yaw: number, tilt: number) => {
      const reach = dist * Math.cos(tilt);
      return new THREE.Vector3(
        look.x + reach * Math.sin(facing + yaw),
        look.y + dist * Math.sin(tilt),
        look.z + reach * Math.cos(facing + yaw)
      );
    };
    this.wantPos.copy(positionAt(side, elevation));
    if (opts.occlusion) {
      let best = opts.occlusion(this.wantPos);
      for (const [yaw, tilt] of [
        [-side, elevation], [side, elevation + 0.18], [-side, elevation + 0.18],
        [0.75, elevation], [-0.75, elevation], [0.75, elevation + 0.18], [-0.75, elevation + 0.18],
        [1.45, elevation], [-1.45, elevation], [1.45, elevation + 0.18], [-1.45, elevation + 0.18]
      ]) {
        if (best === 0) break;
        const position = positionAt(yaw, tilt);
        const score = opts.occlusion(position);
        if (score < best) {
          best = score;
          this.wantPos.copy(position);
        }
      }
    }
    this.stiffness = 2.6;
  }

  /** Reuse the encounter angle, including the side chosen to avoid scenery. */
  rewardDirection(): THREE.Vector3 {
    this.rewardDistance = 0;
    return this.wantPos.clone().sub(this.wantTarget).normalize();
  }

  /** Fit every corner of the animated pair into the available perspective frustum. */
  frameReward(bounds: THREE.Box3, direction: THREE.Vector3, region: Region, screen: { w: number; h: number }, dt: number): void {
    this.mode = "frame";
    this.orbit = null;
    const tangent = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const cx = (region.left + region.right) / 2 - screen.w / 2;
    const rangeX = Math.max(12, (region.right - region.left) / 2 - 24) * 2 * tangent / screen.h;
    const rangeY = Math.max(12, Math.min(screen.h / 2 - region.top, region.bottom - screen.h / 2) - 42) * 2 * tangent / screen.h;
    const right = new THREE.Vector3(direction.z, 0, -direction.x).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    const center = bounds.getCenter(new THREE.Vector3());
    const ease = 1 - Math.exp(-dt * 5);
    if (this.rewardDistance) center.lerpVectors(this.target, center, ease);

    let distance = 3;
    const corner = new THREE.Vector3();
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          corner.set(x, y, z).sub(center);
          const depth = corner.dot(direction);
          distance = Math.max(distance, depth + this.camera.near + 0.1,
            depth + Math.abs(corner.dot(right)) / rangeX,
            depth + Math.abs(corner.dot(up)) / rangeY);
        }
      }
    }
    // Pull back immediately when something enters the shot, then ease in.
    this.rewardDistance = Math.max(distance, THREE.MathUtils.lerp(this.rewardDistance, distance, ease));
    this.wantTarget.copy(center);
    this.wantPos.copy(center).addScaledVector(direction, this.rewardDistance);
    this.wantFilmOffset = -cx * (2 * tangent / screen.h) * this.camera.getFilmWidth();
    this.snap();
  }

  snap(): void {
    this.pos.copy(this.wantPos);
    this.target.copy(this.wantTarget);
    this.applyFilmOffset(this.wantFilmOffset);
    this.apply();
  }

  update(dt: number): void {
    if (this.orbit) {
      const o = this.orbit;
      o.t += dt;
      o.angle = o.sweep > 0 ? o.start + Math.sin(o.t * o.speed * 2) * o.sweep : o.angle + o.speed * dt;
      this.wantPos.set(o.center.x + Math.sin(o.angle) * o.radius, o.center.y + o.height, o.center.z + Math.cos(o.angle) * o.radius);
      this.wantTarget.copy(o.center).add(new THREE.Vector3(0, 0.8, 0));
    }
    const k = 1 - Math.exp(-dt * this.stiffness);
    this.pos.lerp(this.wantPos, k);
    this.target.lerp(this.wantTarget, k);
    const offset = this.camera.filmOffset;
    this.applyFilmOffset(Math.abs(offset - this.wantFilmOffset) < 0.01 ? this.wantFilmOffset : THREE.MathUtils.lerp(offset, this.wantFilmOffset, k));
    this.apply();
  }

  private applyFilmOffset(offset: number): void {
    if (offset === this.camera.filmOffset) return;
    this.camera.filmOffset = offset;
    this.camera.updateProjectionMatrix();
  }

  private apply(): void {
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  /** Is the camera still moving toward its goal? */
  settling(): boolean {
    return this.pos.distanceTo(this.wantPos) > 0.05 || this.target.distanceTo(this.wantTarget) > 0.05 ||
      Math.abs(this.camera.filmOffset - this.wantFilmOffset) > 0.05;
  }
}
