/**
 * Local, rule-based understanding of what the student said. Fast, offline,
 * deterministic: no AI service sees the child's speech, and nothing here can
 * change an answer - it only works out which question was asked.
 *
 * Natural variations are accepted ("You like carrots?", "Carrot?", "what
 * colour"), and every parse records its form so the NPC can model the full
 * sentence back and scoring can tell a sentence from a single word.
 */
import { CATEGORY_WORDS, SPORT_GEAR, scan, type Entity, type Found } from "./lexicon.ts";

export type Intent =
  | "greet" | "thanks" | "bye" | "name" | "how_are_you" | "feeling_yn"
  | "want_what" | "want_yn" | "like_what" | "dislike_what" | "like_yn"
  | "can_you_what" | "can_you_yn" | "can_it_what" | "can_it_yn"
  | "is_it_yn" | "what_color" | "what_size" | "what_shape" | "has_yn" | "how_many"
  | "have_you_yn" | "have_you_what" | "where_live" | "what_is_it"
  | "what_eat" | "eat_yn"
  | "guess" | "repeat" | "dont_know" | "statement" | "yes" | "no" | "unknown";

/** full = a complete question/sentence; partial = understandable but not standard; fragment = a word or two. */
export type Form = "full" | "partial" | "fragment";

export type Ref = { type: "object"; id: string } | { type: "talk"; word: string };
export type AnswerRef = { kind: "object"; id: string } | { kind: "activity"; verb: string; thing: string } | { kind: "talk"; word: string };

export interface Parsed {
  raw: string;
  text: string;
  intent: Intent;
  form: Form;
  /** Who the question is about. "named" = an explicit thing ("Can a penguin fly?"). */
  about: "you" | "it" | "named" | null;
  named?: Ref;
  /** want_what: eat/drink/do/play/ride/go/thing. like_what / dislike_what: a category or "activity". */
  aspect?: string;
  objects: Ref[];
  /** The noun or activity in the answer slot, independent of other mentions. */
  answer?: AnswerRef;
  categories: string[];
  colors: string[];
  adjectives: { prop: string; value: boolean | string; word: string }[];
  verb?: string;
  sport?: string;
  subject?: string;
  place?: string;
  part?: string;
  feeling?: string;
  number?: number;
  negative: boolean;
  /** "Is it a fruit or a vegetable?" */
  either: boolean;
  greeted: boolean;
  /** Canonical question, for spotting repeats. */
  key: string;
}

const CONTRACTIONS: [RegExp, string][] = [
  [/\bwhat's\b/g, "what is"], [/\bwhats\b/g, "what is"], [/\bit's\b/g, "it is"], [/\bits\b(?= (a|an|big|small|long|round|green|red|blue|yellow|white|black|brown|pink|orange|purple|gray|sweet|cold|hot))/g, "it is"],
  [/\bi'm\b/g, "i am"], [/\bim\b/g, "i am"], [/\bdon't\b/g, "do not"], [/\bdont\b/g, "do not"],
  [/\bdoesn't\b/g, "does not"], [/\bdoesnt\b/g, "does not"], [/\bcan't\b/g, "can not"], [/\bcant\b/g, "can not"],
  [/\bcannot\b/g, "can not"], [/\bisn't\b/g, "is not"], [/\bisnt\b/g, "is not"], [/\baren't\b/g, "are not"],
  [/\byou're\b/g, "you are"], [/\bi'd\b/g, "i would"], [/\bwanna\b/g, "want to"], [/\bgonna\b/g, "going to"],
  [/\bwhere's\b/g, "where is"], [/\bhow's\b/g, "how is"], [/\bthat's\b/g, "that is"], [/\blet's\b/g, "let us"],
  [/\bi'll\b/g, "i will"], [/\bwon't\b/g, "will not"], [/\bwho's\b/g, "who is"], [/\bthey're\b/g, "they are"],
  [/\bwhat're\b/g, "what are"], [/\bdidn't\b/g, "did not"], [/'s\b/g, ""], [/'/g, ""],
  // "What food don't you like?" -> "what food do you not like"
  [/\bdo not you\b/g, "do you not"], [/\bdoes not it\b/g, "does it not"], [/\bis not it\b/g, "is it not"], [/\bcan not it\b/g, "can it not"]
];

