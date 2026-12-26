export type AudioState = "suspended" | "running" | "closed" | "unavailable";

export interface AudioBackend {
  state(): AudioState;

  resume(): void;

  load(id: string, bytes: ArrayBuffer): Promise<number>;

  start(id: string, gain: number, releaseAfterMs: number | null): boolean;
}

export interface AudioEngineOptions {
  backend: () => AudioBackend | null;

  urlFor: (id: string) => string;

  fetchBytes: (url: string) => Promise<ArrayBuffer>;

  enabled: () => boolean;

  now?: () => number;
}

export interface PlayOptions {
  gain?: number;

  releaseAfterMs?: number | null;

  deferUntilLoadedMs?: number;

  onSettled?: (outcome: PlayOutcome) => void;
}

export type PlayOutcome =
  | "played"
  | "muted"
  | "not-loaded"
  | "no-backend"
  | "locked"
  | "backend-refused"
  | "deferred"
  | "expired";

export class AudioEngine {
  readonly #opts: AudioEngineOptions;
  #backend: AudioBackend | null = null;
  #backendTried = false;
  readonly #loaded = new Set<string>();
  readonly #inFlight = new Map<string, Promise<void>>();
  readonly #failed = new Map<string, string>();

  constructor(opts: AudioEngineOptions) {
    this.#opts = opts;
  }

  #ensure(): AudioBackend | null {
    if (!this.#backendTried) {
      this.#backendTried = true;
      try {
        this.#backend = this.#opts.backend();
      } catch {
        this.#backend = null;
      }
    }
    return this.#backend;
  }

  async preload(ids: readonly string[]): Promise<void> {
    await Promise.all(ids.map((id) => this.#loadOne(id)));
  }

  #loadOne(id: string): Promise<void> {
    if (this.#loaded.has(id)) return Promise.resolve();
    const already = this.#inFlight.get(id);
    if (already !== undefined) return already;
    const backend = this.#ensure();
    if (backend === null) {
      this.#failed.set(id, "no audio backend on this platform");
      return Promise.resolve();
    }
    const task = (async () => {
      try {
        const bytes = await this.#opts.fetchBytes(this.#opts.urlFor(id));
        await backend.load(id, bytes);
        this.#loaded.add(id);
        this.#failed.delete(id);
      } catch (err) {
        this.#failed.set(id, err instanceof Error ? err.message : String(err));
      } finally {
        this.#inFlight.delete(id);
      }
    })();
    this.#inFlight.set(id, task);
    return task;
  }

  play(id: string, opts: PlayOptions = {}): PlayOutcome {
    if (!this.#enabled()) return "muted";
    if (!this.#loaded.has(id)) return this.#defer(id, opts);
    return this.#startNow(id, opts);
  }

  #enabled(): boolean {
    try {
      return this.#opts.enabled();
    } catch {
      return false;
    }
  }

  #defer(id: string, opts: PlayOptions): PlayOutcome {
    const budget = opts.deferUntilLoadedMs;
    const inFlight = this.#inFlight.get(id);

    if (budget === undefined || budget <= 0 || inFlight === undefined) return "not-loaded";
    const asked = this.#now();
    void inFlight.then(() => {
      let outcome: PlayOutcome;
      if (!this.#enabled()) {
        outcome = "muted";
      } else if (!this.#loaded.has(id)) {
        outcome = "not-loaded";
      } else if (this.#now() - asked > budget) {
        outcome = "expired";
      } else {
        outcome = this.#startNow(id, opts);
      }
      try {
        opts.onSettled?.(outcome);
      } catch {}
    });
    return "deferred";
  }

  #startNow(id: string, opts: PlayOptions): PlayOutcome {
    const backend = this.#backend;
    if (backend === null) return "no-backend";
    try {
      if (backend.state() !== "running") {
        backend.resume();
        return "locked";
      }
      const gain = opts.gain ?? 1;
      const release = opts.releaseAfterMs ?? null;
      return backend.start(id, gain, release) ? "played" : "backend-refused";
    } catch {
      return "backend-refused";
    }
  }

  #now(): number {
    return this.#opts.now === undefined ? Date.now() : this.#opts.now();
  }

  isLoaded(id: string): boolean {
    return this.#loaded.has(id);
  }

  failures(): ReadonlyMap<string, string> {
    return this.#failed;
  }

  unlock(): void {
    try {
      this.#ensure()?.resume();
    } catch {}
  }
}
