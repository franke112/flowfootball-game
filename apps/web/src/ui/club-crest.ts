import { assetUrl } from "../assets";
import { el } from "../shell/dom";

export function clubCrest(
  club: { id: string; name: string },
  className: string,
  named = true,
): HTMLElement {
  return el("img", {
    class: className,
    attrs: {
      src: assetUrl(`crest.club.${club.id}`),
      alt: named ? club.name : "",
      width: "256",
      height: "256",
      decoding: "async",
    },
  });
}
