// @vitest-environment jsdom
import { createElement, act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, h, nextTick, ref } from "vue";
import { buildEmbedUrl, createAnimarkEmbed, defineAnimarkElement } from "../src/index";
import { parseHostMessage } from "../src/protocol";
import { AnimarkDiagram as ReactDiagram } from "../src/react";
import { remarkAnimarkEmbed } from "../src/remark";
import { AnimarkDiagram as VueDiagram } from "../src/vue";
import { fromFrame, spyOnFrame } from "./helpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

const locale = (iframe: HTMLIFrameElement) => new URL(iframe.src).searchParams.get("locale");

describe("locale", () => {
  it("is left out of URL and init when not set", () => {
    expect(new URL(buildEmbedUrl({ dsl: "x" }, "a")).searchParams.has("locale")).toBe(false);
    const container = document.body.appendChild(document.createElement("div"));
    const embed = createAnimarkEmbed(container, { dsl: "flowchart", lazy: false });
    const spy = spyOnFrame(embed.iframe!);
    fromFrame(embed.iframe!, { type: "animark:ready" });
    expect((spy.mock.calls[0][0] as Record<string, unknown>).locale).toBeUndefined();
  });

  it("goes into the URL and the init message", () => {
    expect(new URL(buildEmbedUrl({ locale: "zh-CN" }, "a")).searchParams.get("locale")).toBe("zh-CN");
    const container = document.body.appendChild(document.createElement("div"));
    const embed = createAnimarkEmbed(container, { dsl: "flowchart", locale: "en", lazy: false });
    const spy = spyOnFrame(embed.iframe!);
    fromFrame(embed.iframe!, { type: "animark:ready" });
    expect(spy.mock.calls[0][0]).toMatchObject({ type: "animark:init", locale: "en" });
  });

  it("ignores values the frame does not support", () => {
    expect(new URL(buildEmbedUrl({ locale: "fr" as never }, "a")).searchParams.has("locale")).toBe(false);
  });

  it("protocol keeps only valid locales", () => {
    const base = { source: "animark", embedId: "a", type: "animark:init" };
    expect(parseHostMessage({ ...base, locale: "zh-CN" }, "a")).toEqual({ type: "animark:init", embedId: "a", locale: "zh-CN" });
    expect(parseHostMessage({ ...base, locale: "klingon" }, "a")).toEqual({ type: "animark:init", embedId: "a" });
  });

  it("<animark-diagram locale>: valid value is used, invalid dropped, a change reloads", () => {
    defineAnimarkElement();
    const el = document.createElement("animark-diagram");
    el.setAttribute("dsl", "flowchart");
    el.setAttribute("locale", "zh-CN");
    el.setAttribute("lazy", "false");
    document.body.appendChild(el);
    // lazy has no attribute: IntersectionObserver is absent in jsdom, so the frame loads at once
    expect(locale(el.querySelector("iframe")!)).toBe("zh-CN");
    el.setAttribute("locale", "en");
    expect(locale(el.querySelector("iframe")!)).toBe("en");
    el.setAttribute("locale", "xx");
    expect(el.querySelector("iframe")!.src).not.toContain("locale=");
  });

  it("React and Vue pass it through and reload on change", async () => {
    const c1 = document.body.appendChild(document.createElement("div"));
    const root = createRoot(c1);
    act(() => root.render(createElement(ReactDiagram, { dsl: "a", locale: "zh-CN", lazy: false })));
    expect(locale(c1.querySelector("iframe")!)).toBe("zh-CN");
    act(() => root.render(createElement(ReactDiagram, { dsl: "a", locale: "en", lazy: false })));
    expect(locale(c1.querySelector("iframe")!)).toBe("en");
    act(() => root.unmount());

    const c2 = document.body.appendChild(document.createElement("div"));
    const value = ref<"en" | "zh-CN">("zh-CN");
    const app = createApp({ render: () => h(VueDiagram, { dsl: "a", locale: value.value, lazy: false }) });
    app.mount(c2);
    expect(locale(c2.querySelector("iframe")!)).toBe("zh-CN");
    value.value = "en";
    await nextTick();
    expect(locale(c2.querySelector("iframe")!)).toBe("en");
    app.unmount();
  });

  it("remark plugin emits the attribute only when set", () => {
    const tree = (options = {}) => {
      const t = { type: "root", children: [{ type: "code", lang: "animark", value: "flowchart" }] };
      remarkAnimarkEmbed({ format: "html", ...options })(t);
      return (t.children[0] as { value: string }).value;
    };
    expect(tree({ locale: "zh-CN" })).toContain('locale="zh-CN"');
    expect(tree()).not.toContain("locale");
  });
});

describe("error texts follow what /embed really sends", () => {
  it("maps 404, 429 and 503; unknown statuses fall back to the generic text", () => {
    const run = (status: number) => {
      const container = document.body.appendChild(document.createElement("div"));
      const embed = createAnimarkEmbed(container, { dsl: "x", lazy: false });
      fromFrame(embed.iframe!, { type: "animark:error", status });
      return container.querySelector("[data-animark-error]")!.textContent;
    };
    expect(run(503)).toMatch(/temporarily unavailable/);
    expect(run(404)).toMatch(/not found/);
    expect(run(429)).toMatch(/Too many/);
    expect(run(403)).toBe("This diagram could not be loaded.");
  });
});
