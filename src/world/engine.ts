/**
 * Renderer, scene, lights and the frame loop. Deliberately cheap for school
 * Chromebooks: no shadow maps, no post-processing, two lights, one shared
 * material, and an adaptive render scale that drops resolution before frames.
 */
import * as THREE from "three";

export type Tick = (dt: number, t: number) => void;

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private ticks: Tick[] = [];
  private last = 0;
  private time = 0;
  /** Smoothed frame time (ms). */
  frameMs = 16;
  fps = 60;
  /** Adaptive render scale (1 = native). */
  scale = 1;
  private slowFor = 0;
  private fastFor = 0;
  private frames = 0;
  private fpsT = 0;
  private running = false;
  paused = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor("#bfe6ff");
    this.scene.background = new THREE.Color("#bfe6ff");
    this.scene.fog = new THREE.Fog("#cfeaff", 55, 110);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.3, 160);
    const hemi = new THREE.HemisphereLight("#ffffff", "#d9c9a0", 1.55);
    const sun = new THREE.DirectionalLight("#fff4e0", 1.8);
    sun.position.set(-25, 50, 45);
    this.scene.add(hemi, sun);
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  get renderer_info(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr * this.scale);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  onTick(t: Tick): void {
    this.ticks.push(t);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt, now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private frame(dt: number, now: number): void {
    const ms = dt * 1000;
    this.frameMs += (ms - this.frameMs) * 0.05;
    this.frames++;
    if (now - this.fpsT > 1000) {
      this.fps = (this.frames * 1000) / (now - this.fpsT);
      this.frames = 0;
      this.fpsT = now;
      this.adapt();
    }
    if (!this.paused) {
      this.time += dt;
      for (const t of this.ticks) t(dt, this.time);
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** Lower the render scale when frames are slow; raise it back when there's headroom. */
  private adapt(): void {
    if (document.hidden) return;
    if (this.fps < 40) {
      this.slowFor++;
      this.fastFor = 0;
    } else if (this.fps > 56) {
      this.fastFor++;
      this.slowFor = 0;
    } else {
      this.slowFor = 0;
      this.fastFor = 0;
    }
    if (this.slowFor >= 2 && this.scale > 0.6) {
      this.scale = Math.max(0.6, this.scale - 0.15);
      this.slowFor = 0;
      this.resize();
    } else if (this.fastFor >= 6 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.1);
      this.fastFor = 0;
      this.resize();
    }
  }
}
