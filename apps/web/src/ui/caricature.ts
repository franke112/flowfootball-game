export interface Part {
  readonly art: string;
  readonly data: Readonly<Record<string, string>>;
}

export interface PenSheet {
  readonly parts: ReadonlyMap<string, Part>;

  readonly page: string;
}

const attrs = (tag: string): Record<string, string> =>
  Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

export function readSheet(svg: string): PenSheet {
  const parts = new Map<string, Part>();
  const opener = /<g\b[^>]*\bid="([^"]+)"[^>]*>/g;
  for (let m = opener.exec(svg); m; m = opener.exec(svg)) {
    const from = m.index + m[0].length;
    if (m[0].endsWith("/>")) {
      parts.set(m[1] as string, { art: "", data: attrs(m[0]) });
      continue;
    }
    const tags = /<(\/?)g\b[^>]*?(\/?)>/g;
    tags.lastIndex = from;
    let depth = 1;
    let to = from;
    for (let t = tags.exec(svg); t && depth > 0; t = tags.exec(svg)) {
      if (t[1]) depth--;
      else if (!t[2]) depth++;
      to = t.index;
    }
    parts.set(m[1] as string, { art: svg.slice(from, to), data: attrs(m[0]) });
  }
  return { parts, page: /<\w+\b[^>]*\bviewBox="[^>]*>/.exec(svg)?.[0] ?? "" };
}

function pageOf(sheet: PenSheet, w: number, h: number, style: string, art: string): string {
  const page = sheet.page
    .replace(/ viewBox="[^"]*"/, ` viewBox="0 0 ${w} ${h}"`)
    .replace(/ width="[^"]*"/, ` width="${w}"`)
    .replace(/ height="[^"]*"/, ` height="${h}"`)
    .replace(/>$/, ` style="${style}">`);
  return `${page}${art}</svg>`;
}

type Weighted = string | readonly [string, number];

