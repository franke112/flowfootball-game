export interface ElementOptions {
  class?: string;

  text?: string;

  attrs?: Record<string, string>;

  children?: readonly Node[];
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElementOptions = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.class) node.className = options.class;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.attrs) {
    for (const [name, value] of Object.entries(options.attrs)) node.setAttribute(name, value);
  }
  if (options.children) {
    for (const child of options.children) node.appendChild(child);
  }
  return node;
}

export function scoredProse(text: string): Node[] {
  return text
    .split(/(\d+-\d+)/)
    .map((part, i) =>
      i % 2 ? el("span", { class: "score", text: part }) : document.createTextNode(part),
    );
}

export function clear(host: HTMLElement): void {
  host.replaceChildren();
}

export function routeButton(
  route: string,
  label: string,
  variant: "primary" | "secondary",
): HTMLAnchorElement {
  const anchor = el("a", {
    class: `btn btn--${variant} t-chrome-lg`,
    attrs: { href: `#${route}`, "data-route": route },
  });
  anchor.appendChild(el("span", { class: "btn__label", text: label }));
  return anchor;
}

export function stillMounted(screenId: string): boolean {
  return document.getElementById("shell")?.getAttribute("data-screen") === screenId;
}
