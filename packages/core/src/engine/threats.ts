import type { AttackStyle, BoxZone, DefenseStyle, Threat, Zone } from "../types";
import { COVER_JITTER, ROLE_JITTER, THREAT_JITTER } from "./constants";
import { makeRng } from "../rng";

export const BOX_ZONES = ["LEFT", "CENTRE", "EDGE"] as const;

type ThreatTemplate = {
  key: string;
  label: string;
  zone: BoxZone;

  weight: number;

  funnelTo?: { key: string; amount: number };
};

const DEFENCE_TEMPLATES: Record<DefenseStyle, { name: string; threats: ThreatTemplate[] }> = {
  COUNTER: {
    name: "the counter",
    threats: [
      {
        key: "wing",
        label: "Winger flying down the left",
        zone: "LEFT",
        weight: 1.0,
        funnelTo: { key: "strike", amount: 0.34 },
      },
      { key: "strike", label: "Striker peeling off the back", zone: "CENTRE", weight: 0.82 },
      { key: "late", label: "Midfielder arriving late at the edge", zone: "EDGE", weight: 0.55 },
    ],
  },
  DIRECT: {
    name: "the long ball",
    threats: [
      {
        key: "target",
        label: "Target man climbing at the back post",
        zone: "CENTRE",
        weight: 1.0,
        funnelTo: { key: "knock", amount: 0.3 },
      },
      { key: "knock", label: "Knock-down to the runner at the edge", zone: "EDGE", weight: 0.78 },
      { key: "overlap", label: "Full-back overlapping wide", zone: "LEFT", weight: 0.5 },
    ],
  },
  OVERLOAD: {
    name: "the overload",
    threats: [
      {
        key: "wide",
        label: "Two-on-one out on the flank",
        zone: "LEFT",
        weight: 0.95,
        funnelTo: { key: "cutback", amount: 0.4 },
      },
      { key: "cutback", label: "Cut-back to the spot", zone: "CENTRE", weight: 0.9 },
      { key: "back", label: "Trailer at the top of the box", zone: "EDGE", weight: 0.52 },
    ],
  },
};

export const DEFENSE_STYLE_LABEL: Record<DefenseStyle, string> = {
  COUNTER: "the counter",
  DIRECT: "the long ball",
  OVERLOAD: "the overload",
};

export function defenseThreats(
  style: DefenseStyle,
  base: number,
  push: number,
  seed: number,
): Threat[] {
  const tpl = DEFENCE_TEMPLATES[style];
  const rng = makeRng(seed);
  const scale = base * (1 + 0.35 * push);
  return tpl.threats.map((t) => {
    const jitter = Math.round((rng.next() - 0.5) * 2 * THREAT_JITTER);
    const strength = Math.max(2, Math.round(scale * t.weight) + jitter);
    const funnels = t.funnelTo
      ? [{ to: t.funnelTo.key, amount: Math.max(1, Math.round(scale * t.funnelTo.amount)) }]
      : [];
    return { id: t.key, label: t.label, zone: t.zone as Zone, strength, funnels };
  });
}

type CoverTemplate = {
  key: string;
  label: string;
  zone: BoxZone;
  weight: number;

  funnelTo?: { key: string; amount: number };
};

const ATTACK_TEMPLATES: Record<AttackStyle, { name: string; units: CoverTemplate[] }> = {
  LOWBLOCK: {
    name: "the low block",
    units: [
      { key: "spine", label: "Centre-backs holding the middle", zone: "CENTRE", weight: 0.85 },
      {
        key: "fullback",
        label: "Full-back tucked in on the left",
        zone: "LEFT",
        weight: 0.62,
        funnelTo: { key: "spine", amount: -0.34 },
      },
      { key: "screen", label: "Holding mid screening the edge", zone: "EDGE", weight: 0.5 },
    ],
  },
  HIGHPRESS: {
    name: "the high press",
    units: [
      {
        key: "line",
        label: "High line stepping up",
        zone: "CENTRE",
        weight: 0.7,
        funnelTo: { key: "channel", amount: -0.4 },
      },
      { key: "channel", label: "Left channel left exposed", zone: "LEFT", weight: 0.72 },
      { key: "cover", label: "Last man covering the edge", zone: "EDGE", weight: 0.6 },
    ],
  },
  MIDBLOCK: {
    name: "the mid block",
    units: [
      { key: "bank", label: "Bank of four across the middle", zone: "CENTRE", weight: 0.8 },
      { key: "wide", label: "Winger tracking back left", zone: "LEFT", weight: 0.58 },
      {
        key: "pocket",
        label: "Space in the pocket at the edge",
        zone: "EDGE",
        weight: 0.55,
        funnelTo: { key: "bank", amount: -0.3 },
      },
    ],
  },
};

export const ATTACK_STYLE_LABEL: Record<AttackStyle, string> = {
  LOWBLOCK: "the low block",
  HIGHPRESS: "the high press",
  MIDBLOCK: "the mid block",
};

export function attackCover(style: AttackStyle, base: number, seed: number): Threat[] {
  const tpl = ATTACK_TEMPLATES[style];
  const rng = makeRng(seed);
  return tpl.units.map((u) => {
    const jitter = Math.round((rng.next() - 0.5) * 2 * COVER_JITTER);
    const strength = Math.max(2, Math.round(base * u.weight) + jitter);
    const funnels = u.funnelTo
      ? [
          {
            to: u.funnelTo.key,
            amount:
              u.funnelTo.amount < 0
                ? Math.min(-1, Math.round(base * u.funnelTo.amount))
                : Math.max(1, Math.round(base * u.funnelTo.amount)),
          },
        ]
      : [];
    return { id: u.key, label: u.label, zone: u.zone as Zone, strength, funnels };
  });
}

export type ZonedRole = { key: string; role: string; zone: BoxZone; weight: number };

export const DEFENDER_ROLES: readonly ZonedRole[] = [
  { key: "cb", role: "centre-half", zone: "CENTRE", weight: 1.0 },
  { key: "fb", role: "full-back", zone: "LEFT", weight: 0.72 },
  { key: "dm", role: "holding mid", zone: "EDGE", weight: 0.6 },
];

export const ATTACKER_ROLES: readonly ZonedRole[] = [
  { key: "st", role: "striker", zone: "CENTRE", weight: 1.0 },
  { key: "wg", role: "winger", zone: "LEFT", weight: 0.72 },
  { key: "am", role: "attacking mid", zone: "EDGE", weight: 0.6 },
];

export function roleValue(role: ZonedRole, lineBase: number, seed: number): number {
  const jitter = Math.round((makeRng(seed).next() - 0.5) * 2 * ROLE_JITTER);
  return Math.max(2, Math.round(lineBase * role.weight) + jitter);
}
