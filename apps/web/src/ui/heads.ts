import { type FaceBucket, faceBucketOf } from "@flowfootball/core";

// Every player's head is a drawing of its own: assets/face/head/<age>-<skin>-<hair>-<build>-<n>.svg.
const FILES = import.meta.glob("../../../../assets/face/head/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export interface Head {
  readonly art: string;
  readonly eyes: readonly [number, number];
  // Where the neck goes in. A beard hangs below it.
  readonly chin: number;
  readonly box: readonly [number, number, number, number];
  readonly skin: readonly [string, string];
}

const pools = new Map<string, string[]>();
for (const path of Object.keys(FILES).sort()) {
  const name = /([^/]+)-\d+\.svg$/.exec(path)?.[1];
  if (!name) continue;
  const pool = pools.get(name) ?? [];
  pool.push(FILES[path] as string);
  pools.set(name, pool);
}

const nameOf = (man: Omit<FaceBucket, "ordinal">) =>
  [man.ageBand, man.skin, man.hair, man.build].join("-").toLowerCase();

const numbers = (svg: string, key: string) =>
  (new RegExp(`data-${key}="([^"]*)"`).exec(svg)?.[1] ?? "").split(" ").map(Number);

function readHead(svg: string): Head {
  const [light = "#dfa06c", shade = "#bf7b45"] = (
    /data-skin="([^"]*)"/.exec(svg)?.[1] ?? ""
  ).split(" ");
  return {
    art: svg.replace(/^[^]*?<svg [^>]*>|<\/svg>\s*$/g, ""),
    eyes: numbers(svg, "eyes") as unknown as Head["eyes"],
    chin: numbers(svg, "chin")[0] as number,
    box: numbers(svg, "box") as unknown as Head["box"],
    skin: [light, shade],
  };
}

const get = (url: string) =>
  fetch(url)
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status}`))))
    .then(readHead);

const coming = new Map<string, Promise<Head | null>>();

export function loadHead(faceId: string): Promise<Head | null> {
  const under = coming.get(faceId);
  if (under) return under;
  const man = faceBucketOf(faceId);
  const pool = man ? pools.get(nameOf(man)) : undefined;
  if (!man || !pool) return Promise.resolve(null);
  const job = get(pool[man.ordinal % pool.length] as string).catch(() => {
    // Offline, and never met before: one of the thirty-six who are always there stands in.
    coming.delete(faceId);
    const stand = pools.get(nameOf({ ...man, ageBand: "PRIME", build: "ATHLETIC" }))?.[0];
    return stand ? get(stand).catch(() => null) : null;
  });
  coming.set(faceId, job);
  return job;
}
