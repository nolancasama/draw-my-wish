/**
 * The object library: everything a drawing can become.
 *
 * Every entry is (1) a category the sketch model really recognises (`labels`,
 * verified against the model file by objects.test.ts), (2) described by curated
 * properties the conversation engine answers from, and (3) given at least one
 * implemented use (world/behaviors.ts) and a 3D model (world/models.ts).
 * Recognised labels that are not in the library are "can't make that yet".
 *
 * Animal abilities are kid-level common knowledge, editable by teachers:
 * true = yes, false = no, "some" = "a little" (technically yes, not typical).
 * Riddles accept "some" as "can", so a legitimate answer is never rejected.
 */

export type Kind = "food" | "drink" | "animal" | "vehicle" | "sports" | "instrument" | "toy" | "clothing" | "plant" | "thing";
export type Ability = "walk" | "run" | "jump" | "swim" | "fly" | "climb" | "talk" | "sing" | "roll" | "bounce" | "float";
export type Can = boolean | "some";
export type Use =
  | "eat" | "drink" | "ride" | "drive" | "sail" | "kick" | "throw" | "hit" | "shoot" | "play"
  | "wear" | "hug" | "smell" | "open" | "read" | "pet" | "feed";
export type Size = "small" | "medium" | "big";
export type EatStyle = "bite" | "peel" | "lick" | "pick" | "slice" | "sip";
export type Part =
  | "wings" | "tail" | "trunk" | "long neck" | "mane" | "stripes" | "spots" | "horn" | "shell" | "fins"
  | "beak" | "whiskers" | "long ears" | "big ears" | "hump" | "pouch" | "claws" | "feathers" | "wool"
  | "scales" | "antennae" | "wheels" | "strings" | "seeds" | "leaves" | "sail" | "handle" | "fur";

export const ABILITIES: readonly Ability[] = ["walk", "run", "jump", "swim", "fly", "climb", "talk", "sing", "roll", "bounce", "float"];

export interface ObjectDef {
  /** Library id: the English word the game says ("turtle", "juice"). */
  id: string;
  /** Sketch-model labels that make this object. */
  labels: string[];
  /** Singular display name. */
  name: string;
  plural: string;
  /** "a" / "an", or "some" for things said without a count (bread, grapes). */
  article: "a" | "an" | "some";
  /** How it is offered when the article alone sounds odd ("a cup of juice"). */
  phrase?: string;
  ja: string;
  kind: Kind;
  /** fruit, vegetable, sweets, meal, pet, farm, bird, insect, sea, ball, ... */
  tags: string[];
  colors: string[];
  /** Comes in many colours (cats, cars): colour questions answer "many colours". */
  anyColor?: boolean;
  size: Size;
  long?: boolean;
  round?: boolean;
  sweet?: boolean;
  cold?: boolean;
  hot?: boolean;
  soft?: boolean;
  legs?: number;
  wheels?: number;
  parts?: Part[];
  /** What it can do by itself. Unlisted abilities are "no". */
  can: Partial<Record<Ability, Can>>;
  /** What people (or animals) can do with it. */
  uses: Use[];
  eatStyle?: EatStyle;
  /** Lives in water: appears in a bubble and swims to the pond. */
  needsWater?: boolean;
  /** Who can ride it. */
  rider?: "child" | "adult";
  /** A gentle description clue ("It looks like a little tree."). */
  looksLike?: string;
  /** What this animal likes to eat (library ids or talk words). */
  eats?: string[];
  /** Where it lives (kid-level). */
  lives?: string;
}

type Def = Omit<ObjectDef, "plural" | "article" | "name"> & Partial<Pick<ObjectDef, "plural" | "article" | "name">>;

const yes = true;
const no = false;
const some = "some" as const;

/** Animal ability rows: walk, run, jump, swim, fly, climb. */
function moves(walk: Can, run: Can, jump: Can, swim: Can, fly: Can, climb: Can): Partial<Record<Ability, Can>> {
  return { walk, run, jump, swim, fly, climb };
}

