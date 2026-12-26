import { pDraw } from "./patterns/select";

export const SAY_SALT_BASE = 9111;

export const sayMemoKey = (family: string): string => `__ln:${family}`;

export const SAY_POOLS = {
  "goal-you": [
    "the net answers!",
    "and the net takes it — that is the noise you came for!",
    "IN, and the ground catches up a beat later!",
  ],
  "goal-them": [
    "…it's THROUGH — into your net. The catch tells it.",
    "…past {gk} and in. Your net does the telling.",
    "…and it's in at your end. Nothing to be done about that one.",
  ],
  "squirm-you": [
    "SQUIRMED HOME — it barely crawls over the line. They ALL count!",
    "SCRUFFED OVER — off a shin, off a knee, over the line. They ALL count!",
    "AN UGLY ONE — it limps in. Spends exactly the same.",
  ],
  "squirm-them": [
    "…it SQUIRMS through — over your line by inches. The catch still tells it.",
    "…it dribbles over your line. Ugly, and worth precisely as much as a good one.",
    "…it trickles in off a body. You will be thinking about that one later.",
  ],

  "gather-atk": [
    "GATHERED — {gk} takes it clean, and there is nothing to chase.",
    "HELD — {gk} smothers it into his chest. No second act.",
    "SAFE HANDS — {gk} makes it look ordinary. It wasn't.",
  ],
  "gather-def": [
    "{gk} TAKES IT — clean, and your box breathes out.",
    "HELD — {gk} gathers it in. No rebound, no scramble, nothing.",
    "SAFE HANDS TONIGHT — {gk} claims it and keeps it.",
  ],
  "parry-atk": [
    "PARRIED — it bounces off him, LOOSE in the box—",
    "PUSHED OUT — he can only beat it away, and it's still LIVE—",
    "OFF THE GLOVES — it spills back into the six-yard box—",
  ],
  "parry-def": [
    "PARRIED — {gk} beats it out, and it is STILL ALIVE in there—",
    "PUSHED CLEAR — but only as far as the edge of the six—",
    "OFF {gk}'S GLOVES — loose, and everybody wants it—",
  ],
  "block-atk": [
    "BLOCKED BY THE KEEPER — {gk} stands it up and it dies on him.",
    "POINT BLANK — {gk} spreads himself and takes it on the body.",
    "SMOTHERED — {gk} never dives, he just gets big and swallows it.",
  ],
  "block-def": [
    "{gk} STANDS IT UP — point blank, and the ball dies on him.",
    "BIG AND WIDE — {gk} spreads himself and takes it on the chest.",
    "SMOTHERED AT HIS FEET — {gk} does not dive, he just refuses to move.",
  ],
  "tip-atk": [
    "FINGERTIPS — {gk} tips it past the post!",
    "OFF THE GLOVE — {gk} gets enough on it to send it past the upright!",
    "A HAND TO IT — {gk} turns it round the frame at full stretch!",
  ],
  "tip-def": [
    "FINGERTIPS — {gk} turns it past your post!",
    "OFF {gk}'S GLOVE — enough on it to send it past the upright!",
    "FULL STRETCH — {gk} gets a hand there and turns it round the frame!",
  ],
  "wide-atk": [
    "…WIDE! {gk} watches it past the post.",
    "…OFF TARGET — {gk} does not move a muscle. He didn't have to.",
    "…and it drifts wide. {gk} watches it all the way with his hands on his hips.",
  ],
  "wide-def": [
    "…WIDE OF YOUR POST — {gk} watches it all the way.",
    "…OFF TARGET — {gk} never moved. He knew.",
    "…and it drags wide. {gk} watches it go, and breathes again.",
  ],

  "wall-atk": [
    "BLOCKED — a body in the way, it ricochets clear!",
    "CHARGED DOWN — a defender wears it, and the moment is gone!",
    "INTO THE WALL — there was a leg there, and there always is.",
  ],
  "wall-def": [
    "BODY ON THE LINE — {man} throws himself at it — OUT!",
    "{man} WEARS IT — straight into the shins, and it flies clear!",
    "BLOCKED BY {man} — he will feel that one in the morning. Worth it.",
  ],

  "knot-you": [
    "IT'S IN!!!",
    "IT'S IN — and he is GONE, away toward the corner!",
    "THAT IS A GOAL — he wheels off and the bodies come after him!",
  ],
  "knot-them": [
    "It's in.",
    "It's in — and they wheel away in front of you.",
    "It's in, and their bench is already halfway onto the pitch.",
  ],
  "clutch-you": [
    "⚡ AGAINST THE ODDS — ",
    "⚡ THE RECORD PRICED THIS UNDER 3 IN 10 — ",
    "⚡ ONE THE NUMBERS SAID NO TO — ",
  ],
  "clutch-them": [
    "⚡ They've scored one the odds said NO to. ",
    "⚡ The record priced that under 3 in 10, and in it went. ",
    "⚡ A door the numbers had shut, and they walked through it. ",
  ],

  "up-first": [
    "{man} drops off his man and shows for it.",
    "Into {man}, who has come to meet it.",
    "{man} wants it, and gets it.",
  ],
  "up-next": [
    "…on to {man}.",
    "…and {man} picks up the next one.",
    "…{man} takes it on the half-turn.",
  ],
  "up-out": [
    "{man} brings it out himself.",
    "{man} steps out of the line with it.",
    "{man} walks it out of the back.",
  ],
  "up-far": [
    "{man} runs at them and they give ground. The whole side comes up.",
    "{man} carries it, and their line goes back and back.",
    "{man} has grass in front of him, and everybody comes up with him.",
  ],
  "up-some": [
    "{man} gains a few yards with it.",
    "{man} takes it on until somebody comes to him.",
    "{man} edges it forward.",
  ],
  "up-short": [
    "{man} is met straight away. No ground gained.",
    "{man} turns into a body. Nothing there.",
    "{man} has a man on his back at once.",
  ],
  "up-back-far": [
    "Laid back to {man}, a long way up the pitch now.",
    "{man} has it again, with the whole side up around him.",
    "Back to {man}. They are penned in.",
  ],
  "up-back-some": [
    "Laid back to {man}, a little further on.",
    "Back to {man}, who looks again.",
    "{man} has it again. Some ground made.",
  ],
  "up-back-deep": [
    "Back to {man}, still deep.",
    "{man} has it again, in his own third.",
    "Laid back to {man}. A long way still to go.",
  ],
  "up-none": [
    "Nobody shows for it. Across to {man}.",
    "Square to {man}. Nobody has moved.",
    "Along the back to {man}. No one wants it.",
  ],
  "up-lone": [
    "{man} goes alone. Nobody with him.",
    "{man} runs at them on his own.",
    "Only {man} goes. The rest stay home.",
  ],
} as const satisfies Record<string, readonly [string, string, string]>;