function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function stream(from: number): () => number {
  let seed = from;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Look {
  readonly skin: string;
  readonly build: string;
  readonly head: string;
  readonly hair: string;
  readonly colour: string;
  readonly ears: string;
  readonly eyes: string;
  readonly brows: string;
  readonly nose: string;
  readonly mouth: string;
  readonly beard: string | null;
  readonly tash: string | null;
  readonly stubble: boolean;
  readonly band: boolean;
  readonly marks: readonly string[];

  readonly turn: 1 | -1;
  readonly tilt: number;
  readonly wide: number;
  readonly tall: number;
  readonly eyeSize: number;
  readonly eyeGap: number;
  readonly browUp: number;
  readonly browSize: number;
  readonly noseSize: number;
  readonly noseLong: number;
  readonly mouthSize: number;
  readonly earSize: number;
}

export const HEADS = [
  "egg",
  "lantern",
  "horse",
  "ball",
  "pear",
  "wedge",
  "block",
  "cleft",
  "bony",
  "spud",
];

export function lookOf(faceId: string): Look {
  const [age = "PRIME", skin = "III", hairClass = "SHORT", build = "ATHLETIC"] = faceId.split("-");
  const roll = stream(hashOf(faceId));
  const pick = (table: readonly Weighted[]): string => {
    const rows = table.map((t) => (typeof t === "string" ? ([t, 1] as const) : t));
    let at = roll() * rows.reduce((sum, [, w]) => sum + w, 0);
    for (const [name, w] of rows) {
      at -= w;
      if (at < 0) return name;
    }
    return (rows[0] as readonly [string, number])[0];
  };
  const between = (a: number, b: number) => a + (b - a) * roll();
  const deep = skin === "V" || skin === "VI";
  const old = age === "VETERAN";
  const kid = age === "YOUTH";
  const coils = deep ? 3 : skin === "IV" ? 1.2 : 0.35;
  const styles: Record<string, readonly Weighted[]> = {
    CROP: [["crew", 2], "flat", ["rows", deep ? 2 : 0.2], "slick", ["receding", old ? 3 : 0.5]],
    SHORT: [
      "tuft",
      "parting",
      "quiff",
      "spikes",
      ["perm", coils],
      ["combover", old ? 2 : 0],
      ["receding", old ? 2 : 0.2],
    ],
    MID: ["bowl", "shag", "quiff", ["afro", coils], ["perm", 0.6 + coils], "parting"],
    LONG: ["mullet", "curtain", "shag", ["dreads", coils], "tail", ["skullet", old ? 1.5 : 0.1]],
    BALD: [
      ["bald", 2],
      "onehair",
      ["tufts", old ? 3 : 1],
      ["skullet", old ? 1.5 : 0.4],
      ["combover", old ? 1.5 : 0.3],
    ],
    BEARD: [
      "crew",
      "bald",
      "shag",
      "parting",
      ["afro", coils],
      "mullet",
      "curtain",
      "slick",
      ["dreads", coils],
      "tuft",
      ["tufts", old ? 1 : 0.2],
    ],
  };
  const fair = skin === "III" ? 0.5 : 1.6;
  const colour = pick(
    deep || skin === "IV"
      ? [
          ["black", 5],
          ["dark", 2],
          ["grey", old ? 3 : 0],
          ["straw", 0.15],
        ]
      : [
          ["black", 1.4],
          ["dark", 2],
          ["brown", 2],
          ["ginger", fair],
          ["straw", fair],
          "sand",
          ["grey", old ? 3 : 0],
          ["white", old ? 1 : 0],
        ],
  );
  const beard =
    hairClass === "BEARD"
      ? pick([["full", 3], ["jungle", 1.6], "chops", "curtain", "goatee"])
      : !kid && roll() < (old ? 0.14 : 0.1)
        ? "chops"
        : null;
  const bushy = beard === "full" || beard === "jungle";
  const tash =
    kid && hairClass !== "BEARD"
      ? null
      : bushy
        ? pick(["walrus", "brushy", "handlebar", "droop"])
        : roll() < (old ? 0.5 : 0.32)
          ? pick(["walrus", "handlebar", "horseshoe", "brushy", "pencil", "droop"])
          : null;
  const covered = tash !== null && tash !== "pencil" && tash !== "brushy";
  const chance = (p: number) => roll() < p;
  const marks: string[] = [];
  if (!deep && chance(kid ? 0.4 : 0.14)) marks.push("freckles");
  if (!deep && chance(0.16)) marks.push("rosy");
  if (chance(0.07)) marks.push("plaster");
  else if (chance(0.06)) marks.push("scar");
  if (chance(0.05)) marks.push("browplaster");
  if (chance(0.08)) marks.push("mole");
  if (chance(0.03)) marks.push("shiner");
  if (chance(0.07)) marks.push("sweat");
  if (old) marks.push("lines");
  if (build === "LEAN" && chance(0.5)) marks.push("cheeks");
  const heads = HEADS.filter((h) =>
    build === "POWER" ? h !== "horse" : build === "LEAN" ? h !== "ball" && h !== "pear" : true,
  );
  return {
    skin,
    build: build.toLowerCase(),
    head: pick(heads),
    hair: pick(styles[hairClass] ?? ["crew"]),
    colour,
    ears: pick(["small", ["jug", 1.6], "long", "thick"]),
    eyes: pick([
      "bulge",
      "beady",
      "sleepy",
      "squint",
      ["baggy", old ? 2 : 0.4],
      "keen",
      "merry",
      "odd",
      ["cross", 0.4],
      "hooded",
      ["dots", kid ? 2 : 0.8],
      ["wide", 0.8],
    ]),
    brows: pick([
      "slab",
      "cross",
      "arch",
      ["hedge", old ? 2 : 1],
      ["one", 0.7],
      "worry",
      "cocked",
      "thin",
    ]),
    nose: pick([
      "bulb",
      "hook",
      ["boxer", deep ? 0 : 1],
      ["button", kid ? 2 : 0.6],
      "spud",
      "beak",
      "bent",
      "roman",
      "drip",
      "snub",
    ]),
    mouth: pick(
      covered
        ? ["grit", "smirk", "small", "glum", "gap"]
        : [
            "grin",
            "gap",
            "missing",
            "buck",
            "grit",
            "smirk",
            "glum",
            "shout",
            ["lips", deep ? 0 : 0.7],
            "small",
            ["tongue", 0.5],
            "jut",
          ],
    ),
    beard,
    tash,
    stubble: !kid && !beard && chance(0.22),
    band: chance(0.05),
    marks,
    turn: chance(0.5) ? 1 : -1,
    tilt: between(-5, 5),
    wide: between(0.95, 1.06),
    tall: between(0.95, 1.06),
    eyeSize: between(0.86, 1.1),
    eyeGap: between(0.94, 1.06),
    browUp: between(-8, 8),
    browSize: between(0.9, 1.1),
    noseSize: between(0.86, 1.24),
    noseLong: between(0.94, 1.12),
    mouthSize: between(0.86, 1.08),
    earSize: between(0.85, 1.2),
  };
}

export type PortraitFraming = "in-hand" | "showcase";

export const FRAME: Record<
  PortraitFraming,
  { h: number; eyes: number; size: number; collar: number }
> = {
  "in-hand": { h: 896, eyes: 352, size: 0.95, collar: 626 },
  showcase: { h: 954, eyes: 420, size: 1.12, collar: 736 },
};

const f = (v: number) => String(Math.round(v * 1000) / 1000);
const g = (transform: string, art: string) => (art ? `<g transform="${transform}">${art}</g>` : "");

interface Growth {
  readonly out: number;

  readonly from: number;
  readonly to: number;

  readonly behind: number | null;
  readonly rough: number;
}

function swell(outline: string, by: Growth): string {
  const n = (outline.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const pts: [number, number][] = [];
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [ax, ay, bx, by1, cx, cy, dx, dy] = n.slice(i - 2, i + 6) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    for (let k = 0; k < 7; k++) {
      const t = k / 7;
      const u = 1 - t;
      pts.push([
        u * u * u * ax + 3 * u * u * t * bx + 3 * u * t * t * cx + t * t * t * dx,
        u * u * u * ay + 3 * u * u * t * by1 + 3 * u * t * t * cy + t * t * t * dy,
      ]);
    }
  }
  const ramp = (v: number, a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  let area = 0;
  for (const [i, [x, y]] of pts.entries()) {
    const [x2, y2] = pts[(i + 1) % pts.length] as [number, number];
    area += x * y2 - x2 * y;
  }
  const way = area > 0 ? 1 : -1;
  const out = pts.map(([x, y], i) => {
    const [px, py] = pts[(i + pts.length - 1) % pts.length] as [number, number];
    const [qx, qy] = pts[(i + 1) % pts.length] as [number, number];
    const long = Math.hypot(qx - px, qy - py) || 1;
    const grow =
      by.out *
      ramp(y, by.from, by.from + 110) *
      (1 - ramp(y, by.to - 60, by.to)) *
      (by.behind === null ? 1 : ramp(x, by.behind, by.behind + 90)) *
      (1 + by.rough * (i % 2 ? 1 : -1));
    return `${f(x + ((qy - py) / long) * way * grow)} ${f(y - ((qx - px) / long) * way * grow)}`;
  });
  return `M${out.join("L")}Z`;
}

export interface DrawOptions {
  readonly framing: PortraitFraming;

  readonly kit?: string;
}

interface Drawn {
  readonly behind: string;
  readonly face: string;
  readonly clips: string;
  readonly vars: string;

  readonly side: boolean;
  readonly reach: Reach;
}

interface Reach {
  readonly left: number;
  readonly right: number;
  readonly up: number;
}

function drawHead(sheet: PenSheet, L: Look, kit: string): Drawn {
  const part = (id: string): Part => sheet.parts.get(id) ?? { art: "", data: {} };
  const art = (id: string) => part(id).art;
  const has = (id: string) => sheet.parts.has(id);
  const num = (p: Part, key: string, other: number) => {
    const v = Number.parseFloat(p.data[`data-${key}`] ?? "");
    return Number.isFinite(v) ? v : other;
  };
  const setup = part("sheet");

  const side = setup.data["data-view"] === "side";
  const turn = side ? 1 : L.turn;

  const head = part(`head.${L.head}`);
  const outline = /\bd="([^"]+)"/.exec(head.art)?.[1] ?? "";
  const skull = num(head, "skull", 1);
  const half = num(head, "half", 110);
  const noseSize = L.noseSize * num(setup, "nose", 1);
  const noseFoot = num(part(`nose.${L.nose}`), "foot", 96) * noseSize * L.noseLong;
  const mouthY = Math.max(num(head, "mouth", 130), noseFoot + 26);
  const mouthX = num(head, "mouth-x", 0);
  const mouthSize = Math.min(1.12, half / 104) * L.mouthSize;
  const temple = 152 * skull;
  const beard = L.beard ? part(`beard.${L.beard}`) : null;
  const region = beard ? (/class="region" d="([^"]+)"/.exec(beard.art)?.[1] ?? "") : "";
  const hole = beard ? (/class="hole" d="([^"]+)"/.exec(beard.art)?.[1] ?? "") : "";
  const strands = beard ? beard.art.replace(/<path class="(?:region|hole)"[^>]*\/>/g, "") : "";
  const grown = beard
    ? swell(outline, {
        out: num(beard, "out", 30),
        from: mouthY + num(beard, "from", -110),
        to: mouthY + num(beard, "to", 999),
        behind: side ? num(head, "ear-x", -96) - 34 : null,
        rough: num(beard, "rough", 0),
      })
    : "";

  const swatch = (id: string, names: readonly string[]) => {
    const inks = (part(id).data["data-inks"] ?? "").split(" ");
    return names.map((n, i) => (inks[i] ? `--${n}:${inks[i]}` : "")).filter(Boolean);
  };
  const vars = [
    ...swatch(`skin.${L.skin}`, ["s1", "s2", "s3", "sl", "lip"]),
    ...swatch(`hue.${L.colour}`, ["h1", "h2", "h3"]),
    ...swatch(has(`kit.${kit}`) ? `kit.${kit}` : "kit.home", ["k1", "k2", "k3"]),
  ].join(";");
  const mark = (name: string) => (L.marks.includes(name) ? art(`mark.${name}`) : "");
  const line = "var(--ink,#1f1a15)";
  const width = num(setup, "line", 9);
  const onMouth = `translate(${f(mouthX)} ${f(mouthY)})`;
  const both = !side;

  const eyes = g(
    `scale(${f(L.eyeGap * L.eyeSize * Math.min(1.04, skull + 0.06))} ${f(L.eyeSize)})`,
    art(`eyes.${L.eyes}`),
  );
  const behind = g(`scale(${f(skull * turn)} 1)`, art(`hair.${L.hair}.back`));
  const face = [
    both ? g(`translate(${f(temple - 4)} 8) scale(${f(L.earSize)})`, art(`ear.${L.ears}`)) : "",
    both
      ? g(
          `translate(${f(4 - temple)} 8) scale(${f(-L.earSize)} ${f(L.earSize)})`,
          art(`ear.${L.ears}`),
        )
      : "",
    `<path d="${outline}" fill="var(--s1)"/><g clip-path="url(#face)">${art(`shade.${L.head}`) || art("shade")}</g><path d="${outline}" fill="none" stroke="${line}" stroke-width="${width}" stroke-linejoin="round"/>`,
    head.art.replace(/<path [^>]*\/>/, ""),
    both
      ? ""
      : g(
          `translate(${f(num(head, "ear-x", -96))} ${f(num(head, "ear-y", 14))}) scale(${f(L.earSize)})`,
          art(`ear.${L.ears}`),
        ),
    ["freckles", "rosy", "plaster", "scar", "mole", "shiner", "lines", "cheeks"].map(mark).join(""),
    L.stubble
      ? g(`translate(${f(mouthX)} ${f(mouthY - 36)}) scale(${f(half / 128)} 1)`, art("stubble"))
      : "",
    beard
      ? `<g clip-path="url(#grown)">${g(onMouth, `<path d="${region}" fill="var(${side ? "--h2" : "--h1"})" stroke="${line}" stroke-width="${width}" stroke-linejoin="round"/>${hole ? `<path d="${hole}" fill="var(--s1)" stroke="${line}" stroke-width="${width - 2}"/>` : ""}`)}</g><g clip-path="url(#beard)"><path d="${grown}" fill="none" stroke="${line}" stroke-width="${width}" stroke-linejoin="round"/></g>${g(onMouth, strands)}`
      : "",
    side ? eyes : "",
    g(`${onMouth} scale(${f(mouthSize * turn)} ${f(mouthSize)})`, art(`mouth.${L.mouth}`)),
    L.tash
      ? g(
          `translate(${f(mouthX)} ${f(mouthY + 2)}) scale(${f(Math.min(1.1, half / 112))} 1)`,
          art(`tash.${L.tash}`),
        )
      : "",
    g(
      `translate(${f(mouthX)} 0) scale(${f(noseSize * turn)} ${f(noseSize * L.noseLong)}) translate(${f(-mouthX)} 0)`,
      art(`nose.${L.nose}`),
    ),
    side ? "" : eyes,
    g(
      `translate(0 ${f(L.browUp)}) scale(${f(turn * skull * L.browSize)} ${f(L.browSize)})`,
      art(`brows.${L.brows}`),
    ),
    mark("browplaster"),
    g(`scale(${f(skull * turn)} 1)`, art(`hair.${L.hair}`)),
    L.band ? g(`scale(${f(skull)} 1)`, art("band")) : "",
    mark("sweat"),
  ].join("");
  const clips = `<clipPath id="face"><path d="${outline}"/></clipPath>${beard ? `<clipPath id="beard"><path d="${region}" transform="${onMouth}"/></clipPath><clipPath id="grown"><path d="${grown}"/></clipPath>` : ""}`;
  const [left = 0, right = 0, up = 0] = (part(`hair.${L.hair}`).data["data-reach"] ?? "")
    .split(" ")
    .map(Number);

  const beardX = (grown.match(/-?\d+(?:\.\d+)?(?= )/g) ?? []).map(Number);
  const reach = {
    left: Math.max((turn < 0 ? right : left) * skull, width - Math.min(0, ...beardX)),
    right: Math.max((turn < 0 ? left : right) * skull, width + Math.max(0, ...beardX)),
    up,
  };
  return { behind, face, clips, vars, side, reach };
}

