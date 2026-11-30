/**
 * All DOM rendering. The game decides; the view shows. Panels float over
 * the live 3D scene; nothing replaces it.
 */
import type { HistoryItem, Points } from "../conversation/encounter.ts";
import type { HintTopic } from "../conversation/hints.ts";
import type { MicState } from "../speech/input.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const MIC_TEXT: Record<MicState, [string, string]> = {
  ready: ["Talk", "話す"],
  starting: ["Getting ready...", "準備中"],
  listening: ["Listening... (press to stop)", "話してください"],
  processing: ["Processing...", "認識中"],
  success: ["Talk", "話す"],
  nospeech: ["I couldn't hear you.", "もう一度話してね"],
  unavailable: ["No microphone - type below", "マイクなしモード"]
};

export interface ChooserOption {
  label: string;
  en: string;
  ja: string;
}

export class View {
  readonly hud = $("hud");
  readonly encounter = $("encounter");
  readonly history = $<HTMLOListElement>("history");
  readonly micBtn = $<HTMLButtonElement>("micBtn");
  readonly makeBtn = $<HTMLButtonElement>("makeBtn");
  readonly actionBtn = $<HTMLButtonElement>("actionBtn");
  readonly padHost = $("padHost");
  readonly typeRow = $<HTMLFormElement>("typeRow");
  readonly typeInput = $<HTMLInputElement>("typeInput");
  readonly hints = $("hints");
  private wave = $<HTMLCanvasElement>("wave");
  private waveG = this.wave.getContext("2d")!;
  private bubbles = new Map<string, HTMLElement>();
  private marks = new Map<string, HTMLElement>();

  setScore(n: number, bump = false): void {
    const s = $("score");
    s.querySelector("b")!.textContent = String(Math.round(n));
    if (bump) {
      s.classList.remove("bump");
      void s.offsetWidth;
      s.classList.add("bump");
    }
  }

  setPicnic(pieces: { name: string; done: boolean }[]): void {
    const row = $("picnic");
    const done = pieces.filter((p) => p.done).length;
    row.innerHTML = `<span class="chip picnic-label">🧺 Picnic ${done}/${pieces.length}</span>` + pieces.map((p) => `<span class="chip${p.done ? " done" : ""}"><i>${p.done ? "★" : ""}</i>${p.name}</span>`).join("");
  }

  showAction(en: string, ja: string): void {
    const b = this.actionBtn;
    if (b.dataset.en === en && !b.classList.contains("hidden")) return;
    b.dataset.en = en;
    b.querySelector(".en")!.textContent = en;
    b.querySelector(".ja")!.textContent = ja;
    b.classList.remove("hidden");
  }

  hideAction(): void {
    this.actionBtn.classList.add("hidden");
    delete this.actionBtn.dataset.en;
  }

  openEncounter(name: string): void {
    $("talkName").textContent = name;
    this.encounter.classList.remove("hidden", "retracted");
    this.hideHints();
    this.hideChooser();
  }

  closeEncounter(): void {
    this.encounter.classList.add("hidden");
    this.hideHints();
    this.hideChooser();
  }

  retract(on: boolean): void {
    this.encounter.classList.toggle("retracted", on);
  }

  renderHistory(items: HistoryItem[], onReplay: (text: string) => void): void {
    this.history.innerHTML = "";
    for (const it of items) this.appendHistory(it, onReplay, false);
    this.scrollHistory();
  }

