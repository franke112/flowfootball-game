const STORE = "flowfootball.inspector.queue.v1";

export interface Annotation {
  readonly id: string;
  readonly when: string;
  readonly ref: string;
  readonly transcript: string;
  readonly possession: string;
  readonly frame: string;
  readonly note: string;
}

function stamps(now: Date): { id: string; when: string } {
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const y = now.getUTCFullYear();
  const mo = p(now.getUTCMonth() + 1);
  const d = p(now.getUTCDate());
  const h = p(now.getUTCHours());
  const mi = p(now.getUTCMinutes());
  const s = p(now.getUTCSeconds());
  return {
    id: `Q-inspector-${y}${mo}${d}T${h}${mi}${s}Z`,
    when: `${y}-${mo}-${d}T${h}:${mi}:${s}Z`,
  };
}

export function annotate(input: {
  ref?: string;
  transcript?: string;
  possession?: number | null;
  frame?: number | null;
  note: string;
  now?: Date;
}): Annotation {
  const { id, when } = stamps(input.now ?? new Date());
  const dash = (v: string | number | null | undefined): string =>
    v == null || v === "" ? "—" : String(v);
  return {
    id,
    when,
    ref: dash(input.ref),
    transcript: dash(input.transcript),
    possession: dash(input.possession),
    frame: dash(input.frame),
    note: input.note.replace(/\s+/g, " ").trim() || "—",
  };
}

export function entryText(a: Annotation): string {
  return [
    `## ${a.id}`,
    `- when: ${a.when}`,
    "- source: inspector",
    `- ref: ${a.ref}`,
    `- transcript: ${a.transcript}`,
    `- possession: ${a.possession}`,
    `- frame: ${a.frame}`,
    `- note: ${a.note}`,
  ].join("\n");
}

export function heredoc(list: readonly Annotation[]): string {
  if (list.length === 0) return "";
  const body = list.map((a) => `\n${entryText(a)}`).join("\n");
  return `cat >> docs/QUEUE.md <<'EOF'\n${body}\nEOF`;
}

function read(): Annotation[] {
  try {
    const raw = globalThis.localStorage?.getItem(STORE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Annotation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(list: readonly Annotation[]): void {
  try {
    globalThis.localStorage?.setItem(STORE, JSON.stringify(list));
  } catch {}
}

export function pending(): readonly Annotation[] {
  return read();
}

export function push(a: Annotation): readonly Annotation[] {
  const next = [...read(), a];
  write(next);
  return next;
}

export function clearPending(): void {
  write([]);
}
