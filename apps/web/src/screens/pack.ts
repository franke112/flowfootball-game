import type { PackReveal, PackTier, PackWorld, Player, Position } from "@flowfootball/core";
import {
  BRIEF_POSITIONS,
  CLUBS,
  DEFAULT_FORMATION,
  MID_WINDOW_ROUND,
  PACKS,
  PACK_TIERS,
  PACK_ROSTER_CAP,
  YOU_ID,
  briefedSlots,
  buyPack,
  dismissPack,
  formationByName,
  freshPity,
  isPackError,
  keepFromPack,
  marketOpen,
  packPrice,
  pityOf,
  revealPack,
} from "@flowfootball/core";
import {
  COHESION_COST_SIGNING,
  type CareerState,
  buyPack as careerBuyPack,
  dismissPack as careerDismissPack,
  keepFromPack as careerKeepFromPack,
  signingLine,
} from "@flowfootball/career";
import { type CardFace, type CardFraming, cardBackEl, cardEl, faceArtId } from "../ui/card";
import { type SkinTier, applySkin, skinFor } from "../ui/skins";
import { crestHash, crestSvg } from "../ui/crest";
import type { CrestSubject } from "../ui/crest";
import { fanIndex, fanIsFlat } from "../ui/hand";
import { kitOf } from "../ui/portrait";
import { menThere, roomAfterSigning } from "../ui/squad-facts";
import {
  type CeremonyBeat,
  CeremonyRunner,
  type CeremonyPlan,
  type PackLogAddress,
  planCeremony,
  runSlideOff,
  tierRank,
} from "../ui/ceremony";
import { assetUrl } from "../assets";
import { clear, el, routeButton, stillMounted } from "../shell/dom";
import { isAddressed } from "../shell/hash";
import {
  type SigningRecord,
  addToSavedRoster,
  careerFor,
  rosterFor,
  signingFor,
  signingsFor,
  writeCareer,
} from "../shell/save";
import { yourRoster } from "../match/friendly";
import { action, actionRow, block, stat, statRow } from "./match";
import type { ScreenDef, ScreenState } from "./registry";
import { type BeatCueReading, packBeatAudio, preloadPackAudio } from "../audio/pack-audio";

export const PINNED_DIVISION = 4;

export const OPENING_COINS = 900;

export interface PinnedOpening {
  readonly id: string;
  readonly seed: number;

  readonly packIndex: number;
  readonly tier: PackTier;
  readonly brief: Position | null;

  readonly since: Partial<Record<PackTier, number>>;

  readonly films: string;
}

export const PINNED_OPENINGS: readonly PinnedOpening[] = Object.freeze([
  {
    id: "holo",
    seed: 3,
    packIndex: 1,
    tier: "BLUECHIP",
    brief: null,
    since: {},
    films: "the top rung — the pack's longest pause and the largest share of the hold budget",
  },
  {
    id: "bronze-common",
    seed: 7,
    packIndex: 4,
    tier: "SCOUTING",
    brief: null,
    since: {},
    films: "the anticlimax — a concurrent charge, the shortest pause, no hold; managed by SPEED",
  },
  {
    id: "silver",
    seed: 1,
    packIndex: 1,
    tier: "NETWORK",
    brief: null,
    since: {},

    films: "the silver rung — a concurrent charge, a short pause and no hold",
  },
  {
    id: "skipped-opening",
    seed: 2,
    packIndex: 1,
    tier: "NETWORK",
    brief: null,
    since: {},
    films: "SKIP jumps to calm-complete and never skips the keep-one decision",
  },
  {
    id: "gold-no-walkout",
    seed: 6,
    packIndex: 8,
    tier: "BLUECHIP",
    brief: null,
    since: {},

    films: "the gold rung with NO walkout — the control for the skin-aligned trigger",
  },
  {
    id: "keep-one-sequence",
    seed: 4,
    packIndex: 2,
    tier: "BLUECHIP",
    brief: null,
    since: {},
    films: "the decision after the calm: the n-1 slide off and the kept card lifts",
  },
  {
    id: "wonderkid-guarantee",
    seed: 5,
    packIndex: 1,
    tier: "SCOUTING",
    brief: null,
    since: { SCOUTING: 29 },
    films: "DoD 3's named seed — a walkout is guaranteed to occur at least once across the run",
  },
  {
    id: "pity-trigger",
    seed: 8,
    packIndex: 1,
    tier: "NETWORK",
    brief: null,
    since: { NETWORK: 9 },
    films: "the published pity announced AT THE PACK, never at the card, and then paid",
  },
  {
    id: "scouting-brief",
    seed: 9,
    packIndex: 1,
    tier: "NETWORK",
    brief: "DEF",
    since: {},
    films: "DoD 3's one scouting-brief pack, at +40%",
  },
] as const);

export const DEFAULT_OPENING = "holo";

export function openingById(id: string): PinnedOpening | undefined {
  return PINNED_OPENINGS.find((o) => o.id === id);
}

export function openingFromHash(hash: string): PinnedOpening {
  const query = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
  const asked = new URLSearchParams(query).get("pack");
  return (asked && openingById(asked)) || (openingById(DEFAULT_OPENING) as PinnedOpening);
}

export function worldFor(opening: PinnedOpening): PackWorld {
  return {
    seed: opening.seed,
    division: PINNED_DIVISION,

    phase: "OFFSEASON",
    round: 0,
    coins: OPENING_COINS,
    roster: [],
    packsBought: Math.max(0, opening.packIndex - 1),
    packsSinceWonderkid: { ...freshPity(), ...opening.since },
    pendingPack: null,
  };
}

export function tierOfCandidate(reveal: PackReveal, index: number): SkinTier {
  const player = reveal.candidates[index] as Player;
  return skinFor(player.potential, reveal.wonderkid[index] === true);
}

export function tiersOf(reveal: PackReveal): SkinTier[] {
  return reveal.candidates.map((_, i) => tierOfCandidate(reveal, i));
}

export function valuesOf(reveal: PackReveal): number[] {
  return reveal.candidates.map((p) => p.level);
}

export function surnameOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts[parts.length - 1] ?? name) as string;
}

export function metaOf(player: Player): string {
  const parts = player.name.trim().split(/\s+/);
  const initial = (parts[0] ?? "").slice(0, 1);
  return `${initial}. · ${player.age}`;
}

