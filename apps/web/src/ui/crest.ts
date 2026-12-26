export interface CrestMark {
  readonly tag: "path" | "circle" | "rect" | "polygon";
  readonly attrs: Readonly<Record<string, string>>;
}

export interface CrestSubject {
  readonly id: string;
  readonly style: "PRESS" | "LOW_BLOCK" | "DIRECT" | "FLAIR" | "BALANCED";
  readonly tier: "PUSHOVER" | "MID" | "WALL";
}

export const CREST_STROKE = 1.5;

export const CREST_VIEWBOX = 128;

export function crestHash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export const SHIELDS: readonly string[] = [
  "M20,14 H108 V50 C108,80 76,94 64,100 C52,94 20,80 20,50 Z",
  "M20,14 H108 V64 C108,88 88,100 64,100 C40,100 20,88 20,64 Z",
  "M20,14 H108 V74 L64,100 L20,74 Z",
  "M32,14 H96 L108,26 V52 C108,80 76,94 64,100 C52,94 20,80 20,52 Z",
];

const ORDINARIES: Readonly<Record<CrestSubject["style"], { d: string; w: number }>> = {
  PRESS: { d: "M12,10 L116,104", w: 26 },
  LOW_BLOCK: { d: "M8,56 H120", w: 26 },
  DIRECT: { d: "M64,6 V106", w: 28 },
  FLAIR: { d: "M24,18 L104,94 M104,18 L24,94", w: 20 },
  BALANCED: { d: "M20,78 L64,40 L108,78", w: 24 },
};

export const CHARGE_NAMES: readonly string[] = ["star", "ring", "cross", "rose", "tower", "ball"];

