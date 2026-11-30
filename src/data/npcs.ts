/**
 * Residents: who they are (permanent preferences and abilities) and, for some,
 * what they need right now (a challenge). Data only - the conversation engine
 * answers from these facts and never invents or changes them.
 *
 * To add a resident (including one based on a consenting teacher), add an
 * entry here: a look, a place, likes/dislikes and, optionally, a challenge.
 */
import type { Ability, Kind, Size, Use } from "./objects.ts";
import { LAYOUT } from "./layout.ts";

export type HairStyle = "short" | "bob" | "long" | "pigtails" | "bun" | "spiky" | "ponytail" | "bald";
export type Extra = "glasses" | "cap" | "apron" | "beard" | "headband" | "bag" | "sunhat" | "bow";

export interface Look {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  shirt: string;
  pants: string;
  shoes: string;
  skirt?: boolean;
  height: number;
  extras?: Extra[];
  accent?: string;
}

export type Area = "town" | "house";

export interface Place {
  area: Area;
  x: number;
  z: number;
  /** Facing angle (radians); 0 = facing +Z (south, toward the camera). */
  facing: number;
  pose: "stand" | "sit" | "crouch" | "sitGround";
  /** Seat height when sitting. */
  seat?: number;
}

export interface Constraint {
  kind?: Kind[];
  /** Any of these tags. */
  tag?: string[];
  props?: Partial<{ sweet: boolean; cold: boolean; hot: boolean; long: boolean; round: boolean; size: Size }>;
  /** true = must be able (yes or a little); false = must not be able. In this order in riddles. */
  can?: Partial<Record<Ability, boolean>>;
  /** The receiver must be able to use it this way (ride needs a rider they can be). */
  use?: Use;
  excludeDisliked?: boolean;
}

export type ChallengeType = "specific" | "open" | "descriptive" | "investigation" | "riddle" | "mystery";

export interface ChallengeDef {
  type: ChallengeType;
  /** What the resident does with the answer. */
  verb: "eat" | "drink" | "ride" | "play" | "guess";
  /** First words when the player starts talking. */
  opening: string[];
  /** When the player comes back before it's solved. */
  revisit: string[];
  /** The canvas opens only after the player asks a first useful question. */
  requiresExchange: boolean;
  /** One particular answer. */
  target?: string;
  alternatives?: string[];
  /** Any answer satisfying this. */
  accept?: Constraint;
  /** Answer to "What do you want (to do/eat)?" and the aspects it answers. */
  want: { line: string; aspects: string[]; facts: string[] };
  /** Answer to "What is it?" / "Give me a hint". */
  clue?: { line: string; facts: string[] };
  /** Success words; {Obj} = "A horse", {obj} = "a horse", {gen} = "horses". */
  success: string;
  /** Partners in a group scene (Mei and Riku). */
  partners?: string[];
  /** Picnic progress piece this challenge adds. */
  picnic: string;
}

export interface Likes {
  food: string[];
  drink: string[];
  animal: string[];
  sports: string[];
  color: string[];
  subject: string[];
  activity: string[];
  instrument: string[];
  /** Short summary for "What do you like?" */
  summary?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  age: "child" | "adult" | "elder";
  /** "I" or "we" (a group that speaks together). */
  speaksAs: "i" | "we";
  look: Look;
  voice: { pitch: number; rate: number };
  place: Place;
  feeling: string;
  likes: Likes;
  dislikes: Partial<Likes>;
  /** Abilities beyond the defaults for their age: "swim", "ride:bicycle", "play:piano", "play:soccer". */
  can: string[];
  cannot: string[];
  has: string[];
  wantGo?: string;
  /** For "What's your name?" */
  intro: string;
  /** Small talk when there's no task (ambient residents, or after helping). */
  chat: string[];
  challenge?: ChallengeDef;
  /** Ambient residents walk a loop of waypoints. */
  route?: { x: number; z: number; wait?: number; act?: "look" | "water" | "post" | "stretch" | "sit" }[];
  /** Ambient resident's pet (pre-existing animal following them). */
  pet?: string;
}

const L = LAYOUT;
const IN = L.interior.origin;

const NONE: Likes = { food: [], drink: [], animal: [], sports: [], color: [], subject: [], activity: [], instrument: [] };
const likes = (l: Partial<Likes>): Likes => ({ ...NONE, ...l });