export function styleLineOf(player: Player): string {
  const raw = player.gkType ?? player.style ?? "";
  return raw.replace(/_/g, " ").toLowerCase();
}

const OPENING_SEED = 20260729;

export function originClubOf(player: Player): CrestSubject {
  const away = CLUBS.filter((club) => club.id !== YOU_ID);
  const club = away[crestHash(player.id) % away.length] as (typeof away)[number];
  return { id: club.id, style: club.style, tier: club.tier };
}

export function faceOf(
  reveal: PackReveal,
  index: number,
  framing: CardFraming,
  flipped: boolean,
): CardFace {
  const player = reveal.candidates[index] as Player;

  const artId = player.faceId ? faceArtId(player.faceId, framing, kitOf(player)) : undefined;
  return {
    id: `pack-${index}-${player.id}`,
    band: player.pos,

    value: player.level,
    offPhase: false,
    surname: surnameOf(player.name),
    meta: metaOf(player),
    styleLine: styleLineOf(player),
    pip: 1,
    pipCount: 4,
    kind: "player",

    club: originClubOf(player),
    ...(artId ? { artId } : {}),

    ...(flipped
      ? { potential: player.potential, wonderkid: reveal.wonderkid[index] === true }
      : {}),
  };
}

const STATES: readonly ScreenState[] = [
  { id: "counter", label: "The scouting counter — three tiers, their prices and their pity" },

  { id: "briefed", label: "The counter with a brief chosen — the surcharged fee and its chip" },

  { id: "refused", label: "The counter refusing — the fact printed where the decision was made" },

  { id: "sealed", label: "The pack as it lands — wrapper whole, seal unbroken, no card yet shown" },
  { id: "reveal", label: "Mid-ceremony — two flipped, one dripping, the rest still backs" },
  { id: "calm", label: "Calm complete — every candidate quiet, no selection yet possible" },
  { id: "keep-one", label: "The decision — keep at most one, from the revealed set, or forfeit" },

  { id: "picked", label: "A candidate chosen — the enabled resolution beside its equal forfeit" },

  { id: "signed", label: "The paperwork — the man you kept, and the tin after the fee" },
];

type Phase = "counter" | "ceremony" | "calm" | "keep-one" | "signing" | "signed";

interface Progress {
  landed: boolean;
  torn: boolean;
  fanned: boolean;
  charge: "concurrent" | "sequential" | "settled" | null;
  chip: boolean[];
  crest: boolean[];

  flipping: boolean[];

  flipped: boolean[];
  holding: number | null;
  walkout: number | null;

  rejoining: number | null;
  calm: boolean;

  gate: boolean;
}

function freshProgress(n: number): Progress {
  return {
    landed: false,
    torn: false,
    fanned: false,
    charge: null,
    chip: new Array<boolean>(n).fill(false),
    crest: new Array<boolean>(n).fill(false),
    flipping: new Array<boolean>(n).fill(false),
    flipped: new Array<boolean>(n).fill(false),
    holding: null,
    walkout: null,
    rejoining: null,
    calm: false,
    gate: false,
  };
}

let surface: HTMLElement | null = null;
let opening: PinnedOpening = openingById(DEFAULT_OPENING) as PinnedOpening;
let world: PackWorld = worldFor(opening);

let career: CareerState | null = null;

let watched: number | null = null;
let reveal: PackReveal | null = null;
let plan: CeremonyPlan | null = null;
let runner: CeremonyRunner | null = null;
let progress: Progress = freshProgress(0);
let phase: Phase = "counter";
let picked: string | null = null;
let brief: Position | null = null;
let refusal: string | null = null;
let lastSigned: Player | null = null;

let slots: HTMLElement[] = [];

const TIER_NAME: Readonly<Record<PackTier, string>> = {
  SCOUTING: "Scouting",
  NETWORK: "Network",
  BLUECHIP: "Blue chip",
};

export function pityLine(w: PackWorld, tier: PackTier): string {
  const p = pityOf(w, tier);
  if (p.guaranteedNext) return `The next delivery at this tier carries a special one.`;
  const packs = p.remaining === 1 ? "pack" : "packs";
  return `${p.since} of ${p.threshold} since a special one · ${p.remaining} ${packs} to the guarantee`;
}

export function windowLine(state: Pick<CareerState, "phase" | "round">): string {
  if (marketOpen(state)) return "Open now.";
  if (state.round < MID_WINDOW_ROUND) {
    return `Shut. It opens in round ${MID_WINDOW_ROUND + 1}, and again in the summer.`;
  }
  return "Shut. It opens again in the summer.";
}

export const packetArt = (tier: PackTier): string => `pack.wrapper-front.${tier.toLowerCase()}`;

export function packetEl(tier: PackTier): HTMLElement {
  const layer = (id: string, className: string): HTMLElement =>
    el("img", { class: className, attrs: { src: assetUrl(id), alt: "", "data-art": id } });
  return el("div", {
    class: "packet",
    attrs: { "aria-hidden": "true" },
    children: [layer(packetArt(tier), "packet__front"), layer("pack.seal", "packet__seal")],
  });
}

function tierSheet(tier: PackTier): HTMLElement {
  const spec = PACKS[tier];
  const price = packPrice(tier, brief);
  return el("section", {
    class: "ptier",
    attrs: { "data-tier": tier },
    children: [
      packetEl(tier),
      el("div", {
        class: "ptier__head",
        children: [
          el("p", { class: "ptier__name t-display-3", text: TIER_NAME[tier] }),
          el("p", { class: "ptier__copy t-caption", text: spec.copy }),
        ],
      }),
      statRow([
        stat("Fee", `${price}`, brief === null ? "coins" : "coins · brief +40%"),
        stat("Candidates", `${spec.reveal}`, "keep at most one"),
        stat("Level floor", `${spec.floor}`, `ages ${spec.minAge}–${spec.maxAge}`),
      ]),
      el("p", { class: "ptier__pity t-caption", text: pityLine(world, tier) }),
      ...(brief === null
        ? []
        : [
            el("p", {
              class: "ptier__brief t-caption",
              text: `The brief names ${brief}: ${briefedSlots(tier)} of ${spec.reveal} candidates are scouted for it.`,
            }),
          ]),
    ],
  });
}

