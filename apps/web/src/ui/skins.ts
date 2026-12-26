export type SkinTier = "bronze" | "silver" | "gold" | "black" | "holo";

export type SkinPattern = "dots" | "argyle" | "rings" | "rays" | "stripes";

export interface SkinConfig {
  readonly foil: SkinTier;
  readonly pattern: SkinPattern;

  readonly vars: Readonly<Record<string, string>>;
}

export const SKIN_TIERS: readonly SkinTier[] = ["bronze", "silver", "gold", "black", "holo"];

const skin = (foil: SkinTier, pattern: SkinPattern): SkinConfig => ({
  foil,
  pattern,
  vars: {
    "--sk-ground": `var(--ff-tier-${foil}-ground)`,
    "--pat-hi": `var(--ff-tier-${foil}-hi)`,
    "--pat-lo": `var(--ff-tier-${foil}-lo)`,

    "--sk-glow": `var(--ff-tier-base-shadow), var(--ff-tier-${foil}-glow)`,
    "--sk-foil-dur": `var(--ff-tier-${foil}-drift)`,
  },
});

export const SKINS: Readonly<Record<SkinTier, SkinConfig>> = Object.freeze({
  bronze: skin("bronze", "dots"),
  silver: skin("silver", "argyle"),
  gold: skin("gold", "rings"),
  black: skin("black", "rays"),
  holo: skin("holo", "stripes"),
});

export const STARS_MAX = 5;

export function skinFor(potential: number, wonderkid = false): SkinTier {
  const stars = Math.max(1, Math.min(STARS_MAX, Math.round(potential)));
  if (stars >= STARS_MAX && wonderkid) return "holo";
  if (stars >= STARS_MAX) return "black";
  if (stars === 4) return "gold";
  if (stars === 3) return "silver";
  return "bronze";
}

export function applySkin(host: HTMLElement, tier: SkinTier): void {
  const cfg = SKINS[tier];
  host.dataset.foil = cfg.foil;
  host.dataset.pattern = cfg.pattern;
  for (const [prop, value] of Object.entries(cfg.vars)) host.style.setProperty(prop, value);
}
