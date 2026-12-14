// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildEmbedUrl, DEFAULT_BASE_URL } from "../src/index";

const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe("buildEmbedUrl", () => {
  it("defaults to the hosted inline frame", () => {
    const url = new URL(buildEmbedUrl({}, "am-1"));
    expect(url.origin + url.pathname).toBe(`${DEFAULT_BASE_URL}/embed`);
    expect(params(url.href)).toEqual({ mode: "inline", embedId: "am-1" });
  });

  it("serializes every setting", () => {
    expect(params(buildEmbedUrl({ template: "t1", theme: "dark", chaos: true, controls: false, autoPlay: false }, "am-1"))).toEqual({
      template: "t1",
      embedId: "am-1",
      theme: "dark",
      chaos: "1",
      controls: "0",
      autoplay: "0",
    });
  });

  it("prefers share over template and never puts the DSL in the URL", () => {
    expect(params(buildEmbedUrl({ share: "s1", template: "t1", dsl: "flowchart" }, "am-1"))).toEqual({ share: "s1", embedId: "am-1" });
    expect(buildEmbedUrl({ dsl: "secret" }, "am-1")).not.toContain("secret");
  });

  it("keeps a base path prefix and drops its query and hash", () => {
    const url = buildEmbedUrl({ baseUrl: "https://docs.example.com/animark/?x=1#y" }, "am-1");
    expect(url.startsWith("https://docs.example.com/animark/embed?")).toBe(true);
    expect(url).not.toContain("x=1");
  });

  it("rejects non-http protocols", () => {
    for (const baseUrl of ["javascript:alert(1)", "data:text/html,x", "file:///tmp/"]) {
      expect(() => buildEmbedUrl({ baseUrl }, "am-1")).toThrow(/protocol/);
    }
  });
});
