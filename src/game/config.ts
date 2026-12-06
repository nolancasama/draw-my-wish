/**
 * Tunable numbers in one place. The legacy conversation flow uses a
 * 40/30/20/10 split of 100 points per resident helped.
 */
export const SCORING = {
  weights: { solution: 40, communication: 30, discovery: 20, efficiency: 10 },
  /** Communication points per new question or proposal, by how it was said. */
  perQuestion: { full: 6, partial: 4, fragment: 2 },
  /** How many communication points proposals can earn in one challenge. */
  guessCommCap: 6,
  /** A question read from a fully revealed hint earns this share. */
  hintFactor: 0.5,
  /** Polite small talk (hello, thank you): once each. */
  social: 1,
  /** Discovery points per new fact learned by asking. */
  perFact: 5,
  /** Efficiency lost per incorrect proposal of a library object or activity. */
  wrongPenalty: 3,
  /** Communication cap when just chatting (no task). */
  chatCap: 10
};

/** Facts that are not "discoveries" (the resident already said them, or they're small talk). */
export const NON_DISCOVERY_FACTS = new Set(["name", "feeling", "go"]);

export const QUIZ_SCORING = {
  base: { 1: 100, 2: 75, 3: 50 },
  wrongPenalty: 10,
  minimum: 10
};

export const WORLD = {
  /** Talk range (m). */
  talkRange: 2.6,
  /** Created animals kept around the pond. */
  maxPondAnimals: 8,
  playerSpeed: 4.2,
  npcWalkSpeed: 1.4,
  /** Off-screen residents beyond this distance update their animation less often. */
  farDistance: 45
};

export const SPEECH = {
  /** Safety cap on one recording (ms): long enough for slow, careful speech. */
  maxListenMs: 30_000,
  /** Chrome may end a continuous session on silence; restart until the student stops, up to this long without speech. */
  noSpeechGiveUpMs: 12_000,
  /** Pause after the game's own voice before the microphone may open (ms). */
  ttsTailMs: 350
};
