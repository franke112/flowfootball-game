import { type GrassJob, layGrass } from "./grass";

const here = globalThis as unknown as {
  onmessage: ((e: MessageEvent<GrassJob>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};

here.onmessage = (e) => {
  layGrass(e.data).then(
    (px) => here.postMessage(px, [px.buffer]),
    () => here.postMessage(null),
  );
};