const TO_COLLAR = 170;

function headAt(L: Look, reach: Reach, w: number, eyes: number, size: number, edge: number) {
  const across = size * L.wide;
  const [left, right, up] = [reach.left * across, reach.right * across, reach.up * size * L.tall];
  const neck = TO_COLLAR * size;
  const slip = w / 20;
  const by = Math.min(
    1,
    (eyes + neck - edge) / (neck + up),
    (w - 2 * edge) / (left + right),
    (w / 2 + slip - edge) / Math.max(left, right),
  );
  const over = Math.max(left * by + edge - w / 2, Math.min(0, w / 2 - edge - right * by));
  return `translate(${f(w / 2 + over)} ${f(eyes + neck * (1 - by))}) scale(${f(size * by)}) rotate(${f(L.tilt)}) scale(${f(L.wide)} ${f(L.tall)})`;
}

export const paintsOf = (sheet: PenSheet, id: string): readonly string[] =>
  (sheet.parts.get(id)?.data["data-inks"] ?? "").split(" ").filter(Boolean);

export function drawMan(sheet: PenSheet, faceId: string, opts: DrawOptions, look = lookOf(faceId)) {
  const L = look;
  const F = FRAME[opts.framing];
  const art = (id: string) => sheet.parts.get(id)?.art ?? "";
  const { behind, face, clips, vars, side, reach } = drawHead(sheet, L, opts.kit ?? "home");
  const body = `body.${L.build}`;
  const headTransform = headAt(L, reach, 640, F.eyes, F.size, 10);
  const at = `translate(320 ${F.collar}) scale(${f(F.size)})`;
  const man = `${g(headTransform, behind)}${g(at, art(`${body}.neck`))}${g(at, art(`${body}.shirt`))}${g(headTransform, face)}`;
  const turned = side && L.turn < 0 ? g("translate(640 0) scale(-1 1)", man) : man;
  return pageOf(sheet, 640, F.h, vars, `<defs>${art("defs")}${clips}</defs>${turned}`);
}

