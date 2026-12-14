// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, h, nextTick, ref } from "vue";
import { AnimarkDiagram as ReactDiagram } from "../src/react";
import { AnimarkDiagram as VueDiagram } from "../src/vue";
import { fromFrame, spyOnFrame } from "./helpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const host = () => document.body.appendChild(document.createElement("div"));
const sent = (spy: ReturnType<typeof spyOnFrame>) => spy.mock.calls.map(([m]) => m as Record<string, unknown>);

afterEach(() => {
  document.body.innerHTML = "";
});

describe("React <AnimarkDiagram>", () => {
  it("updates live props in place, recreates for shape props, cleans up on unmount", () => {
    const container = host();
    const root = createRoot(container);
    const onResize = vi.fn();
    act(() => root.render(createElement(ReactDiagram, { dsl: "a", theme: "light", lazy: false })));
    const iframe = container.querySelector("iframe")!;
    const spy = spyOnFrame(iframe);
    fromFrame(iframe, { type: "animark:ready" });
    spy.mockClear();

    act(() => root.render(createElement(ReactDiagram, { dsl: "b", theme: "dark", lazy: false, onResize })));
    expect(container.querySelector("iframe")).toBe(iframe);
    expect(sent(spy)).toEqual([expect.objectContaining({ type: "animark:set-dsl", dsl: "b" }), expect.objectContaining({ type: "animark:set-theme", theme: "dark" })]);
    fromFrame(iframe, { type: "animark:resize", height: 321 });
    expect(onResize).toHaveBeenCalledWith(321);

    act(() => root.render(createElement(ReactDiagram, { dsl: "b", theme: "dark", lazy: false, height: 200 })));
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(container.querySelector("iframe")).not.toBe(iframe);

    act(() => root.unmount());
    expect(container.querySelector("iframe")).toBeNull();
  });
});

describe("Vue <AnimarkDiagram>", () => {
  it("updates live props in place, emits events, cleans up on unmount", async () => {
    const container = host();
    const theme = ref<"light" | "dark">("light");
    const onResize = vi.fn();
    const app = createApp({ render: () => h(VueDiagram, { dsl: "a", theme: theme.value, lazy: false, onResize }) });
    app.mount(container);
    const iframe = container.querySelector("iframe")!;
    // Unset Boolean props must not turn into "controls off"
    expect(new URL(iframe.src).searchParams.has("controls")).toBe(false);
    const spy = spyOnFrame(iframe);
    fromFrame(iframe, { type: "animark:ready" });
    spy.mockClear();

    theme.value = "dark";
    await nextTick();
    expect(sent(spy)).toEqual([expect.objectContaining({ type: "animark:set-theme", theme: "dark" })]);
    fromFrame(iframe, { type: "animark:resize", height: 222 });
    expect(onResize).toHaveBeenCalledWith(222);

    app.unmount();
    expect(container.querySelector("iframe")).toBeNull();
  });
});