function signedHere(): readonly Player[] {
  if (!career) return world.roster;
  const over = new Set([
    ...(career.bought ?? []),
    ...signingsFor(isAddressed()).map((s) => s.playerId),
  ]);
  return career.roster.filter((p) => over.has(p.id));
}

function counterStage(): HTMLElement[] {
  const roster = signedHere();
  return [
    el("section", {
      class: "psheet",
      children: [
        el("p", { class: "psheet__kind t-chrome-sm", text: "The scouting counter" }),
        el("p", { class: "psheet__coins t-display-1", text: `${world.coins}` }),
        el("p", { class: "psheet__coins-note t-chrome-sm", text: "coins in the tin" }),
        el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
        el("p", {
          class: "psheet__blurb t-caption",

          text: "Three tiers, three fees, three guarantees. Whatever turns up was settled the moment you paid — the wrapper is theatre and the record underneath it is already written.",
        }),

        el("p", {
          class: "psheet__blurb t-caption",
          attrs: { "data-testid": "pack-scout-honesty" },
          text: "A star line is the scouts' reading of a man, not the man. They are right more often than not, and when they miss they are a star out in either direction — and nothing on the card says which.",
        }),
      ],
    }),
    ...PACK_TIERS.map(tierSheet),
    block("Signed at this counter", [
      roster.length === 0
        ? el("p", {
            class: "pline t-body-sm",
            text: "Nobody yet. The one you keep from a pack joins the roster here.",
          })
        : el("ul", {
            class: "psigned",
            attrs: { "data-testid": "pack-signed" },
            children: roster.map((p) =>
              el("li", {
                class: "psigned__row",
                attrs: { "data-player": p.id },
                children: [
                  el("span", { class: "psigned__name t-body-sm", text: p.name }),
                  el("span", { class: "psigned__pos t-chrome-sm", text: p.pos }),
                  el("span", {
                    class: "psigned__stars t-chrome-sm",
                    text: "★".repeat(Math.max(1, Math.min(5, p.potential))),
                  }),
                ],
              }),
            ),
          }),
    ]),
  ];
}

function refusalNote(): HTMLElement[] {
  const word = refusal ?? standingRefusal();
  if (word === null) return [];
  return [
    el("p", {
      class: "prefusal t-body-sm",
      attrs: { role: "status", "data-testid": "pack-refusal" },
      text: word,
    }),
  ];
}

function standingRefusal(): string | null {
  if (!career || phase !== "counter") return null;
  if (!marketOpen(career)) return `The window is ${windowLine(career).replace("Shut", "shut")}`;
  if (career.roster.length >= PACK_ROSTER_CAP) return wordOf("ROSTER_FULL");
  const cheapest = Math.min(...PACK_TIERS.map((tier) => packPrice(tier, brief)));
  return career.coins < cheapest
    ? "The tin is short. Every fee on the counter is more than the club has."
    : null;
}

function briefRow(): HTMLElement {
  const chip = (label: string, value: Position | null): HTMLElement => {
    const on = brief === value;
    const button = el("button", {
      class: "pchip",
      attrs: {
        type: "button",
        "data-brief": value ?? "none",
        "aria-pressed": on ? "true" : "false",
        "data-testid": `pack-brief-${value ?? "none"}`,
      },
      children: [el("span", { class: "pchip__label t-chrome-sm", text: label })],
    });
    button.addEventListener("click", () => {
      brief = value;
      refusal = null;
      refusalCode = null;
      repaint();
    });
    return button;
  };
  return el("div", {
    class: "pchips",
    attrs: { role: "group", "aria-label": "Scouting brief" },
    children: [chip("None", null), ...BRIEF_POSITIONS.map((p) => chip(p, p))],
  });
}

function slotEl(index: number, n: number): HTMLElement {
  const player = (reveal as PackReveal).candidates[index] as Player;
  const back = el("div", { class: "pslot__back", children: [cardBackEl("in-hand")] });
  back.appendChild(
    el("span", {
      class: "pslot__chip t-chrome-sm",
      attrs: { "data-band": player.pos, "aria-hidden": "true" },

      text: player.pos,
    }),
  );

  const crest = el("span", { class: "pslot__crest", attrs: { "aria-hidden": "true" } });
  crest.appendChild(crestSvg(originClubOf(player), { className: "pslot__crest-mark" }));
  back.appendChild(crest);
  const inner = el("div", {
    class: "pslot__inner",
    children: [back, el("div", { class: "pslot__front" })],
  });
  const slot = el("div", {
    class: "pslot",
    attrs: { "data-slot": `${index}`, "data-testid": `pack-slot-${index}` },
    children: [inner],
  });
  slot.style.setProperty("--i", `${fanIndex(index, n)}`);
  slot.style.setProperty("--z", `${stackOrder(index, n)}`);

  slot.style.setProperty("--slot", `${index}`);
  return slot;
}

function stackOrder(index: number, n: number): number {
  return index % 2 === 0 ? n + index : index;
}

function paintSlot(index: number): void {
  const slot = slots[index];
  if (!slot) return;
  slot.dataset.chip = progress.chip[index] ? "true" : "false";
  slot.dataset.crest = progress.crest[index] ? "true" : "false";
  slot.dataset.flipping = progress.flipping[index] ? "true" : "false";
  slot.dataset.flipped = progress.flipped[index] ? "true" : "false";
  slot.dataset.holding = progress.holding === index ? "true" : "false";

  slot.dataset.walkout = progress.walkout === index ? "true" : "false";
  slot.dataset.rejoin = progress.rejoining === index ? "true" : "false";
}

function openFront(index: number): void {
  const slot = slots[index];
  if (!slot || !reveal) return;
  const front = slot.querySelector<HTMLElement>(".pslot__front");
  if (!front || front.childElementCount > 0) return;
  front.appendChild(cardEl(faceOf(reveal, index, "in-hand", false), { framing: "in-hand" }));
}

function skinFront(index: number): void {
  const slot = slots[index];
  if (!slot || !reveal) return;
  const card = slot.querySelector<HTMLElement>(".pslot__front .ff-card");
  if (!card) return;
  applySkin(card, tierOfCandidate(reveal, index));
  card.dataset.flair = "live";
}

