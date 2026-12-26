export type EndFamily =
  | "goal"
  | "concede"
  | "saved"
  | "blocked"
  | "punched"
  | "headed-away"
  | "wide"
  | "woodwork"
  | "tipped"
  | "tackled"
  | "cutout"
  | "bank"
  | "fold"
  | "held"
  | "won-back"
  | "counter"
  | "snuffed"
  | "foul"
  | "nothing";

const POOL: Record<EndFamily, readonly string[]> = {
  goal: ["THAT IS IN.", "IT GOES IN.", "BURIED."],
  concede: ["THEY HAVE ONE.", "IT IS IN AT YOUR END.", "CONCEDED."],
  saved: ["THE KEEPER HELD IT.", "SAVED.", "A HAND TO IT."],
  blocked: ["BLOCKED ON THE LINE.", "A BODY IN THE WAY.", "CHARGED DOWN."],
  punched: ["PUNCHED AWAY.", "A FIST TO IT.", "THE KEEPER CAME FOR IT."],
  "headed-away": ["HEADED AWAY.", "THEY MET IT FIRST.", "CLEARED."],
  wide: ["WIDE OF IT.", "IT DRAGS PAST THE POST.", "NOT CLOSE ENOUGH."],
  woodwork: ["OFF THE POST.", "THE POST KEPT IT OUT.", "IT CAME BACK OFF THE FRAME."],
  tipped: ["TIPPED ROUND THE POST.", "FINGERTIPS TO IT.", "TURNED BEHIND."],
  tackled: ["TACKLED.", "TAKEN OFF HIM.", "HE WENT THROUGH HIM."],
  cutout: ["CUT OUT.", "READ, AND INTERCEPTED.", "THE LANE WAS SHUT."],
  bank: ["THE CROSS CAME TO NOTHING.", "SWUNG IN, CLEARED.", "NO RISK, NO REWARD."],
  fold: ["RECYCLED.", "POWDER KEPT DRY.", "NOTHING RISKED."],
  held: ["THEIR KEEPER HAS IT.", "GATHERED.", "CLAIMED."],
  "won-back": ["WON BACK.", "YOUR LINE HELD.", "TAKEN CLEANLY."],
  counter: ["AND THEY ARE GOING THE OTHER WAY.", "IT BREAKS.", "OUT OF TURN."],
  snuffed: ["SNUFFED OUT.", "IT DIED IN THE CHALLENGE.", "THE LAST BALL NEVER CAME."],
  foul: ["GIVEN AWAY.", "THE WHISTLE ENDS IT.", "A FREE KICK, AND IT IS THEIR BALL."],
  nothing: ["NOTHING FROM IT.", "IT FIZZLES.", "PLAY RESETS."],
};

export type BreatherCursor = Record<string, number>;

export function openCursor(): BreatherCursor {
  return {};
}

export function endFamily(input: {
  readonly goal: boolean;
  readonly ours: boolean;
  readonly outcome: string;
  readonly duelWon: boolean | null;
  readonly hadBox: boolean;
  readonly counterNext: boolean;

  readonly foul?: { readonly restart: string | null } | null;

  readonly spotOffTarget?: boolean;

  readonly boxOutcomeWord?: string | null;

  readonly boxMech?: string | null;
}): EndFamily {
  if (input.goal) return input.ours ? "goal" : "concede";
  if (input.counterNext) return "counter";
  if (input.outcome === "fold") return "fold";
  if (input.outcome === "bank") return "bank";
  if (input.foul && input.foul.restart === null) return "foul";
  if (input.outcome === "turnover") {
    if (input.ours && input.boxMech === "intercepted") return "cutout";
    if (input.ours) return input.duelWon === false ? "tackled" : "snuffed";
    return "won-back";
  }
  if (input.spotOffTarget) return "wide";
  if (input.hadBox) {
    if (input.boxMech === "woodwork") return "woodwork";
    if (input.boxMech === "tip-wide") return "tipped";
    if (input.boxOutcomeWord === "blockedout" || input.boxOutcomeWord === "block") {
      if (input.boxMech === "punch") return "punched";
      if (input.boxMech === "cleared") return input.ours ? "headed-away" : "won-back";
      return "blocked";
    }
    if (
      input.boxOutcomeWord != null &&
      input.boxOutcomeWord !== "held" &&
      input.boxOutcomeWord !== "saved"
    ) {
      return "wide";
    }
    return input.ours ? "held" : "saved";
  }
  return "nothing";
}

export function breatherLine(cursor: BreatherCursor, family: EndFamily): string {
  const lines = POOL[family];
  const at = cursor[family] ?? -1;
  const next = (at + 1) % lines.length;
  cursor[family] = next;
  return lines[next];
}

export function breatherLines(
  cursor: BreatherCursor,
  input: {
    readonly family: EndFamily;
    readonly minute: number;
    readonly you: number;
    readonly them: number;
    readonly nextUp: string;
  },
): { line: string; note: string } {
  const mood =
    input.you > input.them
      ? "You are ahead."
      : input.you < input.them
        ? "You are behind."
        : "Level.";
  return {
    line: `${breatherLine(cursor, input.family)} ${input.minute}'`,
    note: `${input.you}–${input.them}. ${mood} ${input.nextUp}`,
  };
}
