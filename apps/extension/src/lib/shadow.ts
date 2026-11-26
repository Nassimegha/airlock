// Shared helpers for the in-page floating UI (status pill, fallback panel): closed Shadow
// DOM built with createElement only, so page CSS cannot restyle it and page scripts
// cannot read it (the fallback panel holds raw prompt text).

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = ''
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Constructable stylesheets are not blocked by a page's style-src CSP; <style> is the fallback. */
export function adoptStyles(root: ShadowRoot, css: string): void {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {
    const style = el('style');
    style.textContent = css;
    root.append(style);
  }
}

export function attachClosedHost(tagName: string, hostStyle: string): { host: HTMLElement; root: ShadowRoot } {
  const host = document.createElement(tagName);
  host.style.cssText = hostStyle;
  const root = host.attachShadow({ mode: 'closed' });
  (document.body ?? document.documentElement).append(host);
  return { host, root };
}