function settleFront(index: number): void {
  const card = slots[index]?.querySelector<HTMLElement>(".pslot__front .ff-card");
  if (card) card.dataset.flair = "calm";
}

function settleAll(): void {
  for (let k = 0; k < slots.length; k++) {
    progress.chip[k] = true;
    progress.crest[k] = true;
    progress.flipping[k] = true;
    progress.flipped[k] = true;
    openFront(k);
    skinFront(k);
    settleFront(k);
  }
}

const SEAL_NAME = "Pull to tear the seal";

function packObjectEl(): HTMLElement {
  const art = (id: string, className: string): HTMLElement =>
    el("img", {
      class: className,

      attrs: {
        src: assetUrl(id),
        alt: "",
        "aria-hidden": "true",
        draggable: "false",
        "data-art": id,
      },
    });

  const inside = art("pack.wrapper-back", "ppack__inside");

  const front = packetArt((reveal as PackReveal).tier);
  const piece = (kind: "body" | "strip"): HTMLElement =>
    el("div", {
      class: `ppack__piece ppack__piece--${kind}`,
      children: [art(front, "ppack__paper")],
    });

  const grip = el("button", {
    class: "ppack__grip",
    attrs: {
      type: "button",
      disabled: "true",
      "data-testid": "pack-grip",
      "aria-label": SEAL_NAME,
    },
    children: [art("pack.seal", "ppack__seal")],
  });

  const sealName = el("span", {
    class: "ppack__name t-body-sm",
    attrs: { "aria-hidden": "true", "data-testid": "pack-seal-name" },
    children: [el("span", { text: SEAL_NAME })],
  });
  const pack = el("div", {
    class: "ppack",
    attrs: { "data-testid": "pack-object" },
    children: [inside, piece("body"), piece("strip"), grip, sealName],
  });

  pack.style.setProperty("--pk-tear-mask", `url("${assetUrl("pack.tear-edge")}")`);
  return pack;
}

const GESTURE_FLOOR: SkinTier = "gold";

export function armsTheGate(bestTier: SkinTier): boolean {
  return tierRank(bestTier) >= tierRank(GESTURE_FLOOR);
}

const TEAR_DRAG_PX = 22;

function armGrip(): void {
  const grip = theatreEl?.querySelector<HTMLButtonElement>(".ppack__grip");
  if (!grip) return;
  const pack = grip.parentElement;
  grip.disabled = false;
  grip.focus({ preventScroll: true });
  let from: { x: number; y: number } | null = null;

  const travel = (t: number): void => {
    pack?.style.setProperty("--pk-pull", t.toFixed(3));
  };
  const pull = (): void => {
    if (!runner?.gated) return;
    grip.disabled = true;
    progress.gate = false;
    runner.release();

    repaintPanel();
  };

  const move = (event: PointerEvent): void => {
    if (!from) return;

    const reached = Math.hypot(event.clientX - from.x, event.clientY - from.y);

    travel(Math.min(1, reached / TEAR_DRAG_PX));
    if (reached < TEAR_DRAG_PX) return;

    stop("false");
    pull();
  };

  const stop = (settled: "false" | "short"): void => {
    from = null;
    grip.dataset.pulling = settled;
    if (pack) pack.dataset.pulling = settled;

    travel(0);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", drop);
    window.removeEventListener("pointercancel", drop);
  };

  const drop = (): void => stop("short");
  grip.addEventListener("pointerdown", (event) => {
    from = { x: event.clientX, y: event.clientY };
    grip.dataset.pulling = "true";

    if (pack) pack.dataset.pulling = "true";
    travel(0);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  });

  grip.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    pull();
  });
}

function theatreStage(): HTMLElement {
  if (theatreEl?.isConnected) {
    repaintStageAttributes();
    return theatreEl;
  }
  const n = slots.length;
  const fan = el("div", {
    class: "pfan",
    attrs: { role: "group", "aria-label": "The pack" },
    children: slots,
  });
  const stage = el("div", {
    class: "pfan-stage",
    attrs: {
      "data-landed": progress.landed ? "true" : "false",
      "data-torn": progress.torn ? "true" : "false",
      "data-fanned": progress.fanned ? "true" : "false",
      "data-charge": progress.charge ?? "none",
      "data-walkout": progress.walkout === null ? "false" : "true",
      "data-calm": progress.calm ? "true" : "false",
      "data-gate": progress.gate ? "open" : "shut",
      "data-n": `${n}`,
    },

    children: [fan, packObjectEl()],
  });
  stage.style.setProperty("--pk-n", `${Math.max(1, n)}`);

  stage.style.setProperty("--pk-charge-ms", `${plan?.charge ?? 0}ms`);
  if (fanIsFlat()) stage.dataset.flat = "true";
  return stage;
}

function wrapperEl(): HTMLElement {
  const spec = PACKS[(reveal as PackReveal).tier];
  return el("section", {
    class: "pwrapper",
    attrs: { "data-testid": "pack-wrapper" },
    children: [
      el("p", {
        class: "pwrapper__kind t-display-3",
        text: TIER_NAME[(reveal as PackReveal).tier],
      }),
      el("p", { class: "pwrapper__copy t-caption", text: spec.copy }),
      ...((reveal as PackReveal).pitySlot === null
        ? []
        : [
            el("p", {
              class: "pwrapper__pity t-chrome-sm",
              attrs: { "data-testid": "pack-pity-announced" },

              text: "The board expects a special one in this delivery.",
            }),
          ]),
    ],
  });
}

function decisionRow(interactive: boolean): HTMLElement {
  const rev = reveal as PackReveal;
  const row = el("div", {
    class: "pcandidates",
    attrs: {
      role: "group",
      "aria-label": "The candidates",
      "data-interactive": interactive ? "true" : "false",
    },
  });
  rev.candidates.forEach((player, i) => {
    const face = faceOf(rev, i, "showcase", true);
    const node = cardEl(face, {
      framing: "showcase",

      flair: "calm",
      interactive,
      selected: picked === player.id,
      ariaName: player.name,
    });
    node.classList.add("pcandidate");
    node.dataset.candidate = player.id;
    if (interactive) {
      node.setAttribute("data-testid", `pack-candidate-${i}`);
      node.addEventListener("click", () => {
        picked = picked === player.id ? null : player.id;
        repaint();
      });
    }
    row.appendChild(
      el("div", {
        class: "pcandidate-cell",
        children: [node, whereCaption(player), styleCaption(player)],
      }),
    );
  });
  return row;
}

