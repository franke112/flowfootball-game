export const DEV_PARAM = "dev";

const ON = "1";

export function devFromSearch(search: string): boolean {
  const query = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return query.get(DEV_PARAM) === ON;
}

export function devEnabled(view?: { location?: { search?: string } }): boolean {
  const search = (view ?? globalThis).location?.search;
  return typeof search === "string" && devFromSearch(search);
}

export function devUrl(hash: string): string {
  return `/?${DEV_PARAM}=${ON}${hash.startsWith("#") ? hash : `#${hash}`}`;
}
