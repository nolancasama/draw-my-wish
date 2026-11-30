/**
 * The student's microphone: one press starts, the next press finishes.
 *
 * - "Listening" is shown only once the recogniser reports that audio really
 *   started (never before the microphone is ready).
 * - Pauses don't end a turn: continuous recognition, quietly restarted if the
 *   browser gives up during silence, until the student presses again (or a
 *   long silence after speaking, or the safety cap).
 * - The game's own voice is cancelled and allowed to fade before the mic
 *   opens, so NPC speech is never heard as the student's.
 * - The waveform comes from the real microphone signal (Web Audio analyser).
 * - Tests use ?fakemic=1: a scripted recogniser with the same events.
 */
import { HARD_ERRORS, recognition, type ListenHandle, type ListenHandlers } from "./recognition.ts";
import { tts } from "./tts.ts";
import { SPEECH } from "../game/config.ts";

export type MicState = "ready" | "starting" | "listening" | "processing" | "success" | "nospeech" | "unavailable";

interface Rec {
  readonly supported: boolean;
  listen(h: ListenHandlers, maxMs: number, continuous: boolean): ListenHandle;
}

export interface FakeScript {
  /** What the "student" says (alternatives, best first). Empty = silence. */
  alternatives?: string[];
  /** ms after audio start before the words arrive. */
  delayMs?: number;
  /** Simulate a hard failure (permission denied...). */
  error?: string;
}

declare global {
  interface Window {
    __dmwFakeSpeech?: FakeScript;
  }
}

/** Scripted recogniser for automated tests: same callbacks, no real speech service. */
const fakeRecognition: Rec = {
  supported: true,
  listen(h, maxMs) {
    let ended = false;
    let stopping = false;
    const timers: number[] = [];
    const script = window.__dmwFakeSpeech ?? {};
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(() => !ended && f(), ms));
    const end = () => {
      if (ended) return;
      ended = true;
      timers.forEach((t) => clearTimeout(t));
      h.onEnd();
    };
    later(60, () => h.onTiming?.("recognizerStarted"));
    if (script.error) later(120, () => { h.onError(script.error!); end(); });
    else later(250, () => h.onTiming?.("audioStart"));
    const alts = script.alternatives ?? [];
    if (alts.length) {
      later(250 + (script.delayMs ?? 300), () => h.onResult(alts.map((a) => a.split(" ").slice(0, -1).join(" ")), false));
      later(250 + (script.delayMs ?? 300) + 200, () => h.onResult(alts, true));
    }
    later(maxMs, () => end());
    return {
      stop() {
        if (stopping || ended) return;
        stopping = true;
        h.onStopping?.();
        later(150, end);
      },
      abort() {
        ended = true;
        timers.forEach((t) => clearTimeout(t));
      }
    };
  }
};

/** Live microphone signal for the waveform. */
class Meter {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private data = new Uint8Array(512);
  /** Create/resume the audio context inside the student's press (browsers require a user gesture). */
  prime(): void {
    try {
      if (!this.ctx) this.ctx = new AudioContext();
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      /* no Web Audio: no waveform */
    }
  }

  async open(): Promise<boolean> {
    if (this.analyser) return true;
    try {
      // The raw signal: the waveform shows what the microphone really hears.
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (!this.ctx) this.ctx = new AudioContext();
      if (this.ctx.state === "suspended") await this.ctx.resume();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      src.connect(this.analyser);
      return true;
    } catch {
      return false;
    }
  }
  /** Time-domain samples (128 = silence). */
  wave(): Uint8Array | null {
    if (!this.analyser) return null;
    this.analyser.getByteTimeDomainData(this.data);
    return this.data;
  }
  level(): number {
    const d = this.wave();
    if (!d) return 0;
    let s = 0;
    for (let i = 0; i < d.length; i++) s += ((d[i] - 128) / 128) ** 2;
    return Math.sqrt(s / d.length);
  }
  close(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
  }
}

export class SpeechInput {
  state: MicState = "ready";
  private rec: Rec;
  private handle: ListenHandle | null = null;
  private alts: string[] = [];
  private final = false;
  private stopRequested = false;
  private startedAt = 0;
  private lastResultAt = 0;
  private silenceTimer = 0;
  private listeners = new Set<(s: MicState) => void>();
  readonly meter = new Meter();
  onResult: (alternatives: string[]) => void = () => {};
  /** The microphone can't be used (no support, denied): text input instead. */
  unavailableReason = "";

