import type {
  Allocation,
  AllocationOutcome,
  AllocationParams,
  Answer,
  OddsParams,
  Threat,
  ThreatOutcome,
} from "../types";
import { DEFAULT_ALLOC_PARAMS } from "./constants";

export { DEFAULT_ALLOC_PARAMS };

export function allocParamsOf(p: Pick<OddsParams, "crowd" | "pile" | "link">): AllocationParams {
  if (p.crowd === undefined && p.link === undefined) return DEFAULT_ALLOC_PARAMS;
  return {
    ...DEFAULT_ALLOC_PARAMS,
    link: p.link ?? DEFAULT_ALLOC_PARAMS.link,
    crowd: p.crowd ?? 0,
    pile: p.pile ?? 0,
  };
}

export function drawnBy(men: number, p: Pick<AllocationParams, "crowd" | "pile">): number {
  return (p.crowd ?? 0) * Math.max(0, men - 1) + (p.pile ?? 0) * Math.max(0, men - 2);
}

export function zoneValue(answer: Answer, threat: Threat, p: AllocationParams): number {
  return answer.zone === threat.zone ? answer.value : Math.floor(answer.value * p.offZone);
}

function coverageByThreat(
  threats: readonly Threat[],
  answers: readonly Answer[],
  alloc: Allocation,
  p: AllocationParams,
): Map<string, number> {
  const byThreat = new Map<string, number>();
  const countOn = new Map<string, number>();
  for (const t of threats) {
    byThreat.set(t.id, 0);
    countOn.set(t.id, 0);
  }
  const threatById = new Map(threats.map((t) => [t.id, t]));
  for (const a of answers) {
    const tid = alloc[a.id];
    if (tid == null) continue;
    const t = threatById.get(tid);
    if (!t) continue;
    byThreat.set(tid, (byThreat.get(tid) ?? 0) + zoneValue(a, t, p));
    countOn.set(tid, (countOn.get(tid) ?? 0) + 1);
  }

  for (const t of threats) {
    const n = countOn.get(t.id) ?? 0;
    if (n >= 2) byThreat.set(t.id, (byThreat.get(t.id) ?? 0) + p.link * (n - 1));
  }
  return byThreat;
}

export function resolveAllocation(
  threats: readonly Threat[],
  answers: readonly Answer[],
  alloc: Allocation,
  p: AllocationParams = DEFAULT_ALLOC_PARAMS,
): AllocationOutcome {
  const coverage = coverageByThreat(threats, answers, alloc, p);
  const committedCount = new Map<string, number>();
  for (const t of threats) committedCount.set(t.id, 0);
  for (const a of answers) {
    const tid = alloc[a.id];
    if (tid != null) committedCount.set(tid, (committedCount.get(tid) ?? 0) + 1);
  }
  const fires = (t: Threat): boolean =>
    p.funnelFires === "engage"
      ? (committedCount.get(t.id) ?? 0) > 0
      : (coverage.get(t.id) ?? 0) >= t.strength;

  const funnelIn = new Map<string, number>();
  for (const t of threats) funnelIn.set(t.id, 0);
  for (const s of threats) {
    if (!fires(s)) continue;
    for (const edge of s.funnels) {
      funnelIn.set(edge.to, (funnelIn.get(edge.to) ?? 0) + edge.amount);
    }
  }

  const outcomes: ThreatOutcome[] = threats.map((t) => {
    const cov = coverage.get(t.id) ?? 0;
    const drawn = drawnBy(committedCount.get(t.id) ?? 0, p);
    const eff = t.strength + (funnelIn.get(t.id) ?? 0) + drawn;
    const stopped = cov >= eff;
    return {
      id: t.id,
      coverage: cov,
      effectiveStrength: eff,
      firesFunnel: fires(t),
      stopped,
      margin: stopped ? 0 : eff - cov,
    };
  });

  let danger = 0;
  let breachId: string | null = null;
  for (const o of outcomes) {
    if (o.margin > danger) {
      danger = o.margin;
      breachId = o.id;
    }
  }
  return { threats: outcomes, danger, breachId };
}