function starPoints(cx: number, cy: number, R: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 === 0 ? R : r;
    pts.push(`${(cx + d * Math.cos(a)).toFixed(1)},${(cy + d * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

const stroked = (tag: CrestMark["tag"], attrs: Record<string, string>): CrestMark => ({
  tag,
  attrs: { fill: "none", "vector-effect": "non-scaling-stroke", ...attrs },
});

const CHARGES: Readonly<Record<string, () => CrestMark[]>> = {
  star: () => [stroked("polygon", { points: starPoints(64, 57, 19, 7.5) })],
  ring: () => [
    stroked("circle", { cx: "64", cy: "57", r: "16" }),
    stroked("circle", { cx: "64", cy: "57", r: "8" }),
  ],
  cross: () => [
    stroked("path", {
      d: "M58.5,39 H69.5 V51.5 H82 V62.5 H69.5 V75 H58.5 V62.5 H46 V51.5 H58.5 Z",
    }),
  ],
  rose: () => [
    stroked("circle", { cx: "64", cy: "57", r: "15" }),
    stroked("circle", { cx: "64", cy: "57", r: "5" }),
  ],
  tower: () => [stroked("path", { d: "M47,75 V47 H54 V40 H60 V47 H68 V40 H74 V47 H81 V75 Z" })],
  ball: () => [
    stroked("circle", { cx: "64", cy: "57", r: "16" }),
    stroked("path", { d: "M64,41 V73 M53,45 Q63,57 53,69 M75,45 Q65,57 75,69" }),
  ],
};

export const GIVEN_CHARGES: Readonly<Record<string, { d: string; detail?: string }>> = {
  wheel: {
    d: "M64,39 A18,18 0 1 1 63.9,39 Z",
    detail: "M64,39 V75 M46,57 H82 M51.3,44.3 L76.7,69.7 M76.7,44.3 L51.3,69.7",
  },
  bridge: {
    d: "M41,55 Q64,41 87,55 V67 H82 A7.5,7.5 0 0 0 67,67 H61 A7.5,7.5 0 0 0 46,67 H41 Z",
    detail: "M45,73 Q49.75,70 54.5,73 T64,73 T73.5,73 T83,73",
  },
  leaf: {
    d: "M64,35 C82,46 82,63 64,76 C46,63 46,46 64,35 Z",
    detail: "M64,45 V83 M64,57 L72,50 M64,57 L56,50 M64,67 L72,60 M64,67 L56,60",
  },
  anchor: {
    d: "M64,34 A6,6 0 0 1 67,45.2 V48 H76 V54 H67 V69 C73,68 76,65 77,59 L83,62 C81,72 74,77 64,77 C54,77 47,72 45,62 L51,59 C52,65 55,68 61,69 V54 H52 V48 H61 V45.2 A6,6 0 0 1 64,34 Z",
  },
  bell: {
    d: "M64,36 C73,36 76,44 76,52 C76,59 78,62 81,66 H69 A5,5 0 0 1 59,66 H47 C50,62 52,59 52,52 C52,44 55,36 64,36 Z",
    detail: "M50,61 H78",
  },
  key: {
    d: "M64,34 A10,10 0 0 1 68,53.2 V61 H76 V67 H68 V71 H76 V78 H60 V53.2 A10,10 0 0 1 64,34 Z",
    detail: "M64,40.5 A3.5,3.5 0 1 1 63.9,40.5 Z",
  },
  ship: {
    d: "M44,64 H84 L77,76 H51 Z M62,34 V60 H46 C54,53 59,45 62,34 Z M67,40 C74,46 78,53 80,60 H67 Z",
  },
  hammer: { d: "M48,39 H74 L82,47 V55 H69 V78 H59 V55 H48 Z" },
  crown: { d: "M47,73 L43,46 L54,56 L64,39 L74,56 L85,46 L81,73 Z", detail: "M46,66 H82" },
  crescent: { d: "M72,38 A20,20 0 1 0 72,76 A21,21 0 0 1 72,38 Z" },
  gate: {
    d: "M46,76 V52 A18,18 0 0 1 82,52 V76 H74 V53 A10,10 0 0 0 54,53 V76 Z",
    detail: "M60,46 V76 M68,46 V76 M54,57 H74 M54,67 H74",
  },
  lozenge: { d: "M64,35 L83,57 L64,79 L45,57 Z", detail: "M64,47 L72.5,57 L64,67 L55.5,57 Z" },
};

export const RIVER = { top: "M8,75 Q36,67 64,75 T120,75", bottom: "M8,90 Q36,82 64,90 T120,90" };

export function elderTreeMarks(): CrestMark[] {
  return [
    stroked("rect", { x: "60", y: "46", width: "8", height: "22" }),
    stroked("circle", { cx: "64", cy: "40", r: "14" }),
  ];
}

export function riverMarks(): CrestMark[] {
  return [stroked("path", { d: `${RIVER.top} ${RIVER.bottom}` })];
}

function specialMarks(id: string): CrestMark[] | null {
  if (id === "elderwick") return [...elderTreeMarks(), ...riverMarks()];
  if (id === "pelham") {
    const coin = (x: number, y: number): CrestMark[] => [
      stroked("circle", { cx: `${x}`, cy: `${y}`, r: "11" }),
      stroked("circle", { cx: `${x}`, cy: `${y}`, r: "6" }),
    ];
    return [...coin(46, 42), ...coin(82, 42), ...coin(64, 68)];
  }
  return null;
}

const SETTLED: Readonly<Record<string, string>> = {
  brindlow: "lozenge",
  millhaven: "wheel",
  wyckham: "bridge",
  ashbrook: "leaf",
  ketterby: "wheel",
  grimsholm: "anchor",
  redwyn: "lozenge",
  cranfell: "bell",
  thornden: "leaf",
  oxcroft: "bridge",
  silverstrand: "anchor",
  northgate: "key",
  dunsmoor: "ring",
  saltcote: "ship",
  fenwick: "hammer",
  westhollow: "crescent",
  aldergate: "gate",
  ravensmere: "star",
  ebberley: "crown",
  grandhaven: "ball",
  kingsferrow: "wheel",
  valebridge: "bridge",
  mortcliffe: "tower",
  casselden: "bell",
  wrenfield: "leaf",
  carrowgate: "key",
};

const BOLD: ReadonlySet<string> = new Set([
  "aldergate",
  "carrowgate",
  "casselden",
  "hazelwick",
  "grimsholm",
  "thornden",
  "westhollow",
  "ravensmere",
  "saltcote",
  "kingsferrow",
  "stonefall",
  "haldenmoor",
]);

export const BOLD_FIELD = "translate(11 9.5) scale(0.828)";
export const BOLD_CHARGE = "translate(-20.5 -20.2) scale(1.32)";

export function crestPick(id: string): { shield: number; charge: string; bold: boolean } {
  const h = crestHash(id);
  return {
    shield: h % SHIELDS.length,
    charge: SETTLED[id] ?? (CHARGE_NAMES[(h >>> 3) % CHARGE_NAMES.length] as string),
    bold: BOLD.has(id),
  };
}

export function crestShield(club: CrestSubject): string {
  return SHIELDS[crestPick(club.id).shield] as string;
}

function chargeMarks(charge: string): CrestMark[] {
  const given = GIVEN_CHARGES[charge];
  if (!given) return (CHARGES[charge] as () => CrestMark[])();
  return [given.d, given.detail].flatMap((d) => (d ? [stroked("path", { d })] : []));
}

export function crestMarks(club: CrestSubject): CrestMark[] {
  const { shield, charge, bold } = crestPick(club.id);
  const outline = SHIELDS[shield] as string;
  const marks: CrestMark[] = [];

  if (club.tier === "WALL")
    marks.push(stroked("rect", { x: "20", y: "14", width: "88", height: "20" }));
  const special = specialMarks(club.id);
  if (special) marks.push(...special);
  else if (bold) {
    marks.push(stroked("path", { d: outline, transform: BOLD_FIELD }));
    marks.push(
      ...chargeMarks(charge).map((m) => ({ ...m, attrs: { ...m.attrs, transform: BOLD_CHARGE } })),
    );
  } else {
    const ord = ORDINARIES[club.style];

    marks.push(
      stroked("path", {
        d: ord.d,
        "stroke-width": `${ord.w}`,
        "vector-effect": "none",
        opacity: "0.3",
      }),
    );
    marks.push(...chargeMarks(charge));
  }
  marks.push(stroked("path", { d: outline }));
  return marks;
}

const SVG_NS = "http://www.w3.org/2000/svg";

export interface CrestOptions {
  readonly className?: string;

  readonly title?: string;
}

export function crestSvg(club: CrestSubject, opts: CrestOptions = {}): SVGSVGElement {
  const root = document.createElementNS(SVG_NS, "svg");
  root.setAttribute("viewBox", `0 0 ${CREST_VIEWBOX} ${CREST_VIEWBOX}`);
  root.setAttribute("fill", "none");
  root.setAttribute("stroke", "currentColor");
  root.setAttribute("stroke-width", `${CREST_STROKE}`);
  root.setAttribute("vector-effect", "non-scaling-stroke");
  root.setAttribute("stroke-linecap", "round");
  root.setAttribute("stroke-linejoin", "round");
  if (opts.className) root.setAttribute("class", opts.className);
  if (opts.title) {
    root.setAttribute("role", "img");
    const t = document.createElementNS(SVG_NS, "title");
    t.textContent = opts.title;
    root.appendChild(t);
  } else {
    root.setAttribute("aria-hidden", "true");
  }
  const marks = crestMarks(club);
  const outline = marks[marks.length - 1];
  const clipId = `ffcrest-${club.id.replace(/[^a-z0-9]/g, "")}-${crestHash(club.id).toString(36)}`;
  const defs = document.createElementNS(SVG_NS, "defs");
  const clip = document.createElementNS(SVG_NS, "clipPath");
  clip.setAttribute("id", clipId);
  const clipPathNode = document.createElementNS(SVG_NS, "path");
  clipPathNode.setAttribute("d", String(outline?.attrs.d ?? ""));
  clip.appendChild(clipPathNode);
  defs.appendChild(clip);
  root.appendChild(defs);
  const inside = document.createElementNS(SVG_NS, "g");
  inside.setAttribute("clip-path", `url(#${clipId})`);
  root.appendChild(inside);
  marks.forEach((mark, i) => {
    const node = document.createElementNS(SVG_NS, mark.tag);
    for (const [k, v] of Object.entries(mark.attrs)) node.setAttribute(k, v);
    (i === marks.length - 1 ? root : inside).appendChild(node);
  });
  return root;
}
