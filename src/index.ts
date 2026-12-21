// Framework-free embed runtime: createAnimarkEmbed() and the <animark-diagram> element. Renders nothing itself,
// the diagram is drawn by the Animark /embed page inside an iframe.
import { CHAOS_SUPPORTED_TYPES, DIAGRAM_TYPES, type DiagramType } from "./catalog.generated.js";
import { isEmbedLocale, parseFrameMessage, serializeMessage, type EmbedLocale, type EmbedTheme, type HostMessage } from "./protocol.js";

export type { EmbedLocale, EmbedSettings, EmbedTheme, FrameMessage, HostMessage } from "./protocol.js";
export type { EmbedTheme as DiagramTheme } from "./protocol.js";
export {
  CHAOS_GRAPH_TYPES,
  CHAOS_SEQUENCE_TYPES,
  CHAOS_SUPPORTED_TYPES,
  DIAGRAM_TYPES,
  PIN_CURVED_TYPES,
  PIN_ORTHOGONAL_TYPES,
  PIN_SUPPORTED_TYPES,
  type DiagramType,
} from "./catalog.generated.js";

/** Reads the diagram type from the first line of a DSL text; null when it is not a known type */
export function detectDiagramType(dsl: string | undefined): DiagramType | null {
  const header = (dsl ?? "").trimStart().split(/[\s:{]/, 1)[0].toLowerCase();
  return (DIAGRAM_TYPES as readonly string[]).includes(header) ? (header as DiagramType) : null;
}

/** True when Chaos Sim can run on this diagram type (graph diagrams and sequence) */
export function supportsChaos(type: DiagramType): boolean {
  return (CHAOS_SUPPORTED_TYPES as readonly string[]).includes(type);
}

/** Inline DSL of a known type without Chaos Sim never gets the control; shared / template frames decide for themselves */
function chaosAllowed(options: AnimarkEmbedOptions): boolean {
  if (options.share || options.template) return true;
  const type = detectDiagramType(options.dsl);
  return type === null || supportsChaos(type);
}

export const DEFAULT_BASE_URL = "https://www.animark.org";
const DEFAULT_HEIGHT = 480;
const ERROR_TEXT: Record<number, string> = {
  404: "This diagram was not found.",
  429: "Too many requests. Try again shortly.",
  503: "The diagram service is temporarily unavailable. Try again shortly.",
};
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
  /** Language of the frame's own text and canvas: "en" or "zh-CN". Omit to let the frame decide. Needs an /embed build that supports `locale`. */
  locale?: EmbedLocale;
  /** Fixed height (px number or CSS length). Omit to follow the diagram's own height */
  height?: number | string;
  chaos?: boolean;
  controls?: boolean;
  autoPlay?: boolean;
  /** Origin (plus optional path prefix) of the Animark site. Must not have the same origin as the host page */
  baseUrl?: string;
  /** Accessible name of the iframe */
  title?: string;
  /** Load the iframe only when it approaches the viewport (default true) */
  lazy?: boolean;
  onReady?: () => void;
  onResize?: (height: number) => void;
  /** Network failure, load timeout or an error reported by the frame (404 / 429 / 503) */
  onError?: (error: EmbedError) => void;
}

export type EmbedOptions = AnimarkEmbedOptions;

export interface EmbedError {
  /** "same-origin": baseUrl has the host page's origin; "config": baseUrl carries credentials. No iframe is created for either. */
  code: "timeout" | "network" | "frame" | "same-origin" | "config";
  /** HTTP-like status reported by the frame, when there is one */
  status?: number;
  message: string;
}

/** Everything the SDK reports to the host */
export type EmbedEvent =
  | { type: "ready" }
  | { type: "resize"; height: number }
  | { type: "error"; error: EmbedError };

/** Heights that differ by less than this are ignored: prevents resize feedback loops */
const RESIZE_THRESHOLD = 2;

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

/**
 * Why a baseUrl must not be loaded from a page at `hostHref` / `hostOrigin`, or null when it is fine.
 * The iframe keeps allow-same-origin, so a frame that shares the host's origin could remove its own sandbox.
 * Compared after resolution (relative values included); only an identical origin is rejected. An opaque host origin
 * ("null": file:, sandboxed or srcdoc pages) never equals an http(s) origin.
 */
export function baseUrlProblem(baseUrl: string | undefined, hostHref: string, hostOrigin: string): { code: "same-origin" | "config"; message: string } | null {
  const base = new URL(baseUrl || DEFAULT_BASE_URL, hostHref);
  if (base.username || base.password) {
    return { code: "config", message: "Animark embed: baseUrl must not contain a username or password. Remove the credentials from baseUrl." };
  }
  if (base.origin === hostOrigin) {
    return {
      code: "same-origin",
      message: `Animark embed: baseUrl (${base.origin}) has the same origin as this page, so the diagram was not loaded. The frame runs with allow-same-origin, and on the same origin it could remove its own sandbox. Point baseUrl at a different origin: another host or port (during local development run Animark on a different port), or leave it unset for ${DEFAULT_BASE_URL}.`,
    };
  }
  return null;
}

