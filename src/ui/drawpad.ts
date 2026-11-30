/**
 * The drawing surface: mouse, touchpad, touchscreen and pen (pointer events),
 * with undo, a stroke eraser and clear. Strokes are kept in canvas pixels for
 * the recogniser; the canvas itself is just the picture.
 */
import type { Stroke } from "../recognition/strokes.ts";

export class DrawPad {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  strokes: Stroke[] = [];
  private current: Stroke | null = null;
  erasing = false;
  locked = false;
  onChange: () => void = () => {};
  private size = 320;

  constructor(host: HTMLElement) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "pad";
    this.canvas.setAttribute("aria-label", "Drawing canvas");
    this.canvas.style.touchAction = "none";
    host.appendChild(this.canvas);
    this.g = this.canvas.getContext("2d")!;
    this.canvas.addEventListener("pointerdown", (e) => this.down(e));
    this.canvas.addEventListener("pointermove", (e) => this.move(e));
    this.canvas.addEventListener("pointerup", (e) => this.up(e));
    this.canvas.addEventListener("pointercancel", (e) => this.up(e));
    new ResizeObserver(() => this.fit()).observe(host);
    this.fit();
  }

  fit(): void {
    const rect = this.canvas.getBoundingClientRect();
    const css = Math.round(rect.width) || this.size;
    this.size = css;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = css * dpr;
    this.canvas.height = css * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  private point(e: PointerEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * this.size, ((e.clientY - r.top) / r.height) * this.size];
  }

  private down(e: PointerEvent): void {
    if (this.locked) return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.point(e);
    if (this.erasing) {
      this.eraseAt(p);
      this.current = [];
      return;
    }
    this.current = [p];
    this.strokes.push(this.current);
    this.redraw();
  }

  private move(e: PointerEvent): void {
    if (!this.current) return;
    e.preventDefault();
    const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
    for (const ev of events.length ? events : [e]) {
      const p = this.point(ev);
      if (this.erasing) {
        this.eraseAt(p);
        continue;
      }
      const last = this.current[this.current.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 1.5) this.current.push(p);
    }
    this.redraw();
  }

  private up(e: PointerEvent): void {
    if (!this.current) return;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    this.current = null;
    this.onChange();
  }

  private eraseAt(p: [number, number]): void {
    const before = this.strokes.length;
    this.strokes = this.strokes.filter((s) => !s.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 14));
    if (this.strokes.length !== before) {
      this.redraw();
      this.onChange();
    }
  }

  undo(): void {
    this.strokes.pop();
    this.redraw();
    this.onChange();
  }

  clear(): void {
    this.strokes = [];
    this.redraw();
    this.onChange();
  }

  get empty(): boolean {
    return !this.strokes.some((s) => s.length > 0);
  }

  /** Draw strokes given in 0-255 space (tests, examples). */
  load(strokes: number[][][]): void {
    const s = this.size;
    this.strokes = strokes.map((st) => st.map(([x, y]) => [s * 0.08 + (x * s * 0.84) / 255, s * 0.08 + (y * s * 0.84) / 255] as [number, number]));
    this.redraw();
    this.onChange();
  }

  redraw(): void {
    const g = this.g;
    const s = this.size;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "#2b2d42";
    g.lineWidth = Math.max(4, s / 70);
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const st of this.strokes) {
      if (!st.length) continue;
      g.beginPath();
      g.moveTo(st[0][0], st[0][1]);
      if (st.length === 1) g.lineTo(st[0][0] + 0.1, st[0][1]);
      for (let i = 1; i < st.length; i++) g.lineTo(st[i][0], st[i][1]);
      g.stroke();
    }
  }

  /** Small picture for the conversation history and journal. */
  thumbnail(px = 88): string {
    const c = document.createElement("canvas");
    c.width = c.height = px;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, px, px);
    g.drawImage(this.canvas, 0, 0, px, px);
    return c.toDataURL("image/png");
  }

  rect(): DOMRect {
    return this.canvas.getBoundingClientRect();
  }
}