const DEFS: Def[] = [
  // ---- Fruit -------------------------------------------------------------
  { id: "apple", labels: ["apple"], ja: "りんご", kind: "food", tags: ["fruit"], colors: ["red"], size: "small", round: yes, sweet: yes, can: { roll: yes }, uses: ["eat"], eatStyle: "bite", article: "an" },
  { id: "banana", labels: ["banana"], ja: "バナナ", kind: "food", tags: ["fruit"], colors: ["yellow"], size: "small", long: yes, sweet: yes, can: {}, uses: ["eat"], eatStyle: "peel" },
  { id: "grapes", labels: ["grapes"], name: "grapes", plural: "grapes", article: "some", ja: "ぶどう", kind: "food", tags: ["fruit"], colors: ["purple"], size: "small", round: yes, sweet: yes, can: {}, uses: ["eat"], eatStyle: "pick" },
  { id: "strawberry", labels: ["strawberry"], plural: "strawberries", ja: "いちご", kind: "food", tags: ["fruit"], colors: ["red"], size: "small", sweet: yes, parts: ["seeds", "leaves"], can: {}, uses: ["eat"], eatStyle: "bite" },
  { id: "pear", labels: ["pear"], ja: "なし", kind: "food", tags: ["fruit"], colors: ["green", "yellow"], size: "small", sweet: yes, can: { roll: yes }, uses: ["eat"], eatStyle: "bite" },
  { id: "pineapple", labels: ["pineapple"], ja: "パイナップル", kind: "food", tags: ["fruit"], colors: ["yellow", "green"], size: "medium", sweet: yes, parts: ["leaves"], can: {}, uses: ["eat"], eatStyle: "slice" },
  { id: "watermelon", labels: ["watermelon"], ja: "すいか", kind: "food", tags: ["fruit"], colors: ["green", "red"], size: "big", round: yes, sweet: yes, cold: yes, parts: ["seeds"], can: { roll: yes }, uses: ["eat"], eatStyle: "slice" },
  // ---- Vegetables --------------------------------------------------------
  { id: "carrot", labels: ["carrot"], ja: "にんじん", kind: "food", tags: ["vegetable"], colors: ["orange"], size: "small", long: yes, parts: ["leaves"], can: {}, uses: ["eat", "feed"], eatStyle: "bite" },
  { id: "broccoli", labels: ["broccoli"], name: "broccoli", plural: "broccoli", article: "some", ja: "ブロッコリー", kind: "food", tags: ["vegetable"], colors: ["green"], size: "small", can: {}, uses: ["eat"], eatStyle: "bite", looksLike: "It looks like a little tree!" },
  { id: "potato", labels: ["potato"], plural: "potatoes", ja: "じゃがいも", kind: "food", tags: ["vegetable"], colors: ["brown"], size: "small", round: yes, can: { roll: yes }, uses: ["eat"], eatStyle: "bite" },
  { id: "onion", labels: ["onion"], ja: "たまねぎ", kind: "food", tags: ["vegetable"], colors: ["brown", "white"], size: "small", round: yes, can: { roll: yes }, uses: ["eat"], eatStyle: "bite", article: "an" },
  { id: "mushroom", labels: ["mushroom"], ja: "きのこ", kind: "food", tags: ["vegetable"], colors: ["brown", "white"], size: "small", can: {}, uses: ["eat"], eatStyle: "bite", looksLike: "It looks like a little umbrella!" },
  { id: "peas", labels: ["peas"], name: "peas", plural: "peas", article: "some", ja: "グリーンピース", kind: "food", tags: ["vegetable"], colors: ["green"], size: "small", round: yes, can: {}, uses: ["eat"], eatStyle: "pick" },
  // ---- Meals, bread and sweets ---------------------------------------------
  { id: "bread", labels: ["bread"], name: "bread", plural: "bread", article: "some", ja: "パン", kind: "food", tags: ["meal"], colors: ["brown"], size: "small", soft: yes, can: {}, uses: ["eat", "feed"], eatStyle: "bite" },
  { id: "cake", labels: ["cake"], ja: "ケーキ", kind: "food", tags: ["sweets"], colors: ["white", "red"], size: "medium", sweet: yes, soft: yes, can: {}, uses: ["eat"], eatStyle: "slice" },
  { id: "cookie", labels: ["cookie"], ja: "クッキー", kind: "food", tags: ["sweets"], colors: ["brown"], size: "small", round: yes, sweet: yes, can: {}, uses: ["eat"], eatStyle: "bite" },
  { id: "donut", labels: ["donut"], ja: "ドーナツ", kind: "food", tags: ["sweets"], colors: ["pink", "brown"], size: "small", round: yes, sweet: yes, soft: yes, can: { roll: yes }, uses: ["eat"], eatStyle: "bite" },
  { id: "ice cream", labels: ["ice cream"], plural: "ice creams", article: "an", ja: "アイスクリーム", kind: "food", tags: ["sweets"], colors: ["white", "pink"], size: "small", sweet: yes, cold: yes, can: {}, uses: ["eat"], eatStyle: "lick" },
  { id: "pizza", labels: ["pizza"], ja: "ピザ", kind: "food", tags: ["meal"], colors: ["red", "yellow"], size: "medium", round: yes, hot: yes, can: {}, uses: ["eat"], eatStyle: "slice" },
  { id: "hamburger", labels: ["hamburger"], ja: "ハンバーガー", kind: "food", tags: ["meal"], colors: ["brown"], size: "small", round: yes, hot: yes, can: {}, uses: ["eat"], eatStyle: "bite" },
  { id: "hot dog", labels: ["hot dog"], ja: "ホットドッグ", kind: "food", tags: ["meal"], colors: ["brown", "red"], size: "small", long: yes, hot: yes, can: {}, uses: ["eat"], eatStyle: "bite" },
  { id: "sandwich", labels: ["sandwich"], plural: "sandwiches", ja: "サンドイッチ", kind: "food", tags: ["meal"], colors: ["white", "green"], size: "small", soft: yes, can: {}, uses: ["eat"], eatStyle: "bite" },
  { id: "lollipop", labels: ["lollipop"], ja: "ぺろぺろキャンディ", kind: "food", tags: ["sweets"], colors: ["red", "pink"], size: "small", round: yes, sweet: yes, parts: ["handle"], can: {}, uses: ["eat"], eatStyle: "lick" },
  // ---- Drink ---------------------------------------------------------------
  // Children draw a cup or a mug for "a drink"; the model confuses the two, so both make juice.
  { id: "juice", labels: ["cup", "mug"], name: "juice", plural: "juice", article: "some", phrase: "a cup of juice", ja: "ジュース", kind: "drink", tags: [], colors: ["orange"], size: "small", sweet: yes, cold: yes, can: {}, uses: ["drink"], eatStyle: "sip" },
  // ---- Animals -------------------------------------------------------------
  { id: "lion", labels: ["lion"], ja: "ライオン", kind: "animal", tags: ["zoo"], colors: ["yellow", "brown"], size: "big", legs: 4, parts: ["mane", "tail", "whiskers", "fur"], can: moves(yes, yes, yes, some, no, some), uses: ["pet"], eats: ["meat"], lives: "Africa" },
  { id: "tiger", labels: ["tiger"], ja: "トラ", kind: "animal", tags: ["zoo"], colors: ["orange", "black"], size: "big", legs: 4, parts: ["stripes", "tail", "whiskers", "fur"], can: moves(yes, yes, yes, yes, no, some), uses: ["pet"], eats: ["meat"], lives: "the forest" },
  { id: "elephant", labels: ["elephant"], ja: "ゾウ", kind: "animal", tags: ["zoo"], colors: ["gray"], size: "big", legs: 4, parts: ["trunk", "big ears", "tail"], can: moves(yes, yes, no, yes, no, no), uses: ["ride", "pet", "feed"], rider: "child", eats: ["banana", "apple", "grass"], lives: "Africa", article: "an" },
  { id: "giraffe", labels: ["giraffe"], ja: "キリン", kind: "animal", tags: ["zoo"], colors: ["yellow", "brown"], size: "big", legs: 4, parts: ["long neck", "spots", "tail"], can: moves(yes, yes, no, no, no, no), uses: ["pet", "feed"], eats: ["leaves"], lives: "Africa" },
  { id: "zebra", labels: ["zebra"], ja: "シマウマ", kind: "animal", tags: ["zoo"], colors: ["black", "white"], size: "big", legs: 4, parts: ["stripes", "mane", "tail"], can: moves(yes, yes, yes, some, no, no), uses: ["pet", "feed"], eats: ["grass"], lives: "Africa" },
  { id: "horse", labels: ["horse"], ja: "ウマ", kind: "animal", tags: ["farm"], colors: ["brown"], size: "big", legs: 4, parts: ["mane", "tail"], can: moves(yes, yes, yes, yes, no, no), uses: ["ride", "pet", "feed"], rider: "child", eats: ["carrot", "apple", "grass"], lives: "a farm" },
  { id: "camel", labels: ["camel"], ja: "ラクダ", kind: "animal", tags: ["zoo"], colors: ["brown"], size: "big", legs: 4, parts: ["hump", "tail"], can: moves(yes, yes, no, some, no, no), uses: ["ride", "pet", "feed"], rider: "child", eats: ["grass", "leaves"], lives: "the desert" },
  { id: "cow", labels: ["cow"], ja: "ウシ", kind: "animal", tags: ["farm"], colors: ["black", "white"], size: "big", legs: 4, parts: ["spots", "tail"], can: moves(yes, yes, no, some, no, no), uses: ["pet", "feed"], eats: ["grass"], lives: "a farm" },
  { id: "pig", labels: ["pig"], ja: "ブタ", kind: "animal", tags: ["farm"], colors: ["pink"], size: "medium", legs: 4, parts: ["tail"], can: moves(yes, yes, no, yes, no, no), uses: ["pet", "feed"], eats: ["potato", "apple", "carrot"], lives: "a farm" },
  { id: "sheep", labels: ["sheep"], plural: "sheep", ja: "ヒツジ", kind: "animal", tags: ["farm"], colors: ["white"], size: "medium", soft: yes, legs: 4, parts: ["wool", "tail"], can: moves(yes, yes, yes, some, no, no), uses: ["pet", "feed"], eats: ["grass"], lives: "a farm" },
  { id: "cat", labels: ["cat"], ja: "ネコ", kind: "animal", tags: ["pet"], colors: ["white", "black", "brown", "orange", "gray"], anyColor: yes, size: "small", soft: yes, legs: 4, parts: ["tail", "whiskers", "fur"], can: moves(yes, yes, yes, some, no, yes), uses: ["pet", "hug", "feed"], eats: ["fish"], lives: "a house" },
  { id: "dog", labels: ["dog"], ja: "イヌ", kind: "animal", tags: ["pet"], colors: ["brown", "white", "black"], anyColor: yes, size: "medium", soft: yes, legs: 4, parts: ["tail", "fur"], can: moves(yes, yes, yes, yes, no, no), uses: ["pet", "hug", "feed"], eats: ["meat", "bread"], lives: "a house" },
  { id: "mouse", labels: ["mouse"], plural: "mice", ja: "ネズミ", kind: "animal", tags: ["small animal"], colors: ["gray"], size: "small", legs: 4, parts: ["tail", "whiskers", "big ears"], can: moves(yes, yes, yes, some, no, yes), uses: ["pet", "feed"], eats: ["cheese", "bread"], lives: "a house" },
  { id: "rabbit", labels: ["rabbit"], ja: "ウサギ", kind: "animal", tags: ["pet"], colors: ["white", "brown"], size: "small", soft: yes, legs: 4, parts: ["long ears", "tail", "whiskers", "fur"], can: moves(yes, yes, yes, some, no, no), uses: ["pet", "hug", "feed"], eats: ["carrot", "grass"], lives: "a field" },
  { id: "monkey", labels: ["monkey"], ja: "サル", kind: "animal", tags: ["zoo"], colors: ["brown"], size: "medium", legs: 2, parts: ["tail", "fur"], can: moves(yes, yes, yes, some, no, yes), uses: ["pet", "feed"], eats: ["banana", "apple"], lives: "the forest" },
  { id: "panda", labels: ["panda"], ja: "パンダ", kind: "animal", tags: ["zoo"], colors: ["black", "white"], size: "big", soft: yes, legs: 4, parts: ["fur"], can: moves(yes, some, no, some, no, yes), uses: ["pet", "feed"], eats: ["bamboo"], lives: "China" },
  { id: "bear", labels: ["bear"], ja: "クマ", kind: "animal", tags: ["forest"], colors: ["brown"], size: "big", legs: 4, parts: ["fur"], can: moves(yes, yes, some, yes, no, yes), uses: ["pet", "feed"], eats: ["fish", "honey", "apple"], lives: "the forest" },
  { id: "kangaroo", labels: ["kangaroo"], ja: "カンガルー", kind: "animal", tags: ["zoo"], colors: ["brown"], size: "big", legs: 2, parts: ["pouch", "tail"], can: moves(some, yes, yes, some, no, no), uses: ["pet", "feed"], eats: ["grass"], lives: "Australia" },
  { id: "rhinoceros", labels: ["rhinoceros"], ja: "サイ", kind: "animal", tags: ["zoo"], colors: ["gray"], size: "big", legs: 4, parts: ["horn", "tail"], can: moves(yes, yes, no, some, no, no), uses: ["pet", "feed"], eats: ["grass"], lives: "Africa" },
  { id: "crocodile", labels: ["crocodile"], ja: "ワニ", kind: "animal", tags: ["water"], colors: ["green"], size: "big", long: yes, legs: 4, parts: ["tail", "scales"], can: moves(yes, some, no, yes, no, no), uses: ["pet"], eats: ["fish", "meat"], lives: "the river" },
  { id: "frog", labels: ["frog"], ja: "カエル", kind: "animal", tags: ["water"], colors: ["green"], size: "small", legs: 4, can: moves(some, no, yes, yes, no, some), uses: ["pet"], eats: ["bugs"], lives: "the pond" },
  { id: "turtle", labels: ["sea turtle"], ja: "カメ", kind: "animal", tags: ["water"], colors: ["green", "brown"], size: "medium", legs: 4, parts: ["shell"], can: moves(yes, no, no, yes, no, no), uses: ["pet", "feed"], eats: ["leaves", "fish"], lives: "the water" },
  { id: "snake", labels: ["snake"], ja: "ヘビ", kind: "animal", tags: ["forest"], colors: ["green"], size: "medium", long: yes, legs: 0, parts: ["scales"], can: moves(no, no, no, yes, no, yes), uses: ["pet"], eats: ["mice", "eggs"], lives: "the forest" },
  { id: "snail", labels: ["snail"], ja: "カタツムリ", kind: "animal", tags: ["small animal"], colors: ["brown"], size: "small", legs: 0, parts: ["shell", "antennae"], can: moves(no, no, no, no, no, some), uses: ["pet"], eats: ["leaves"], lives: "the garden" },
  { id: "crab", labels: ["crab"], ja: "カニ", kind: "animal", tags: ["water", "sea"], colors: ["red"], size: "small", legs: 8, parts: ["shell", "claws"], can: moves(yes, some, no, some, no, some), uses: ["pet"], eats: ["fish"], lives: "the sea" },
  { id: "octopus", labels: ["octopus"], plural: "octopuses", ja: "タコ", kind: "animal", tags: ["water", "sea"], colors: ["red"], size: "medium", soft: yes, legs: 8, can: moves(no, no, no, yes, no, no), uses: ["pet"], needsWater: yes, eats: ["fish", "crab"], lives: "the sea", article: "an" },
  { id: "fish", labels: ["fish"], plural: "fish", ja: "魚", kind: "animal", tags: ["water"], colors: ["orange", "blue", "yellow"], anyColor: yes, size: "small", legs: 0, parts: ["fins", "tail", "scales"], can: moves(no, no, some, yes, no, no), uses: ["pet", "feed"], needsWater: yes, eats: ["bugs", "bread"], lives: "the water" },
  { id: "whale", labels: ["whale"], ja: "クジラ", kind: "animal", tags: ["water", "sea"], colors: ["blue", "gray"], size: "big", legs: 0, parts: ["fins", "tail"], can: moves(no, no, some, yes, no, no), uses: ["pet"], needsWater: yes, eats: ["fish"], lives: "the sea" },
  { id: "dolphin", labels: ["dolphin"], ja: "イルカ", kind: "animal", tags: ["water", "sea"], colors: ["gray", "blue"], size: "big", legs: 0, parts: ["fins", "tail"], can: moves(no, no, yes, yes, no, no), uses: ["pet", "feed"], needsWater: yes, eats: ["fish"], lives: "the sea" },
  { id: "shark", labels: ["shark"], ja: "サメ", kind: "animal", tags: ["water", "sea"], colors: ["gray"], size: "big", legs: 0, parts: ["fins", "tail"], can: moves(no, no, no, yes, no, no), uses: ["pet"], needsWater: yes, eats: ["fish"], lives: "the sea" },
  { id: "penguin", labels: ["penguin"], ja: "ペンギン", kind: "animal", tags: ["bird", "water"], colors: ["black", "white"], size: "medium", legs: 2, parts: ["wings", "beak", "feathers"], can: moves(yes, some, yes, yes, no, no), uses: ["pet", "feed"], eats: ["fish"], lives: "cold places" },
  { id: "duck", labels: ["duck"], ja: "アヒル", kind: "animal", tags: ["bird", "water"], colors: ["white", "yellow"], size: "small", legs: 2, parts: ["wings", "beak", "feathers", "tail"], can: moves(yes, some, no, yes, yes, no), uses: ["pet", "feed"], eats: ["bread", "bugs"], lives: "the pond" },
  { id: "swan", labels: ["swan"], ja: "白鳥", kind: "animal", tags: ["bird", "water"], colors: ["white"], size: "medium", legs: 2, parts: ["wings", "beak", "long neck", "feathers"], can: moves(yes, no, no, yes, yes, no), uses: ["pet", "feed"], eats: ["bread", "grass"], lives: "the lake" },
  { id: "flamingo", labels: ["flamingo"], ja: "フラミンゴ", kind: "animal", tags: ["bird", "water"], colors: ["pink"], size: "medium", legs: 2, parts: ["wings", "beak", "long neck", "feathers"], can: moves(yes, no, no, some, yes, no), uses: ["pet"], eats: ["shrimp"], lives: "the lake" },
  { id: "owl", labels: ["owl"], ja: "フクロウ", kind: "animal", tags: ["bird"], colors: ["brown"], size: "small", legs: 2, parts: ["wings", "beak", "feathers"], can: moves(some, no, some, no, yes, no), uses: ["pet"], eats: ["mice", "bugs"], lives: "the forest", article: "an" },
  { id: "parrot", labels: ["parrot"], ja: "オウム", kind: "animal", tags: ["bird", "pet"], colors: ["green", "red", "yellow", "blue"], size: "small", legs: 2, parts: ["wings", "beak", "feathers", "tail"], can: { ...moves(yes, no, some, no, yes, yes), talk: yes }, uses: ["pet", "feed"], eats: ["apple", "banana", "seeds"], lives: "the jungle" },
  { id: "bird", labels: ["bird"], ja: "鳥", kind: "animal", tags: ["bird"], colors: ["blue", "red", "yellow", "brown"], anyColor: yes, size: "small", legs: 2, parts: ["wings", "beak", "feathers", "tail"], can: { ...moves(yes, no, yes, no, yes, no), sing: yes }, uses: ["pet", "feed"], eats: ["bread", "bugs", "seeds"], lives: "the trees" },
  { id: "butterfly", labels: ["butterfly"], plural: "butterflies", ja: "チョウ", kind: "animal", tags: ["insect"], colors: ["yellow", "orange", "blue"], anyColor: yes, size: "small", legs: 6, parts: ["wings", "antennae"], can: moves(no, no, no, no, yes, no), uses: ["pet"], eats: ["flowers"], lives: "the garden" },
  { id: "bee", labels: ["bee"], ja: "ハチ", kind: "animal", tags: ["insect"], colors: ["yellow", "black"], size: "small", legs: 6, parts: ["wings", "stripes", "antennae"], can: moves(some, no, no, no, yes, some), uses: ["pet"], eats: ["flowers"], lives: "the garden" },
  { id: "spider", labels: ["spider"], ja: "クモ", kind: "animal", tags: ["small animal"], colors: ["black"], size: "small", legs: 8, can: moves(yes, yes, some, no, no, yes), uses: ["pet"], eats: ["bugs"], lives: "the garden" },
  // ---- Vehicles ------------------------------------------------------------
  { id: "bicycle", labels: ["bicycle"], ja: "自転車", kind: "vehicle", tags: ["rideable"], colors: ["red"], anyColor: yes, size: "medium", wheels: 2, parts: ["wheels"], can: { roll: yes }, uses: ["ride"], rider: "child" },
  { id: "skateboard", labels: ["skateboard"], ja: "スケートボード", kind: "vehicle", tags: ["rideable", "toy"], colors: ["blue"], anyColor: yes, size: "small", long: yes, wheels: 4, parts: ["wheels"], can: { roll: yes }, uses: ["ride"], rider: "child" },
  { id: "car", labels: ["car"], ja: "車", kind: "vehicle", tags: ["rideable"], colors: ["red", "blue"], anyColor: yes, size: "big", wheels: 4, parts: ["wheels"], can: { roll: yes }, uses: ["drive"], rider: "adult" },
  { id: "sailboat", labels: ["sailboat"], ja: "ヨット", kind: "vehicle", tags: ["boat"], colors: ["white"], size: "big", parts: ["sail"], can: { float: yes }, uses: ["sail"], rider: "child" },
  // ---- Sports --------------------------------------------------------------
  { id: "soccer ball", labels: ["soccer ball"], ja: "サッカーボール", kind: "sports", tags: ["ball"], colors: ["black", "white"], size: "small", round: yes, can: { roll: yes, bounce: yes, float: yes }, uses: ["kick"] },
  { id: "basketball", labels: ["basketball"], ja: "バスケットボール", kind: "sports", tags: ["ball"], colors: ["orange"], size: "small", round: yes, can: { roll: yes, bounce: yes, float: yes }, uses: ["shoot"] },
  { id: "baseball", labels: ["baseball"], ja: "野球のボール", kind: "sports", tags: ["ball"], colors: ["white"], size: "small", round: yes, can: { roll: yes, bounce: some }, uses: ["throw"] },
  { id: "bat", labels: ["baseball bat"], ja: "バット", kind: "sports", tags: [], colors: ["brown"], size: "medium", long: yes, can: {}, uses: ["hit"] },
  { id: "racket", labels: ["tennis racquet"], ja: "ラケット", kind: "sports", tags: [], colors: ["red"], size: "medium", parts: ["handle", "strings"], can: {}, uses: ["hit"] },
  // ---- Music, toys, things -------------------------------------------------
  { id: "guitar", labels: ["guitar"], ja: "ギター", kind: "instrument", tags: [], colors: ["brown"], size: "medium", parts: ["strings"], can: {}, uses: ["play"] },
  { id: "teddy bear", labels: ["teddy-bear"], ja: "テディベア", kind: "toy", tags: [], colors: ["brown"], size: "small", soft: yes, can: {}, uses: ["hug"] },
  { id: "flower", labels: ["flower"], ja: "花", kind: "plant", tags: [], colors: ["red", "pink", "yellow"], anyColor: yes, size: "small", parts: ["leaves"], can: {}, uses: ["smell"] },
  { id: "umbrella", labels: ["umbrella"], ja: "かさ", kind: "thing", tags: [], colors: ["blue"], anyColor: yes, size: "medium", long: yes, parts: ["handle"], can: {}, uses: ["open"], article: "an" },
  { id: "hat", labels: ["hat"], ja: "ぼうし", kind: "clothing", tags: [], colors: ["blue"], anyColor: yes, size: "small", can: {}, uses: ["wear"] },
  { id: "crown", labels: ["crown"], ja: "王冠", kind: "clothing", tags: [], colors: ["yellow"], size: "small", can: {}, uses: ["wear"] },
  { id: "book", labels: ["book"], ja: "本", kind: "thing", tags: [], colors: ["blue"], anyColor: yes, size: "small", can: {}, uses: ["read"] }
];

