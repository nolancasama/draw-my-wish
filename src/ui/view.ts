/**
 * All DOM rendering. The game decides; the view shows. Panels float over
 * the live 3D scene; nothing replaces it.
 */
import type { HistoryItem } from "../conversation/encounter.ts";
import type { HintTopic } from "../conversation/hints.ts";
import type { QuizState } from "../conversation/quiz.ts";
import type { MysteryDef } from "../data/mysteries.ts";
import type { MicState } from "../speech/input.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const MIC_TEXT: Record<MicState, [string, string]> = {
  ready: ["Talk", "話す"],
  starting: ["Getting ready...", "準備中"],
  listening: ["Listening... (press to stop)", "話してください"],
  processing: ["Processing...", "認識中"],
  success: ["Talk", "話す"],
  nospeech: ["I couldn't hear you.", "もう一度話してね"],
  unavailable: ["No microphone. You can type!", "マイクなしモード。英語を入力してね。"]
};


export class View {
  readonly hud = $("hud");
  readonly encounter = $("encounter");
  readonly history = $<HTMLOListElement>("history");
  readonly micBtn = $<HTMLButtonElement>("micBtn");
  readonly actionBtn = $<HTMLButtonElement>("actionBtn");
  readonly typeRow = $<HTMLFormElement>("typeRow");
  readonly typeInput = $<HTMLInputElement>("typeInput");
  readonly hints = $("hints");
  private quizHints = $("quizHints");
  private quizInputEnabled = true;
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
    row.innerHTML = `<span class="chip picnic-label">🧺 ピクニック ${done}/${pieces.length}</span>` + pieces.map((p) => `<span class="chip${p.done ? " done" : ""}"><i>${p.done ? "★" : ""}</i>${p.name}</span>`).join("");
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

  openEncounter(name: string, quiz = false): void {
    $("talkName").textContent = name;
    this.encounter.setAttribute("aria-label", quiz ? "スリーヒントクイズ" : "会話 / Conversation");
    this.encounter.classList.toggle("quiz-open", quiz);
    this.encounter.classList.remove("hidden");
    $("quiz").classList.toggle("hidden", !quiz);
    this.history.classList.toggle("hidden", quiz);
    $("typeSend").querySelector(".en")!.textContent = quiz ? "Submit Answer" : "Say";
    $("typeSend").querySelector(".ja")!.textContent = quiz ? "答える" : "伝える";
    this.quizHints.replaceChildren();
    this.quizInputEnabled = true;
    this.typeInput.disabled = false;
    $<HTMLButtonElement>("typeSend").disabled = false;
    if (quiz) this.typeInput.value = "";
    this.quizMessage("");
    this.hideQuizPoints();
    this.hideHints();
  }

  closeEncounter(): void {
    this.encounter.classList.add("hidden");
    $("tutorialHome").append($("tutorial"));
    this.hideHints();
  }

  renderQuiz(
    mystery: MysteryDef,
    state: QuizState,
    points: number,
    actions: { replay: (index: number) => void; japanese: (index: number) => void },
    tutorialStep?: string
  ): void {
    const open = state.status === "open";
    const practice = tutorialStep !== undefined;
    const next = $<HTMLButtonElement>("nextHint");
    next.disabled = !open || state.revealed === 3 || (practice && tutorialStep !== "next" && tutorialStep !== "answer");
    next.classList.toggle("tutorial-target", tutorialStep === "next");
    $("quizPotential").textContent = String(points);
    this.quizInputEnabled = open && (!practice || tutorialStep === "answer");
    this.typeInput.disabled = !this.quizInputEnabled;
    $<HTMLButtonElement>("typeSend").disabled = !this.quizInputEnabled;
    this.typeRow.classList.toggle("tutorial-target", tutorialStep === "answer");
    this.setMicDisabled(this.micBtn.dataset.state as MicState);

    mystery.hints.forEach((hint, index) => {
      let row = this.quizHints.children[index] as HTMLLIElement | undefined;
      if (!row) {
        const template = $<HTMLTemplateElement>("quizHintTemplate");
        row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
        row.dataset.hint = String(index + 1);
        row.querySelector(".hint-number")!.textContent = `HINT ${index + 1}`;
        this.quizHints.appendChild(row);
      }
      const revealed = index < state.revealed;
      row.dataset.revealed = String(revealed);
      row.querySelector(".hint-en")!.textContent = revealed ? hint.en : "?????";
      const replay = row.querySelector<HTMLButtonElement>(".hint-replay")!;
      replay.classList.toggle("hidden", !revealed);
      replay.disabled = !open || (practice && tutorialStep === "next");
      replay.classList.toggle("tutorial-target", revealed && tutorialStep === "replay");
      replay.setAttribute("aria-label", `ヒント ${index + 1} をもう一度聞く / Replay hint ${index + 1}`);
      replay.onclick = () => actions.replay(index);

      const japanese = row.querySelector<HTMLElement>(".hint-ja")!;
      japanese.id = `quizTranslation${index + 1}`;
      japanese.textContent = revealed ? hint.ja : "";
      const translate = row.querySelector<HTMLButtonElement>(".hint-translate")!;
      translate.classList.toggle("hidden", !revealed);
      translate.disabled = !open || tutorialStep === "next" || tutorialStep === "replay";
      translate.classList.toggle("tutorial-target", revealed && tutorialStep === "japanese");
      translate.setAttribute("aria-controls", japanese.id);
      translate.setAttribute("aria-label", `ヒント ${index + 1} の日本語`);
      translate.onclick = () => {
        const showing = !japanese.classList.toggle("hidden");
        translate.setAttribute("aria-expanded", String(showing));
        if (showing) actions.japanese(index);
      };
    });
  }

