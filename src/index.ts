// Framework-free embed runtime: createAnimarkEmbed() and the <animark-diagram> element. Renders nothing itself,
// the diagram is drawn by the Animark /embed page inside an iframe.
import { parseFrameMessage, serializeMessage, type EmbedTheme, type HostMessage } from "./protocol.js";

export type { EmbedSettings, EmbedTheme, FrameMessage, HostMessage } from "./protocol.js";

export const DEFAULT_BASE_URL = "https://www.animark.org";
const DEFAULT_HEIGHT = 480;
/** The frame reports ready once its app has started; if it never does, drop the skeleton anyway */
const SKELETON_FALLBACK_MS = 10_000;

export interface AnimarkEmbedOptions {
  /** Slug of a publicly shared diagram */
  share?: string;
  /** Slug of a built-in template */
  template?: string;
  /** Inline DSL text; used when neither share nor template is given */
  dsl?: string;
  theme?: EmbedTheme;
  /** Fixed height (px number or CSS length). Omit to follow the diagram's own height */
  height?: number | string;
  chaos?: boolean;
  controls?: boolean;
  autoPlay?: boolean;
  /** Origin (plus optional path prefix) of the Animark site */
  baseUrl?: string;
  /** Accessible name of the iframe */
  title?: string;
  /** Load the iframe only when it approaches the viewport (default true) */
  lazy?: boolean;
  onReady?: () => void;
  onResize?: (height: number) => void;
}

export interface AnimarkEmbed {
  readonly embedId: string;
  /** null until the lazy loader has created it, and after destroy() */
  readonly iframe: HTMLIFrameElement | null;
  setDsl(dsl: string): void;
  setTheme(theme: EmbedTheme): void;
  setChaosMode(enabled: boolean): void;
  destroy(): void;
}

let sequence = 0;
const newEmbedId = (): string => `am-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Only http(s) bases: the value may come from an HTML attribute and ends up in iframe.src */
function resolveBase(baseUrl: string | undefined): URL {
  const url = new URL(baseUrl || DEFAULT_BASE_URL, window.location.href);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error(`Animark embed: unsupported base URL protocol "${url.protocol}"`);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/`;
  url.search = "";
  url.hash = "";
  return url;
}

export function buildEmbedUrl(options: AnimarkEmbedOptions, embedId: string): string {
  const url = new URL("embed", resolveBase(options.baseUrl));
  const q = url.searchParams;
  if (options.share) q.set("share", options.share);
  else if (options.template) q.set("template", options.template);
  else q.set("mode", "inline");
  q.set("embedId", embedId);
  if (options.theme) q.set("theme", options.theme);
  if (options.chaos) q.set("chaos", "1");
  if (options.controls === false) q.set("controls", "0");
  if (options.autoPlay === false) q.set("autoplay", "0");
  return url.toString();
}

const cssLength = (v: number | string): string => (typeof v === "number" || /^\d+(\.\d+)?$/.test(v) ? `${v}px` : v);

