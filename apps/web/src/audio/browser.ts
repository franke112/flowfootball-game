import { cueUrl } from "./cues";
import { AudioEngine, type AudioBackend, type AudioState } from "./engine";

const RELEASE_MS = 45;

type ContextCtor = new () => AudioContext;

function contextCtor(): ContextCtor | null {
  const host = globalThis as {
    AudioContext?: ContextCtor;
    webkitAudioContext?: ContextCtor;
  };
  return host.AudioContext ?? host.webkitAudioContext ?? null;
}

export function webAudioBackend(): AudioBackend | null {
  const Ctor = contextCtor();
  if (Ctor === null) return null;
  let ctx: AudioContext;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  const buffers = new Map<string, AudioBuffer>();

  return {
    state(): AudioState {
      return ctx.state as AudioState;
    },
    resume(): void {
      ctx.resume().catch(() => undefined);
    },
    async load(id: string, bytes: ArrayBuffer): Promise<number> {
      const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
        const maybe = ctx.decodeAudioData(bytes, resolve, reject);
        if (maybe !== undefined && typeof maybe.then === "function") maybe.then(resolve, reject);
      });
      buffers.set(id, buffer);
      return buffer.duration * 1000;
    },
    start(id: string, gain: number, releaseAfterMs: number | null): boolean {
      const buffer = buffers.get(id);
      if (buffer === undefined) return false;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const amp = ctx.createGain();
      amp.gain.value = gain;
      source.connect(amp);
      amp.connect(ctx.destination);
      const now = ctx.currentTime;

      source.start(now);
      if (releaseAfterMs !== null && releaseAfterMs / 1000 < buffer.duration) {
        const at = now + Math.max(releaseAfterMs, 0) / 1000;
        amp.gain.setValueAtTime(gain, at);
        amp.gain.linearRampToValueAtTime(0.0001, at + RELEASE_MS / 1000);
        source.stop(at + RELEASE_MS / 1000);
      }
      return true;
    },
  };
}

export function soundEnabled(): boolean {
  if (typeof document === "undefined" || document.body === null) return false;
  return document.body.dataset.sound !== "off";
}

let unlockInstalled = false;

function installUnlock(): void {
  if (unlockInstalled || typeof document === "undefined") return;
  unlockInstalled = true;
  const kick = (): void => {
    shared?.unlock();
  };
  for (const type of ["pointerdown", "keydown", "touchend"]) {
    document.addEventListener(type, kick, { once: true, capture: true, passive: true });
  }
}

let shared: AudioEngine | null = null;

export function audio(): AudioEngine {
  if (shared === null) {
    shared = new AudioEngine({
      backend: () => {
        const backend = webAudioBackend();
        if (backend !== null) installUnlock();
        return backend;
      },
      urlFor: cueUrl,
      fetchBytes: async (url: string): Promise<ArrayBuffer> => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${response.status} for ${url}`);
        return response.arrayBuffer();
      },
      enabled: soundEnabled,
    });
  }
  return shared;
}
