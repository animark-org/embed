// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineAnimarkElement, ELEMENT_NAME, type AnimarkDiagramElement } from "../src/index";
import { fromFrame, spyOnFrame } from "./helpers";

// jsdom has no IntersectionObserver, so elements load immediately
function add(attributes: Record<string, string>) {
  const element = document.createElement(ELEMENT_NAME) as AnimarkDiagramElement;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  document.body.appendChild(element);
  return element;
}
const src = (element: Element) => new URL(element.querySelector("iframe")!.src);

afterEach(() => {
  document.body.innerHTML = "";
});

describe("<animark-diagram>", () => {
  it("is registered once on import", () => {
    expect(customElements.get(ELEMENT_NAME)).toBeDefined();
    expect(() => defineAnimarkElement()).not.toThrow();
  });

  it("maps attributes to the frame URL", () => {
    const element = add({ template: "t1", theme: "dark", chaos: "", controls: "false", autoplay: "0", "base-url": "https://private.example" });
    expect(src(element).origin).toBe("https://private.example");
    expect(Object.fromEntries(src(element).searchParams)).toMatchObject({ template: "t1", theme: "dark", chaos: "1", controls: "0", autoplay: "0" });
  });

  it("forwards live attribute changes and emits animark:resize", () => {
    const element = add({ dsl: "a" });
    const iframe = element.querySelector("iframe")!;
    const spy = spyOnFrame(iframe);
    const resized = vi.fn();
    document.body.addEventListener("animark:resize", resized);
    fromFrame(iframe, { type: "animark:ready" });
    spy.mockClear();
    element.setAttribute("theme", "dark");
    element.setAttribute("dsl", "b");
    element.setAttribute("chaos", "");
    expect(spy.mock.calls.map(([m]) => (m as { type: string }).type)).toEqual(["animark:set-theme", "animark:set-dsl", "animark:set-chaos"]);
    fromFrame(iframe, { type: "animark:resize", height: 400 });
    expect((resized.mock.calls[0][0] as CustomEvent).detail).toEqual({ height: 400 });
    expect(element.querySelector("iframe")).toBe(iframe);
  });

  it("recreates the frame for URL-shaping attributes and cleans up on removal", () => {
    const element = add({ template: "t1" });
    const first = element.querySelector("iframe");
    element.setAttribute("template", "t2");
    expect(element.querySelector("iframe")).not.toBe(first);
    expect(element.querySelectorAll("iframe")).toHaveLength(1);
    element.remove();
    expect(element.childElementCount).toBe(0);
  });
});