function pluralOf(word: string): string {
  if (/(s|sh|ch|x)$/.test(word)) return word + "es";
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + "ies";
  if (/[^aeiou]o$/.test(word)) return word + "es";
  return word + "s";
}

export const OBJECTS: readonly ObjectDef[] = DEFS.map((d) => {
  const name = d.name ?? d.id;
  return {
    ...d,
    name,
    plural: d.plural ?? pluralOf(name),
    article: d.article ?? (/^[aeiou]/.test(name) ? "an" : "a")
  };
});

const BY_ID = new Map(OBJECTS.map((o) => [o.id, o]));
const BY_LABEL = new Map<string, ObjectDef>();
for (const o of OBJECTS) for (const l of o.labels) BY_LABEL.set(l, o);

export function obj(id: string): ObjectDef {
  const o = BY_ID.get(id);
  if (!o) throw new Error(`unknown object ${id}`);
  return o;
}

export function maybeObj(id: string): ObjectDef | undefined {
  return BY_ID.get(id);
}

/** The library object a sketch-model label makes (undefined: recognisable, not makeable yet). */
export function objectForLabel(label: string): ObjectDef | undefined {
  return BY_LABEL.get(label);
}

/** "an apple", "some grapes", "a cup of juice". */
export function aName(o: ObjectDef): string {
  return o.phrase ?? `${o.article} ${o.name}`;
}

/** Capitalised short form for reactions: "An apple?", "Grapes?", "Juice?". */
export function shortName(o: ObjectDef): string {
  const s = o.article === "some" ? o.name : `${o.article} ${o.name}`;
  return s[0].toUpperCase() + s.slice(1);
}

export function plural(o: ObjectDef): string {
  return o.plural;
}

/** Spoken name for a recognised label that is not in the library ("a pencil"). */
export function labelName(label: string): string {
  const name = label.replace(/-/g, " ");
  return `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
}

export function canDo(o: ObjectDef, a: Ability): Can {
  return o.can[a] ?? false;
}

export function isA(o: ObjectDef, category: string): boolean {
  if (category === o.kind) return true;
  if (o.tags.includes(category)) return true;
  if (category === "food" && o.kind === "drink") return false;
  if (category === "sweets" && o.sweet && o.kind === "food" && o.tags.includes("sweets")) return true;
  if (category === "ball") return o.tags.includes("ball");
  if (category === "pet") return o.tags.includes("pet");
  return false;
}