function styleCaption(player: Player): HTMLElement {
  const word = styleLineOf(player);
  return el("p", {
    class: "pcandidate__style t-body-sm",
    attrs: { "data-testid": "pack-candidate-style" },
    text: word === "" ? "\u00a0" : word,
  });
}

function whereCaption(player: Player): HTMLElement {
  return el("p", {
    class: "pcandidate__where t-chrome-sm",
    text: `${player.subPos ?? player.pos} · ${player.age}`,
  });
}

function squadContext(): HTMLElement {
  const roster = rosterFor(isAddressed(), () => yourRoster(OPENING_SEED));
  const count = (pos: Position): number => roster.filter((p) => p.pos === pos).length;
  const shape = formationByName(career ? career.formation : DEFAULT_FORMATION);

  const fields: Readonly<Record<Position, number>> = {
    GK: 1,
    DEF: shape.split.def,
    MID: shape.split.mid,
    ATT: shape.split.att,
  };
  const held = BRIEF_POSITIONS.map((pos) => `${count(pos)} ${pos}`).join(" · ");
  const wanted = BRIEF_POSITIONS.map((pos) => `${fields[pos]}`).join(" · ");

  const chosen = reveal?.candidates.find((c) => c.id === picked);
  return el("p", {
    class: "pline pline--squad t-body-sm",
    attrs: { "data-testid": "pack-squad-context", "aria-live": "polite" },
    text: chosen
      ? `${menThere(roster, chosen.subPos ?? chosen.pos)}.`
      : `Your squad holds ${held}. A ${shape.name} fields ${wanted}.`,
  });
}

function decisionNote(): HTMLElement {
  const rev = reveal as PackReveal;
  const others = rev.candidates.length - 1;
  return el("p", {
    class: "pline t-body-sm",
    text: career
      ? `Sign one and the other ${others} go back to their clubs. ${roomAfterSigning(career.cohesion)}`
      : `Sign one and the other ${others} go back to their clubs. Walk away and none of them does — the fee is spent either way.`,
  });
}

function packPanel(title: string, controls: readonly HTMLElement[]): HTMLElement {
  return el("section", {
    class: "panel",
    attrs: { "data-panel": "pack", "aria-label": "Pack controls" },
    children: [
      el("p", { class: "panel__title t-chrome", text: title }),
      el("div", { class: "panel__actions", children: controls }),
    ],
  });
}

const SAVE_ROSTER_CEILING = PACK_ROSTER_CAP;

function savedRosterSize(): number {
  return rosterFor(isAddressed(), () => yourRoster(OPENING_SEED)).length;
}

let refusalCode: string | null = null;

function refusalWord(error: string): string {
  refusalCode = error;
  return wordOf(error);
}

function wordOf(error: string): string {
  switch (error) {
    case "NOT_ENOUGH_COINS":
      return "The tin is short. That fee is more than the club has.";
    case "ROSTER_FULL":
      return `The roster is full at ${SAVE_ROSTER_CEILING}. Nobody can be signed until somebody leaves.`;
    case "MARKET_CLOSED":
      return "The window is shut. Scouting reopens in the summer and for one week mid-season.";
    case "PACK_ALREADY_OPEN":
      return "There is a pack open already. It has to be resolved first.";
    case "NO_PACK_OPEN":
      return "There is no pack open.";
    default:
      return "That candidate is not in this pack.";
  }
}

