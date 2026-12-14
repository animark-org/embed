// Builds dist/ from the current sources, then checks its size and that nothing proprietary or private leaked into it.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";

const pkg = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(pkg, "dist");
const read = (file: string) => readFileSync(path.join(dist, file), "utf8");

beforeAll(() => {
  execFileSync(process.execPath, [path.join(pkg, "build.mjs")], { stdio: "pipe" });
}, 60_000);

describe("dist/", () => {
  it("ships every exported file", () => {
    const manifest = JSON.parse(readFileSync(path.join(pkg, "package.json"), "utf8")) as { exports: Record<string, Record<string, { types: string; default: string }>> };
    const files = new Set(readdirSync(dist).map((f) => `./dist/${f}`));
    for (const [subpath, conditions] of Object.entries(manifest.exports)) {
      if (subpath === "./package.json") continue;
      for (const { types, default: entry } of Object.values(conditions)) {
        expect(files).toContain(types);
        expect(files).toContain(entry);
      }
    }
  });

  it("core entry stays under 15KB gzipped", () => {
    for (const file of ["index.js", "index.cjs", "animark-embed.global.js"]) expect(gzipSync(read(file)).length).toBeLessThan(15 * 1024);
  });

  it("contains no engine code, e-mail addresses or secrets", () => {
    for (const file of readdirSync(dist)) {
      const text = read(file);
      expect(text, file).not.toMatch(/src\/(core|diagrams)\/|AnimarkEngine|RendererOrchestrator|TimelineCommander/);
      expect(text, file).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/);
      expect(text, file).not.toMatch(/amk_live_|sk_live_|sk-ant-|ghp_|github_pat_|AKIA[0-9A-Z]{8}|-----BEGIN|SUPABASE|\/Users\//);
    }
  });

  it("react and vue entries reuse the core entry", () => {
    expect(read("react.js")).toContain('from"./index.js"');
    expect(read("react.js").startsWith('"use client";')).toBe(true);
    expect(read("vue.js")).toContain('from"./index.js"');
    expect(read("vue.cjs")).toContain('require("./index.cjs")');
  });

  it("imports on the server, where there is no DOM", async () => {
    const core = (await import(pathToFileURL(path.join(dist, "index.js")).href)) as { createAnimarkEmbed: unknown };
    expect(core.createAnimarkEmbed).toBeTypeOf("function");
  });
});
