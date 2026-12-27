import "./styles/tokens.css";
import "./styles/fonts.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/world.css";
import "./styles/match.css";
import "./styles/broadcast.css";
import "./styles/replay.css";
import "./styles/card.css";
import "./styles/hand.css";
import "./styles/pack.css";
import "./styles/squad.css";
import "./styles/comic.css";

import { assetUrl } from "./assets";
import { startRouter } from "./router";
import { watchLayout } from "./shell/layout";
import { applySettings, readSettings } from "./shell/settings";
import { watchStageCut } from "./shell/stage-cut";
import { loadBodies } from "./ui/portrait";

document.body.style.setProperty("--ground-felt", `url("${assetUrl("ground.felt-tile")}")`);

function required(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) {
    throw new Error(
      `The shell element #${id} is missing from index.html. The router has nowhere to mount.`,
    );
  }
  return node;
}

const shell = required("shell");
const host = required("screen-host");

applySettings(readSettings(), document);

void loadBodies();

watchLayout(shell, window);

watchStageCut(host);
startRouter(host, shell, window);
