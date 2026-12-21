// postMessage protocol between a host page (SDK) and the /embed frame. Zero dependencies. The /embed page speaks the same protocol, so changes must stay compatible with it.

export const MESSAGE_SOURCE = "animark";
export const MAX_DSL_LENGTH = 100_000;
export const MAX_FRAME_HEIGHT = 20_000;

export type EmbedTheme = "light" | "dark" | "auto";
/** UI and canvas language of the frame. Needs an /embed build that reads `locale`; older frames ignore it. */
export type EmbedLocale = "en" | "zh-CN";

export interface EmbedSettings {
  theme?: EmbedTheme;
  /** Chaos Sim (failure drill) switched on */
  chaos?: boolean;
  /** Show the floating canvas controls */
  controls?: boolean;
  autoPlay?: boolean;
  locale?: EmbedLocale;
}

/** Host page → frame */
export type HostMessage =
  | ({ type: "animark:init"; embedId: string; dsl?: string } & EmbedSettings)
  | { type: "animark:set-dsl"; embedId: string; dsl: string }
  | { type: "animark:set-theme"; embedId: string; theme: EmbedTheme }
  | { type: "animark:set-chaos"; embedId: string; enabled: boolean };

/** Frame → host page */
export type FrameMessage =
  | { type: "animark:ready"; embedId: string }
  | { type: "animark:resize"; embedId: string; height: number }
  | { type: "animark:error"; embedId: string; status?: number; message?: string };

const EMBED_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const isEmbedId = (v: unknown): v is string => typeof v === "string" && EMBED_ID.test(v);
export const isEmbedTheme = (v: unknown): v is EmbedTheme => v === "light" || v === "dark" || v === "auto";
export const isEmbedLocale = (v: unknown): v is EmbedLocale => v === "en" || v === "zh-CN";
const isDsl = (v: unknown): v is string => typeof v === "string" && v.length <= MAX_DSL_LENGTH;

export function serializeMessage(message: HostMessage | FrameMessage): Record<string, unknown> {
  return { source: MESSAGE_SOURCE, ...message };
}

function envelope(data: unknown, embedId: string): Record<string, unknown> | null {
  if (typeof data !== "object" || data === null) return null;
  const m = data as Record<string, unknown>;
  return m.source === MESSAGE_SOURCE && isEmbedId(m.embedId) && m.embedId === embedId ? m : null;
}

/** Returns a rebuilt message (unknown fields dropped), or null when it is not a valid message for this instance. */
export function parseHostMessage(data: unknown, embedId: string): HostMessage | null {
  const m = envelope(data, embedId);
  if (!m) return null;
  switch (m.type) {
    case "animark:init": {
      if (m.dsl !== undefined && !isDsl(m.dsl)) return null;
      const message: HostMessage = { type: "animark:init", embedId };
      if (typeof m.dsl === "string") message.dsl = m.dsl;
      if (isEmbedTheme(m.theme)) message.theme = m.theme;
      if (typeof m.chaos === "boolean") message.chaos = m.chaos;
      if (typeof m.controls === "boolean") message.controls = m.controls;
      if (typeof m.autoPlay === "boolean") message.autoPlay = m.autoPlay;
      if (isEmbedLocale(m.locale)) message.locale = m.locale;
      return message;
    }
    case "animark:set-dsl":
      return isDsl(m.dsl) ? { type: m.type, embedId, dsl: m.dsl } : null;
    case "animark:set-theme":
      return isEmbedTheme(m.theme) ? { type: m.type, embedId, theme: m.theme } : null;
    case "animark:set-chaos":
      return typeof m.enabled === "boolean" ? { type: m.type, embedId, enabled: m.enabled } : null;
    default:
      return null;
  }
}

export function parseFrameMessage(data: unknown, embedId: string): FrameMessage | null {
  const m = envelope(data, embedId);
  if (!m) return null;
  if (m.type === "animark:ready") return { type: m.type, embedId };
  if (m.type === "animark:resize" && typeof m.height === "number" && Number.isFinite(m.height) && m.height > 0 && m.height <= MAX_FRAME_HEIGHT) {
    return { type: m.type, embedId, height: m.height };
  }
  if (m.type === "animark:error") {
    const message: FrameMessage = { type: "animark:error", embedId };
    if (typeof m.status === "number" && Number.isInteger(m.status) && m.status >= 100 && m.status <= 599) message.status = m.status;
    if (typeof m.message === "string") message.message = m.message.slice(0, 300);
    return message;
  }
  return null;
}