  quizMessage(text: string): void {
    const message = $("quizMessage");
    message.textContent = text;
    message.classList.toggle("hidden", !text);
  }

  tutorial(step: string | null, text = ""): void {
    const tutorial = $("tutorial");
    tutorial.classList.toggle("hidden", step === null);
    if (step === null) {
      delete tutorial.dataset.step;
      return;
    }
    tutorial.dataset.step = step;
    const message = $("tutorialText");
    if (message.textContent !== text) message.textContent = text;
    const inQuiz = this.encounter.classList.contains("quiz-open") && !this.encounter.classList.contains("hidden");
    const container = $(inQuiz ? "quizTutorial" : "tutorialHome");
    if (tutorial.parentElement !== container) container.append(tutorial);
  }

  showQuizPoints(points: number, practice: boolean): void {
    $("quizEarnedLabel").textContent = practice ? "れんしゅうポイント" : "ポイント獲得";
    $("quizEarned").textContent = `+${points}`;
    $("quizPoints").classList.remove("hidden");
  }

  hideQuizPoints(): void {
    $("quizPoints").classList.add("hidden");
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
      b.setAttribute("aria-label", "もう一度聞く / Play again");
      b.textContent = "🔊";
      b.addEventListener("click", () => onReplay(it.text));
      li.appendChild(b);
    } else if (it.who === "player") {
      const via = document.createElement("span");
      via.className = "via";
      via.textContent = it.via === "typed" ? "⌨️" : it.via === "hint" ? "💡" : "🎤";
      li.append(via, document.createTextNode(it.text));
    } else {
      li.textContent = it.text;
    }
    this.history.appendChild(li);
    if (scroll) this.scrollHistory();
  }

  private scrollHistory(): void {
    this.history.scrollTop = this.history.scrollHeight;
  }

  lockConversation(locked: boolean): void {
    $<HTMLButtonElement>("leaveBtn").disabled = locked;
    this.encounter.inert = locked;
    this.history.inert = locked;
    this.quizHints.inert = locked;
    $("quizFooter").inert = locked;
    $("speak").inert = locked;
  }

  setMic(state: MicState): void {
    const b = this.micBtn;
    b.className = `mic-btn ${state}`;
    b.dataset.state = state;
    this.setMicDisabled(state);
    const [en, ja] = MIC_TEXT[state];
    const st = $("micStatus");
    st.dataset.state = state;
    st.querySelector(".en")!.textContent = en;
    st.querySelector(".ja")!.textContent = ja;
    b.setAttribute("aria-label", state === "listening" ? "録音を止める / Stop" : "話す / Talk");
    if (state === "unavailable") this.typeRow.classList.remove("collapsed");
    if (state !== "listening") this.drawWave(null);
  }

  private setMicDisabled(state: MicState): void {
    this.micBtn.disabled = !this.quizInputEnabled || state === "processing" || state === "unavailable";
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
      list.innerHTML = `<div class="hint"><span class="topic">あいさつや、好きなものを聞いてみよう！</span></div>`;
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
      if (lv >= 4 && t.askable !== false) {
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

  talkBubble(text: string | null, x: number, y: number, onClick: () => void): void {
    const region = this.freeRegion();
    const width = Math.min(300, region.right - region.left);
    const centered = Math.max(region.left + width / 2, Math.min(region.right - width / 2, x));
    this.bubble("talk", text, centered, y, false, onClick);
    const bubble = this.bubbles.get("talk");
    if (bubble) bubble.style.maxWidth = `${width}px`;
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

  /** Free screen area to the left of the conversation panels, in CSS pixels. */
  freeRegion(): { left: number; right: number; top: number; bottom: number } {
    const panel = $("talkPanel").getBoundingClientRect();
    return { left: 16, right: Math.max(100, panel.left - 16), top: Math.max(56, this.hud.getBoundingClientRect().bottom + 8), bottom: window.innerHeight - 16 };
  }

  journal(entries: { name: string; status: string; lines: string[] }[], progress: { completed: number; total: number; score: number }): void {
    const body = $("journalBody");
    body.innerHTML = "";
    $("journalProgress").textContent = `クリア ${progress.completed}/${progress.total}　合計ポイント ${progress.score}`;
    if (!entries.length) body.textContent = "町の人に話しかけよう！";
    for (const e of entries) {
      const div = document.createElement("div");
      div.className = "journal-entry";
      div.innerHTML = `<h3></h3><div class="lines"></div>`;
      div.querySelector("h3")!.textContent = `${e.name} - ${e.status}`;
      div.querySelector(".lines")!.textContent = e.lines.join("\n");
      body.appendChild(div);
    }
    $("journal").classList.remove("hidden");
  }
}
