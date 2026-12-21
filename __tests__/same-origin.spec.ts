// @vitest-environment jsdom
import { createElement, act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, h } from "vue";
import { baseUrlProblem, createAnimarkEmbed, defineAnimarkElement } from "../src/index";
import { AnimarkDiagram as ReactDiagram } from "../src/react";
import { AnimarkDiagram as VueDiagram } from "../src/vue";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom's default page is http://localhost:3000/
const HOST = "http://localhost:3000/docs/page";

afterEach(() => {
  document.body.innerHTML = "";
});

// One row per case in docs/ALIGN_AUDIT.md section 6
const cases: { name: string; baseUrl: string | undefined; host: string; expected: "same-origin" | "config" | null }[] = [
  { name: "same protocol, host and port", baseUrl: "https://a.com/animark", host: "https://a.com/x", expected: "same-origin" },
  { name: "explicit default port is normalised", baseUrl: "https://a.com:443", host: "https://a.com/x", expected: "same-origin" },
  { name: "http vs https on the same host", baseUrl: "http://a.com", host: "https://a.com/x", expected: null },
  { name: "different port", baseUrl: "http://localhost:3001", host: "http://localhost:3000/x", expected: null },
  { name: "sibling subdomain", baseUrl: "https://www.a.com", host: "https://docs.a.com/x", expected: null },
  { name: "apex vs www", baseUrl: "https://www.a.com", host: "https://a.com/x", expected: null },
  { name: "local dev: self-hosted on the same dev server", baseUrl: "http://localhost:3000", host: "http://localhost:3000/x", expected: "same-origin" },
  { name: "localhost vs 127.0.0.1", baseUrl: "http://127.0.0.1:3000", host: "http://localhost:3000/x", expected: null },
  { name: "localhost vs [::1]", baseUrl: "http://[::1]:3000", host: "http://localhost:3000/x", expected: null },
  { name: "relative baseUrl /", baseUrl: "/", host: "https://a.com/x/y", expected: "same-origin" },
  { name: "relative baseUrl ./sub", baseUrl: "./sub", host: "https://a.com/x/y", expected: "same-origin" },
  { name: "default baseUrl on another site", baseUrl: undefined, host: "https://blog.example.com/x", expected: null },
  { name: "default baseUrl on www.animark.org itself", baseUrl: undefined, host: "https://www.animark.org/docs", expected: "same-origin" },
  { name: "baseUrl with credentials", baseUrl: "https://u:p@embed.example.com", host: "https://a.com/x", expected: "config" },
];

describe("baseUrlProblem", () => {
  it.each(cases)("$name", ({ baseUrl, host, expected }) => {
    expect(baseUrlProblem(baseUrl, host, new URL(host).origin)?.code ?? null).toBe(expected);
  });

  it("an opaque host origin (file:, sandboxed, srcdoc) never matches", () => {
    expect(baseUrlProblem("https://a.com", "file:///tmp/x.html", "null")).toBeNull();
    expect(baseUrlProblem("https://a.com", "about:srcdoc", "null")).toBeNull();
  });

  it("explains why and how to fix it", () => {
    const message = baseUrlProblem("http://localhost:3000", HOST, "http://localhost:3000")!.message;
    expect(message).toMatch(/same origin/);
    expect(message).toMatch(/sandbox/);
    expect(message).toMatch(/different port/);
  });
});

describe("createAnimarkEmbed with a same-origin baseUrl", () => {
  it("creates no iframe, calls onError once and shows the message in place", () => {
    const onError = vi.fn();
    const container = document.body.appendChild(document.createElement("div"));
    const embed = createAnimarkEmbed(container, { dsl: "flowchart", baseUrl: "http://localhost:3000", lazy: false, onError });
    expect(container.querySelector("iframe")).toBeNull();
    expect(embed.iframe).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toMatchObject({ code: "same-origin", message: expect.stringContaining("same origin") });
    const notice = container.querySelector("[data-animark-error]")!;
    expect(notice.getAttribute("role")).toBe("alert");
    expect(notice.textContent).toBe(onError.mock.calls[0][0].message);
    expect(container.querySelector("[data-animark-skeleton]")).toBeNull();
  });

  it("stays inert: lazy mode never loads, and setters do not create a frame", () => {
    const container = document.body.appendChild(document.createElement("div"));
    const embed = createAnimarkEmbed(container, { share: "s", baseUrl: "/", onError: () => {} });
    embed.setDsl("flowchart");
    embed.setTheme("dark");
    embed.setChaosMode(true);
    expect(container.querySelector("iframe")).toBeNull();
    embed.destroy();
    expect(container.querySelector("[data-animark-embed]")).toBeNull();
  });

  it("a callback that throws does not break creation", () => {
    const container = document.body.appendChild(document.createElement("div"));
    expect(() =>
      createAnimarkEmbed(container, { baseUrl: "http://localhost:3000", onError: () => { throw new Error("host bug"); } }),
    ).not.toThrow();
  });

  it("rejects baseUrl credentials with code config and no iframe", () => {
    const onError = vi.fn();
    const container = document.body.appendChild(document.createElement("div"));
    createAnimarkEmbed(container, { baseUrl: "https://u:p@embed.example.com", lazy: false, onError });
    expect(container.querySelector("iframe")).toBeNull();
    expect(onError.mock.calls[0][0].code).toBe("config");
  });

  it("still loads a different origin", () => {
    const container = document.body.appendChild(document.createElement("div"));
    createAnimarkEmbed(container, { baseUrl: "http://localhost:3001", lazy: false });
    expect(container.querySelector("iframe")).not.toBeNull();
  });
});

describe("same-origin rejection in the wrappers", () => {
  it("<animark-diagram> fires animark:error and renders no iframe", () => {
    defineAnimarkElement();
    const el = document.createElement("animark-diagram");
    el.setAttribute("base-url", "http://localhost:3000");
    el.setAttribute("dsl", "flowchart");
    const onError = vi.fn();
    el.addEventListener("animark:error", (e) => onError((e as CustomEvent).detail));
    document.body.appendChild(el);
    expect(el.querySelector("iframe")).toBeNull();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: "same-origin" }));
    expect(el.querySelector("[data-animark-error]")?.textContent).toMatch(/same origin/);
  });

  it("React", () => {
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    const onError = vi.fn();
    act(() => root.render(createElement(ReactDiagram, { dsl: "flowchart", baseUrl: "http://localhost:3000", lazy: false, onError })));
    expect(container.querySelector("iframe")).toBeNull();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: "same-origin" }));
    expect(container.querySelector("[data-animark-error]")).not.toBeNull();
    act(() => root.unmount());
  });

  it("Vue", () => {
    const container = document.body.appendChild(document.createElement("div"));
    const onError = vi.fn();
    const app = createApp({ render: () => h(VueDiagram, { dsl: "flowchart", baseUrl: "http://localhost:3000", lazy: false, onError }) });
    app.mount(container);
    expect(container.querySelector("iframe")).toBeNull();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: "same-origin" }));
    expect(container.querySelector("[data-animark-error]")).not.toBeNull();
    app.unmount();
  });
});
