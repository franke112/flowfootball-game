import { menuScreen } from "./menu";
import { careerScreen } from "./career";
import { matchScreen } from "./match";
import { exhibitionScreen } from "./exhibition";
import { replayScreen } from "./replay";
import { packScreen } from "./pack";
import { squadScreen } from "./squad";
import { inspectorScreen } from "./inspector";
import { settingsScreen } from "./settings";

export interface ScreenState {
  id: string;

  label: string;
}

export interface ScreenDef {
  id: string;

  route: string;

  title: string;

  states: ScreenState[];

  mount(host: HTMLElement, state: string): void | Promise<void>;
}

export const SCREENS: readonly ScreenDef[] = [
  menuScreen,

  careerScreen,
  matchScreen,

  exhibitionScreen,
  replayScreen,

  packScreen,

  squadScreen,
  settingsScreen,
];

export const DEV_SCREENS: readonly ScreenDef[] = [inspectorScreen];

export function routedScreens(dev: boolean): readonly ScreenDef[] {
  return dev ? [...SCREENS, ...DEV_SCREENS] : SCREENS;
}

export const WIDTHS: readonly number[] = [390, 1792];

export function screenById(
  id: string,
  screens: readonly ScreenDef[] = SCREENS,
): ScreenDef | undefined {
  return screens.find((screen) => screen.id === id);
}

export function screenByRoute(
  route: string,
  screens: readonly ScreenDef[] = SCREENS,
): ScreenDef | undefined {
  return screens.find((screen) => screen.route === route);
}
