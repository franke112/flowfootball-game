import type { PossessionRecord } from "@flowfootball/core";
import type { PatEntry, PatReading, ReachEntry, ReachStat } from "@flowfootball/broadcast";
import type { Provenance, WalkedPossession, Walked, Moment } from "./walk";

export interface Field {
  readonly label: string;
  readonly value: string;
  readonly from: Provenance;

  readonly note?: string;
}

export interface Block {
  readonly title: string;
  readonly rows: readonly Field[];

  readonly caveat?: string;
}

const rec = (label: string, value: string, note?: string): Field => ({
  label,
  value,
  from: "recorded",
  note,
});
const der = (label: string, value: string, note?: string): Field => ({
  label,
  value,
  from: "re-derived",
  note,
});
const abs = (label: string, note: string): Field => ({
  label,
  value: "not recorded",
  from: "unrecorded",
  note,
});

const pct = (v: number | null | undefined): string =>
  v == null ? "—" : `${(v * 100).toFixed(1)}%`;
const num = (v: number | null | undefined, dp = 2): string => (v == null ? "—" : v.toFixed(dp));

export function commitBlock(p: PossessionRecord): Block {
  const cards = p.cards.map((c) => `${c.band}${c.value}`).join(" · ");

  const hand = cards
    ? rec("Hand dealt", cards, `${p.cards.length} card(s), redrawn this possession`)
    : rec("Hand dealt", "none committed", "the record carries an empty hand for this possession");
  return {
    title: "The commit",
    rows: [
      rec("The tell", p.tell, "what he let show before anybody drew"),
      rec(
        "What he meant by it",
        p.intent,
        "readable only now the match is over — nothing you could watch live carries this",
      ),
      hand,
      rec("Who had it", p.side === "you" ? "you attack" : "they attack"),
      rec("Half", p.half === 1 ? "first" : "second"),
      rec("A big moment", p.big ? "yes" : "no"),
      rec("Outcome", p.outcome),
    ],
  };
}

export function routeBlock(p: PossessionRecord): Block {
  const play = p.play as {
    kind: string;
    build?: string[];
    breakChoice?: string;
    push?: string[];
    fold?: boolean;
    press?: boolean;
    boxAlloc?: Record<string, string>;
  };
  const alloc = play.boxAlloc ?? {};
  const allocRows = Object.entries(alloc).map(([man, threat]) => {
    const m = p.boxMen.find((b) => b.id === man);
    const t = p.threats.find((x) => x.id === threat);
    return rec(
      `  ${m?.name ?? man}`,
      `→ ${t?.label ?? (threat || "—")}`,
      t ? `${t.zone} · strength ${num(t.strength, 2)}` : undefined,
    );
  });
  const rows: Field[] = [];
  if (play.kind === "attack") {
    rows.push(
      rec("Play", play.fold ? "fold (recycled at build)" : "attack"),
      rec("Committed at build", (play.build ?? []).join(" · ") || "none"),
      rec("At break", play.breakChoice ?? "—"),
      rec("Committed at break", (play.push ?? []).join(" · ") || "none"),
    );
  } else {
    rows.push(rec("Play", "defend"), rec("Press valve", play.press ? "spent" : "held"));
  }
  rows.push(
    rec("Keeper effectiveness", num(p.keeperEff, 3)),
    rec(
      "Box allocation",
      Object.keys(alloc).length ? `${Object.keys(alloc).length} unit(s) assigned` : "none",
    ),
    ...allocRows,
  );
  return { title: "The route", rows };
}

export function oddsBlock(p: PossessionRecord): Block {
  const tags = p.journey.arrivalTags ?? [];
  const rows: Field[] = [
    rec("Arrival (build margin)", num(p.journey.arrival, 3)),
    tags.length
      ? rec(
          "Named ±1s on the arrival",
          tags.map((t) => `${t.name} ${t.value >= 0 ? "+" : ""}${t.value}`).join(" · "),
        )
      : rec(
          "Named ±1s on the arrival",
          "none",
          "absent means none — the honest reading (schema.ts)",
        ),
    rec("Duel probability", pct(p.journey.duelP), "null when banked, folded, or their build"),
    rec("Duel won", p.journey.duelWon == null ? "—" : p.journey.duelWon ? "yes" : "no"),
    rec("Duel pip (seeded die 0..9)", p.journey.duelPip == null ? "—" : String(p.journey.duelPip)),
  ];
  if (p.threats.length) {
    rows.push(
      rec("Threats telegraphed", `${p.threats.length}`),
      ...p.threats.map((t) => rec(`  ${t.label}`, `${t.zone} · ${num(t.strength, 2)}`)),
    );
  }
  return { title: "The odds in force", rows };
}

