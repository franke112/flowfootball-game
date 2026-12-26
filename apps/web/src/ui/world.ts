import type { StoryPicture } from "@flowfootball/career";
import { YOU_ID } from "@flowfootball/core";
import { assetUrl } from "../assets";
import { el } from "../shell/dom";

const SCENE: Record<number, string> = {
  5: "world.foundation",
  4: "world.mud",
  3: "world.long-road",
  2: "world.bright-lights",
  1: "world.apex",
};

export function worldAttr(division: number): { "data-world": string } {
  return { "data-world": SCENE[division] ? `${division}` : "5" };
}

export function sceneUrl(division: number, picture?: StoryPicture): string {
  if (picture) return assetUrl(`world.${picture}`);
  return assetUrl(SCENE[division] ?? "world.foundation");
}

export function groundUrl(clubId: string, steps = 0): string {
  const built = clubId === YOU_ID && steps > 0 ? `-${steps}` : "";
  return assetUrl(`ground.home.${clubId}${built}`);
}

export const personUrl = (id: string): string => assetUrl(`person.${id}`);

export function groundPanel(at: { club: string; steps?: number }, says?: string): HTMLElement {
  return el("figure", {
    class: "gpanel",
    children: [
      el("img", {
        class: "gpanel__place",
        attrs: { src: groundUrl(at.club, at.steps), alt: "", width: "960", height: "400" },
      }),
      ...(says ? [el("figcaption", { class: "gpanel__says t-chrome-sm", text: says })] : []),
    ],
  });
}
