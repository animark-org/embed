// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEmbedUrl, createAnimarkEmbed, detectDiagramType, supportsChaos } from "../src/index";
import { fromFrame, spyOnFrame } from "./helpers";

const pkgDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function mount(options = {}) {
  const container = document.body.appendChild(document.createElement("div"));
  const embed = createAnimarkEmbed(container, { lazy: false, ...options });
  return { container, embed, root: container.firstElementChild as HTMLElement, iframe: embed.iframe! };
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("Chaos Sim gating", () => {
  it("detects types and chaos support from the manifest catalog", () => {
    expect(detectDiagramType("sequence\na -> b")).toBe("sequence");
    expect(detectDiagramType("  Architecture {")).toBe("architecture");
    expect(detectDiagramType("nonsense")).toBeNull();
    expect(supportsChaos("sequence")).toBe(true);
    expect(supportsChaos("gantt")).toBe(false);
  });

  it("only passes chaos for supported inline types", () => {
    expect(new URL(buildEmbedUrl({ dsl: "gantt\nx", chaos: true }, "a")).searchParams.has("chaos")).toBe(false);
    expect(new URL(buildEmbedUrl({ dsl: "blastradius\nx", chaos: true }, "a")).searchParams.get("chaos")).toBe("1");
    expect(new URL(buildEmbedUrl({ template: "t", chaos: true }, "a")).searchParams.get("chaos")).toBe("1");
  });

  it("does not send set-chaos for unsupported types", () => {
    const { iframe, embed } = mount({ dsl: "gantt\nx" });
    const spy = spyOnFrame(iframe);
    fromFrame(iframe, { type: "animark:ready" });
    spy.mockClear();
    embed.setChaosMode(true);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("instance isolation and resize", () => {
  it("keeps two embeds independent", () => {
    const a = mount({ height: undefined });
    const b = mount();
    fromFrame(a.iframe, { type: "animark:resize", height: 700 });
    expect(a.root.style.height).toBe("700px");
    expect(b.root.style.height).toBe("480px");
    // a message carrying the other instance's id is rejected
    window.dispatchEvent(new MessageEvent("message", { data: { source: "animark", type: "animark:resize", embedId: b.embed.embedId, height: 900 }, origin: "https://www.animark.org", source: a.iframe.contentWindow }));
    expect(b.root.style.height).toBe("480px");
  });

  it("ignores sub-threshold height jitter", () => {
    const onResize = vi.fn();
    const { iframe } = mount({ onResize });
    fromFrame(iframe, { type: "animark:resize", height: 600 });
    fromFrame(iframe, { type: "animark:resize", height: 601 });
    expect(onResize).toHaveBeenCalledTimes(1);
  });
});

describe("error fallback", () => {
  it("shows a message and calls onError for frame errors, via textContent", () => {
    const onError = vi.fn();
    const { iframe, root } = mount({ onError });
    fromFrame(iframe, { type: "animark:error", status: 404 });
    expect(onError).toHaveBeenCalledWith({ code: "frame", status: 404, message: "This diagram was not found." });
    expect(root.querySelector("[data-animark-skeleton]")).toBeNull();
    fromFrame(iframe, { type: "animark:error", status: 429, message: "<img src=x onerror=alert(1)>" });
    const notice = root.querySelector("[data-animark-error]")!;
    expect(notice.querySelector("img")).toBeNull();
    expect(notice.getAttribute("role")).toBe("alert");
  });

  it("reports a timeout when the frame loads but never becomes ready", () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    const { iframe, root } = mount({ onError });
    iframe.dispatchEvent(new Event("load"));
    vi.advanceTimersByTime(10_000);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: "timeout" }));
    expect(root.querySelector("[data-animark-error]")).not.toBeNull();
  });

  it("survives a throwing onError and stays silent after destroy", () => {
    const onError = vi.fn(() => {
      throw new Error("host bug");
    });
    const { iframe, embed } = mount({ onError });
    expect(() => fromFrame(iframe, { type: "animark:error", status: 500 })).not.toThrow();
    embed.destroy();
    onError.mockClear();
    fromFrame(iframe, { type: "animark:error", status: 500 });
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("package metadata", () => {
  const pkg = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));
  it("is the v1.2.0 public package", () => {
    expect(pkg.name).toBe("@animark-org/embed");
    expect(pkg.version).toBe("1.2.0");
    expect(pkg.homepage).toBe("https://www.animark.org");
    expect(pkg.license).toBe("MIT");
    expect(pkg.files).toEqual(["dist", "README.md", "CHANGELOG.md", "LICENSE"]);
    expect(pkg.scripts["sync-catalog"]).toBeDefined();
    expect(pkg.scripts["check-catalog"]).toBeDefined();
    expect(pkg.scripts["check-catalog-live"]).toBeDefined();
  });
  it("puts types first in every export condition", () => {
    for (const [key, conditions] of Object.entries(pkg.exports as Record<string, unknown>)) {
      if (key === "./package.json") continue;
      for (const c of Object.values(conditions as Record<string, Record<string, string>>)) expect(Object.keys(c)[0]).toBe("types");
    }
  });
  it("changelog documents 1.1.0", () => {
    expect(readFileSync(path.join(pkgDir, "CHANGELOG.md"), "utf8")).toMatch(/## 1\.1\.0/);
  });
});
