export { type RouteRequest, isAddressed, parseHash } from "./shell/hash";
import { isAddressed, noteEntry, parseHash, wokenHash } from "./shell/hash";
import { SCREENS, type ScreenDef, routedScreens, screenByRoute } from "./screens/registry";
import { devEnabled } from "./shell/dev";
import { applySettings, readSettings } from "./shell/settings";

export const FALLBACK: ScreenDef = SCREENS[0];

export interface Resolution {
  screen: ScreenDef;
  state: string;

  corrected: string | null;
}

export function toHash(screen: ScreenDef, state: string): string {
  return `#${screen.route}?state=${state}`;
}

export function resolve(hash: string, screens: readonly ScreenDef[] = SCREENS): Resolution {
  const { route, state } = parseHash(hash);
  const screen = screenByRoute(route, screens);
  if (!screen) {
    const fallbackState = FALLBACK.states[0].id;
    return { screen: FALLBACK, state: fallbackState, corrected: toHash(FALLBACK, fallbackState) };
  }
  if (state === null) {
    return { screen, state: screen.states[0].id, corrected: null };
  }
  if (!screen.states.some((candidate) => candidate.id === state)) {
    const first = screen.states[0].id;
    return { screen, state: first, corrected: toHash(screen, first) };
  }
  return { screen, state, corrected: null };
}

export function carryParams(from: string, corrected: string): string {
  const raw = from.startsWith("#") ? from.slice(1) : from;
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "";
  const extras = new URLSearchParams(query);
  extras.delete("state");
  const rest = extras.toString();
  return rest.length === 0 ? corrected : `${corrected}&${rest}`;
}

export interface RouterHandle {
  refresh(): void;

  stop(): void;
}

export function startRouter(host: HTMLElement, root: HTMLElement, view: Window): RouterHandle {
  let mountToken = 0;

  const screens = routedScreens(devEnabled(view));

  let unknownRouteRedirect = false;

  const render = (): void => {
    const rawHash = view.location.hash;
    const { screen, state, corrected } = resolve(rawHash, screens);
    if (corrected !== null) {
      const carried = carryParams(rawHash, corrected);
      if (carried !== rawHash) {
        if (!screenByRoute(parseHash(rawHash).route, screens)) unknownRouteRedirect = true;

        view.location.replace(`${view.location.pathname}${view.location.search}${carried}`);
        return;
      }
    }

    if (unknownRouteRedirect) {
      unknownRouteRedirect = false;
      noteEntry("");
    } else {
      noteEntry(rawHash);
    }

    if (!isAddressed()) {
      applySettings(readSettings(), view.document);
    }
    const token = ++mountToken;
    root.setAttribute("data-screen", screen.id);
    root.setAttribute("data-state", state);
    view.document.title = `${screen.title} · FlowFootball`;
    const result = screen.mount(host, state);
    if (result instanceof Promise) {
      void result.then(() => {
        if (token === mountToken) root.setAttribute("data-mounted", screen.id);
      });
    } else {
      root.setAttribute("data-mounted", screen.id);
    }
  };

  const onHashChange = (): void => {
    render();
  };

  const woken = wokenHash(view.location.hash, view.history?.state);
  if (woken !== view.location.hash) {
    const { pathname, search } = view.location;
    view.history.replaceState(null, "", `${pathname}${search}${woken}`);
  }
  view.addEventListener("hashchange", onHashChange);
  render();

  return {
    refresh: render,
    stop: () => {
      view.removeEventListener("hashchange", onHashChange);
    },
  };
}
