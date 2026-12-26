export interface RouteRequest {
  route: string;
  state: string | null;
}

export function parseHash(hash: string): RouteRequest {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const [path, query = ""] = raw.split("?");
  const route = path.startsWith("/") ? path : `/${path}`;
  const state = new URLSearchParams(query).get("state");
  return { route: route === "/" ? "" : route.replace(/\/+$/, ""), state };
}

let enteredByAddress = false;

export const PLAYED = { played: true } as const;

export function wokenHash(hash: string, left: unknown): string {
  if ((left as Partial<typeof PLAYED> | null)?.played !== true) return hash;
  const [path, query = ""] = hash.split("?");
  const params = new URLSearchParams(query);
  params.delete("state");
  const rest = params.toString();
  return rest ? `${path}?${rest}` : path;
}

export function noteEntry(hash: string): void {
  enteredByAddress = parseHash(hash).state !== null;
}

export function isAddressed(hash?: string): boolean {
  if (hash !== undefined) return parseHash(hash).state !== null;
  return enteredByAddress;
}
