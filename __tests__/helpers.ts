import { vi } from "vitest";
import { DEFAULT_BASE_URL } from "../src/index";

/** Records what the SDK posts into the frame */
export function spyOnFrame(iframe: HTMLIFrameElement) {
  return vi.spyOn(iframe.contentWindow!, "postMessage").mockImplementation(() => {});
}

/** A message as the /embed page would send it */
export function fromFrame(iframe: HTMLIFrameElement, data: Record<string, unknown>, origin = DEFAULT_BASE_URL, source: Window | null = iframe.contentWindow) {
  const embedId = new URL(iframe.src).searchParams.get("embedId");
  window.dispatchEvent(new MessageEvent("message", { data: { source: "animark", embedId, ...data }, origin, source }));
}
