import type { ScreenDef } from "./registry";
import { clear, el, routeButton } from "../shell/dom";
import { isAddressed } from "../shell/hash";
import {
  type ImportOutcome,
  careerFor,
  clearSave,
  exportSave,
  importSave,
  readRoster,
  writeCareer,
} from "../shell/save";
import { yourRoster } from "../match/friendly";
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  DIFFICULTY_LINE,
} from "@flowfootball/career";
import {
  DEFAULT_SETTINGS,
  applySettings,
  readSettings,
  writeSettings,
  type PenHand,
  type ShellSettings,
} from "../shell/settings";
import { manId, showPortrait } from "../ui/portrait";

const OPENING_SEED = 20260729;

export type SettingKey = "sound" | "reducedMotion";

export function entrySettings(addressed: boolean, state?: string): ShellSettings {
  if (!addressed) return readSettings();
  if (state === "reduced-motion") return { ...DEFAULT_SETTINGS, reducedMotion: true };
  return { ...DEFAULT_SETTINGS };
}

export function rememberSetting<K extends keyof ShellSettings>(key: K, to: ShellSettings[K]): void {
  writeSettings({ ...readSettings(), [key]: to });
}

const HANDS: readonly { hand: PenHand; name: string; note: string }[] = [
  { hand: "gag", name: "The joke page", note: "Big noses, big chins" },
  { hand: "strip", name: "The serial", note: "Heroes and villains" },
];
const SITTERS = ["PRIME-II-BEARD-POWER-2", "PRIME-V-LONG-LEAN-7", "VETERAN-I-BALD-ATHLETIC-8"];

function handSheet(settings: ShellSettings): HTMLElement {
  const buttons = HANDS.map(({ hand, name, note }) => {
    const button = el("button", {
      class: "hands__one",
      attrs: { type: "button", role: "radio", "data-hand": hand },
      children: [
        el("span", {
          class: "hands__men",
          children: SITTERS.map((man) => {
            const img = el("img", { attrs: { alt: "" } });
            showPortrait(img, manId(man, "in-hand"), hand);
            return img;
          }),
        }),
        el("span", { class: "hands__used t-chrome-sm", text: "In use" }),
        el("span", { class: "hands__name t-chrome-lg", text: name }),
        el("span", { class: "hands__note t-caption", text: note }),
      ],
    });
    button.addEventListener("click", () => {
      settings.pens = hand;
      rememberSetting("pens", hand);
      applySettings(settings, document);
      paintHands();
    });
    return button;
  });
  const paintHands = () => {
    for (const b of buttons)
      b.setAttribute("aria-checked", b.dataset.hand === settings.pens ? "true" : "false");
  };
  paintHands();
  return el("section", {
    class: "sheet",
    attrs: { "data-testid": "settings-hands" },
    children: [
      el("h1", { class: "sheet__title t-display-3", text: "Settings" }),
      el("h2", { class: "sheet__title t-chrome-lg", text: "Who draws the men" }),
      el("div", {
        class: "hands",
        attrs: { role: "radiogroup", "aria-label": "Who draws the men" },
        children: buttons,
      }),
    ],
  });
}

type ResetPhase = "idle" | "armed" | "cleared";

interface SettingSpec {
  key: SettingKey;
  name: string;
  note: string;

  words: readonly [string, string];
}

const SPECS: readonly SettingSpec[] = [
  {
    key: "sound",
    name: "Sound",
    note: "The whistle, the crowd, the paper tear on a pack.",
    words: ["On", "Off"],
  },
  {
    key: "reducedMotion",
    name: "Reduced motion",
    note: "Holds every transition still. The decision beat is identical either way.",
    words: ["On", "Off"],
  },
];

function paint(button: HTMLButtonElement, spec: SettingSpec, on: boolean): void {
  button.setAttribute("aria-checked", on ? "true" : "false");
  button.dataset.state = on ? "on" : "off";
  const word = button.querySelector<HTMLElement>(".switch__word");
  if (word) word.textContent = on ? spec.words[0] : spec.words[1];
}

function switchRow(spec: SettingSpec, settings: ShellSettings): HTMLElement {
  const word = el("span", { class: "switch__word t-chrome-sm" });
  const button = el("button", {
    class: "switch",
    attrs: {
      type: "button",
      role: "switch",
      "data-setting": spec.key,
      "aria-label": spec.name,
    },
    children: [
      el("span", {
        class: "switch__track",
        attrs: { "aria-hidden": "true" },
        children: [el("span", { class: "switch__knob" })],
      }),
      word,
    ],
  });

  paint(button, spec, settings[spec.key]);
  button.addEventListener("click", () => {
    const next = !settings[spec.key];
    settings[spec.key] = next;
    rememberSetting(spec.key, next);
    applySettings(settings, document);
    paint(button, spec, next);
  });

  return el("li", {
    class: "setting",
    children: [
      el("div", {
        class: "setting__text",
        children: [
          el("p", { class: "setting__name t-chrome-lg", text: spec.name }),
          el("p", { class: "setting__note t-caption", text: spec.note }),
        ],
      }),
      button,
    ],
  });
}

