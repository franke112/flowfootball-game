import type { CareerState, StoryCard } from "@flowfootball/career";
import { ordinal } from "../match/career";
import { el } from "../shell/dom";
import { faceArtId } from "./card";
import { kitOf, showPortrait } from "./portrait";
import { personUrl, sceneUrl } from "./world";

function portrait(card: StoryCard, state: CareerState): HTMLElement[] {
  const man = card.playerId ? state.roster.find((p) => p.id === card.playerId) : undefined;
  const art = man?.faceId ? faceArtId(man.faceId, "in-hand", kitOf(man)) : undefined;
  if (!art && !card.person) return [];
  const img = el("img", { attrs: { alt: "" } });
  if (art) showPortrait(img, art);
  else if (card.person) img.src = personUrl(card.person);
  return [
    el("span", {
      class: "story__face",
      children: [img],
    }),
  ];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function derbyWords(record: CareerState["derbyRecord"]): string {
  if (record.w + record.d + record.l === 0) return "Never played";
  return `${record.w} won, ${record.d} drawn, ${record.l} lost`;
}

function rollOfHonour(
  card: StoryCard,
  state: CareerState,
  divisionName: (d: number) => string,
): HTMLElement[] {
  const out: HTMLElement[] = [];
  const heading = (text: string) => el("h2", { class: "story__head t-chrome", text });
  if (card.eleven && card.eleven.length > 0) {
    out.push(
      heading("The eleven"),
      el("ol", {
        class: "story__eleven",
        children: card.eleven.map((name) => el("li", { class: "t-body-sm", text: name })),
      }),
    );
  }

  const climb = card.climb ?? state.history;
  const best = climb.reduce<{ name: string; goals: number; season: number } | null>(
    (top, s) =>
      s.topScorerName && s.topScorerGoals > (top?.goals ?? 0)
        ? { name: s.topScorerName, goals: s.topScorerGoals, season: s.season }
        : top,
    null,
  );
  const facts: [string, string][] = [
    ["Seasons it took", `${climb.length}`],
    ...(card.derby ? ([["The Sallow derby", derbyWords(card.derby)]] as [string, string][]) : []),
    ...(card.grown === undefined
      ? []
      : ([["Never bought", `${card.grown} of the eleven`]] as [string, string][])),
    ...(best
      ? ([
          [
            "Most goals in a season",
            `${best.name}, ${plural(best.goals, "goal", "goals")} in season ${best.season}`,
          ],
        ] as [string, string][])
      : []),
  ];
  out.push(
    heading("The climb"),
    el("ol", {
      class: "story__climb",
      children: climb.map((s) =>
        el("li", {
          class: "story__season",
          attrs: s.champion || s.promoted ? { "data-up": "1" } : {},
          children: [
            el("span", { class: "story__season-n t-chrome-sm", text: `${s.season}` }),
            el("span", {
              class: "t-body-sm",
              text: `${ordinal(s.position)} in the ${divisionName(s.division)}`,
            }),
            el("span", {
              class: "story__season-note t-chrome-sm",
              text: s.champion
                ? "Champions"
                : s.promoted
                  ? "Promoted"
                  : s.relegated
                    ? "Relegated"
                    : "",
            }),
          ],
        }),
      ),
    }),
    el("dl", {
      class: "story__facts",
      children: facts.map(([k, v]) =>
        el("div", {
          children: [
            el("dt", { class: "t-chrome-sm", text: k }),
            el("dd", { class: "t-body-sm", text: v }),
          ],
        }),
      ),
    }),
  );
  return out;
}

export function storyCardEl(
  card: StoryCard,
  state: CareerState,
  divisionName: (d: number) => string,
): HTMLElement {
  const face = portrait(card, state);
  return el("article", {
    class: "story",
    attrs: { "data-kind": card.kind, "data-beat": card.id },
    children: [
      el("div", {
        class: "story__scene",
        children: [
          el("img", { attrs: { src: sceneUrl(card.division, card.picture), alt: "" } }),
          ...face,
        ],
      }),
      el("div", {
        class: "story__text",
        children: [
          el("p", { class: "story__kicker t-chrome-sm", text: card.kicker }),
          el("h1", { class: "story__title t-display-2", text: card.title }),
          el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
          el("p", { class: "story__body t-body", text: card.body }),
          ...(card.rule
            ? [
                el("p", {
                  class: "story__rule t-body-sm",
                  children: [
                    el("strong", { class: "t-chrome", text: card.rule.name }),
                    el("span", { text: card.rule.line }),
                  ],
                }),
              ]
            : []),
          ...(card.after ? [el("p", { class: "story__after t-caption", text: card.after })] : []),
          ...(card.eleven || card.climb ? rollOfHonour(card, state, divisionName) : []),
        ],
      }),
    ],
  });
}
