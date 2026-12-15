import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as catalog from "../src/catalog.generated";

const pkg = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.resolve(process.env.ANIMARK_WEB_DIR ?? path.join(pkg, "..", "animark-web"));
const manifestPath = path.join(web, "src", "diagrams", "diagrams-manifest.json");

describe("generated catalog", () => {
  it("has the expected shape", () => {
    expect(catalog.DIAGRAM_TYPES).toHaveLength(40);
    expect(catalog.PIN_CURVED_TYPES).toHaveLength(5);
    expect(catalog.PIN_ORTHOGONAL_TYPES).toHaveLength(11);
    expect(catalog.PIN_SUPPORTED_TYPES).toHaveLength(16);
    expect(catalog.CHAOS_GRAPH_TYPES).toHaveLength(16);
    expect(catalog.CHAOS_SEQUENCE_TYPES).toEqual(["sequence"]);
    expect(catalog.CHAOS_SUPPORTED_TYPES).toHaveLength(17);
    for (const list of Object.values(catalog)) expect(list).toEqual([...list].sort());
    for (const type of catalog.CHAOS_SUPPORTED_TYPES) expect(catalog.DIAGRAM_TYPES).toContain(type);
  });

  it("is committed without a timestamp", () => {
    expect(readFileSync(path.join(pkg, "src", "catalog.generated.ts"), "utf8")).not.toMatch(/\b20\d\d-\d\d-\d\d/);
  });

  // Skipped on a standalone CI checkout where animark-web is not next to this repo
  it.skipIf(!existsSync(manifestPath))("matches animark-web (check-catalog)", () => {
    expect(() => execFileSync(process.execPath, [path.join(pkg, "scripts", "sync-catalog.mjs"), "--check"], { stdio: "pipe", env: { ...process.env, ANIMARK_WEB_DIR: web } })).not.toThrow();
  });

  it("sync script fails loudly without a manifest", () => {
    expect(() => execFileSync(process.execPath, [path.join(pkg, "scripts", "sync-catalog.mjs"), "--check"], { stdio: "pipe", env: { ...process.env, ANIMARK_WEB_DIR: path.join(pkg, "nope") } })).toThrow();
  });
});