/** Frequent speech-recogniser slips in children's questions. */
const ASR_FIXES: [RegExp, string][] = [
  [/\bcolour/g, "color"], [/\bfavourite/g, "favorite"], [/\bgrey\b/g, "gray"],
  [/\bcan (eat|at|hit|in) (walk|run|jump|swim|fly|climb|talk|sing|dance|roll|bounce|float)\b/g, "can it $2"],
  [/^is eat\b/g, "is it"], [/^does eat have\b/g, "does it have"], [/\bwhat color is eat\b/g, "what color is it"],
  [/\bwrite (a|an|the) (bike|bicycle|horse|skateboard|elephant|camel|boat|pony)\b/g, "ride $1 $2"],
  [/\bwhat kind of\b/g, "what"], [/\bwhat type of\b/g, "what"], [/\bwhat sort of\b/g, "what"],
  [/\bwhich\b/g, "what"], [/\bdo you love\b/g, "do you like"], [/\byou love\b/g, "you like"],
  [/\bwould you like to have\b/g, "would you like"], [/\bpe\b/g, "pe"], [/\bp e\b/g, "pe"]
];

const FILLER_START = /^(?:(?:um+|uh+|er+|ah+|oh|well|so|okay|ok|hey|and|then|excuse me|sorry|mm+|hmm+)\s+)+/;

export interface ParseOptions {
  /** Names to strip as vocatives ("Hana, what do you want?"). */
  names?: string[];
}

