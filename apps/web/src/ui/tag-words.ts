import {
  type FormationTag,
  type FormationTagTarget,
  NEUTRAL_STYLES,
  PLAY_STYLE_LABEL,
  type PlayStyle,
  type Player,
  STYLE_PAIR,
  STYLE_PAIR_TAGS,
  stylePairs,
} from "@flowfootball/core";

const ZONE_PLACE: Readonly<Record<string, string>> = {
  LEFT: "on the left",
  CENTRE: "in the centre",
  EDGE: "at the edge",
};

const sign = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

export function tagPlace(target: FormationTagTarget): string {
  if (target.kind === "build") return "to every build";
  if (target.kind === "arrival") return "to your head start";
  const when = target.phase === "atk" ? "when you attack" : "when you defend";
  return `${ZONE_PLACE[target.zone] ?? ""} ${when}`;
}

export function tagLines(tags: readonly FormationTag[]): { name: string; does: string }[] {
  const byName = new Map<string, FormationTag[]>();
  for (const tag of tags) byName.set(tag.name, [...(byName.get(tag.name) ?? []), tag]);
  return [...byName].map(([name, own]) => ({ name, does: joined(own) }));
}

function joined(tags: readonly FormationTag[]): string {
  const first = tags[0];
  const everywhere =
    tags.length === 3 &&
    tags.every(
      (t) =>
        t.target.kind === "lane" &&
        first?.target.kind === "lane" &&
        t.target.phase === first.target.phase &&
        t.value === first.value,
    );
  if (everywhere && first?.target.kind === "lane")
    return `${sign(first.value)} in all three lanes ${first.target.phase === "atk" ? "when you attack" : "when you defend"}`;
  return tags.map((t) => `${sign(t.value)} ${tagPlace(t.target)}`).join(", ");
}

const styleName = (style: PlayStyle): string => PLAY_STYLE_LABEL[style].replace(/^the /, "");

export function styleWord(player: Player): string {
  return player.style ? styleName(player.style) : "";
}

export function styleDoes(style: PlayStyle): string | null {
  if (NEUTRAL_STYLES.includes(style)) return null;
  const tags = STYLE_PAIR_TAGS[style];
  return tags ? joined(tags) : null;
}

export interface StyleRow {
  readonly style: PlayStyle;
  readonly name: string;
  readonly does: string;
  readonly men: readonly string[];

  readonly on: boolean;
}

const surname = (name: string): string => name.trim().split(/\s+/).pop() ?? name;

export function styleRows(fielded: readonly Player[]): StyleRow[] {
  const on = stylePairs(fielded).map((pair) => ({
    style: pair.style,
    name: pair.tags[0]?.name ?? styleName(pair.style),
    does: joined(pair.tags),
    men: pair.men.map((p) => surname(p.name)),
    on: true,
  }));
  const short: StyleRow[] = [];
  for (const [style, tags] of Object.entries(STYLE_PAIR_TAGS) as [PlayStyle, FormationTag[]][]) {
    const men = fielded.filter((p) => p.pos !== "GK" && p.style === style);
    if (men.length !== STYLE_PAIR - 1) continue;
    short.push({
      style,
      name: tags[0]?.name ?? styleName(style),
      does: joined(tags),
      men: men.map((p) => surname(p.name)),
      on: false,
    });
  }
  return [...on, ...short];
}