function action(label: string, testId: string, onClick: () => void): HTMLElement {
  const button = el("button", {
    class: "btn btn--secondary t-chrome-lg",
    attrs: { type: "button", "data-testid": testId },
    children: [el("span", { class: "btn__label", text: label })],
  });
  button.addEventListener("click", onClick);
  return button;
}

function stakeLine(): string {
  const reading = readRoster(isAddressed(), () => yourRoster(OPENING_SEED));
  if (reading.source === "unreadable") {
    return (
      "The squad kept on this device could not be read, so the sheet is showing the twenty-three " +
      "the club started with. Clearing what is kept removes it, and nothing brings it back."
    );
  }
  return (
    `The squad is kept here too — ${reading.roster.length} men on the sheet as it stands, ` +
    "and every man signed since. Clearing it puts the sheet back to the twenty-three the club " +
    "started with, and nothing brings them back."
  );
}

function leagueBlock(onChange: () => void): HTMLElement | null {
  const career = careerFor(isAddressed());
  if (!career) return null;
  const current = career.difficulty ?? DEFAULT_DIFFICULTY;
  return el("section", {
    class: "sheet",
    attrs: { "data-testid": "settings-league" },
    children: [
      el("h2", { class: "sheet__title t-chrome-lg", text: "How strong the others are" }),
      el("p", {
        class: "sheet__note t-caption",
        text:
          "This is the league your career is playing in. It sets how strong the other thirty-nine " +
          "clubs are, and never touches your own men.",
      }),
      el("ul", {
        class: "cdiffs",
        children: DIFFICULTIES.map((d) => {
          const btn = el("button", {
            class: "btn btn--secondary t-chrome",
            attrs: {
              type: "button",
              "data-difficulty": d,
              ...(d === current ? { "data-picked": "1" } : {}),
              "aria-pressed": d === current ? "true" : "false",
            },
            children: [el("span", { class: "btn__label", text: DIFFICULTY_LABEL[d] })],
          });
          btn.addEventListener("click", () => {
            if (d === current) return;
            writeCareer({ ...career, difficulty: d }, () => yourRoster(career.seed));
            onChange();
          });
          return el("li", {
            class: "cdiff",
            children: [btn, el("p", { class: "cdiff__line t-caption", text: DIFFICULTY_LINE[d] })],
          });
        }),
      }),
    ],
  });
}

export type FilePhase =
  | { readonly at: "idle" }
  | { readonly at: "chosen"; readonly name: string; readonly text: string }
  | { readonly at: "answered"; readonly outcome: ImportOutcome };

export const FILE_ANSWER: Record<ImportOutcome, string> = {
  imported: "Read in. The career in the file is the one kept here now.",
  repaired:
    "Read in. Part of the file could not be read and was mended, and the career goes on from there.",
  unreadable: "That file is not a career from this game. Nothing here was changed.",
  "write-failed": "This device would not keep it. Nothing here was changed.",
  addressed: "",
};

