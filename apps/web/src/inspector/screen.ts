import "../styles/inspector.css";

import type { ManId } from "@flowfootball/broadcast";
import { YOU_ID, clubById } from "@flowfootball/core";
import { clear, el } from "../shell/dom";
import { type CorpusEntry, corpusEntries, defaultTranscript, loadTranscript } from "./corpus";
import { type Block, type Field, blocksAt } from "./model";
import { type Overlays, makeBoard } from "./render";
import { annotate, clearPending, heredoc, pending, push } from "./queue";
import { momentAtMs, walkTranscript } from "./walk";

interface Address {
  readonly record: string;
}

function addressOf(hash: string): Address {
  const q = hash.indexOf("?");
  const params = new URLSearchParams(q < 0 ? "" : hash.slice(q + 1));
  const asked = params.get("record") ?? "";
  const known = corpusEntries().some((e) => e.id === asked);
  return { record: known ? asked : defaultTranscript() };
}

const STATE_MOMENT = 6;

interface OverlayAddress {
  readonly overlays: Overlays;

  readonly at: number | null;

  toggled(next: Overlays): void;

  beat(at: number): void;

  picked(record: string, next: Overlays): void;
}

const FROM_WORD: Record<Field["from"], string> = {
  recorded: "as played",
  "re-derived": "re-run just now",
  unrecorded: "never written down",
};

const OVERLAY_WORD: Record<keyof Overlays, string> = {
  lanes: "The lanes",
  anchors: "Where they belong",
  labels: "Their names",
  odds: "The odds",
};