export function rollBlock(p: PossessionRecord): Block {
  if (!p.box) {
    return {
      title: "The outcome roll",
      caveat: "the box did not fire this possession — banked, folded or turned over before it",
      rows: [
        rec("Box", "did not fire"),
        rec("Created chance (scoredP)", pct(p.scoredP), "the honest xG this possession made"),
        rec("Goal", p.goal ? "yes" : "no"),
        rec("Scorer", p.scorer ?? "—"),
        rec("Score after", `${p.score.you} — ${p.score.them}`),
      ],
    };
  }
  return {
    title: "The outcome roll",
    rows: [
      rec("What it really was", pct(p.box.trueP), "the number the box was settled against"),
      rec("What the wheel showed", pct(p.box.shownBlend), "what the roulette displayed"),

      rec("Pip drawn", `${p.box.drawnPip + 1} of ten`, `${p.box.pipCount} of ten lit`),

      rec("Goal (this shot)", p.box.goal ? "yes" : "no"),
      rec(
        "Goal (this possession)",
        p.goal
          ? p.box.goal
            ? "yes — the shot"
            : "yes — NOT the shot; a later verdict scored"
          : "no",
      ),

      rec("Scorer", p.scorer ?? "—"),
      rec("Created chance (scoredP)", pct(p.scoredP)),
      rec("Score after", `${p.score.you} — ${p.score.them}`),
    ],
  };
}

export function clipBlock(w: WalkedPossession): Block {
  const led = w.plan.ledger;
  const pat: PatEntry | undefined = led.pat.find((e) => e.poss === w.record.index) ?? led.pat[0];
  const stat: ReachStat | undefined =
    led.reachStat.find((e) => e.poss === w.record.index) ?? led.reachStat[0];
  const reach: readonly ReachEntry[] = led.reach.filter((e) => e.poss === w.record.index);
  const costs: readonly PatReading[] = led.costs;

  const rows: Field[] = [
    der("Pattern that dressed it", w.plan.pattern || "—"),
    der(
      "Chosen by",
      pat?.via ?? "—",
      "the compiler's own rule name, off PatEntry.via — stable under the divergence probe (0/219)",
    ),
    der("Beats compiled", String(w.plan.beats.length)),
    der(
      "Seams (where the board is handed back)",
      w.plan.seams.length ? w.plan.seams.join(" · ") : "none",
    ),
    der(
      "Staged as a break",
      w.brk ? "yes" : "no",
      w.brkFrom === "recorded"
        ? "off the record's own break flag"
        : "RECONSTRUCTED from the schedule — this record predates the flag",
    ),
  ];
  if (stat) {
    rows.push(
      der("Candidates costed", String(stat.candidates), "moves with the board — see the caveat"),
      der("Reachable of those", String(stat.reachable), "moves with the board"),
      der("Best excess", num(stat.min, 1), "moves with the board"),
      der("Opening cost", num(stat.open, 1), "moves with the board"),
    );
  }
  for (const r of reach) {
    rows.push(
      der(
        `Authoring queue — ${r.kind}`,
        r.picked,
        `${r.note}${r.excess == null ? "" : ` · excess ${num(r.excess, 1)}`}`,
      ),
    );
  }
  if (costs.length) {
    rows.push(
      der(
        "Candidate census",
        costs
          .slice(0, 6)
          .map((c) => `${c.key}:${num(c.excess, 1)}`)
          .join(" · "),
        `${costs.length} candidate(s) costed against the board`,
      ),
    );
  }
  return {
    title: "The closing clip",
    caveat:
      "RE-COMPILED NOW. gates/replay-determinism proves 59/59 records compile byte-identically " +
      "across four compilations, so this is stable compiler output — but the player threads the " +
      "RENDERED board and this walk threads the compiler's projection, and 23 of 219 pinned " +
      "possessions compile to a different ledger as a result. The pattern and its rule survived " +
      "that probe; the cost numbers did not. See docs/INSPECTOR.md.",
    rows,
  };
}

export function absentBlock(p: PossessionRecord): Block {
  const tags = p.journey.arrivalTags ?? [];
  const rows: Field[] = [
    abs(
      "Why each ±1 fired",
      tags.length
        ? `${tags.length} tag(s) fired and the record names them, but not what caused any of them — schema v4 tag-cause, the fix.recorder-v4 row`
        : "no tag fired here; when one does, the record names it and not its cause — schema v4 tag-cause",
    ),
    abs(
      "The board as it was DRAWN",
      "no transcript field carries a rendered position. Every position on this screen is the compiler's projection, re-derived",
    ),
    abs(
      "The ledger the player's own run produced",
      "the plan ledger is published to the live page at play time and is never written to the transcript. Recording it is the v4 ask in docs/INSPECTOR.md",
    ),
    abs(
      "Wall-clock timing as watched",
      "the speed ramp is applied by the player, so the time axis here is the compiler's nominal hold and not what a viewer experienced",
    ),
  ];
  return { title: "What v1 cannot show", rows };
}

export function blocksAt(w: Walked, at: number): readonly Block[] {
  const m: Moment | undefined = w.moments[at];
  if (!m) return [];
  const wp = w.possessions[m.possAt];
  if (!wp) return [];
  return [
    commitBlock(wp.record),
    oddsBlock(wp.record),
    routeBlock(wp.record),
    rollBlock(wp.record),
    clipBlock(wp),
    absentBlock(wp.record),
  ];
}