function download(text: string): void {
  const link = el("a", {
    attrs: {
      href: URL.createObjectURL(new Blob([text], { type: "application/json" })),
      download: "elderwick-career.json",
    },
  }) as HTMLAnchorElement;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

function fileSheet(phase: FilePhase, onPhase: (next: FilePhase) => void): HTMLElement {
  const kept = exportSave(isAddressed());
  const read = async (text: string) => {
    const { forgetCareerMatch } = await import("./match");
    const { outcome } = importSave(isAddressed(), text);
    if (outcome === "imported" || outcome === "repaired") forgetCareerMatch();
    onPhase({ at: "answered", outcome });
  };
  const picker = el("input", {
    attrs: {
      type: "file",
      accept: "application/json,.json,text/plain",
      hidden: "",
      "data-testid": "career-file",
    },
  }) as HTMLInputElement;
  picker.addEventListener("change", async () => {
    const file = picker.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (kept) onPhase({ at: "chosen", name: file.name, text });
    else read(text);
  });
  const answer = phase.at === "answered" ? FILE_ANSWER[phase.outcome] : "";
  return el("section", {
    class: "sheet",
    attrs: { "data-testid": "settings-file" },
    children: [
      el("h2", { class: "sheet__title t-chrome-lg", text: "Your career in a file" }),
      el("p", {
        class: "sheet__note t-caption",
        text: kept
          ? "The career lives in this browser. A file is how it comes along to another phone."
          : "Nothing is kept on this device yet. A career from another phone can be read in here.",
      }),
      ...(phase.at === "chosen"
        ? [
            el("p", {
              class: "sheet__note t-caption",
              attrs: { role: "status" },
              text: `${phase.name} takes the place of the career kept here, and that one is not coming back.`,
            }),
            action("Read it in", "career-file-confirm", () => read(phase.text)),
            action("Keep this one", "career-file-cancel", () => onPhase({ at: "idle" })),
          ]
        : [
            ...(kept
              ? [action("Save it to a file", "career-file-save", () => download(kept))]
              : []),
            action("Read a file in", "career-file-open", () => picker.click()),
          ]),
      ...(answer
        ? [
            el("p", {
              class: "sheet__note t-caption",
              attrs: { role: "status", "data-testid": "career-file-answer" },
              text: answer,
            }),
          ]
        : []),
      picker,
    ],
  });
}

function stage(
  settings: ShellSettings,
  league: HTMLElement | null,
  file: FilePhase,
  onFile: (next: FilePhase) => void,
): HTMLElement {
  return el("div", {
    class: "stage",
    children: [
      handSheet(settings),
      el("section", {
        class: "sheet",
        children: [
          el("p", {
            class: "sheet__note t-caption",
            text: "These are kept on this device and are in force the next time you open the app.",
          }),
          el("p", {
            class: "sheet__note t-caption",
            attrs: { "data-testid": "settings-stake" },

            text: stakeLine(),
          }),
        ],
      }),

      ...(league ? [league] : []),
      fileSheet(file, onFile),
    ],
  });
}

function panel(
  settings: ShellSettings,
  phase: ResetPhase,
  onPhase: (next: ResetPhase) => void,
): HTMLElement {
  const actions: HTMLElement[] = [];

  if (phase === "idle") {
    actions.push(action("Clear the saved squad", "save-reset", () => onPhase("armed")));
  } else if (phase === "armed") {
    actions.push(
      el("p", {
        class: "t-caption",
        attrs: { "data-testid": "save-reset-stake" },
        text: "Every man signed since goes with the sheet, and this cannot be undone.",
      }),

      el("div", {
        class: "panel__row",
        children: [
          action("Clear it", "save-reset-confirm", () => {
            clearSave();
            onPhase("cleared");
          }),
          action("Keep it", "save-reset-cancel", () => onPhase("idle")),
        ],
      }),
    );
  } else {
    actions.push(
      el("p", {
        class: "t-caption",
        attrs: { "data-testid": "save-reset-done", role: "status" },
        text: "Cleared. The sheet is back to the twenty-three the club started with.",
      }),
      action("Clear the saved squad", "save-reset", () => onPhase("armed")),
    );
  }

  return el("section", {
    class: "panel",
    attrs: { "data-panel": "settings", "aria-label": "Settings controls" },
    children: [
      el("p", { class: "panel__title t-chrome", text: "Kept" }),

      el("section", {
        class: "sheet",
        children: [
          el("ul", {
            class: "settings-list",
            children: SPECS.map((spec) => switchRow(spec, settings)),
          }),
        ],
      }),

      el("div", {
        class: "panel__actions",
        children: [...actions, routeButton("/menu", "Back to the menu", "secondary")],
      }),
    ],
  });
}

export const settingsScreen: ScreenDef = {
  id: "settings",
  route: "/settings",
  title: "Settings",
  states: [
    { id: "default", label: "Sound and motion, and what is kept" },
    { id: "reduced-motion", label: "The reduced-motion regime, switched on" },
  ],
  mount(host, state) {
    const settings = entrySettings(isAddressed(), state);
    applySettings(settings, document);
    let phase: ResetPhase = "idle";
    let file: FilePhase = { at: "idle" };

    const render = (): void => {
      const at = host.querySelector(".stage")?.scrollTop ?? 0;
      clear(host);
      host.appendChild(
        el("div", {
          class: "screen screen--settings",
          children: [
            stage(settings, leagueBlock(render), file, nextFile),
            panel(settings, phase, next),
          ],
        }),
      );
      host.querySelector(".stage")?.scrollTo({ top: at });
    };

    function next(to: ResetPhase): void {
      phase = to;
      render();
    }

    function nextFile(to: FilePhase): void {
      file = to;
      render();
    }

    render();
  },
};
