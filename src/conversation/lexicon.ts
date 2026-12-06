/**
 * Words the conversation engine understands, and the facts it knows about
 * words without a completion model ("talk-only": tomato,
 * cucumber, rice, piano...). NPCs can like, dislike or discuss them
 * truthfully; only library objects (data/objects.ts) can be created.
 */
import { OBJECTS, type Ability, type Can, type Part } from "../data/objects.ts";

export interface TalkThing {
  word: string;
  plural: string;
  kind: "food" | "drink" | "animal" | "instrument" | "thing";
  tags: string[];
  colors?: string[];
  long?: boolean;
  round?: boolean;
  sweet?: boolean;
  cold?: boolean;
  hot?: boolean;
  size?: "small" | "medium" | "big";
  can?: Partial<Record<Ability, Can>>;
  /** Not real (dragon, unicorn). */
  fantasy?: boolean;
}

function t(word: string, kind: TalkThing["kind"], tags: string[], extra: Partial<TalkThing> = {}, plural?: string): TalkThing {
  return { word, plural: plural ?? (/(s|sh|ch|x|o)$/.test(word) ? word + "es" : /[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s"), kind, tags, ...extra };
}

/** Things NPCs can discuss without a matching completion model. */
export const TALK: readonly TalkThing[] = [
  t("tomato", "food", ["vegetable"], { colors: ["red"], round: true, size: "small" }),
  t("cucumber", "food", ["vegetable"], { colors: ["green"], long: true, size: "small" }),
  t("cabbage", "food", ["vegetable"], { colors: ["green"], round: true, size: "medium" }),
  t("lettuce", "food", ["vegetable"], { colors: ["green"], size: "medium" }, "lettuce"),
  t("corn", "food", ["vegetable"], { colors: ["yellow"], long: true, sweet: true, size: "small" }, "corn"),
  t("pumpkin", "food", ["vegetable"], { colors: ["orange"], round: true, size: "big" }),
  t("green pepper", "food", ["vegetable"], { colors: ["green"], size: "small" }),
  t("eggplant", "food", ["vegetable"], { colors: ["purple"], long: true, size: "small" }),
  t("spinach", "food", ["vegetable"], { colors: ["green"], size: "small" }, "spinach"),
  t("orange", "food", ["fruit"], { colors: ["orange"], round: true, sweet: true, size: "small" }),
  t("lemon", "food", ["fruit"], { colors: ["yellow"], size: "small" }),
  t("cherry", "food", ["fruit"], { colors: ["red"], round: true, sweet: true, size: "small" }),
  t("peach", "food", ["fruit"], { colors: ["pink"], round: true, sweet: true, size: "small" }),
  t("melon", "food", ["fruit"], { colors: ["green"], round: true, sweet: true, size: "big" }),
  t("kiwi", "food", ["fruit"], { colors: ["green", "brown"], sweet: true, size: "small" }),
  t("blueberry", "food", ["fruit"], { colors: ["blue"], round: true, sweet: true, size: "small" }, "blueberries"),
  t("mango", "food", ["fruit"], { colors: ["yellow"], sweet: true, size: "small" }),
  t("rice", "food", ["meal"], { colors: ["white"] }, "rice"),
  t("rice ball", "food", ["meal"], { colors: ["white"], size: "small" }),
  t("sushi", "food", ["meal"], {}, "sushi"),
  t("ramen", "food", ["meal"], { hot: true, long: true }, "ramen"),
  t("udon", "food", ["meal"], { hot: true, long: true, colors: ["white"] }, "udon"),
  t("spaghetti", "food", ["meal"], { long: true }, "spaghetti"),
  t("curry", "food", ["meal"], { hot: true, colors: ["brown"] }, "curry"),
  t("salad", "food", ["meal", "vegetable"], { colors: ["green"] }),
  t("soup", "food", ["meal"], { hot: true }, "soup"),
  t("egg", "food", ["meal"], { colors: ["white"], size: "small" }),
  t("cheese", "food", ["meal"], { colors: ["yellow"] }, "cheese"),
  t("meat", "food", ["meal"], { colors: ["brown"] }, "meat"),
  t("steak", "food", ["meal"], { colors: ["brown"], hot: true }),
  t("chicken", "food", ["meal"], { colors: ["brown"] }, "chicken"),
  t("fried chicken", "food", ["meal"], { colors: ["brown"], hot: true }, "fried chicken"),
  t("french fries", "food", ["meal"], { colors: ["yellow"], long: true, hot: true }, "french fries"),
  t("natto", "food", ["meal"], { colors: ["brown"] }, "natto"),
  t("tofu", "food", ["meal"], { colors: ["white"] }, "tofu"),
  t("takoyaki", "food", ["meal"], { round: true, hot: true }, "takoyaki"),
  t("bamboo", "food", ["plant"], { colors: ["green"], long: true }, "bamboo"),
  t("honey", "food", ["sweets"], { colors: ["yellow"], sweet: true }, "honey"),
  t("chocolate", "food", ["sweets"], { colors: ["brown"], sweet: true }, "chocolate"),
  t("candy", "food", ["sweets"], { sweet: true }, "candy"),
  t("pudding", "food", ["sweets"], { colors: ["yellow"], sweet: true, cold: true }, "pudding"),
  t("pancake", "food", ["sweets"], { round: true, sweet: true, hot: true }),
  t("shaved ice", "food", ["sweets"], { sweet: true, cold: true }, "shaved ice"),
  t("popsicle", "food", ["sweets"], { sweet: true, cold: true }),
  t("parfait", "food", ["sweets"], { sweet: true, cold: true }),
  t("yogurt", "food", ["sweets"], { colors: ["white"], cold: true }, "yogurt"),
  t("milk", "drink", [], { colors: ["white"], cold: true }, "milk"),
  t("water", "drink", [], { cold: true }, "water"),
  t("tea", "drink", [], { hot: true, colors: ["green"] }, "tea"),
  t("coffee", "drink", [], { hot: true, colors: ["brown"] }, "coffee"),
  t("soda", "drink", [], { cold: true, sweet: true }, "soda"),
  t("hot chocolate", "drink", [], { hot: true, sweet: true, colors: ["brown"] }, "hot chocolate"),
  t("hippo", "animal", ["zoo"], { colors: ["gray"], size: "big", can: { walk: true, run: true, swim: "some", fly: false } }, "hippos"),
  t("gorilla", "animal", ["zoo"], { colors: ["black"], size: "big", can: { walk: true, run: true, climb: true, fly: false, swim: false } }),
  t("koala", "animal", ["zoo"], { colors: ["gray"], size: "small", can: { walk: true, climb: true, fly: false, swim: "some" } }),
  t("fox", "animal", ["forest"], { colors: ["orange"], size: "small", can: { walk: true, run: true, jump: true, swim: "some", fly: false } }, "foxes"),
  t("wolf", "animal", ["forest"], { colors: ["gray"], size: "medium", can: { walk: true, run: true, jump: true, swim: "some", fly: false } }, "wolves"),
  t("deer", "animal", ["forest"], { colors: ["brown"], size: "big", can: { walk: true, run: true, jump: true, swim: "some", fly: false } }, "deer"),
  t("squirrel", "animal", ["forest"], { colors: ["brown"], size: "small", can: { walk: true, run: true, jump: true, climb: true, fly: false, swim: false } }),
  t("hamster", "animal", ["pet"], { colors: ["brown"], size: "small", can: { walk: true, run: true, fly: false, swim: false } }),
  t("chick", "animal", ["bird"], { colors: ["yellow"], size: "small", can: { walk: true, run: true, fly: false, swim: false } }),
  t("eagle", "animal", ["bird"], { colors: ["brown"], size: "medium", can: { walk: true, fly: true, swim: false } }),
  t("seal", "animal", ["water"], { colors: ["gray"], size: "medium", can: { swim: true, walk: "some", fly: false } }),
  t("otter", "animal", ["water"], { colors: ["brown"], size: "small", can: { swim: true, walk: true, run: true, fly: false } }),
  t("goat", "animal", ["farm"], { colors: ["white"], size: "medium", can: { walk: true, run: true, jump: true, climb: true, fly: false } }),
  t("ant", "animal", ["insect"], { colors: ["black"], size: "small", can: { walk: true, climb: true, fly: false, swim: false } }),
  t("ladybug", "animal", ["insect"], { colors: ["red", "black"], size: "small", can: { walk: true, fly: true, swim: false } }),
  t("dinosaur", "animal", [], { size: "big", can: { walk: true, run: true } }),
  t("dragon", "animal", [], { size: "big", fantasy: true, can: { fly: true, walk: true } }),
  t("unicorn", "animal", [], { colors: ["white"], size: "big", fantasy: true, can: { walk: true, run: true } }),
  t("piano", "instrument", [], {}, "pianos"),
  t("recorder", "instrument", []),
  t("drums", "instrument", [], {}, "drums"),
  t("violin", "instrument", []),
  t("trumpet", "instrument", []),
  t("keyboard harmonica", "instrument", []),
  t("flute", "instrument", []),
  t("castanets", "instrument", [], {}, "castanets"),
  t("tambourine", "instrument", []),
  t("pencil", "thing", ["stationery"]),
  t("eraser", "thing", ["stationery"]),
  t("present", "thing", [])
];

export const TALK_BY_WORD = new Map(TALK.map((x) => [x.word, x]));

/** Categories a question can ask about ("Is it a fruit?", "What animal do you like?"). */
export const CATEGORY_WORDS: Record<string, string> = {
  food: "food", foods: "food", fruit: "fruit", fruits: "fruit", vegetable: "vegetable", vegetables: "vegetable",
  veggie: "vegetable", veggies: "vegetable", sweets: "sweets", sweet: "sweets", dessert: "sweets", desserts: "sweets",
  snack: "sweets", snacks: "sweets", drink: "drink", drinks: "drink", animal: "animal", animals: "animal",
  bird: "bird", birds: "bird", insect: "insect", insects: "insect", bug: "insect", bugs: "insect", pet: "pet", pets: "pet",
  sport: "sports", sports: "sports", vehicle: "vehicle", vehicles: "vehicle", toy: "toy", toys: "toy",
  instrument: "instrument", instruments: "instrument", color: "color", colors: "color", subject: "subject",
  subjects: "subject", ball: "ball", balls: "ball", meal: "meal", plant: "plant", clothes: "clothing",
  season: "season", seasons: "season", place: "place", country: "place", "musical instrument": "instrument"
};

export const COLORS: Record<string, string> = {
  red: "red", blue: "blue", "light blue": "blue", "sky blue": "blue", "dark blue": "blue", navy: "blue", yellow: "yellow",
  green: "green", "light green": "green", orange: "orange", pink: "pink", purple: "purple", violet: "purple",
  brown: "brown", black: "black", white: "white", gray: "gray", grey: "gray", gold: "yellow", silver: "gray", rainbow: "rainbow"
};

/** Adjectives mapped to the property they ask about. */
export const ADJECTIVES: Record<string, { prop: string; value: boolean | string }> = {
  big: { prop: "size", value: "big" }, large: { prop: "size", value: "big" }, huge: { prop: "size", value: "big" },
  giant: { prop: "size", value: "big" }, tall: { prop: "size", value: "big" },
  small: { prop: "size", value: "small" }, little: { prop: "size", value: "small" }, tiny: { prop: "size", value: "small" },
  long: { prop: "long", value: true }, short: { prop: "long", value: false },
  round: { prop: "round", value: true }, circle: { prop: "round", value: true }, circular: { prop: "round", value: true },
  sweet: { prop: "sweet", value: true }, sour: { prop: "sour", value: true }, salty: { prop: "salty", value: true },
  spicy: { prop: "spicy", value: true }, bitter: { prop: "bitter", value: true },
  cold: { prop: "cold", value: true }, cool: { prop: "cold", value: true }, frozen: { prop: "cold", value: true }, icy: { prop: "cold", value: true },
  hot: { prop: "hot", value: true }, warm: { prop: "hot", value: true },
  soft: { prop: "soft", value: true }, fluffy: { prop: "soft", value: true }, hard: { prop: "soft", value: false },
  fast: { prop: "fast", value: true }, quick: { prop: "fast", value: true }, slow: { prop: "fast", value: false },
  cute: { prop: "cute", value: true }, pretty: { prop: "cute", value: true }, scary: { prop: "scary", value: true },
  dangerous: { prop: "scary", value: true }, strong: { prop: "strong", value: true }, heavy: { prop: "heavy", value: true },
  delicious: { prop: "tasty", value: true }, yummy: { prop: "tasty", value: true }, tasty: { prop: "tasty", value: true },
  real: { prop: "real", value: true }, alive: { prop: "alive", value: true }
};

export const FEELINGS: Record<string, string> = {
  hungry: "hungry", starving: "hungry", thirsty: "thirsty", tired: "tired", sleepy: "sleepy", bored: "bored",
  boring: "bored", hot: "hot", cold: "cold", happy: "happy", glad: "happy", sad: "sad", fine: "fine", good: "fine",
  great: "fine", ok: "fine", okay: "fine", "all right": "fine", alright: "fine", angry: "angry", excited: "excited",
  sick: "sick", lonely: "lonely", busy: "busy", nervous: "nervous", scared: "scared", sleeping: "sleepy"
};

/** Verbs for "Can you/it ...?", "I want to ...", "Do you like ...ing?". */
export const VERBS: Record<string, string> = {
  walk: "walk", walking: "walk", walks: "walk", run: "run", running: "run", runs: "run", jog: "run", jogging: "run",
  jump: "jump", jumping: "jump", jumps: "jump", hop: "jump", hopping: "jump", swim: "swim", swimming: "swim", swims: "swim",
  fly: "fly", flying: "fly", flies: "fly", climb: "climb", climbing: "climb", climbs: "climb", talk: "talk", speak: "talk",
  talking: "talk", sing: "sing", singing: "sing", dance: "dance", dancing: "dance", roll: "roll", rolling: "roll",
  bounce: "bounce", bouncing: "bounce", float: "float", floating: "float", cook: "cook", cooking: "cook", read: "read",
  reading: "read", write: "write", writing: "write", draw: "draw", drawing: "draw", ride: "ride", riding: "ride",
  drive: "drive", driving: "drive", skate: "skate", skating: "skate", skateboard: "skate", skateboarding: "skate",
  ski: "ski", skiing: "ski", play: "play", playing: "play", kick: "kick", kicking: "kick", throw: "throw",
  throwing: "throw", catch: "catch", catching: "catch", eat: "eat", eating: "eat", drink: "drink", drinking: "drink",
  sleep: "sleep", sleeping: "sleep", dive: "dive", diving: "dive", sail: "sail", sailing: "sail", fish: "fish",
  fishing: "fish", make: "make", have: "have", go: "go", do: "do", see: "see", watch: "watch", buy: "buy", help: "help",
  study: "study", studying: "study", hug: "hug", wear: "wear", smell: "smell", hit: "hit", shoot: "shoot", sit: "sit",
  rest: "sleep", relax: "sleep", camp: "camp", camping: "camp", hike: "hike", hiking: "hike", cycle: "cycle", cycling: "cycle",
  bike: "cycle", "bike riding": "cycle"
};

export const SPORTS: Record<string, string> = {
  soccer: "soccer", football: "soccer", baseball: "baseball", basketball: "basketball", tennis: "tennis",
  volleyball: "volleyball", swimming: "swimming", badminton: "badminton", "table tennis": "table tennis",
  "ping pong": "table tennis", dodgeball: "dodgeball", "dodge ball": "dodgeball", softball: "softball", rugby: "rugby",
  golf: "golf", skiing: "skiing", skating: "skating", skateboarding: "skateboarding", running: "running",
  jogging: "running", cycling: "cycling", sumo: "sumo", judo: "judo", kendo: "kendo", karate: "karate",
  gymnastics: "gymnastics", "jump rope": "jump rope", "track and field": "running"
};

/** The equipment a sport needs (library ids). */
export const SPORT_GEAR: Record<string, string[]> = {
  soccer: ["soccer ball"], basketball: ["basketball"], baseball: ["baseball", "bat"], softball: ["baseball", "bat"],
  tennis: ["racket"], skateboarding: ["skateboard"], cycling: ["bicycle"]
};

export const SUBJECTS: Record<string, string> = {
  math: "math", maths: "math", english: "English", japanese: "Japanese", science: "science",
  "social studies": "social studies", music: "music", art: "arts and crafts", "arts and crafts": "arts and crafts",
  pe: "P.E.", "p e": "P.E.", "p.e.": "P.E.", "physical education": "P.E.", "home economics": "home economics",
  calligraphy: "calligraphy"
};

export const PLACES: Record<string, string> = {
  park: "the park", pond: "the pond", lake: "the pond", zoo: "the zoo", beach: "the beach", sea: "the sea",
  ocean: "the sea", school: "school", home: "home", house: "home", library: "the library", station: "the station",
  supermarket: "the supermarket", restaurant: "a restaurant", mountain: "the mountains", mountains: "the mountains",
  river: "the river", forest: "the forest", water: "the water", tokyo: "Tokyo", kyoto: "Kyoto", osaka: "Osaka",
  hokkaido: "Hokkaido", okinawa: "Okinawa", australia: "Australia", america: "America", usa: "America",
  italy: "Italy", france: "France", china: "China", korea: "Korea", india: "India", egypt: "Egypt",
  brazil: "Brazil", canada: "Canada", england: "the U.K.", uk: "the U.K.", spain: "Spain", germany: "Germany",
  africa: "Africa", "cold places": "cold places", farm: "a farm", garden: "the garden", desert: "the desert",
  jungle: "the jungle", trees: "the trees", tree: "the trees", field: "a field"
};

/** Parts for "Does it have...?" and "How many ... ?". */
export const PARTS: Record<string, Part | "legs" | "eyes" | "ears" | "arms" | "mouth" | "teeth" | "nose" | "humps"> = {
  wing: "wings", wings: "wings", tail: "tail", tails: "tail", trunk: "trunk", "long nose": "trunk", "long neck": "long neck",
  neck: "long neck", mane: "mane", stripe: "stripes", stripes: "stripes", spot: "spots", spots: "spots", dots: "spots",
  horn: "horn", horns: "horn", shell: "shell", fin: "fins", fins: "fins", beak: "beak", whiskers: "whiskers",
  "long ears": "long ears", "big ears": "big ears", hump: "hump", humps: "humps", pouch: "pouch", pocket: "pouch",
  claw: "claws", claws: "claws", feather: "feathers", feathers: "feathers", wool: "wool", scale: "scales",
  scales: "scales", antenna: "antennae", antennae: "antennae", wheel: "wheels", wheels: "wheels", string: "strings",
  strings: "strings", seed: "seeds", seeds: "seeds", leaf: "leaves", leaves: "leaves", sail: "sail", handle: "handle",
  stick: "handle", fur: "fur", hair: "fur", leg: "legs", legs: "legs", foot: "legs", feet: "legs", eye: "eyes",
  eyes: "eyes", ear: "ears", ears: "ears", arm: "arms", arms: "arms", mouth: "mouth", teeth: "teeth", tooth: "teeth",
  nose: "nose"
};

export const NUMBERS: Record<string, number> = {
  zero: 0, no: 0, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10
};

/** Extra spoken forms for library objects, beyond id, name, plural and aliases in the object data. */
const OBJECT_SYNONYMS: Record<string, string[]> = {
  apple: ["apples"],
  "ice cream": ["icecream", "ice-cream", "ice creams", "soft serve", "ice cream cone"],
  donut: ["doughnut", "doughnuts", "donuts"],
  hamburger: ["burger", "burgers", "hamburgers", "cheeseburger"],
  "hot dog": ["hotdog", "hotdogs", "hot dogs", "sausage", "sausages"],
  lollipop: ["lollipops", "lolly", "lollipop candy"],
  cookie: ["cookies", "biscuit", "biscuits"],
  bread: ["toast", "loaf", "bread roll"],
  cake: ["cakes", "shortcake", "birthday cake", "strawberry cake"],
  peas: ["pea", "green peas", "green pea"],
  potato: ["potatoes"],
  juice: ["cup of juice", "orange juice", "apple juice", "grape juice", "juices", "cup", "cups", "glass of juice", "mug"],
  bicycle: ["bike", "bikes", "bicycles", "cycle"],
  skateboard: ["skate board", "skateboards"],
  sailboat: ["boat", "boats", "sail boat", "yacht", "ship"],
  car: ["cars", "taxi"],
  "soccer ball": ["soccer balls", "football"],
  basketball: ["basketballs", "basket ball"],
  baseball: ["baseballs", "base ball"],
  bat: ["baseball bat", "bats", "baseball bats"],
  racket: ["racquet", "tennis racket", "tennis racquet", "rackets"],
  "teddy bear": ["teddy", "teddy bears", "stuffed animal", "teddy-bear"],
  flower: ["flowers", "rose", "roses", "tulip", "tulips", "sunflower", "sunflowers"],
  umbrella: ["umbrellas"],
  hat: ["hats", "cap", "caps"],
  crown: ["crowns", "tiara"],
  book: ["books", "picture book", "comic", "comic book"],
  rabbit: ["bunny", "bunnies", "rabbits"],
  dog: ["puppy", "puppies", "doggy", "dogs"],
  cat: ["kitten", "kitty", "kittens", "cats"],
  turtle: ["sea turtle", "tortoise", "turtles", "sea turtles"],
  crocodile: ["alligator", "croc", "crocodiles", "alligators"],
  rhinoceros: ["rhino", "rhinos"],
  fish: ["goldfish", "fishes"],
  duck: ["ducks", "duckling"],
  mouse: ["mice"],
  octopus: ["octopi", "octopuses"],
  bird: ["birds", "sparrow", "pigeon", "crow", "bluebird"],
  bee: ["bees", "honeybee", "honey bee"],
  monkey: ["monkeys"],
  horse: ["pony", "horses"],
  sheep: ["lamb"],
  pig: ["piggy", "pigs"],
  guitar: ["guitars"]
};

export type Entity =
  | { type: "object"; id: string; plural: boolean }
  | { type: "talk"; word: string; plural: boolean }
  | { type: "category"; cat: string }
  | { type: "color"; color: string }
  | { type: "adjective"; prop: string; value: boolean | string; word: string }
  | { type: "feeling"; feeling: string }
  | { type: "verb"; verb: string }
  | { type: "sport"; sport: string }
  | { type: "subject"; subject: string }
  | { type: "place"; place: string }
  | { type: "part"; part: string }
  | { type: "number"; n: number };

/** Every spoken form, mapped to the entities it can mean (ambiguous words keep several). */
const FORMS = new Map<string, Entity[]>();
let maxWords = 1;

function add(form: string, e: Entity) {
  const key = form.toLowerCase().replace(/-/g, " ").trim();
  const list = FORMS.get(key) ?? [];
  if (!list.some((x) => JSON.stringify(x) === JSON.stringify(e))) list.push(e);
  FORMS.set(key, list);
  maxWords = Math.max(maxWords, key.split(" ").length);
}

for (const o of OBJECTS) {
  add(o.id, { type: "object", id: o.id, plural: false });
  add(o.name, { type: "object", id: o.id, plural: o.name === o.plural && o.article === "some" });
  if (o.plural !== o.name) add(o.plural, { type: "object", id: o.id, plural: true });
  for (const l of o.labels) if (l !== "cup" && l !== "mug") add(l, { type: "object", id: o.id, plural: false });
  for (const s of OBJECT_SYNONYMS[o.id] ?? []) add(s, { type: "object", id: o.id, plural: /s$/.test(s) && !/ss$/.test(s) });
}
for (const x of TALK) {
  add(x.word, { type: "talk", word: x.word, plural: x.word === x.plural });
  if (x.plural !== x.word) add(x.plural, { type: "talk", word: x.word, plural: true });
}
add("onigiri", { type: "talk", word: "rice ball", plural: false });
add("fries", { type: "talk", word: "french fries", plural: true });
add("kakigori", { type: "talk", word: "shaved ice", plural: false });
add("shaved ice", { type: "talk", word: "shaved ice", plural: false });
add("cocoa", { type: "talk", word: "hot chocolate", plural: false });
add("hot cocoa", { type: "talk", word: "hot chocolate", plural: false });
add("ice pop", { type: "talk", word: "popsicle", plural: false });
add("green tea", { type: "talk", word: "tea", plural: false });
add("cola", { type: "talk", word: "soda", plural: false });
add("candies", { type: "talk", word: "candy", plural: true });
add("pepper", { type: "talk", word: "green pepper", plural: false });
add("beef", { type: "talk", word: "meat", plural: false });
add("pork", { type: "talk", word: "meat", plural: false });
add("noodles", { type: "talk", word: "ramen", plural: true });
add("dinosaurs", { type: "talk", word: "dinosaur", plural: true });
for (const [w, cat] of Object.entries(CATEGORY_WORDS)) add(w, { type: "category", cat });
for (const [w, color] of Object.entries(COLORS)) add(w, { type: "color", color });
for (const [w, a] of Object.entries(ADJECTIVES)) add(w, { type: "adjective", prop: a.prop, value: a.value, word: w });
for (const [w, feeling] of Object.entries(FEELINGS)) add(w, { type: "feeling", feeling });
for (const [w, verb] of Object.entries(VERBS)) add(w, { type: "verb", verb });
for (const [w, sport] of Object.entries(SPORTS)) add(w, { type: "sport", sport });
for (const [w, subject] of Object.entries(SUBJECTS)) add(w, { type: "subject", subject });
for (const [w, place] of Object.entries(PLACES)) add(w, { type: "place", place });
for (const [w, part] of Object.entries(PARTS)) add(w, { type: "part", part });
for (const [w, n] of Object.entries(NUMBERS)) if (w !== "a" && w !== "an" && w !== "no") add(w, { type: "number", n });
for (let n = 0; n <= 20; n++) add(String(n), { type: "number", n });

export interface Found {
  /** Token index range [start, end). */
  start: number;
  end: number;
  text: string;
  entities: Entity[];
}

/** Longest-match scan of a normalised token list. */
export function scan(tokens: readonly string[]): Found[] {
  const out: Found[] = [];
  let i = 0;
  while (i < tokens.length) {
    let hit: Found | null = null;
    for (let n = Math.min(maxWords, tokens.length - i); n >= 1; n--) {
      const text = tokens.slice(i, i + n).join(" ");
      const entities = FORMS.get(text);
      if (entities) {
        hit = { start: i, end: i + n, text, entities };
        break;
      }
    }
    if (hit) {
      out.push(hit);
      i = hit.end;
    } else i++;
  }
  return out;
}

export function talkThing(word: string): TalkThing | undefined {
  return TALK_BY_WORD.get(word);
}