export type SayFamily = keyof typeof SAY_POOLS;

export const SAY_FAMILIES = Object.keys(SAY_POOLS) as readonly SayFamily[];

export function saySalt(family: SayFamily): number {
  const i = SAY_FAMILIES.indexOf(family);
  return SAY_SALT_BASE + (i < 0 ? 0 : i);
}

export function fill(line: string, vars?: Readonly<Record<string, string>>): string {
  if (!vars) return line;
  return line.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

export interface SayDraw {
  readonly family: SayFamily;

  readonly i: number;

  readonly line: string;
}

export function drawSay(
  family: SayFamily,
  memo: Record<string, number>,
  seed: number,
  index: number,
  vars?: Readonly<Record<string, string>>,
  off?: boolean,
): SayDraw {
  const pool: readonly string[] = SAY_POOLS[family];
  if (off) return { family, i: 0, line: fill(pool[0], vars) };
  const key = sayMemoKey(family);
  const r = pDraw(seed, index, saySalt(family));
  let i = r % pool.length;

  if (pool.length > 1 && memo[key] === i + 1) i = (i + 1) % pool.length;
  memo[key] = i + 1;
  return { family, i, line: fill(pool[i], vars) };
}

export const END_POOL: Readonly<Record<string, readonly [string, string, string]>> = {
  turnover: [
    "beaten in the challenge — it's gone",
    "the duel fell red — stripped",
    "won off you, fair in the contact",
  ],
  snuffed: [
    "the move died on the vine",
    "no way through — nothing came of it",
    "the last ball never came",
  ],
  fold: ["nothing risked — the cards ride on", "a thin hand, folded", "powder kept dry"],
  banked: [
    "the safe ball, pocketed",
    "the percentage taken — no roulette",
    "banked, and walk away",
  ],
  held: ["clawed away and held", "their keeper's got it", "right call, wrong day"],
  blockedout: ["a body in the way — it's clear", "the wall wins it", "blocked out"],
  offtarget: [
    "wide — but the chance was real",
    "right ball, wrong boot",
    "off target — let it run",
  ],
  turnedover: [
    "they never made your box",
    "won back, fair and square",
    "cut out — calm as you like",
  ],
  smothered: [
    "their build died unpressed",
    "the shape closed every picture",
    "smothered by the block",
  ],
  block: ["BODY ON THE LINE — out", "the block gets the roar", "thrown in the way — out"],
  saved: ["down well, gathered clean", "held — no rebound", "safe hands tonight"],
  theirmiss: ["wide of your post", "off target — breathe again", "they miss"],
  goal: ["the net answers", "the breakthrough is real", "it counts"],
  concede: ["a punch taken", "behind — but the game is long", "they've got one"],
};

export const RESTART_POOL = {
  "restart-kickoff": [
    "Back to the centre spot.",
    "Centre circle. They restart it.",
    "The ball goes back to the middle — and away we go again.",
  ],
  "restart-banked": [
    "Their keeper puts it back in play.",
    "{gk} gathers, and takes his time over it.",
    "Their keeper has it, and the tempo drops with him.",
  ],
  "restart-held": [
    "Their keeper rolls it out — play resets.",
    "{gk} smothers it and rolls it away — nothing doing.",
    "Claimed, and rolled out short. They start again.",
  ],
  "restart-saved": [
    "{gk} rolls it out — held, and kept.",
    "{gk} holds on to it. A breath, and it's yours again.",
    "Gathered at the second attempt — held, and kept.",
  ],
  "restart-block": [
    "Scrambled clear, out to the flank — your box breathes.",
    "Hacked away to the touchline. Your box empties.",
    "Bundled clear — not pretty, and nobody minds.",
  ],
  "restart-blockedout": [
    "They clear their heads — reset.",
    "They take a touch, look up, and start it again.",
    "Recycled backwards. They will come again.",
  ],
  "restart-goalkick": [
    "Launched long — play resets.",
    "The goal kick, and it goes long.",
    "Struck from the six-yard box, and it clears halfway.",
  ],
  "restart-yourgoalkick": [
    "Launched — reset, heads up.",
    "Your goal kick, hit long. Heads up.",
    "Your keeper puts his foot through it.",
  ],

  "restart-gather-theirs": [
    "The goal kick.",
    "Their keeper collects, and takes it himself.",
    "Gathered by the goalkeeper. He'll take it.",
  ],
  "restart-gather-yours": [
    "Your goal kick.",
    "{gk} collects — he'll take it himself.",
    "Your keeper picks it up. He wants it quickly.",
  ],
  "restart-wonback": [
    "Given straight back: {by} has it.",
    "{by} reads it, steps in, and takes it back.",
    "Not far enough. {by} picks it up.",
  ],
} as const satisfies Record<string, readonly [string, string, string]>;

export type RestartFamily = keyof typeof RESTART_POOL;

export const restartMemoKey = (family: string): string => `__rl:${family}`;

export const RESTART_FAMILIES = Object.keys(RESTART_POOL) as readonly RestartFamily[];

export function drawRestart(
  family: RestartFamily,
  memo: Record<string, number>,
  seed: number,
  index: number,
  vars?: Readonly<Record<string, string>>,
): { readonly family: RestartFamily; readonly i: number; readonly line: string } {
  const pool: readonly string[] = RESTART_POOL[family];
  const salt = SAY_SALT_BASE + SAY_FAMILIES.length + RESTART_FAMILIES.indexOf(family);

  const key = restartMemoKey(family);

  const prevKey = `${key}:2`;
  let i = pDraw(seed, index, salt) % pool.length;
  const excluded = new Set(
    [memo[key], memo[prevKey]].filter((v): v is number => v != null).map((v) => v - 1),
  );
  if (pool.length > excluded.size) {
    while (excluded.has(i)) i = (i + 1) % pool.length;
  }
  memo[prevKey] = memo[key] ?? 0;
  memo[key] = i + 1;
  return { family, i, line: fill(pool[i], vars) };
}