function reducedMotion(): boolean {
  if (typeof document === "undefined") return false;
  if (document.body.classList.contains("no-motion")) return true;
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function addressOf(rev: PackReveal): PackLogAddress {
  return {
    seed: world.seed,
    packIndex: rev.packIndex,
    tier: rev.tier,
    brief: rev.brief,
    opening: opening.id,
  };
}

const buyOver = (tier: PackTier) =>
  career ? careerBuyPack(career, tier, brief) : buyPack(world, tier, brief);
const keepOver = (id: string) =>
  career ? careerKeepFromPack(career, id) : keepFromPack(world, id);
const dismissOver = () => (career ? careerDismissPack(career) : dismissPack(world));

function settle(next: PackWorld | CareerState): void {
  world = next;
  if (!career) return;
  career = next as CareerState;
  const { seed } = career;
  writeCareer(career, () => yourRoster(seed));
}

function send(tier: PackTier): void {
  refusal = null;
  refusalCode = null;

  if (!career && savedRosterSize() >= SAVE_ROSTER_CEILING) {
    refusal = refusalWord("ROSTER_FULL");
    repaint();
    return;
  }

  const guaranteeWonderkid = pityOf(world, tier).guaranteedNext;
  const since = { ...world.packsSinceWonderkid };
  const taken = world.roster.map((p) => p.name);
  const division = world.division;
  const seed = world.seed;
  const next = buyOver(tier);
  if ("error" in next) {
    refusal = refusalWord(next.error);
    repaint();
    return;
  }
  settle(next);
  const rev = world.pendingPack as PackReveal;

  pendingRecord = career
    ? null
    : {
        seed,
        packIndex: rev.packIndex,
        tier,
        brief: rev.brief,
        division,
        taken,
        guaranteeWonderkid,
        since,
      };
  openCeremony(rev);
}

function openCeremony(rev: PackReveal): void {
  reveal = rev;
  picked = null;
  lastSigned = null;
  signedFace = null;
  progress = freshProgress(rev.candidates.length);
  slots = rev.candidates.map((_, i) => slotEl(i, rev.candidates.length));

  theatreEl = null;
  plan = planCeremony({
    tiers: tiersOf(rev),

    values: valuesOf(rev),
    reduced: reducedMotion(),
  });
  phase = "ceremony";

  const gateAt =
    plan.reduced || !armsTheGate(plan.bestTier)
      ? -1
      : plan.beats.findIndex((b) => b.kind === "tear");

  preloadPackAudio();
  runner = new CeremonyRunner(plan, addressOf(rev), {
    onBeat: applyBeat,

    cueFor: beatCue,
    ...(gateAt >= 0 ? { gateAt } : {}),
    onGate: () => {
      if (!onPackScreen()) return;
      progress.gate = true;
      repaintStageAttributes();

      repaintPanel();
      armGrip();
    },
    onDone: () => {
      if (!onPackScreen()) return;

      watched = rev.packIndex;
      phase = "keep-one";
      repaint();
    },
  });
  repaint();
  runner.start();
}

function beatCue(beat: CeremonyBeat): BeatCueReading | null {
  if (!onPackScreen()) return null;
  return packBeatAudio(beat, plan);
}

function applyBeat(beat: CeremonyBeat): void {
  if (!onPackScreen()) {
    runner?.stop();
    runner = null;
    return;
  }
  const i = beat.card;
  switch (beat.kind) {
    case "land":
      progress.landed = true;
      break;
    case "tear":
      progress.torn = true;

      syncAddress();
      break;
    case "fan":
      progress.fanned = true;
      break;
    case "charge":
      progress.charge = (plan as CeremonyPlan).chargeMode;
      break;
    case "faces":
      progress.landed = true;
      progress.torn = true;
      progress.fanned = true;
      progress.charge = "settled";
      settleAll();
      break;
    case "drip-chip":
      if (i !== null) {
        progress.rejoining = progress.walkout;
        progress.holding = null;
        progress.walkout = null;
        progress.chip[i] = true;

        progress.charge = "settled";
      }
      break;
    case "drip-crest":
      if (i !== null) progress.crest[i] = true;
      break;
    case "pause":
      break;
    case "flip":
      if (i !== null) {
        progress.flipping[i] = true;

        progress.holding = i;
        openFront(i);
      }
      break;
    case "hold":
      if (i !== null) {
        progress.flipped[i] = true;
        skinFront(i);
        progress.holding = i;
        progress.walkout = beat.walkout ? i : null;

        progress.rejoining = null;
      }
      break;
    case "calm":
      progress.holding = null;
      progress.walkout = null;
      progress.rejoining = null;
      progress.calm = true;
      settleAll();
      phase = "calm";

      repaintPanel();
      break;
  }
  for (let k = 0; k < slots.length; k++) paintSlot(k);
  repaintStageAttributes();
}

let signHandle: (() => void) | null = null;

let pendingRecord: Omit<SigningRecord, "playerId"> | null = null;

let replaying: SigningRecord | null = null;

let signedFace: { face: CardFace; tier: SkinTier } | null = null;

function stageTheSigning(): boolean {
  if (reducedMotion()) return false;
  const row = stageEl?.querySelector<HTMLElement>(".pcandidates");
  if (!row) return false;
  const cards = [...row.querySelectorAll<HTMLElement>(".pcandidate")];
  if (cards.length === 0) return false;
  for (const card of cards) {
    const kept = card.dataset.candidate === picked;
    card.dataset[kept ? "kept" : "slideoff"] = "true";

    if (card instanceof HTMLButtonElement) card.disabled = true;
  }
  row.dataset.interactive = "false";
  phase = "signing";
  if (screenEl) screenEl.setAttribute("data-phase", phase);

  repaintPanel();

  signHandle = runSlideOff(() => {
    signHandle = null;
    if (!onPackScreen()) return;
    commitSigning();
  });
  return true;
}

function sign(): void {
  if (!picked) return;
  if (phase === "keep-one" && stageTheSigning()) return;
  commitSigning();
}

function commitSigning(): void {
  if (!picked) return;
  const next = keepOver(picked);
  if ("error" in next) {
    refusal = refusalWord(next.error);
    repaint();
    return;
  }
  const rev = reveal as PackReveal;
  const at = rev.candidates.findIndex((c) => c.id === picked);
  lastSigned = at >= 0 ? ((rev.candidates[at] as Player) ?? null) : null;

  signedFace =
    at >= 0 ? { face: faceOf(rev, at, "showcase", true), tier: tierOfCandidate(rev, at) } : null;
  settle(next);

  if (!career && !isAddressed() && lastSigned) {
    addToSavedRoster(
      lastSigned,
      () => yourRoster(OPENING_SEED),
      ...(pendingRecord ? ([pendingRecord] as const) : ([] as const)),
    );
  }
  pendingRecord = null;
  reveal = null;
  slots = [];
  picked = null;
  phase = "signed";
  repaint();
}

function walkAway(): void {
  const next = dismissOver();
  if ("error" in next) {
    refusal = refusalWord(next.error);
    repaint();
    return;
  }
  settle(next);
  reveal = null;
  slots = [];
  picked = null;
  lastSigned = null;
  phase = "counter";
  repaint();
}

function skipCeremony(): void {
  if (runner) {
    runner.skip();
    return;
  }
  picked = null;
  phase = "keep-one";
  repaint();
}

interface Painted {
  title: string;
  stage: HTMLElement[];
  controls: HTMLElement[];
}

let screenEl: HTMLElement | null = null;
let stageEl: HTMLElement | null = null;
let panelEl: HTMLElement | null = null;
let theatreEl: HTMLElement | null = null;

function signedCardEl(signed: { face: CardFace; tier: SkinTier }): HTMLElement {
  const card = cardEl(signed.face, {
    framing: "showcase",

    flair: "live",
    ariaName: signed.face.surname,
  });
  applySkin(card, signed.tier);
  card.classList.add("psigned-card");
  card.dataset.testid = "pack-signed-card";
  return el("div", { class: "psigned-showcase", children: [card] });
}

function purchaseBlocked(tier: PackTier): boolean {
  if (refusalCode === "ROSTER_FULL" || refusalCode === "MARKET_CLOSED") return true;
  if (!marketOpen(world)) return true;

  if (career && career.roster.length >= PACK_ROSTER_CAP) return true;
  return world.coins < packPrice(tier, brief);
}

function compose(): Painted {
  const leave = career
    ? routeButton("/career", "Back to the club", "secondary")
    : routeButton("/menu", "Back to the menu", "secondary");
  if (phase === "counter") {
    return {
      title: "Where to send the scouts",
      stage: counterStage(),
      controls: [
        ...refusalNote(),
        briefRow(),

        ...PACK_TIERS.map((tier) => {
          const button = action(
            `Send the scouts · ${TIER_NAME[tier]}`,
            "secondary",
            () => send(tier),
            { "data-testid": `pack-buy-${tier}`, "data-tier": tier },
            `${packPrice(tier, brief)} coins · ${PACKS[tier].reveal} candidates`,
          );

          if (purchaseBlocked(tier)) button.disabled = true;
          return button;
        }),
        leave,
      ],
    };
  }
  if (phase === "signed") {
    return {
      title: lastSigned ? `${lastSigned.name} signs` : "Signed",
      stage: [
        ...(signedFace ? [signedCardEl(signedFace)] : []),
        el("section", {
          class: "psheet",
          children: [
            el("p", { class: "psheet__kind t-chrome-sm", text: "The paperwork" }),
            el("p", {
              class: "psheet__coins t-display-2",
              attrs: { "data-testid": "pack-signed-name" },
              text: lastSigned?.name ?? "",
            }),
            el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
            el("p", {
              class: "psheet__blurb t-caption",
              text: lastSigned
                ? `${lastSigned.pos} · level ${lastSigned.level} · ${"★".repeat(Math.max(1, Math.min(5, lastSigned.potential)))} · ${lastSigned.age}`
                : "",
            }),

            ...(career && lastSigned
              ? [
                  el("p", {
                    class: "psheet__blurb t-caption",
                    attrs: { "data-testid": "pack-signed-line" },
                    text: signingLine(career.seed, lastSigned.name),
                  }),
                ]
              : []),
          ],
        }),

        ...(replaying ? [] : counterStage()),
      ],
      controls: [
        ...refusalNote(),

        replaying
          ? routeButton("/squad", "Back to the squad", "secondary")
          : action(
              "Back to the counter",
              "secondary",
              () => {
                phase = "counter";
                lastSigned = null;
                repaint();
              },
              { "data-testid": "pack-back-to-counter" },
            ),
        leave,
      ],
    };
  }
  const rev = reveal as PackReveal;
  if (phase === "ceremony" || phase === "calm") {
    return {
      title: progress.gate
        ? `${TIER_NAME[rev.tier]} · sealed`
        : phase === "calm"
          ? "The candidates settle"
          : `${TIER_NAME[rev.tier]} · ${rev.candidates.length} candidates`,
      stage: [wrapperEl(), theatreStage()],
      controls: [
        action("Skip the ceremony", "secondary", skipCeremony, { "data-testid": "pack-skip" }),

        leave,
      ],
    };
  }
  const chosen = rev.candidates.find((c) => c.id === picked) ?? null;

  const signing = phase === "signing";
  const shut: Record<string, string> = signing ? { disabled: "true", "aria-disabled": "true" } : {};
  return {
    title: signing && chosen ? `${chosen.name} signs` : "Keep at most one",
    stage: [wrapperEl(), squadContext(), decisionRow(!signing), decisionNote()],
    controls: [
      ...refusalNote(),
      actionRow([
        action(
          chosen ? "Sign him" : "Sign one",
          "secondary",
          sign,
          {
            "data-testid": "pack-sign",
            ...(chosen ? {} : { disabled: "true", "aria-disabled": "true" }),
            ...shut,
          },

          chosen
            ? career
              ? `dressing room −${COHESION_COST_SIGNING}`
              : `${rev.candidates.length - 1} go back`
            : "pick a candidate",
        ),

        action(
          "Walk away",
          "secondary",
          walkAway,
          { "data-testid": "pack-dismiss", ...shut },
          "the fee is spent",
        ),
      ]),
      leave,
    ],
  };
}

function repaintStageAttributes(): void {
  if (screenEl) screenEl.dataset.walkout = progress.walkout === null ? "false" : "true";
  if (!theatreEl) return;
  theatreEl.dataset.landed = progress.landed ? "true" : "false";
  theatreEl.dataset.torn = progress.torn ? "true" : "false";
  theatreEl.dataset.fanned = progress.fanned ? "true" : "false";
  theatreEl.dataset.charge = progress.charge ?? "none";
  theatreEl.dataset.walkout = progress.walkout === null ? "false" : "true";
  theatreEl.dataset.calm = progress.calm ? "true" : "false";
  theatreEl.dataset.gate = progress.gate ? "open" : "shut";
}

function playReplay(): boolean {
  const raw = window.location.hash;
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "";
  const wanted = new URLSearchParams(query).get("signing");
  if (!wanted) return false;
  const record = signingFor(isAddressed(), wanted);
  if (!record) return false;
  career = null;
  const rev = revealPack(record.seed, record.packIndex, record.tier, record.division, {
    brief: record.brief,
    guaranteeWonderkid: record.guaranteeWonderkid,
    taken: new Set(record.taken),
  });
  const at = rev.candidates.findIndex((c) => c.id === record.playerId);
  if (at < 0) return false;
  replaying = record;
  reveal = rev;

  world = {
    ...world,
    seed: record.seed,
    division: record.division,
    packsBought: record.packIndex,
    packsSinceWonderkid: { ...freshPity(), ...record.since },
    pendingPack: rev,
  };
  brief = record.brief;
  picked = record.playerId;
  lastSigned = rev.candidates[at] as Player;
  signedFace = { face: faceOf(rev, at, "showcase", true), tier: tierOfCandidate(rev, at) };
  progress = freshProgress(rev.candidates.length);
  slots = rev.candidates.map((_, i) => slotEl(i, rev.candidates.length));
  theatreEl = null;
  plan = planCeremony({ tiers: tiersOf(rev), values: valuesOf(rev), reduced: reducedMotion() });
  phase = "ceremony";

  const gateAt =
    plan.reduced || !armsTheGate(plan.bestTier)
      ? -1
      : plan.beats.findIndex((b) => b.kind === "tear");

  preloadPackAudio();
  runner = new CeremonyRunner(plan, addressOf(rev), {
    onBeat: applyBeat,

    cueFor: beatCue,
    ...(gateAt >= 0 ? { gateAt } : {}),
    onGate: () => {
      if (!onPackScreen()) return;
      progress.gate = true;
      repaintStageAttributes();
      repaintPanel();
      armGrip();
    },

    onDone: () => {
      if (!onPackScreen()) return;
      phase = "signed";
      reveal = null;
      slots = [];
      repaint();
    },
  });
  repaint();
  runner.start();
  return true;
}

function onPackScreen(): boolean {
  if (typeof document === "undefined") return false;
  return document.getElementById("shell")?.getAttribute("data-screen") === "pack";
}

function mountScreen(host: HTMLElement): HTMLElement {
  if (screenEl && screenEl.parentElement === host) return screenEl;
  clear(host);
  stageEl = el("div", { class: "stage stage--paper" });
  panelEl = packPanel("", []);
  screenEl = el("div", { class: "screen screen--pack", children: [stageEl, panelEl] });
  host.appendChild(screenEl);
  return screenEl;
}

function repaint(): void {
  const host = surface;
  if (!host) return;
  const painted = compose();
  const screen = mountScreen(host);
  screen.setAttribute("data-phase", phase);
  if (stageEl) {
    clear(stageEl);
    theatreEl = null;
    for (const node of painted.stage) {
      stageEl.appendChild(node);
      if (node.classList.contains("pfan-stage")) theatreEl = node;
    }
  }
  swapPanel(screen, painted);
  syncAddress();
}

function repaintPanel(): void {
  if (!screenEl) return;
  screenEl.setAttribute("data-phase", phase);
  swapPanel(screenEl, compose());
  syncAddress();
}

function swapPanel(screen: HTMLElement, painted: Painted): void {
  if (!panelEl) return;
  const next = packPanel(painted.title, painted.controls);
  screen.replaceChild(next, panelEl);
  panelEl = next;
}

function syncAddress(): void {
  if (!stillMounted("pack")) return;
  const shell = document.getElementById("shell");
  const state = stateOfPhase();
  if (shell) {
    shell.setAttribute("data-state", state);
    shell.setAttribute("data-phase", phase);

    shell.setAttribute("data-opening", opening.id);
  }
  const raw = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.hash;
  const params = new URLSearchParams(raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "");

  if (replaying || career) params.delete("state");
  else params.set("state", state);
  if (opening.id === DEFAULT_OPENING) params.delete("pack");
  else params.set("pack", opening.id);
  const query = params.toString();
  const want = query ? `#/pack?${query}` : "#/pack";
  if (window.location.hash !== want) {
    const { pathname, search } = window.location;
    window.history.replaceState(null, "", `${pathname}${search}${want}`);
  }
}

function stateOfPhase(): string {
  if (phase === "ceremony") return progress.torn ? "reveal" : "sealed";
  if (phase === "calm") return "calm";

  if (phase === "keep-one" || phase === "signing") return picked === null ? "keep-one" : "picked";

  if (phase === "signed") return "signed";
  if (refusal !== null || standingRefusal() !== null) return "refused";

  return brief === null ? "counter" : "briefed";
}

function stillFrame(state: string): void {
  const rev = reveal as PackReveal;
  const n = rev.candidates.length;
  progress = freshProgress(n);
  slots = rev.candidates.map((_, i) => slotEl(i, n));
  theatreEl = null;
  progress.landed = true;

  if (state === "sealed") {
    phase = "ceremony";
    repaint();
    return;
  }
  progress.torn = true;
  progress.fanned = true;

  progress.charge = "settled";
  if (state === "reveal") {
    const flipped = Math.min(2, n);
    for (let i = 0; i < flipped; i++) {
      progress.chip[i] = true;
      progress.crest[i] = true;
      progress.flipping[i] = true;
      progress.flipped[i] = true;
    }
    if (flipped < n) {
      progress.chip[flipped] = true;
      progress.crest[flipped] = true;
    }
    phase = "ceremony";
    repaint();
    for (let i = 0; i < flipped; i++) {
      openFront(i);
      skinFront(i);
      paintSlot(i);
    }
    for (let i = flipped; i < n; i++) paintSlot(i);
    return;
  }
  for (let i = 0; i < n; i++) {
    progress.chip[i] = true;
    progress.crest[i] = true;
    progress.flipping[i] = true;
    progress.flipped[i] = true;
  }
  progress.calm = true;
  if (state === "keep-one" || state === "picked" || state === "signed") {
    picked = state === "keep-one" ? null : ((rev.candidates[0] as Player).id ?? null);
    phase = "keep-one";
    repaint();
    if (state === "signed") commitSigning();
    return;
  }

  phase = "calm";
  repaint();
  for (let i = 0; i < n; i++) {
    openFront(i);
    skinFront(i);

    settleFront(i);
    paintSlot(i);
  }
}

export const packScreen: ScreenDef = {
  id: "pack",
  route: "/pack",
  title: "The scouting counter",
  states: STATES.map((state) => ({ id: state.id, label: state.label })),
  mount(host, state) {
    surface = host;
    runner?.stop();
    runner = null;

    signHandle?.();
    signHandle = null;
    screenEl = null;
    opening = openingFromHash(window.location.hash);

    career = /[?&]pack=/.test(window.location.hash) ? null : careerFor(isAddressed());
    world = career ?? worldFor(opening);
    brief = career ? null : opening.brief;
    picked = null;
    refusal = null;
    refusalCode = null;
    lastSigned = null;
    signedFace = null;
    pendingRecord = null;
    replaying = null;
    if (playReplay()) return;

    if (career?.pendingPack) {
      const rev = career.pendingPack;
      if (watched !== rev.packIndex) {
        openCeremony(rev);
        return;
      }
      reveal = rev;
      slots = [];
      phase = "keep-one";
      repaint();
      return;
    }
    if (state === "counter" || state === "refused" || state === "briefed") {
      reveal = null;
      slots = [];
      phase = "counter";

      if (state === "refused") refusal = refusalWord("ROSTER_FULL");

      if (state === "briefed") brief = BRIEF_POSITIONS[0];
      repaint();
      return;
    }

    const bought = buyPack(world, opening.tier, opening.brief);
    if (isPackError(bought)) {
      reveal = null;
      slots = [];
      phase = "counter";
      refusal = refusalWord(bought.error);
      repaint();
      return;
    }
    world = bought;
    reveal = world.pendingPack as PackReveal;
    plan = planCeremony({
      tiers: tiersOf(reveal),
      values: valuesOf(reveal),
      reduced: reducedMotion(),
    });
    stillFrame(state);
  },
};