  appendHistory(it: HistoryItem, onReplay: (text: string) => void, scroll = true): void {
    const li = document.createElement("li");
    li.className = `msg ${it.who}`;
    if (it.who === "npc") {
      li.textContent = it.text;
      const b = document.createElement("button");
      b.className = "replay";
      b.setAttribute("aria-label", "Play again");
      b.textContent = "🔊";
      b.addEventListener("click", () => onReplay(it.text));
      li.appendChild(b);
    } else if (it.who === "player") {
      const via = document.createElement("span");
      via.className = "via";
      via.textContent = it.via === "typed" ? "⌨️" : it.via === "hint" ? "💡" : "🎤";
      li.append(via, document.createTextNode(it.text));
    } else if (it.who === "drawing") {
      if (it.thumb) {
        const img = document.createElement("img");
        img.src = it.thumb;
        img.alt = it.text;
        li.appendChild(img);
      }
      const what = document.createElement("div");
      what.className = "what";
      what.innerHTML = `<span>You drew:</span><b></b>`;
      what.querySelector("b")!.textContent = it.text;
      li.appendChild(what);
      if (it.accepted) li.classList.add("ok");
    } else {
      li.textContent = it.text;
    }
    this.history.appendChild(li);
    if (scroll) this.scrollHistory();
  }

  system(en: string, ja: string): void {
    const li = document.createElement("li");
    li.className = "msg system";
    li.innerHTML = `<span class="en"></span><span class="ja"></span>`;
    li.querySelector(".en")!.textContent = en;
    li.querySelector(".ja")!.textContent = ja;
    this.history.appendChild(li);
    this.scrollHistory();
  }

  private scrollHistory(): void {
    this.history.scrollTop = this.history.scrollHeight;
  }

  setLock(locked: boolean, animate = false): void {
    const lock = $("padLock");
    if (!locked && animate && !lock.classList.contains("hidden")) {
      lock.classList.add("opening");
      setTimeout(() => {
        lock.classList.add("hidden");
        lock.classList.remove("opening");
      }, 600);
    } else {
      lock.classList.toggle("hidden", !locked);
      lock.classList.remove("opening");
    }
  }

  setMic(state: MicState): void {
    const b = this.micBtn;
    b.className = `mic-btn ${state}`;
    b.disabled = state === "processing" || state === "unavailable";
    b.dataset.state = state;
    const [en, ja] = MIC_TEXT[state];
    const st = $("micStatus");
    st.dataset.state = state;
    st.querySelector(".en")!.textContent = en;
    st.querySelector(".ja")!.textContent = ja;
    b.setAttribute("aria-label", state === "listening" ? "Stop" : "Talk");
    if (state === "unavailable") this.typeRow.classList.remove("collapsed");
    if (state !== "listening") this.drawWave(null);
  }

  /** Live microphone waveform (null = flat line). */
  drawWave(data: Uint8Array | null): void {
    const c = this.wave;
    const g = this.waveG;
    const w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = data ? "#e8473f" : "#d4d7e2";
    g.lineWidth = 3;
    g.lineCap = "round";
    g.beginPath();
    if (!data) {
      g.moveTo(4, h / 2);
      g.lineTo(w - 4, h / 2);
    } else {
      const step = Math.max(1, Math.floor(data.length / 80));
      for (let i = 0, x = 0; i < data.length; i += step, x++) {
        const v = (data[i] - 128) / 128;
        const px = 4 + (x / (data.length / step)) * (w - 8);
        const py = h / 2 + v * (h / 2 - 3) * 2.2;
        if (x === 0) g.moveTo(px, py);
        else g.lineTo(px, Math.max(2, Math.min(h - 2, py)));
      }
    }
    g.stroke();
  }