export function normalize(raw: string, opts: ParseOptions = {}): { text: string; question: boolean } {
  let s = raw.toLowerCase().replace(/[’‘`´]/g, "'").replace(/p\.\s?e\./g, "pe");
  const question = /\?\s*$/.test(s);
  s = s.replace(/[!?,.;:"()\[\]{}]/g, " ").replace(/-/g, " ");
  for (const [re, to] of CONTRACTIONS) s = s.replace(re, to);
  s = s.replace(/\s+/g, " ").trim();
  for (const name of opts.names ?? []) {
    const n = name.toLowerCase();
    s = s.replace(new RegExp(`^(?:hey |hi |hello )?${n}\\b\\s*`), (m) => (m.startsWith("h") ? m.replace(n, "").trim() + " " : "")).trim();
    s = s.replace(new RegExp(`\\s*\\b${n}$`), "").trim();
  }
  s = s.replace(FILLER_START, "");
  s = s.replace(/\bplease\b/g, " ").replace(/\s+/g, " ").trim();
  for (const [re, to] of ASR_FIXES) s = s.replace(re, to);
  return { text: s.replace(/\s+/g, " ").trim(), question };
}

const ARTICLES = new Set(["a", "an", "the", "some", "any"]);

/** Things mentioned. Words that are also colours ("orange") count as things only after an article. */
function refsOf(found: Found[], tokens: readonly string[]): Ref[] {
  const out: Ref[] = [];
  for (const f of found) {
    const e = f.entities.find((x) => x.type === "object" || x.type === "talk");
    if (!e) continue;
    const alsoColor = f.entities.some((x) => x.type === "color");
    if (alsoColor && !ARTICLES.has(tokens[f.start - 1] ?? "") && !/s$/.test(f.text)) continue;
    out.push(e.type === "object" ? { type: "object", id: e.id } : { type: "talk", word: e.word });
  }
  return out;
}

/** Drop the colour reading of a word used as a thing, and the category reading of a bare adjective ("Is it sweet?"). */
function disambiguate(p: Parsed, found: Found[], tokens: readonly string[]): void {
  for (const f of found) {
    const prev = tokens[f.start - 1] ?? "";
    const thing = f.entities.some((x) => x.type === "object" || x.type === "talk");
    if (thing && f.entities.some((x) => x.type === "color") && (ARTICLES.has(prev) || /s$/.test(f.text))) {
      const c = f.entities.find((x) => x.type === "color") as { color: string };
      p.colors = p.colors.filter((x) => x !== c.color);
    }
    if (f.text === "sweet" && !ARTICLES.has(prev)) p.categories = p.categories.filter((c) => c !== "sweets");
    if (f.text === "drink" && !ARTICLES.has(prev)) p.categories = p.categories.filter((c) => c !== "drink");
  }
}

function first<T extends Entity["type"]>(found: Found[], type: T): Extract<Entity, { type: T }> | undefined {
  for (const f of found) {
    const e = f.entities.find((x) => x.type === type);
    if (e) return e as Extract<Entity, { type: T }>;
  }
  return undefined;
}

function all<T extends Entity["type"]>(found: Found[], type: T): Extract<Entity, { type: T }>[] {
  const out: Extract<Entity, { type: T }>[] = [];
  for (const f of found) for (const e of f.entities) if (e.type === type) out.push(e as Extract<Entity, { type: T }>);
  return out;
}

const WANT_VERBS = new Set(["eat", "drink", "do", "play", "ride", "go", "have", "make", "see", "buy", "watch"]);

function answerIn(phrase: string, mode: "identity" | "want" | "fragment" | "quiz" | "quiz-identity", verb?: string): AnswerRef | undefined {
  const [first, ...rest] = phrase.split(" ");
  const hasArticle = ARTICLES.has(first);
  const words = hasArticle ? rest : [first, ...rest];
  if (!words[0]) return;
  const found = scan(words);
  const noun = found.at(-1);
  // The answer must fill the slot. Known colors and adjectives may modify it.
  const modifiers = found.slice(0, -1);
  if (noun?.end === words.length && noun.start === modifiers.reduce((n, f) => n + f.end - f.start, 0)
    && modifiers.every((f) => f.entities.some((e) => e.type === "color" || e.type === "adjective"))) {
    const entities = noun.entities;
    if (mode === "identity" && entities.some((e) => e.type === "category")) return;
    if ((mode === "identity" || mode === "quiz-identity") && !hasArticle && colorsOrAdjectives(entities)) return;
    const sport = entities.find((e) => e.type === "sport")?.sport;
    if (sport && (mode === "want" || mode === "fragment") && !hasArticle && (!verb || ["play", "cycle", "skate"].includes(verb))) {
      return Object.hasOwn(SPORT_GEAR, sport) ? { kind: "activity", verb: verb ?? "play", thing: sport } : { kind: "talk", word: sport };
    }
    const object = entities.find((e) => e.type === "object");
    if (object) return { kind: "object", id: object.id };
    const talk = entities.find((e) => e.type === "talk");
    if (talk && (mode !== "fragment" || hasArticle || !colorsOrAdjectives(entities))) return { kind: "talk", word: talk.word };
    return;
  }
  if (!found.length && words.length === 1 && /^[a-z]+$/.test(words[0]) && !/^(?:it|that|this|one|something|anything|not|to|you|me|a|an|the|some)$/.test(words[0])) {
    return { kind: "talk", word: words[0] };
  }
}

/** Read a noun phrase or an identification. Other question forms have no answer slot. */
export function quizAnswer(raw: string): AnswerRef | undefined {
  const { text } = normalize(raw);
  const prefix = /^(?:(?:i think|i guess|maybe|perhaps) )?(it is |that is |they are |is it |is that |are they )?/.exec(text)!;
  return answerIn(text.slice(prefix[0].length), prefix[1] ? "quiz-identity" : "quiz");
}

function colorsOrAdjectives(entities: Entity[]): boolean {
  return entities.some((e) => e.type === "color" || e.type === "adjective");
}

function categoryAspect(word: string | undefined): string | undefined {
  if (!word) return undefined;
  const w = word.trim();
  if (CATEGORY_WORDS[w]) return CATEGORY_WORDS[w];
  const last = w.split(" ").pop() ?? "";
  return CATEGORY_WORDS[last];
}

function emptyParse(raw: string, text: string): Parsed {
  return {
    raw, text, intent: "unknown", form: "fragment", about: null, objects: [], categories: [], colors: [], adjectives: [],
    negative: false, either: false, greeted: false, key: ""
  };
}

export function parse(raw: string, opts: ParseOptions = {}): Parsed {
  const { text: t0, question } = normalize(raw, opts);
  const p = emptyParse(raw, t0);
  let s = t0;
  const greet = s.match(/^(?:hello|hi|hey|good morning|good afternoon|good evening|nice to meet you)(?: there| everyone)?\b\s*/);
  if (greet) {
    p.greeted = true;
    s = s.slice(greet[0].length).trim();
    s = s.replace(FILLER_START, "");
  }
  p.text = s;
  const tokens = s ? s.split(" ") : [];
  const found = scan(tokens);
  p.objects = refsOf(found, tokens);
  p.categories = all(found, "category").map((e) => e.cat);
  p.colors = all(found, "color").map((e) => e.color);
  p.adjectives = all(found, "adjective").map((e) => ({ prop: e.prop, value: e.value, word: e.word }));
  p.verb = first(found, "verb")?.verb;
  p.sport = first(found, "sport")?.sport;
  p.subject = first(found, "subject")?.subject;
  p.place = first(found, "place")?.place;
  p.part = first(found, "part")?.part;
  p.feeling = first(found, "feeling")?.feeling;
  p.number = first(found, "number")?.n;
  p.negative = /\b(not|no|never)\b/.test(s);
  p.either = /\bor\b/.test(s);
  disambiguate(p, found, tokens);

  const set = (intent: Intent, form: Form, about: Parsed["about"] = null) => {
    p.intent = intent;
    p.form = form;
    p.about = about;
    return p;
  };

  classify(p, s, question, set);
  if (p.intent === "unknown" && p.greeted && !s) set("greet", "full");
  p.key = keyOf(p);
  return p;
}

function classify(p: Parsed, s: string, question: boolean, set: (i: Intent, f: Form, a?: Parsed["about"]) => Parsed): void {
  let m: RegExpMatchArray | null;
  if (!s) return;

  if (/^(?:good ?bye|bye(?: bye)?|see you(?: later| again| tomorrow| next time)?|see ya)$/.test(s)) { set("bye", "full"); return; }
  if (/^(?:thank you|thanks)(?: very much| so much| a lot)?$/.test(s)) { set("thanks", "full"); return; }
  if (/\bwhat is your name\b|\bwho are you\b|^your name\b|\bwhat are you called\b|\bmay i have your name\b/.test(s)) { set("name", /^your name/.test(s) ? "partial" : "full", "you"); return; }
  if (/^how are you\b|^how do you feel\b|^what is (?:wrong|the matter|up)\b|^what happened\b|^are you (?:ok|okay|all right|alright)$|^is everything (?:ok|okay|all right)/.test(s)) { set("how_are_you", "full", "you"); return; }
  if (/\b(?:hint|clue)s?\b|^what is it$|^what is that$|^what is the answer$|^what does it look like$|^tell me more(?: about it)?$|^what is this$/.test(s)) { set("what_is_it", "full", "it"); return; }
  if (/^(?:pardon(?: me)?|sorry|what|huh|one more time|again|say (?:it|that) again|repeat(?: that| it)?|can you (?:say|repeat) (?:it|that)(?: again)?|could you say (?:it|that) again|what did you say|slowly|more slowly|slow down)$/.test(s)) { set("repeat", "full"); return; }
  if (/\b(?:i do not know|i have no idea|no idea|i do not understand|i give up|it is (?:too )?difficult|too difficult|help me|i am not sure|i can not do it)\b/.test(s)) { set("dont_know", "full"); return; }

  if ((m = s.match(/^(?:are you|you are|you|r u)(?: very| so| really| a little)? (\w+(?: \w+)?)$/)) && p.feeling) {
    set("feeling_yn", /^are you/.test(s) ? "full" : "partial", "you");
    return;
  }
  if (/^what (?:does|do) (?:it|they|he|she) eat\b|^what (?:it|they) eat\b/.test(s)) { set("what_eat", /^what (?:does|do)/.test(s) ? "full" : "partial", "it"); return; }
  if (/^(?:does|do) (?:it|they|he|she) (?:eat|like)\b|^(?:it|they) eats?\b.*/.test(s) && p.objects.length) { set("eat_yn", /^(?:does|do)/.test(s) ? "full" : "partial", "it"); return; }

  // ---- want --------------------------------------------------------------
  if ((m = s.match(/\bwhere (?:do |would )?you (?:want|would like|like) to go\b/))) { p.aspect = "go"; set("want_what", m[0].startsWith("where do") || m[0].startsWith("where would") ? "full" : "partial", "you"); return; }
  if ((m = s.match(/^what(?: (\w+(?: \w+)??))?? (do |did |would |does )?you (?:want|would like|need) to (\w+)/))) {
    const verb = m[3];
    p.aspect = WANT_VERBS.has(verb) ? (verb === "have" ? "thing" : verb) : "do";
    const cat = categoryAspect(m[1]);
    if (cat) p.categories = [cat, ...p.categories.filter((c) => c !== cat)];
    set("want_what", m[2] ? "full" : "partial", "you");
    return;
  }
  if ((m = s.match(/^what(?: (\w+(?: \w+)??))?? (do |did |would |does )?you (?:want|need|would like)\b/))) {
    const cat = categoryAspect(m[1]);
    p.aspect = cat === "food" || cat === "fruit" || cat === "vegetable" || cat === "sweets" ? "eat" : cat === "drink" ? "drink" : cat === "sports" ? "play" : cat === "place" ? "go" : "thing";
    if (cat) p.categories = [cat, ...p.categories.filter((c) => c !== cat)];
    set("want_what", m[2] || /would like/.test(s) ? "full" : "partial", "you");
    return;
  }
  if (/^what would you like$/.test(s)) { p.aspect = "thing"; set("want_what", "full", "you"); return; }
  if ((m = s.match(/^(?:(do|did) )?you (?:want|need|would like)\b|^would you like\b|^how about\b|^what about\b|^want\b|^need\b/))) {
    const after = s.replace(/^.*?\b(?:want|need|would like|like|about)\b\s*/, "");
    const toVerb = after.match(/^to (\w+)\b\s*/);
    if (toVerb) p.verb = toVerbFrom(toVerb[1]) ?? toVerb[1];
    else p.verb = undefined;
    p.answer = answerIn(toVerb ? after.slice(toVerb[0].length) : after, "want", p.verb);
    const form: Form = m[1] || /^(would you like|how about|what about)\b/.test(s) || (!question && /^you want\b/.test(s) && p.answer) ? "full" : /^(want|need)\b/.test(s) ? "fragment" : "partial";
    set("want_yn", form, "you");
    return;
  }

  // ---- like ----------------------------------------------------------------
  if ((m = s.match(/^what(?: (\w+(?: \w+)??))?? (do |does )?you (?:do not like|not like|hate|dislike)\b/)) || (m = s.match(/^what is your least favorite(?: (\w+(?: \w+)?))?/))) {
    p.aspect = categoryAspect(m[1]) ?? "food";
    set("dislike_what", m[2] || /least favorite/.test(s) ? "full" : "partial", "you");
    return;
  }
  if ((m = s.match(/^what (do |does )?you like to (\w+)/))) {
    const v = m[2];
    p.aspect = v === "eat" ? "food" : v === "drink" ? "drink" : v === "play" ? "sports" : "activity";
    set("like_what", m[1] ? "full" : "partial", "you");
    return;
  }
  if ((m = s.match(/^what(?: (\w+(?: \w+)??))?? (do |did |does )?you like\b/))) {
    p.aspect = categoryAspect(m[1]) ?? (m[1] && /^(sport|sports)$/.test(m[1]) ? "sports" : undefined) ?? "any";
    set("like_what", m[2] ? "full" : "partial", "you");
    return;
  }
  if ((m = s.match(/^what is your favorite(?: (\w+(?: \w+)?))?/))) {
    p.aspect = categoryAspect(m[1]) ?? "any";
    set("like_what", "full", "you");
    return;
  }
  if ((m = s.match(/^(?:(do|did) )?you like\b|^like\b|^do you not like\b|^is (?:it|that) your favorite\b/))) {
    const after = s.replace(/^.*?\blike\b\s*/, "");
    const toVerb = after.match(/^to (\w+)/);
    if (toVerb) p.verb = toVerbFrom(toVerb[1]) ?? p.verb;
    else if (p.objects.length || p.categories.length || p.sport || p.colors.length || p.subject) p.verb = /ing\b/.test(after) && !p.sport ? p.verb : undefined;
    const form: Form = m[1] || /^do you not like/.test(s) || /^is/.test(s) ? "full" : /^like\b/.test(s) ? "fragment" : "partial";
    set("like_yn", form, "you");
    return;
  }

  // ---- can -------------------------------------------------------------------
  if (/^what can you (?:do|play)\b/.test(s)) { p.aspect = /play/.test(s) ? "play" : "do"; set("can_you_what", "full", "you"); return; }
  if (/^what can (?:it|they|he|she) do\b/.test(s)) { set("can_it_what", "full", "it"); return; }
  if ((m = s.match(/^(?:can|could) you\b|^are you able to\b|^you can\b/))) {
    set("can_you_yn", /^you can/.test(s) ? "partial" : "full", "you");
    return;
  }
  if ((m = s.match(/^(?:can|could) (it|they|he|she)\b|^(it|they) can\b/))) {
    set("can_it_yn", m[2] ? "partial" : "full", "it");
    return;
  }
  if ((m = s.match(/^(?:can|could) (?:a |an |the )?(.+?) (walk|run|jump|swim|fly|climb|talk|sing|dance|roll|bounce|float|hop|speak)s?\b/)) && p.objects.length) {
    p.named = p.objects[0];
    p.verb = toVerbFrom(m[2]) ?? p.verb;
    set("can_it_yn", "full", "named");
    return;
  }

  // ---- describe it -----------------------------------------------------------
  if (/^what colors? do you like\b/.test(s)) { p.aspect = "color"; set("like_what", "full", "you"); return; }
  if (/\bwhat colors?\b/.test(s)) {
    if (p.objects.length && !/\b(?:is it|is that|are they|it is)\b/.test(s)) p.named = p.objects[0];
    set("what_color", /\bwhat colors? (?:is|are) (?:it|they|that)\b|\bwhat colors? (?:is|are) (?:the|a|an) /.test(s) ? "full" : /what colors?$/.test(s) ? "fragment" : "partial", p.named ? "named" : "it");
    return;
  }
  if (/^color$/.test(s)) { set("what_color", "fragment", "it"); return; }
  if (/^how big\b|\bwhat size\b|^is it big or small\b|^big or small$/.test(s)) { set("what_size", /^how big (?:is|are) (?:it|they)|^is it big or small|^what size is it/.test(s) ? "full" : "partial", "it"); return; }
  if (/\bwhat shape\b/.test(s)) { set("what_shape", /^what shape is it/.test(s) ? "full" : "partial", "it"); return; }
  if ((m = s.match(/^how many (\w+)/))) {
    const named = /\b(?:does|do) (?:a |an |the )?(.+?) have\b/.exec(s);
    if (named && !/^(?:it|they)$/.test(named[1]) && p.objects.length) p.named = p.objects[0];
    set("how_many", /\b(?:does|do) .+ have\b/.test(s) ? "full" : "partial", p.named ? "named" : "it");
    return;
  }
  if ((m = s.match(/^(?:does|do) (it|they|he|she) have\b|^has it got\b|^(it|they) (?:has|have)\b/))) {
    set("has_yn", m[2] ? "partial" : "full", "it");
    return;
  }
  if ((m = s.match(/^(?:does|do) (?:a |an |the )?(.+?) have\b/)) && p.objects.length && !/^you\b/.test(m[1])) {
    p.named = p.objects.find((r) => s.indexOf(nameOfRef(r)) < s.indexOf(" have")) ?? p.objects[0];
    set("has_yn", "full", "named");
    return;
  }
  if (/\bwhere does (?:it|he|she) live\b|\bwhere do they live\b|^(?:does|do) (?:it|they) live\b|\bwhere is its home\b|^where (?:does )?it live/.test(s)) {
    set("where_live", /\bwhere does (?:it|he|she) live\b|^(?:does|do) (?:it|they) live\b|\bwhere do they live\b/.test(s) ? "full" : "partial", "it");
    return;
  }
  if (/^what do you have\b|^what have you got\b/.test(s)) { set("have_you_what", "full", "you"); return; }
  if ((m = s.match(/^(?:(do|did) )?you have\b|^have you got\b/))) { set("have_you_yn", m[1] || /^have you got/.test(s) ? "full" : "partial", "you"); return; }

  if ((m = s.match(/^(?:(?:is|are|was) (?:it|they|that|this|he|she)|is the (?:food|animal|thing|vegetable|fruit|sweet|drink))\b\s*/))) {
    p.answer = answerIn(s.slice(m[0].length), "identity");
    set(p.answer ? "guess" : "is_it_yn", "full", "it");
    return;
  }
  if ((m = s.match(/^(it is|that is|they are|it) (\S.*)$/))) {
    p.answer = answerIn(m[2], "identity");
    if (p.answer) { set("guess", m[1] === "it" ? "partial" : "full", "it"); return; }
    if (p.adjectives.length || p.colors.length || p.categories.length) { set("is_it_yn", "partial", "it"); return; }
    return;
  }
  if ((m = s.match(/^(?:i think|i guess|maybe|perhaps) (?:it is )?(.+)$/))) {
    p.answer = answerIn(m[1], "identity");
    if (p.answer) { set("guess", "full", "it"); return; }
  }

  // ---- small talk statements -------------------------------------------------
  if (/^i (?:am|like|love|have|want|can|do not like|play|go|live|was|went|will|think)\b/.test(s)) { set("statement", "full"); return; }
  if (/^(?:yes|yeah|yep|yup|sure|of course|ok|okay|all right|alright|i do|i can|good)\b/.test(s) && s.split(" ").length <= 4) { set("yes", "full"); return; }
  if (/^(?:no|nope|not really|i do not|i can not)\b/.test(s) && s.split(" ").length <= 4) { set("no", "full"); return; }

  // ---- fragments ---------------------------------------------------------------
  // A word or two the game knows ("Carrot?", "Green?"); noise around a noun is not a guess.
  const covered = new Set<number>();
  for (const f of scan(s.split(" "))) for (let i = f.start; i < f.end; i++) covered.add(i);
  const words = s.split(" ");
  const stray = words.filter((w, i) => !covered.has(i) && !/^(?:a|an|the|some|is|it|that|this|maybe|please|ok|okay)$/.test(w));
  if (words.length > 4 || stray.length > 1) return;
  const candidate = answerIn(s, "fragment");
  if (candidate && (candidate.kind !== "talk" || p.objects.length || p.sport || question)) {
    p.answer = candidate;
    set(candidate.kind === "activity" || p.sport && !p.objects.length ? "want_yn" : "guess", "fragment", candidate.kind === "activity" ? "you" : "it");
    return;
  }
  if (p.feeling && !p.adjectives.length) { set("feeling_yn", "fragment", "you"); return; }
  if (p.colors.length || p.adjectives.length || p.categories.length) { set("is_it_yn", "fragment", "it"); return; }
  if (p.part) { set("has_yn", "fragment", "it"); return; }
  if (p.verb && /^(?:walk|run|jump|swim|fly|climb|talk|sing|dance|roll|bounce|float)$/.test(p.verb)) { set("can_it_yn", "fragment", "it"); return; }
}

function toVerbFrom(word: string): string | undefined {
  const found = scan([word]);
  return found[0]?.entities.find((e) => e.type === "verb")?.type === "verb" ? (found[0].entities.find((e) => e.type === "verb") as { verb: string }).verb : WANT_VERBS.has(word) ? word : undefined;
}

export function nameOfRef(r: Ref): string {
  return r.type === "object" ? r.id : r.word;
}

function keyOf(p: Parsed): string {
  const parts = [
    p.intent,
    p.about ?? "",
    p.aspect ?? "",
    p.named ? nameOfRef(p.named) : "",
    p.objects.map(nameOfRef).sort().join("+"),
    [...new Set(p.categories)].sort().join("+"),
    [...new Set(p.colors)].sort().join("+"),
    p.adjectives.map((a) => `${a.prop}=${a.value}`).sort().join("+"),
    p.verb ?? "",
    p.sport ?? "",
    p.subject ?? "",
    p.part ?? "",
    p.intent === "feeling_yn" ? p.feeling ?? "" : "",
    p.intent === "where_live" ? p.place ?? "" : ""
  ];
  return parts.join("|");
}

const FORM_SCORE: Record<Form, number> = { full: 3, partial: 2, fragment: 1 };

/** Pick the most meaningful of the recogniser's alternatives. */
export function bestParse(alternatives: readonly string[], opts: ParseOptions = {}): Parsed {
  let best: Parsed | null = null;
  let bestScore = -1;
  alternatives.forEach((alt, i) => {
    if (!alt.trim()) return;
    const p = parse(alt, opts);
    const entities = p.objects.length + p.categories.length + p.colors.length + p.adjectives.length + (p.verb ? 1 : 0) + (p.sport ? 1 : 0);
    const score = (p.intent === "unknown" ? 0 : 10 + FORM_SCORE[p.form] * 2) + Math.min(entities, 2) * 0.5 - i * 0.3;
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  });
  return best ?? parse(alternatives[0] ?? "", opts);
}