export function createAnimarkEmbed(container: HTMLElement, options: AnimarkEmbedOptions): AnimarkEmbed {
  const embedId = newEmbedId();
  const current: AnimarkEmbedOptions = { ...options };
  const origin = resolveBase(current.baseUrl).origin;
  const fixedHeight = current.height !== undefined && current.height !== "";

  const root = document.createElement("div");
  root.setAttribute("data-animark-embed", embedId);
  root.style.cssText = "position:relative;width:100%;overflow:hidden;";
  root.style.height = cssLength(fixedHeight ? (current.height as number | string) : DEFAULT_HEIGHT);

  const skeleton = document.createElement("div");
  skeleton.setAttribute("data-animark-skeleton", "");
  skeleton.setAttribute("aria-hidden", "true");
  skeleton.style.cssText = "position:absolute;inset:0;border-radius:12px;background:rgba(148,163,184,0.16);pointer-events:none;";
  skeleton.animate?.([{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }], { duration: 1600, iterations: Infinity });
  root.appendChild(skeleton);
  container.appendChild(root);

  let iframe: HTMLIFrameElement | null = null;
  let ready = false;
  let destroyed = false;
  let observer: IntersectionObserver | null = null;
  let fallback: ReturnType<typeof setTimeout> | undefined;

  const post = (message: HostMessage) => {
    if (ready) iframe?.contentWindow?.postMessage(serializeMessage(message), origin);
  };

  const sendInit = () => {
    post({
      type: "animark:init",
      embedId,
      dsl: current.share || current.template ? undefined : current.dsl,
      theme: current.theme,
      chaos: current.chaos,
      controls: current.controls,
      autoPlay: current.autoPlay,
    });
  };

  const onMessage = (event: MessageEvent) => {
    if (!iframe || event.source !== iframe.contentWindow || event.origin !== origin) return;
    const message = parseFrameMessage(event.data, embedId);
    if (!message) return;
    skeleton.remove();
    if (message.type === "animark:ready") {
      ready = true;
      sendInit();
      current.onReady?.();
    } else {
      if (!fixedHeight) root.style.height = `${Math.ceil(message.height)}px`;
      current.onResize?.(message.height);
    }
  };

  const load = () => {
    if (destroyed || iframe) return;
    observer?.disconnect();
    observer = null;
    iframe = document.createElement("iframe");
    iframe.title = current.title || "Animark diagram";
    iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    iframe.style.cssText = "position:relative;display:block;width:100%;height:100%;border:0;";
    iframe.addEventListener("load", () => {
      clearTimeout(fallback);
      fallback = setTimeout(() => skeleton.remove(), SKELETON_FALLBACK_MS);
    });
    iframe.src = buildEmbedUrl(current, embedId);
    root.appendChild(iframe);
  };

  window.addEventListener("message", onMessage);
  if (current.lazy === false || typeof IntersectionObserver === "undefined") {
    load();
  } else {
    observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && load(), { rootMargin: "200px" });
    observer.observe(root);
  }

  return {
    embedId,
    get iframe() {
      return iframe;
    },
    setDsl(dsl) {
      const switching = !!(current.share || current.template);
      if (!switching && current.dsl === dsl) return;
      current.dsl = dsl;
      if (switching) {
        // A shared / template frame only shows its own document: reload it as an inline frame
        current.share = undefined;
        current.template = undefined;
        ready = false;
        if (iframe) iframe.src = buildEmbedUrl(current, embedId);
        return;
      }
      post({ type: "animark:set-dsl", embedId, dsl });
    },
    setTheme(theme) {
      if (current.theme === theme) return;
      current.theme = theme;
      post({ type: "animark:set-theme", embedId, theme });
    },
    setChaosMode(enabled) {
      current.chaos = enabled;
      post({ type: "animark:set-chaos", embedId, enabled });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(fallback);
      observer?.disconnect();
      window.removeEventListener("message", onMessage);
      root.remove();
      iframe = null;
    },
  };
}

export const ELEMENT_NAME = "animark-diagram";

export interface AnimarkDiagramElement extends HTMLElement {
  setDsl(dsl: string): void;
  setTheme(theme: EmbedTheme): void;
  setChaosMode(enabled: boolean): void;
  destroy(): void;
}

const OBSERVED = ["share", "template", "dsl", "theme", "height", "chaos", "controls", "autoplay", "base-url"] as const;

const flag = (value: string | null): boolean | undefined => (value === null ? undefined : value !== "false" && value !== "0");
const theme = (value: string | null): EmbedTheme | undefined => (value === "light" || value === "dark" || value === "auto" ? value : undefined);

/** Registers <animark-diagram>. Safe to call on the server and more than once. */
export function defineAnimarkElement(): void {
  if (typeof window === "undefined" || !window.customElements || window.customElements.get(ELEMENT_NAME)) return;

  class AnimarkDiagram extends HTMLElement implements AnimarkDiagramElement {
    static observedAttributes = OBSERVED;
    private embed: AnimarkEmbed | null = null;

    connectedCallback() {
      this.style.display = "block";
      this.mount();
    }

    disconnectedCallback() {
      this.destroy();
    }

    attributeChangedCallback(name: string, previous: string | null, next: string | null) {
      if (!this.embed || previous === next) return;
      if (name === "dsl") this.embed.setDsl(next ?? "");
      else if (name === "theme") this.embed.setTheme(theme(next) ?? "light");
      else if (name === "chaos") this.embed.setChaosMode(flag(next) ?? false);
      else {
        this.destroy();
        this.mount();
      }
    }

    private mount() {
      if (this.embed) return;
      this.embed = createAnimarkEmbed(this, {
        share: this.getAttribute("share") ?? undefined,
        template: this.getAttribute("template") ?? undefined,
        dsl: this.getAttribute("dsl") ?? undefined,
        theme: theme(this.getAttribute("theme")),
        height: this.getAttribute("height") ?? undefined,
        chaos: flag(this.getAttribute("chaos")),
        controls: flag(this.getAttribute("controls")),
        autoPlay: flag(this.getAttribute("autoplay")),
        baseUrl: this.getAttribute("base-url") ?? undefined,
        onResize: (height) => this.dispatchEvent(new CustomEvent("animark:resize", { detail: { height }, bubbles: true })),
      });
    }

    setDsl(dsl: string) {
      this.embed?.setDsl(dsl);
    }
    setTheme(next: EmbedTheme) {
      this.embed?.setTheme(next);
    }
    setChaosMode(enabled: boolean) {
      this.embed?.setChaosMode(enabled);
    }
    destroy() {
      this.embed?.destroy();
      this.embed = null;
    }
  }

  window.customElements.define(ELEMENT_NAME, AnimarkDiagram);
}

defineAnimarkElement();