  showHints(topics: HintTopic[], levels: Map<string, number>, onMore: (t: HintTopic) => void, onSay: (t: HintTopic) => void): void {
    const list = $("hintList");
    list.innerHTML = "";
    if (!topics.length) {
      list.innerHTML = `<div class="hint"><span class="topic">Try drawing! / 描いてみよう！</span></div>`;
    }
    for (const t of topics) {
      const lv = levels.get(t.id) ?? 1;
      const b = document.createElement("button");
      b.className = "hint";
      b.dataset.topic = t.id;
      const parts = [`<div class="topic"></div>`];
      if (lv >= 2) parts.push(`<div class="step words"></div>`);
      if (lv >= 3) parts.push(`<div class="step partial"></div>`);
      if (lv >= 4) parts.push(`<div class="step full"></div>`);
      parts.push(lv < 4 ? `<span class="more">▼ もっとヒント (more)</span>` : ``);
      b.innerHTML = parts.join("");
      b.querySelector(".topic")!.textContent = t.ja;
      if (lv >= 2) b.querySelector(".words")!.textContent = t.words.join(" / ");
      if (lv >= 3) b.querySelector(".partial")!.textContent = t.partial;
      if (lv >= 4) b.querySelector(".full")!.textContent = t.full;
      b.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).classList.contains("say")) return;
        if (lv < 4) onMore(t);
      });
      if (lv >= 4) {
        const say = document.createElement("span");
        say.className = "say";
        say.setAttribute("role", "button");
        say.textContent = "Ask this / これを聞く";
        say.addEventListener("click", () => onSay(t));
        b.appendChild(say);
      }
      list.appendChild(b);
    }
    this.hints.classList.remove("hidden");
  }

  hideHints(): void {
    this.hints.classList.add("hidden");
  }

  get hintsOpen(): boolean {
    return !this.hints.classList.contains("hidden");
  }

  showChooser(options: ChooserOption[], onPick: (label: string) => void, onNone: () => void): void {
    const box = $("chooserOptions");
    box.innerHTML = "";
    for (const o of options) {
      const b = document.createElement("button");
      b.dataset.label = o.label;
      b.innerHTML = `<span></span><small></small>`;
      b.querySelector("span")!.textContent = o.en;
      b.querySelector("small")!.textContent = o.ja;
      b.addEventListener("click", () => {
        this.hideChooser();
        onPick(o.label);
      });
      box.appendChild(b);
    }
    $("chooserNone").onclick = () => {
      this.hideChooser();
      onNone();
    };
    $("chooser").classList.remove("hidden");
  }

  hideChooser(): void {
    $("chooser").classList.add("hidden");
  }

  shakePad(): void {
    this.padHost.classList.remove("shake");
    void this.padHost.offsetWidth;
    this.padHost.classList.add("shake");
  }

  /** The drawing flies from the canvas into the scene. */
  async flyer(thumb: string, tag: string, from: DOMRect, to: { x: number; y: number }): Promise<void> {
    const f = $("flyer");
    f.innerHTML = `<img alt="" /><div class="tag"></div>`;
    (f.querySelector("img") as HTMLImageElement).src = thumb;
    f.querySelector(".tag")!.textContent = tag;
    f.style.transition = "none";
    f.style.left = `${from.left}px`;
    f.style.top = `${from.top}px`;
    f.style.width = `${from.width}px`;
    f.style.height = `${from.height}px`;
    f.style.transform = "none";
    f.style.opacity = "1";
    f.classList.remove("hidden");
    await new Promise((r) => setTimeout(r, 450));
    void f.offsetWidth;
    f.style.transition = "";
    const dx = to.x - (from.left + from.width / 2);
    const dy = to.y - (from.top + from.height / 2);
    f.style.transform = `translate(${dx}px, ${dy}px) scale(0.12) rotate(12deg)`;
    f.style.opacity = "0.2";
    await new Promise((r) => setTimeout(r, 900));
    f.classList.add("hidden");
  }

  scoreCard(p: Points): Promise<void> {
    const total = p.solution + p.communication + p.discovery + p.efficiency;
    $("scoreTotal").textContent = `+${Math.round(total)}`;
    const part = (en: string, ja: string, v: number) => `<div class="part"><b>${Math.round(v)}</b>${en}<br><span class="ja">${ja}</span></div>`;
    $("scoreParts").innerHTML = part("Solved", "解決", p.solution) + part("English", "英語", p.communication) + part("Clues", "手がかり", p.discovery) + part("Smart", "工夫", p.efficiency);
    const card = $("scoreCard");
    card.classList.remove("hidden");
    return new Promise((resolve) => {
      $("continueBtn").onclick = () => {
        card.classList.add("hidden");
        resolve();
      };
    });
  }

  banner(en: string, ja: string, ms = 2500): Promise<void> {
    const b = $("banner");
    b.innerHTML = `<span></span><small></small>`;
    b.querySelector("span")!.textContent = en;
    b.querySelector("small")!.textContent = ja;
    b.classList.remove("hidden");
    return new Promise((r) =>
      setTimeout(() => {
        b.classList.add("hidden");
        r();
      }, ms)
    );
  }

  toast(text: string, ms = 2200): void {
    const t = $("toast");
    t.textContent = text;
    t.classList.remove("hidden");
    clearTimeout(Number(t.dataset.timer));
    t.dataset.timer = String(setTimeout(() => t.classList.add("hidden"), ms));
  }

  floatPoints(n: number): void {
    const s = $("score").getBoundingClientRect();
    const d = document.createElement("div");
    d.className = "float-points";
    d.textContent = `+${Math.round(n)}`;
    d.style.left = `${s.left + s.width / 2 - 14}px`;
    d.style.top = `${s.bottom + 4}px`;
    document.getElementById("app")!.appendChild(d);
    setTimeout(() => d.remove(), 1300);
  }

  bubble(id: string, text: string | null, x = 0, y = 0, small = false, onClick?: () => void): void {
    let b = this.bubbles.get(id);
    if (!text) {
      b?.remove();
      this.bubbles.delete(id);
      return;
    }
    if (!b) {
      b = document.createElement("div");
      b.className = "bubble";
      $("bubbles").appendChild(b);
      this.bubbles.set(id, b);
    }
    if (b.textContent !== text) b.textContent = text;
    b.classList.toggle("small", small);
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    b.dataset.id = id;
    b.onclick = onClick ?? null;
  }

  bubbleIds(): string[] {
    return [...this.bubbles.keys()];
  }

  mark(id: string, text: string | null, x = 0, y = 0, kind: "need" | "done" = "need"): void {
    let m = this.marks.get(id);
    if (!text) {
      m?.remove();
      this.marks.delete(id);
      return;
    }
    if (!m) {
      m = document.createElement("div");
      $("marks").appendChild(m);
      this.marks.set(id, m);
    }
    m.className = `mark ${kind}`;
    if (m.textContent !== text) m.textContent = text;
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
  }

  fade(on: boolean): void {
    $("fade").classList.toggle("on", on);
  }

  /** Free screen area between the panels (CSS px), for framing the resident. */
  freeRegion(): { left: number; right: number; top: number; bottom: number } {
    const d = $("drawPanel").getBoundingClientRect();
    const t = $("talkPanel").getBoundingClientRect();
    const hudBottom = 56;
    return { left: d.right + 12, right: t.left - 12, top: hudBottom, bottom: window.innerHeight - 10 };
  }

  journal(entries: { name: string; status: string; lines: string[]; thumbs: string[] }[]): void {
    const body = $("journalBody");
    body.innerHTML = "";
    if (!entries.length) body.textContent = "Talk to people in the town! / 町の人に話しかけよう！";
    for (const e of entries) {
      const div = document.createElement("div");
      div.className = "journal-entry";
      div.innerHTML = `<h3></h3><div class="lines"></div><div class="thumbs"></div>`;
      div.querySelector("h3")!.textContent = `${e.name} - ${e.status}`;
      div.querySelector(".lines")!.textContent = e.lines.join("  •  ");
      for (const t of e.thumbs) {
        const img = document.createElement("img");
        img.src = t;
        img.alt = "drawing";
        div.querySelector(".thumbs")!.appendChild(img);
      }
      body.appendChild(div);
    }
    $("journal").classList.remove("hidden");
  }
}