export const NPCS: NpcDef[] = [
  {
    id: "hana",
    name: "Hana",
    age: "child",
    speaksAs: "i",
    look: { skin: "#f2c9a0", hair: "#3b2a20", hairStyle: "pigtails", shirt: "#f28aa0", pants: "#4a5a8c", shoes: "#d94f4f", skirt: true, height: 1.28, extras: ["bow"], accent: "#ffd84d" },
    voice: { pitch: 1.35, rate: 0.9 },
    place: { area: "house", x: IN.x + L.interior.table.x, z: IN.z + L.interior.table.z - 0.95, facing: 0, pose: "sit", seat: 0.45 },
    feeling: "hungry",
    likes: likes({
      food: ["carrot", "potato", "broccoli", "strawberry", "corn"],
      drink: ["milk"],
      animal: ["rabbit", "cat"],
      sports: ["swimming"],
      color: ["pink", "green"],
      subject: ["science"],
      activity: ["draw", "swim"],
      summary: "I like vegetables!"
    }),
    dislikes: { food: ["mushroom", "onion", "green pepper", "tomato"], animal: ["spider"] },
    can: ["swim", "cook", "ride:bicycle"],
    cannot: ["drive"],
    has: ["plate", "fork"],
    wantGo: "the zoo",
    intro: "I'm Hana. Nice to meet you!",
    chat: ["That was yummy!", "Grandpa is in the kitchen."],
    challenge: {
      type: "investigation",
      verb: "eat",
      opening: ["I'm hungry..."],
      revisit: ["I'm still hungry..."],
      requiresExchange: true,
      target: "broccoli",
      want: { line: "Well... I want to eat a vegetable.", aspects: ["eat", "thing", "do", "any"], facts: ["want", "category"] },
      clue: { line: "It looks like a little tree!", facts: ["looks"] },
      success: "{Obj}! Yes! Thank you! I love {gen}!",
      picnic: "food"
    }
  },
  {
    id: "jiro",
    name: "Grandpa Jiro",
    age: "elder",
    speaksAs: "i",
    look: { skin: "#e8bf98", hair: "#d8d8d8", hairStyle: "short", shirt: "#7a9e7e", pants: "#5b4a3a", shoes: "#3d2f25", height: 1.55, extras: ["glasses", "beard"] },
    voice: { pitch: 0.75, rate: 0.85 },
    place: { area: "house", x: IN.x + 4.5, z: IN.z - 2.9, facing: 0, pose: "stand" },
    feeling: "hungry",
    likes: likes({
      food: ["natto", "rice", "fish", "banana", "apple", "bread", "cake", "watermelon"],
      drink: ["tea"],
      animal: ["dog", "bird"],
      sports: ["sumo", "baseball"],
      color: ["green", "brown"],
      activity: ["cook", "read"],
      instrument: [],
      summary: "I like rice and natto!"
    }),
    dislikes: { food: ["mushroom", "onion", "peas"], sports: [] },
    can: ["cook", "drive", "swim", "read"],
    cannot: ["skate", "fly", "dance"],
    has: ["glasses", "book"],
    wantGo: "Hokkaido",
    intro: "I'm Jiro. Hana's grandpa!",
    chat: ["Thank you, my friend!", "Hana is a good girl."],
    challenge: {
      type: "open",
      verb: "eat",
      opening: ["Oh, I'm so hungry!", "The fridge is empty. I want to eat something!"],
      revisit: ["I'm still so hungry..."],
      requiresExchange: false,
      accept: { kind: ["food"], excludeDisliked: true },
      want: { line: "Something to eat! Anything is OK.", aspects: ["eat", "thing", "do", "any"], facts: ["want"] },
      clue: { line: "I'm hungry! Any food is OK... but not everything!", facts: [] },
      success: "{Obj}! Thank you! It looks delicious!",
      picnic: "food2"
    }
  },
  {
    id: "kenta",
    name: "Kenta",
    age: "child",
    speaksAs: "i",
    look: { skin: "#eac29b", hair: "#1f1a17", hairStyle: "spiky", shirt: "#3d8bd9", pants: "#2f3b52", shoes: "#f2f2f2", height: 1.32, extras: ["cap"], accent: "#e8473f" },
    voice: { pitch: 1.15, rate: 0.95 },
    place: { area: "town", x: -18, z: 4.4, facing: 0, pose: "sit", seat: 0.42 },
    feeling: "bored",
    likes: likes({
      food: ["hamburger", "hot dog", "curry"],
      drink: ["soda"],
      animal: ["horse", "dog"],
      sports: ["soccer", "baseball"],
      color: ["blue"],
      subject: ["P.E."],
      activity: ["ride", "run", "play"],
      summary: "I like soccer and riding!"
    }),
    dislikes: { food: ["green pepper", "natto"], subject: ["math"] },
    can: ["ride:bicycle", "ride:horse", "ride:skateboard", "ride:elephant", "ride:camel", "skate", "swim", "run", "play:soccer"],
    cannot: ["drive", "fly", "cook"],
    has: ["cap"],
    wantGo: "the park",
    intro: "I'm Kenta!",
    chat: ["Let's go to the park!", "This is so fun!"],
    challenge: {
      type: "investigation",
      verb: "ride",
      opening: ["I'm bored..."],
      revisit: ["I'm still bored..."],
      requiresExchange: true,
      accept: { use: "ride" },
      want: { line: "I want to ride something!", aspects: ["do", "thing", "ride", "play", "any"], facts: ["want"] },
      clue: { line: "I want to ride something fun!", facts: ["want"] },
      success: "{Obj}! Yay! Let's go!",
      picnic: "ride"
    }
  },
  {
    id: "mei",
    name: "Mei",
    age: "child",
    speaksAs: "we",
    look: { skin: "#f0c8a2", hair: "#5a3a26", hairStyle: "ponytail", shirt: "#ffb03b", pants: "#2c2c54", shoes: "#4d4d4d", height: 1.3, extras: ["headband"], accent: "#ffffff" },
    voice: { pitch: 1.3, rate: 0.95 },
    place: { area: "town", x: L.field.x - 1.4, z: L.field.z + 1.2, facing: 0.15, pose: "stand" },
    feeling: "bored",
    likes: likes({
      food: ["onion", "rice ball", "banana"],
      drink: ["water"],
      animal: ["dog"],
      sports: ["soccer", "basketball"],
      color: ["orange"],
      subject: ["P.E.", "music"],
      activity: ["run", "play"],
      summary: "I like soccer!"
    }),
    dislikes: { food: ["natto"], sports: ["golf"] },
    can: ["play:soccer", "play:basketball", "run", "swim", "ride:bicycle"],
    cannot: ["drive", "fly"],
    has: ["water bottle"],
    intro: "I'm Mei. This is my friend Riku.",
    chat: ["Goal!", "Pass the ball!"],
    challenge: {
      type: "investigation",
      verb: "play",
      opening: ["We want to play...", "But we have nothing."],
      revisit: ["We're still waiting..."],
      requiresExchange: true,
      target: "soccer ball",
      want: { line: "We want to play a sport!", aspects: ["do", "play", "thing", "any"], facts: ["want"] },
      clue: { line: "It's a ball. You can kick it!", facts: ["category", "use"] },
      success: "{Obj}! Yes! Let's play soccer!",
      partners: ["riku"],
      picnic: "sports"
    }
  },
  {
    id: "riku",
    name: "Riku",
    age: "child",
    speaksAs: "i",
    look: { skin: "#d9a57c", hair: "#2a1d14", hairStyle: "short", shirt: "#3cb371", pants: "#1f2d3d", shoes: "#e0e0e0", height: 1.34, accent: "#ffffff" },
    voice: { pitch: 1.05, rate: 0.95 },
    place: { area: "town", x: L.field.x + 1.4, z: L.field.z + 0.8, facing: -0.2, pose: "stand" },
    feeling: "bored",
    likes: likes({ food: ["pizza", "hot dog"], sports: ["soccer"], animal: ["shark"], color: ["green"], subject: ["science"], activity: ["run"] }),
    dislikes: { food: ["peas"] },
    can: ["play:soccer", "run", "swim"],
    cannot: ["drive", "fly"],
    has: [],
    intro: "I'm Riku!",
    chat: ["Nice kick!"]
  },
  {
    id: "yui",
    name: "Yui",
    age: "adult",
    speaksAs: "i",
    look: { skin: "#f5d0b0", hair: "#7a3b2e", hairStyle: "long", shirt: "#8e6bd6", pants: "#2d2a40", shoes: "#2d2a40", height: 1.62, accent: "#ffd84d" },
    voice: { pitch: 1.15, rate: 0.9 },
    place: { area: "town", x: L.stage.x, z: L.stage.z + 0.6, facing: 0, pose: "stand" },
    feeling: "sad",
    likes: likes({ food: ["strawberry", "cake"], drink: ["tea"], animal: ["bird", "cat"], sports: ["tennis"], color: ["purple"], subject: ["music"], activity: ["sing", "dance", "play"], instrument: ["guitar", "piano"], summary: "I like music!" }),
    dislikes: { food: ["hot dog"] },
    can: ["play:guitar", "play:piano", "sing", "dance", "drive"],
    cannot: ["play:drums", "fly", "skate"],
    has: ["microphone"],
    intro: "I'm Yui. I'm a musician!",
    chat: ["Do you like my song?", "La la la!"],
    challenge: {
      type: "specific",
      verb: "play",
      opening: ["I'm a musician.", "I want to play the guitar!"],
      revisit: ["I want to play the guitar..."],
      requiresExchange: false,
      target: "guitar",
      want: { line: "I want to play the guitar!", aspects: ["do", "play", "thing", "any"], facts: ["want", "identity"] },
      clue: { line: "A guitar! It has strings.", facts: ["identity"] },
      success: "{Obj}! Thank you! Listen!",
      picnic: "music"
    }
  },
  {
    id: "rio",
    name: "Ms. Rio",
    age: "adult",
    speaksAs: "i",
    look: { skin: "#c98f65", hair: "#2b1b12", hairStyle: "bun", shirt: "#f05d5e", pants: "#f4f1de", shoes: "#8d5a3b", height: 1.64, extras: ["sunhat"], accent: "#f6d55c" },
    voice: { pitch: 1.05, rate: 0.9 },
    place: { area: "town", x: L.picnic.x, z: L.picnic.z + 1.9, facing: 0, pose: "stand" },
    feeling: "hot",
    likes: likes({ food: ["watermelon", "peach", "ice cream", "sandwich"], drink: ["juice", "tea"], animal: ["dolphin"], sports: ["volleyball"], color: ["red", "yellow"], activity: ["cook", "dance"], summary: "I like picnics!" }),
    dislikes: { food: ["hot dog", "curry"] },
    can: ["cook", "drive", "swim", "dance"],
    cannot: ["fly"],
    has: ["picnic basket", "sun hat"],
    wantGo: "the beach",
    intro: "I'm Rio. I'm making the picnic party!",
    chat: ["The picnic party is today!", "Everyone is coming!"],
    challenge: {
      type: "descriptive",
      verb: "eat",
      opening: ["Phew! It's so hot today.", "I want something cold and sweet."],
      revisit: ["It's still so hot! Something cold and sweet, please."],
      requiresExchange: false,
      accept: { kind: ["food", "drink"], props: { cold: true, sweet: true } },
      want: { line: "I want something cold and sweet!", aspects: ["eat", "drink", "thing", "do", "any"], facts: ["want", "cold", "sweet"] },
      clue: { line: "Something cold and sweet!", facts: ["cold", "sweet"] },
      success: "{Obj}! It's cold and sweet! Thank you!",
      picnic: "treat"
    }
  },
  {
    id: "sora",
    name: "Sora",
    age: "child",
    speaksAs: "i",
    look: { skin: "#eccaa5", hair: "#2e2620", hairStyle: "bob", shirt: "#4fb0c6", pants: "#e8d5a3", shoes: "#5a6b7c", height: 1.24, extras: ["sunhat"], accent: "#f2f2f2" },
    voice: { pitch: 1.4, rate: 0.9 },
    place: { area: "town", x: L.pond.x + 1, z: L.pond.z + L.pond.rz + 1.1, facing: Math.PI, pose: "crouch" },
    feeling: "lonely",
    likes: likes({ food: ["ice cream", "grapes"], animal: ["frog", "turtle", "duck"], sports: ["swimming"], color: ["blue"], subject: ["science"], activity: ["swim", "fish"], summary: "I like animals!" }),
    dislikes: { food: ["carrot"], animal: ["bee"] },
    can: ["swim", "read", "draw"],
    cannot: ["drive", "fly", "ride:horse"],
    has: ["net"],
    intro: "I'm Sora. I love the pond!",
    chat: ["Look at the pond!", "The animals are so cute."],
    challenge: {
      type: "riddle",
      verb: "guess",
      opening: ["The pond is so quiet...", "Let's play a riddle game!", "It can swim.", "It can walk.", "It can't fly.", "What is it?"],
      revisit: ["Here's my riddle again!", "It can swim.", "It can walk.", "It can't fly.", "What is it?"],
      requiresExchange: false,
      accept: { kind: ["animal"], can: { swim: true, walk: true, fly: false } },
      want: { line: "Guess my riddle! It can swim, it can walk, and it can't fly.", aspects: ["thing", "do", "any", "play"], facts: [] },
      clue: { line: "It can swim. It can walk. It can't fly!", facts: [] },
      success: "{Obj}! Yes! You got it!",
      picnic: "pond"
    }
  },
  {
    id: "ume",
    name: "Grandma Ume",
    age: "elder",
    speaksAs: "i",
    look: { skin: "#efc9a4", hair: "#eeeeee", hairStyle: "bun", shirt: "#c77dba", pants: "#4b3f5c", shoes: "#3a3030", skirt: true, height: 1.5, extras: ["glasses"] },
    voice: { pitch: 0.95, rate: 0.82 },
    place: { area: "town", x: L.pond.x - L.pond.rx - 2.3, z: L.pond.z + 3, facing: Math.PI / 2 - 0.35, pose: "sit", seat: 0.45 },
    feeling: "happy",
    likes: likes({ food: ["sweet potato", "tea", "cake", "grapes"], drink: ["tea"], animal: ["penguin", "cat", "bird"], color: ["purple"], activity: ["read", "sing"], summary: "I like animals and tea." }),
    dislikes: { food: ["hamburger", "pizza"], animal: ["snake", "spider"] },
    can: ["cook", "sing", "swim"],
    cannot: ["skate", "fly", "drive"],
    has: ["book", "tea"],
    intro: "I'm Ume. I live near the pond.",
    chat: ["What a nice day!", "I love the pond."],
    challenge: {
      type: "mystery",
      verb: "guess",
      opening: ["Hello, dear.", "I'm thinking of an animal.", "Can you guess it? Ask me questions!"],
      revisit: ["I'm still thinking of my animal. Ask me questions!"],
      requiresExchange: true,
      target: "penguin",
      want: { line: "Guess my animal! Ask me questions about it.", aspects: ["thing", "do", "any", "play"], facts: ["category"] },
      clue: { line: "It lives in cold places!", facts: ["lives"] },
      success: "{Obj}! Yes! That's my animal! Wonderful!",
      picnic: "pond2"
    }
  },
  // ---- Ambient residents: no task, but happy to talk (and to receive a drawing) ----
  {
    id: "ben",
    name: "Ben",
    age: "adult",
    speaksAs: "i",
    look: { skin: "#a66e4e", hair: "#1a1310", hairStyle: "short", shirt: "#ffffff", pants: "#2b6cb0", shoes: "#ff5a36", height: 1.72, extras: ["headband"], accent: "#2b6cb0" },
    voice: { pitch: 0.9, rate: 1 },
    place: { area: "town", x: 30, z: 0, facing: 0, pose: "stand" },
    feeling: "fine",
    likes: likes({ food: ["banana", "sandwich", "apple"], drink: ["water"], animal: ["dog", "horse"], sports: ["running", "basketball"], color: ["blue"], subject: ["P.E."], activity: ["run", "swim"], summary: "I like running!" }),
    dislikes: { food: ["cake", "donut"] },
    can: ["run", "swim", "drive", "play:basketball", "ride:bicycle"],
    cannot: ["fly", "play:piano"],
    has: ["water bottle"],
    intro: "Hi! I'm Ben. I'm a P.E. teacher.",
    chat: ["I run every day!", "Running is fun!"],
    route: [
      { x: 25, z: 1 }, { x: 58, z: 1 }, { x: 58, z: -51 }, { x: 24, z: -51, wait: 3, act: "stretch" }, { x: 24, z: -32 }, { x: 25, z: 1 }
    ]
  },
  {
    id: "kato",
    name: "Mrs. Kato",
    age: "elder",
    speaksAs: "i",
    look: { skin: "#e6b993", hair: "#9a9a9a", hairStyle: "bob", shirt: "#e3c567", pants: "#5e6b3a", shoes: "#4a3b2a", height: 1.52, extras: ["apron", "sunhat"], accent: "#5e8b3a" },
    voice: { pitch: 1.0, rate: 0.85 },
    place: { area: "town", x: -52, z: 3, facing: 0, pose: "stand" },
    feeling: "happy",
    likes: likes({ food: ["tomato", "cucumber", "corn", "strawberry"], drink: ["tea"], animal: ["butterfly", "bee", "bird"], color: ["yellow", "green"], activity: ["garden", "cook"], summary: "I like flowers!" }),
    dislikes: { food: ["hamburger"], animal: ["snail"] },
    can: ["cook", "swim"],
    cannot: ["fly", "skate", "drive"],
    has: ["watering can", "flowers"],
    intro: "I'm Mrs. Kato. I love my garden!",
    chat: ["My flowers are pretty!", "Butterflies love flowers."],
    route: [
      { x: -53, z: 3.2, wait: 6, act: "water" }, { x: -47, z: 3.2, wait: 6, act: "water" }, { x: -50, z: 3.6, wait: 4, act: "look" }
    ]
  },
  {
    id: "mori",
    name: "Mr. Mori",
    age: "adult",
    speaksAs: "i",
    look: { skin: "#dcae86", hair: "#2f2a26", hairStyle: "short", shirt: "#3a6ea5", pants: "#23395b", shoes: "#1f1f1f", height: 1.7, extras: ["cap", "bag"], accent: "#e63946" },
    voice: { pitch: 0.85, rate: 0.95 },
    place: { area: "town", x: -40, z: 5, facing: 0, pose: "stand" },
    feeling: "busy",
    likes: likes({ food: ["sandwich", "rice ball", "apple"], drink: ["coffee"], animal: ["cat"], sports: ["baseball"], color: ["red"], activity: ["walk", "read"], summary: "I like walking!" }),
    dislikes: { food: ["broccoli"], animal: ["dog"] },
    can: ["drive", "ride:bicycle", "swim", "cook"],
    cannot: ["fly"],
    has: ["letters", "bag"],
    intro: "I'm Mr. Mori, the mail carrier!",
    chat: ["I have a letter for you! Just kidding!", "I walk all day."],
    route: [
      { x: -50, z: 5 }, { x: -50, z: 3.2, wait: 2, act: "post" }, { x: -34, z: 5 }, { x: -34, z: 3.2, wait: 2, act: "post" },
      { x: -18, z: 5 }, { x: -18.8, z: 4.6, wait: 2, act: "post" }, { x: 12, z: 5 }, { x: 12, z: 4.2, wait: 2, act: "post" }, { x: 20, z: 5, wait: 2 }, { x: -58, z: 5, wait: 2 }
    ]
  },
  {
    id: "aya",
    name: "Aya",
    age: "adult",
    speaksAs: "i",
    look: { skin: "#f1c7a5", hair: "#c48a3f", hairStyle: "ponytail", shirt: "#7cc6a4", pants: "#3b3b58", shoes: "#ffffff", height: 1.6, accent: "#ffffff" },
    voice: { pitch: 1.1, rate: 0.95 },
    place: { area: "town", x: -26, z: -8, facing: 0, pose: "stand" },
    feeling: "happy",
    likes: likes({ food: ["pizza", "cookie", "strawberry"], drink: ["juice"], animal: ["dog"], sports: ["tennis"], color: ["green"], activity: ["walk"], summary: "I like dogs! This is Choco." }),
    dislikes: { food: ["natto"] },
    can: ["drive", "swim", "cook", "play:tennis"],
    cannot: ["fly"],
    has: ["dog"],
    intro: "I'm Aya. And this is my dog, Choco!",
    chat: ["Choco loves walks!", "Choco can swim!"],
    pet: "dog",
    route: [
      { x: -26, z: 5 }, { x: -26, z: -18 }, { x: -20, z: -30, wait: 4, act: "look" }, { x: -8, z: -30 }, { x: 10, z: -30 }, { x: 20, z: -30, wait: 3, act: "look" }, { x: -20, z: -30 }, { x: -26, z: -18 }
    ]
  }
];

const BY_ID = new Map(NPCS.map((n) => [n.id, n]));

export function npc(id: string): NpcDef {
  const n = BY_ID.get(id);
  if (!n) throw new Error(`unknown npc ${id}`);
  return n;
}

export const CHALLENGE_NPCS = NPCS.filter((n) => n.challenge).map((n) => n.id);

/** Picnic pieces in the order the party scene names them. */
export const PICNIC_PIECES = CHALLENGE_NPCS.map((id) => ({ npc: id, piece: npc(id).challenge!.picnic }));