function clockOf(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function shapeOfBook(id: string): string {
  const m = /^(?:\d+v\d+-)?(\d(?:-\d)+|\d{3,4})$/.exec(id);
  if (!m) return `from the ${id} book`;
  const digits = m[1].includes("-") ? m[1] : [...m[1]].join("-");
  return `${digits}`;
}

const THEME_WORDS: Record<string, string> = {
  cagey: "a cagey afternoon",
  centre: "worked through the middle",
  edge: "settled on the edges",
  form: "a study in shape",
  peak: "one that came to the boil",
  steady: "a steady one",
  variedxi: "a much-changed side",
  wide: "played wide",
  wx: "played in the weather",
  rain: "in the rain",
  frost: "in a frost",
  grey: "under grey",
  wind: "into the wind",
  clear: "on a clear day",
  rout: "and it turned into a rout",
  counter: "caught on the counter",
  squirm: "and it squirmed",
  wobble: "with a wobble in it",
  goal: "with a goal in it",
  nil: "and nobody scored",
};

function describeRecord(id: string): string {
  const seed = /seed(\d+)$/.exec(id);
  const byHand = id.startsWith("human-");
  const rest = id
    .replace(/^human-/, "")
    .replace(/^(?:xi|v3)-/, "")
    .replace(/-seed\d+$/, "");
  const parts: string[] = [];
  if (byHand) parts.push("played by hand");
  for (const token of rest.split("-").filter(Boolean)) {
    const word = THEME_WORDS[token];
    if (word) parts.push(word);
    else if (/^\d{3,4}$/.test(token)) parts.push([...token].join("-"));
    else parts.push(token.toUpperCase());
  }
  const words = parts.length ? parts.join(" · ") : rest;
  return seed ? `${words} · seed ${seed[1]}` : words;
}

const fieldRow = (f: Field): HTMLElement =>
  el("div", {
    class: "insp-row",
    attrs: { "data-from": f.from },
    children: [
      el("span", { class: "insp-row__label t-caption", text: f.label }),
      el("span", { class: "insp-row__value", text: f.value }),
      el("span", { class: "insp-row__from t-caption", text: FROM_WORD[f.from] }),
      ...(f.note ? [el("p", { class: "insp-row__note t-caption", text: f.note })] : []),
    ],
  });

const blockEl = (b: Block): HTMLElement =>
  el("section", {
    class: "insp-block",
    children: [
      el("h3", { class: "insp-block__title t-chrome", text: b.title }),
      ...(b.caveat ? [el("p", { class: "insp-block__caveat t-caption", text: b.caveat })] : []),
      ...b.rows.map(fieldRow),
    ],
  });

function button(
  label: string,
  cls: string,
  onClick: () => void,
  spoken?: string,
): HTMLButtonElement {
  const b = el("button", { class: `insp-btn ${cls} t-chrome`, text: label });
  b.type = "button";
  if (spoken) b.setAttribute("aria-label", spoken);
  b.addEventListener("click", onClick);
  return b;
}

export async function mountInspector(
  host: HTMLElement,
  state: string,
  drawn: OverlayAddress,
): Promise<void> {
  const address = addressOf(globalThis.location?.hash ?? "");
  const loaded = await loadTranscript(address.record);
  const walked = walkTranscript(loaded);

  const overlays: Overlays = { ...drawn.overlays };
  let at = Math.min(drawn.at ?? STATE_MOMENT, Math.max(0, walked.moments.length - 1));

  clear(host);
  const board = makeBoard(walked.lattice);

  const stage = el("div", {
    class: "stage stage--felt insp-stage",
    children: [el("div", { class: "insp-boardwrap", children: [board.root] })],
  });

  const readout = el("p", { class: "insp-readout t-chrome" });
  const scrub = el("input", {
    class: "insp-scrub",
    attrs: {
      type: "range",
      min: "0",
      max: String(Math.max(0, walked.totalMs)),
      step: "1",
      "aria-label": "Scrub the match by nominal compiler time",
    },
  }) as HTMLInputElement;

  let dragging = false;
  const go = (next: number) => {
    at = Math.max(0, Math.min(walked.moments.length - 1, next));
    if (!dragging) drawn.beat(at);
    render();
  };
  const stepPoss = (dir: number) => {
    const m = walked.moments[at];
    const i = Math.max(0, Math.min(walked.possessions.length - 1, m.possAt + dir));
    go(walked.possessions[i].firstMoment);
  };

  const transport = el("div", {
    class: "insp-transport",
    children: [
      button("◀◀", "insp-btn--step", () => go(0), "To the first beat"),

      button("◀ possession", "insp-btn--poss", () => stepPoss(-1)),
      button("◀ beat", "insp-btn--step", () => go(at - 1)),
      button("beat ▶", "insp-btn--step", () => go(at + 1)),
      button("possession ▶", "insp-btn--poss", () => stepPoss(1)),
      button("▶▶", "insp-btn--step", () => go(walked.moments.length - 1), "To the last beat"),
    ],
  });
  scrub.addEventListener("input", () => {
    dragging = true;
    go(momentAtMs(walked, Number(scrub.value)));
    dragging = false;
  });
  scrub.addEventListener("change", () => drawn.beat(at));

  const toggles = el("div", { class: "insp-toggles" });
  for (const key of ["lanes", "anchors", "labels", "odds"] as const) {
    const id = `insp-toggle-${key}`;
    const input = el("input", {
      attrs: { type: "checkbox", id },
    }) as HTMLInputElement;
    input.checked = overlays[key];
    input.addEventListener("change", () => {
      overlays[key] = input.checked;
      drawn.toggled(overlays);
      render();
    });
    toggles.appendChild(
      el("label", {
        class: "insp-toggle t-caption",
        attrs: { for: id },

        children: [input, el("span", { text: OVERLAY_WORD[key] })],
      }),
    );
  }

  const picker = el("select", {
    class: "insp-picker t-chrome",
    attrs: { "aria-label": "Which pinned transcript to inspect" },
  }) as HTMLSelectElement;
  for (const e of corpusEntries() as readonly CorpusEntry[]) {
    const opt = el("option", {
      text: `${e.corpus === "11v11" ? "Eleven a side" : "Seven a side"} — ${describeRecord(e.id)}`,
      attrs: { value: e.id },
    });
    if (e.id === walked.id) opt.setAttribute("selected", "selected");
    picker.appendChild(opt);
  }
  picker.value = walked.id;
  picker.addEventListener("change", () => {
    drawn.picked(picker.value, overlays);
  });

  const blocks = el("div", { class: "insp-blocks" });

  const noteId = "insp-note-field";
  const noteLabel = el("label", {
    class: "insp-note__label t-caption",
    attrs: { for: noteId },
    text: "Mark this moment — what is worth adding, or worth another look?",
  });
  const note = el("textarea", {
    class: "insp-note",
    attrs: { rows: "3", id: noteId },
  }) as HTMLTextAreaElement;
  const batch = el("pre", { class: "insp-batch t-caption" });
  const paintBatch = () => {
    const list = pending();
    batch.textContent = list.length
      ? heredoc(list)
      : "Nothing noted yet. A note is taken at whatever moment is frozen on the board, and files into docs/QUEUE.md — the same place the build sends everything else it wants looked at.";
    batch.setAttribute("data-empty", String(list.length === 0));
  };
  const composer = el("section", {
    class: "insp-block insp-annotate",
    children: [
      el("h3", { class: "insp-block__title t-chrome", text: "Your notes on this match" }),
      el("p", {
        class: "insp-block__caveat t-caption",
        text: "This page cannot write to disk, so a note is held here and the exact command that files it is written out below. Copy it, run it at the top of the project, then mark it filed. It lands in the same place, and in the same shape, as everything else the build escalates.",
      }),
      noteLabel,
      note,
      el("div", {
        class: "insp-annotate__actions",
        children: [
          button("Mark this moment", "insp-btn--primary", () => {
            const text = note.value.trim();
            if (!text) return;
            const m = walked.moments[at];
            push(
              annotate({
                transcript: `${walked.id}.jsonl`,
                possession: m.poss,
                frame: m.beatAt,
                ref: `inspector ${walked.corpus} beat ${m.beatAt}`,
                note: text,
              }),
            );
            note.value = "";
            paintBatch();
          }),
          button("Copy the filing command", "insp-btn--secondary", () => {
            const list = pending();
            if (list.length) void globalThis.navigator?.clipboard?.writeText(heredoc(list));
          }),
          button("Mark as filed", "insp-btn--secondary", () => {
            clearPending();
            paintBatch();
          }),
        ],
      }),
      batch,
    ],
  });

  const panel = el("section", {
    class: "panel insp-panel",
    attrs: { "data-panel": "inspector", "aria-label": "Inspector controls" },
    children: [
      el("div", {
        class: "insp-head",
        children: [
          el("p", { class: "insp-head__title t-chrome", text: "Match inspector" }),
          picker,

          el("p", {
            class: "insp-head__meta t-caption",
            text: `${clubById(YOU_ID)?.name ?? walked.header.yourName} v ${walked.header.opp} · ${walked.possessions.length} possessions, played ${shapeOfBook(walked.book.id)} · grown from seed ${walked.header.seed}`,
          }),
        ],
      }),
      readout,
      scrub,
      transport,
      toggles,
    ],
  });

  stage.appendChild(blocks);
  stage.appendChild(composer);

  const screen = el("div", {
    class: "screen screen--inspector",
    attrs: { "data-screen-state": state },
    children: [stage, panel],
  });
  host.appendChild(screen);

  function render(): void {
    const m = walked.moments[at];
    const wp = walked.possessions[m.possAt];
    const names = walked.cast.names as Readonly<Record<ManId, string>>;

    const odds = wp.record.box
      ? `${(wp.record.box.trueP * 100).toFixed(1)}% it goes in · pip ${wp.record.box.drawnPip + 1} of ten`
      : `no box here · the chance it made was ${(wp.record.scoredP * 100).toFixed(1)}%`;
    board.draw(m, overlays, names, odds);

    const idxNote = m.poss === m.possAt ? "" : ` (the record files it as ${m.poss})`;
    readout.textContent =
      `Possession ${m.possAt + 1} of ${walked.possessions.length}${idxNote} · ` +
      `beat ${m.beatAt + 1} of ${Math.max(1, wp.plan.beats.length)} · ` +
      `${(m.ms / 1000).toFixed(2)}s into ${clockOf(walked.totalMs)} at nominal pace`;
    scrub.value = String(m.ms);

    clear(blocks);
    for (const b of blocksAt(walked, at)) blocks.appendChild(blockEl(b));
    if (walked.refusals.length) {
      blocks.appendChild(
        blockEl({
          title: "The compiler refused",
          caveat:
            "These possessions could not be staged from this book. Their recorded fields above are unaffected — a refusal is surfaced, never replaced with an invented scene.",
          rows: walked.refusals.map((r) => ({
            label: `possession ${r.poss}`,
            value: r.message,
            from: "re-derived" as const,
          })),
        }),
      );
    }
    screen.setAttribute("data-poss", String(m.poss));
    screen.setAttribute("data-beat", String(m.beatAt));
  }

  paintBatch();
  render();

  await (globalThis as { document?: { fonts?: { ready?: Promise<unknown> } } }).document?.fonts
    ?.ready;
  if (screen.isConnected) render();
}
