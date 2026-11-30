/**
 * Synthesised sounds (Web Audio, no files): magic, pop, success jingle, gentle
 * "no", splash, kick, cheer, chirp, and a plucked guitar (Karplus-Strong).
 * Everything ducks while the game is speaking so speech stays clear.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let duck = 1;

function ac(): AudioContext | null {
  if (ctx) return ctx;
  const C = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  return ctx;
}

function out(): GainNode | null {
  ac();
  return master;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.3, glideTo?: number): void {
  const c = ac();
  const o = out();
  if (!c || !o || muted) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime + start);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, c.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol * duck, c.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  osc.connect(g).connect(o);
  osc.start(c.currentTime + start);
  osc.stop(c.currentTime + start + dur + 0.05);
}

function noise(start: number, dur: number, vol = 0.2, filter = 1200, type: BiquadFilterType = "lowpass"): void {
  const c = ac();
  const o = out();
  if (!c || !o || muted) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = filter;
  const g = c.createGain();
  g.gain.value = vol * duck;
  src.connect(f).connect(g).connect(o);
  src.start(c.currentTime + start);
}

/** Karplus-Strong plucked string. */
function pluck(freq: number, start: number, vol = 0.35, dur = 1.6): void {
  const c = ac();
  const o = out();
  if (!c || !o || muted) return;
  const sr = c.sampleRate;
  const len = Math.floor(sr * dur);
  const buf = c.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const period = Math.max(2, Math.round(sr / freq));
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const next = (idx + 1) % period;
    const v = (ring[idx] + ring[next]) * 0.4965;
    d[i] = ring[idx];
    ring[idx] = v;
    idx = next;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = vol * duck;
  src.connect(g).connect(o);
  src.start(c.currentTime + start);
}

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export const sfx = {
  unlock(): void {
    const c = ac();
    if (c && c.state === "suspended") void c.resume();
  },
  setMuted(on: boolean): void {
    muted = on;
  },
  /** Lower effects while speech plays. */
  setDuck(on: boolean): void {
    duck = on ? 0.35 : 1;
  },
  magic(): void {
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(NOTE(72 + s), i * 0.05, 0.35, "triangle", 0.12));
    noise(0, 0.6, 0.05, 6000, "highpass");
  },
  pop(): void {
    tone(500, 0, 0.12, "sine", 0.3, 1200);
  },
  poof(): void {
    noise(0, 0.35, 0.18, 900);
  },
  success(): void {
    [60, 64, 67, 72].forEach((n, i) => tone(NOTE(n), i * 0.11, 0.3, "triangle", 0.22));
    [72, 76, 79, 84].forEach((n) => tone(NOTE(n), 0.48, 0.7, "sine", 0.12));
  },
  fanfare(): void {
    const seq = [67, 72, 76, 79, 76, 79, 84];
    seq.forEach((n, i) => tone(NOTE(n), i * 0.14, 0.4, "square", 0.08));
    seq.forEach((n, i) => tone(NOTE(n - 12), i * 0.14, 0.4, "triangle", 0.15));
  },
  no(): void {
    tone(330, 0, 0.18, "triangle", 0.18, 280);
    tone(262, 0.18, 0.28, "triangle", 0.18, 220);
  },
  unsure(): void {
    tone(440, 0, 0.15, "sine", 0.15, 520);
  },
  splash(): void {
    noise(0, 0.5, 0.25, 1800);
  },
  kick(): void {
    tone(140, 0, 0.12, "sine", 0.4, 60);
    noise(0, 0.08, 0.12, 2500);
  },
  cheer(): void {
    noise(0, 1.2, 0.08, 2200, "bandpass");
  },
  chirp(): void {
    [0, 0.12, 0.24].forEach((t) => tone(2400, t, 0.08, "sine", 0.1, 3200));
  },
  bite(): void {
    noise(0, 0.07, 0.15, 3000, "bandpass");
  },
  slurp(): void {
    tone(300, 0, 0.25, "sine", 0.12, 600);
  },
  step(): void {
    noise(0, 0.05, 0.04, 800);
  },
  door(): void {
    tone(220, 0, 0.15, "triangle", 0.15, 180);
    noise(0.05, 0.1, 0.08, 600);
  },
  strum(chord: number[], vol = 0.25): void {
    chord.forEach((n, i) => pluck(NOTE(n), i * 0.018, vol));
  },
  /** One bar of a cheerful guitar pattern; returns its length in seconds. */
  guitarBar(bar: number, vol = 0.25): number {
    const chords = [[48, 55, 60, 64, 67], [53, 57, 60, 65, 69], [55, 59, 62, 67, 71], [48, 55, 60, 64, 67]];
    const ch = chords[bar % chords.length];
    [0, 0.5, 0.75, 1.25, 1.5].forEach((t, i) => {
      const c = ac();
      if (!c) return;
      setTimeout(() => sfx.strum(i % 2 ? ch.slice(2) : ch, vol), t * 1000);
    });
    return 2;
  },
  pluckNote(n: number, vol = 0.3): void {
    pluck(NOTE(n), 0, vol);
  }
};
