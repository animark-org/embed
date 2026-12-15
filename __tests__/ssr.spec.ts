// Runs in the node environment: no window, document or HTMLElement
import { describe, expect, it } from "vitest";

describe("server-side import", () => {
  it("imports every entry without touching DOM globals", async () => {
    expect(typeof window).toBe("undefined");
    const core = await import("../src/index");
    await import("../src/remark");
    await import("../src/protocol");
    expect(core.DIAGRAM_TYPES).toHaveLength(40);
    expect(() => core.defineAnimarkElement()).not.toThrow();
  });
});
