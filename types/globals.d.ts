// Page globals: the runtime shell's `window.tendril`, and what the DOM lib does not know about markup
// the page wrote itself.
export {};

declare global {
  /** An element found by selector or id: the form-control properties its markup may give it. */
  type PageElement = HTMLElement & {
    value?: string; checked?: boolean; disabled?: boolean; open?: boolean; href?: string; src?: string;
    type?: string; files?: FileList; name?: string; placeholder?: string; reset?(): void;
  };

  interface Window { readonly tendril?: import('@tendriller/core/contract').RuntimeApi }

  /** Present in Chromium only; the snippets ask for them and handle their absence. */
  interface Navigator { readonly serial?: any; readonly bluetooth?: any }

  // A selector that is not a bare tag name finds the element the markup says it is. Overloads declared
  // later in a merged interface are tried first, so the tag-name overloads repeat the lib's.
  interface ParentNode {
    querySelector<K extends keyof HTMLElementTagNameMap>(selectors: K): HTMLElementTagNameMap[K] | null;
    querySelector<K extends keyof SVGElementTagNameMap>(selectors: K): SVGElementTagNameMap[K] | null;
    querySelector<E extends Element = PageElement>(selectors: string): E | null;
    querySelectorAll<K extends keyof HTMLElementTagNameMap>(selectors: K): NodeListOf<HTMLElementTagNameMap[K]>;
    querySelectorAll<K extends keyof SVGElementTagNameMap>(selectors: K): NodeListOf<SVGElementTagNameMap[K]>;
    querySelectorAll<E extends Element = PageElement>(selectors: string): NodeListOf<E>;
  }
  interface Document { getElementById(elementId: string): PageElement | null }
}