export function buildEmbedUrl(options: AnimarkEmbedOptions, embedId: string): string {
  const url = new URL("embed", resolveBase(options.baseUrl));
  const q = url.searchParams;
  if (options.share) q.set("share", options.share);
  else if (options.template) q.set("template", options.template);
  else q.set("mode", "inline");
  q.set("embedId", embedId);
  if (options.theme) q.set("theme", options.theme);
  if (isEmbedLocale(options.locale)) q.set("locale", options.locale);
  if (options.chaos && chaosAllowed(options)) q.set("chaos", "1");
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
  let notice: HTMLElement | null = null;
  let lastHeight = 0;
  // Set when baseUrl is refused: no iframe is ever created
  let blocked = false;

  const fail = (error: EmbedError) => {
    if (destroyed) return;
    skeleton.remove();
    if (!notice) {
      // textContent only: error text never goes through innerHTML
      notice = document.createElement("div");
      notice.setAttribute("data-animark-error", "");
      notice.setAttribute("role", "alert");
      notice.style.cssText = "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;text-align:center;font:14px system-ui,sans-serif;color:#64748b;border-radius:12px;background:rgba(148,163,184,0.16);";
      root.appendChild(notice);
    }
    notice.textContent = error.message;
    try {
      current.onError?.(error);
    } catch {
      // a throwing host callback must not break the SDK
    }
  };

  const post = (message: HostMessage) => {
    if (ready) iframe?.contentWindow?.postMessage(serializeMessage(message), origin);
  };

  const sendInit = () => {
    post({
      type: "animark:init",
      embedId,
      dsl: current.share || current.template ? undefined : current.dsl,
      theme: current.theme,
      locale: current.locale,
      chaos: current.chaos && chaosAllowed(current) ? true : current.chaos === undefined ? undefined : false,
      controls: current.controls,
      autoPlay: current.autoPlay,
    });
  };

  const onMessage = (event: MessageEvent) => {
    if (!iframe || event.source !== iframe.contentWindow || event.origin !== origin) return;
    const message = parseFrameMessage(event.data, embedId);
    if (!message) return;
    clearTimeout(fallback);
    if (message.type === "animark:error") {
      const status = message.status;
      fail({ code: "frame", status, message: message.message || ERROR_TEXT[status ?? 0] || "This diagram could not be loaded." });
      return;
    }
    skeleton.remove();
    if (message.type === "animark:ready") {
      ready = true;
      notice?.remove();
      notice = null;
      sendInit();
      current.onReady?.();
    } else {
      if (Math.abs(message.height - lastHeight) < RESIZE_THRESHOLD) return;
      lastHeight = message.height;
      if (!fixedHeight) root.style.height = `${Math.ceil(message.height)}px`;
      current.onResize?.(message.height);
    }
  };

  const load = () => {
    if (destroyed || iframe || blocked) return;
    observer?.disconnect();
    observer = null;
    iframe = document.createElement("iframe");
    iframe.title = current.title || "Animark diagram";
    iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    iframe.style.cssText = "position:relative;display:block;width:100%;height:100%;border:0;";
    iframe.addEventListener("load", () => {
      clearTimeout(fallback);
      fallback = setTimeout(() => {
        if (!ready) fail({ code: "timeout", message: "The diagram did not respond in time." });
      }, SKELETON_FALLBACK_MS);
    });
    iframe.addEventListener("error", () => fail({ code: "network", message: "The diagram could not be loaded." }));
    iframe.src = buildEmbedUrl(current, embedId);
    root.appendChild(iframe);
  };

  const problem = baseUrlProblem(current.baseUrl, window.location.href, window.location.origin);
  if (problem) {
    blocked = true;
    fail({ code: problem.code, message: problem.message });
  }

  window.addEventListener("message", onMessage);
  if (blocked) {
    // nothing to load: stay inert until destroy()
  } else if (current.lazy === false || typeof IntersectionObserver === "undefined") {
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
      if (!chaosAllowed(current)) post({ type: "animark:set-chaos", embedId, enabled: false });
      if (switching) {
        // A shared / template frame only shows its own document: reload it as an inline frame
        current.share = undefined;
        current.template = undefined;
        ready = false;
        lastHeight = 0;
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
      if (enabled && !chaosAllowed(current)) return;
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

const OBSERVED = ["share", "template", "dsl", "theme", "locale", "height", "chaos", "controls", "autoplay", "base-url"] as const;

const flag = (value: string | null): boolean | undefined => (value === null ? undefined : value !== "false" && value !== "0");
const locale = (value: string | null): EmbedLocale | undefined => (isEmbedLocale(value) ? value : undefined);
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
        locale: locale(this.getAttribute("locale")),
        height: this.getAttribute("height") ?? undefined,
        chaos: flag(this.getAttribute("chaos")),
        controls: flag(this.getAttribute("controls")),
        autoPlay: flag(this.getAttribute("autoplay")),
        baseUrl: this.getAttribute("base-url") ?? undefined,
        onResize: (height) => this.dispatchEvent(new CustomEvent("animark:resize", { detail: { height }, bubbles: true })),
        onError: (error) => this.dispatchEvent(new CustomEvent("animark:error", { detail: error, bubbles: true })),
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
