// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAnimarkEmbed, type AnimarkEmbedOptions } from "../src/index";
import { fromFrame, spyOnFrame } from "./helpers";

function mount(options: AnimarkEmbedOptions = {}) {
  const container = document.body.appendChild(document.createElement("div"));
  const embed = createAnimarkEmbed(container, { lazy: false, ...options });
  const root = container.firstElementChild as HTMLElement;
  return { container, embed, root, iframe: embed.iframe! };
}

const types = (spy: ReturnType<typeof spyOnFrame>) => spy.mock.calls.map(([m]) => (m as { type: string }).type);

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("mounting", () => {
  it("creates a sandboxed, titled iframe with a skeleton", () => {
    const { iframe, root, embed } = mount({ dsl: "flowchart" });
    expect(root.getAttribute("data-animark-embed")).toBe(embed.embedId);
    expect(iframe.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    expect(iframe.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
    expect(iframe.title).toBe("Animark diagram");
    expect(root.querySelector("[data-animark-skeleton]")).not.toBeNull();
    expect(root.style.height).toBe("480px");
  });

  it("waits for the viewport when lazy", () => {
    let intersect: (entries: { isIntersecting: boolean }[]) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: typeof intersect) {
          intersect = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { embed, container } = mount({ lazy: true });
    expect(embed.iframe).toBeNull();
    intersect([{ isIntersecting: false }]);
    expect(container.querySelector("iframe")).toBeNull();
    intersect([{ isIntersecting: true }]);
    expect(container.querySelector("iframe")).toBe(embed.iframe);
    expect(disconnect).toHaveBeenCalled();
  });

  it("drops the skeleton if the frame loads but never reports ready", () => {
    vi.useFakeTimers();
    const { iframe, root } = mount();
    iframe.dispatchEvent(new Event("load"));
    vi.advanceTimersByTime(10_000);
    expect(root.querySelector("[data-animark-skeleton]")).toBeNull();
  });
});

describe("postMessage bridge", () => {
  it("sends init on ready, only to the frame's origin", () => {
    const onReady = vi.fn();
    const { iframe, root } = mount({ dsl: "flowchart", theme: "auto", controls: false, onReady });
    const spy = spyOnFrame(iframe);
    fromFrame(iframe, { type: "animark:ready" });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ source: "animark", type: "animark:init", dsl: "flowchart", theme: "auto", controls: false }), "https://www.animark.org");
    expect(onReady).toHaveBeenCalledOnce();
    expect(root.querySelector("[data-animark-skeleton]")).toBeNull();
  });

  it("switches theme, DSL and chaos; queued until ready, unchanged values skipped", () => {
    const { iframe, embed } = mount({ dsl: "a", theme: "light" });
    const spy = spyOnFrame(iframe);
    embed.setTheme("dark");
    expect(spy).not.toHaveBeenCalled();
    fromFrame(iframe, { type: "animark:ready" });
    expect(spy.mock.calls[0][0]).toMatchObject({ type: "animark:init", theme: "dark" });
    spy.mockClear();
    embed.setTheme("dark");
    embed.setDsl("a");
    expect(spy).not.toHaveBeenCalled();
    embed.setTheme("light");
    embed.setDsl("b");
    embed.setChaosMode(true);
    expect(types(spy)).toEqual(["animark:set-theme", "animark:set-dsl", "animark:set-chaos"]);
  });

  it("reloads a shared frame as an inline one on setDsl", () => {
    const { iframe, embed } = mount({ share: "s1" });
    embed.setDsl("flowchart");
    const q = new URL(iframe.src).searchParams;
    expect(q.get("mode")).toBe("inline");
    expect(q.has("share")).toBe(false);
  });

  it("follows the reported height, rounding up", () => {
    const onResize = vi.fn();
    const { iframe, root } = mount({ onResize });
    fromFrame(iframe, { type: "animark:resize", height: 612.4 });
    expect(root.style.height).toBe("613px");
    expect(onResize).toHaveBeenCalledWith(612.4);
  });

  it("keeps a fixed height but still reports resizes", () => {
    const onResize = vi.fn();
    const { iframe, root } = mount({ height: 300, onResize });
    fromFrame(iframe, { type: "animark:resize", height: 900 });
    expect(root.style.height).toBe("300px");
    expect(onResize).toHaveBeenCalledWith(900);
  });

  it("ignores foreign origins, windows, instances and bad heights", () => {
    const onResize = vi.fn();
    const { iframe, root } = mount({ onResize });
    fromFrame(iframe, { type: "animark:resize", height: 700 }, "https://evil.example");
    fromFrame(iframe, { type: "animark:resize", height: 700 }, undefined, window);
    fromFrame(iframe, { type: "animark:resize", height: 700, embedId: "other" });
    fromFrame(iframe, { type: "animark:resize", height: 1e9 });
    expect(onResize).not.toHaveBeenCalled();
    expect(root.style.height).toBe("480px");
  });

  it("uses the origin of a custom baseUrl", () => {
    const onResize = vi.fn();
    const { iframe } = mount({ baseUrl: "https://private.example/animark", onResize });
    fromFrame(iframe, { type: "animark:resize", height: 500 });
    expect(onResize).not.toHaveBeenCalled();
    fromFrame(iframe, { type: "animark:resize", height: 500 }, "https://private.example");
    expect(onResize).toHaveBeenCalledWith(500);
  });
});

describe("destroy", () => {
  it("removes the DOM and the message listener, and is idempotent", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const onResize = vi.fn();
    const { iframe, embed, container } = mount({ onResize });
    embed.destroy();
    embed.destroy();
    expect(container.childElementCount).toBe(0);
    expect(embed.iframe).toBeNull();
    expect(remove.mock.calls.filter(([type]) => type === "message")).toHaveLength(1);
    window.dispatchEvent(new MessageEvent("message", { data: {}, source: iframe.contentWindow }));
    expect(onResize).not.toHaveBeenCalled();
    remove.mockRestore();
  });
});