  constructor(fake: boolean) {
    this.rec = fake ? fakeRecognition : recognition;
    if (!this.rec.supported) this.setState("unavailable", "unsupported");
  }

  get available(): boolean {
    return this.state !== "unavailable";
  }

  onState(f: (s: MicState) => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private setState(s: MicState, reason = ""): void {
    this.state = s;
    if (s === "unavailable") this.unavailableReason = reason;
    this.listeners.forEach((f) => f(s));
  }

  markUnavailable(reason: string): void {
    this.abort();
    this.setState("unavailable", reason);
  }

  /** Press: start, or finish if already listening. */
  toggle(): void {
    if (this.state === "listening" || this.state === "starting") this.stop();
    else if (this.state !== "processing" && this.state !== "unavailable") void this.start();
  }

  async start(): Promise<void> {
    if (this.state === "unavailable") return;
    this.meter.prime();
    this.abortNative();
    this.alts = [];
    this.final = false;
    this.stopRequested = false;
    this.setState("starting");
    // The game must not be heard as the student.
    if (tts.isSpeaking()) {
      tts.cancel();
      await new Promise((r) => setTimeout(r, SPEECH.ttsTailMs));
    }
    if (this.state !== "starting") return;
    void this.meter.open();
    this.startedAt = performance.now();
    this.begin();
  }

  private begin(): void {
    const handlers: ListenHandlers = {
      onResult: (alts, isFinal) => {
        if (!alts.some((a) => a.trim())) return;
        this.alts = alts;
        this.final = isFinal || this.final;
        this.lastResultAt = performance.now();
        this.armSilenceFinish();
      },
      onError: (err) => {
        if (HARD_ERRORS.has(err)) {
          this.handle = null;
          this.setState("unavailable", err);
        }
      },
      onEnd: () => {
        this.handle = null;
        if (this.state === "unavailable") return;
        if (this.state !== "starting" && this.state !== "listening" && this.state !== "processing") return;
        const elapsed = performance.now() - this.startedAt;
        // The browser ended on its own during a pause: keep listening until the student presses again.
        if (!this.stopRequested && !this.alts.length && elapsed < SPEECH.noSpeechGiveUpMs) {
          this.begin();
          return;
        }
        if (!this.stopRequested && this.alts.length && !this.final && elapsed < SPEECH.maxListenMs) {
          this.begin();
          return;
        }
        this.finish();
      },
      onTiming: (ev) => {
        if (ev === "audioStart" && this.state === "starting") this.setState("listening");
      }
    };
    const remaining = Math.max(2000, SPEECH.maxListenMs - (performance.now() - this.startedAt));
    this.handle = this.rec.listen(handlers, remaining, true);
  }

  /** After the student has said something, a long silence finishes the turn for them. */
  private armSilenceFinish(): void {
    window.clearTimeout(this.silenceTimer);
    this.silenceTimer = window.setTimeout(() => {
      if (this.state === "listening" && performance.now() - this.lastResultAt >= 3400) this.stop();
    }, 3500);
  }

  stop(): void {
    window.clearTimeout(this.silenceTimer);
    if (this.state === "starting" && !this.handle) {
      this.setState("ready");
      return;
    }
    this.stopRequested = true;
    this.setState("processing");
    if (this.handle) this.handle.stop();
    else this.finish();
  }

  private finish(): void {
    window.clearTimeout(this.silenceTimer);
    const alts = this.alts.filter((a) => a.trim());
    if (alts.length) {
      this.setState("success");
      this.onResult(alts);
    } else this.setState("nospeech");
  }

  private abortNative(): void {
    window.clearTimeout(this.silenceTimer);
    if (this.handle) {
      this.handle.abort();
      this.handle = null;
    }
  }

  /** Stop without a result (opening hints, leaving). */
  abort(): void {
    this.abortNative();
    if (this.state !== "unavailable") this.setState("ready");
  }

  closeMic(): void {
    this.abort();
    this.meter.close();
  }
}