export interface Strip {
  readonly shirt: string;
  readonly trim: string;
  readonly shade: string;
  readonly shorts: string;
  readonly socks: string;
}

export const FIGURE = {
  w: 240,
  h: 424,
  poses: ["stand", "run-a", "run-b", "cheer", "dive"],
} as const;

function cutOut(art: string, paper: string, by: number): string {
  const flat = art
    .replace(/ (fill|stroke)="(?!none)[^"]*"/g, ` $1="${paper}"`)
    .replace(/ stroke-width="([\d.]+)"/g, (_, w) => ` stroke-width="${f(Number(w) + by)}"`)
    .replace(/ (?:fill-)?opacity="[^"]*"/g, "");
  return `<g stroke="${paper}" stroke-width="${by}" stroke-linejoin="round">${flat}</g>`;
}

export function drawFigure(sheet: PenSheet, faceId: string, strip: Strip, L = lookOf(faceId)) {
  const { behind, face, clips, vars, side, reach } = drawHead(sheet, L, "home");
  const wears = `--k1:${strip.shirt};--k2:${strip.trim};--k3:${strip.shade};--kb:${strip.shorts};--ks:${strip.socks}`;
  const heavier = (art: string) =>
    art.replace(/ stroke-width="([\d.]+)"/g, (_, w) => ` stroke-width="${f(Number(w) * 1.7)}"`);
  const head = headAt(L, reach, FIGURE.w, 166, 0.45, 13);
  const back = g(head, heavier(behind));
  const front = g(head, heavier(face));
  const men = FIGURE.poses.map((pose, i) => {
    const body = `<g transform="translate(120 244)">${sheet.parts.get(`figure.${pose}`)?.art ?? ""}</g>`;
    const man = `${back}${body}${front}`;
    const whole = `${cutOut(man, "#f4ecd8", 22)}${man}`;
    const turned = side && L.turn < 0 ? g(`translate(${FIGURE.w} 0) scale(-1 1)`, whole) : whole;
    return g(`translate(${i * FIGURE.w} 0)`, `<g clip-path="url(#pose)">${turned}</g>`);
  });
  const w = FIGURE.w * FIGURE.poses.length;
  const pose = `<clipPath id="pose"><rect width="${FIGURE.w}" height="${FIGURE.h}"/></clipPath>`;
  const defs = `<defs>${sheet.parts.get("defs")?.art ?? ""}${clips}${pose}</defs>`;
  return pageOf(sheet, w, FIGURE.h, `${vars};${wears}`, `${defs}${men.join("")}`);
}
