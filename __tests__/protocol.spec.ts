import { describe, expect, it } from "vitest";
import { MAX_DSL_LENGTH, parseFrameMessage, parseHostMessage, serializeMessage } from "../src/protocol";

describe("postMessage envelope", () => {
  it("round-trips host and frame messages", () => {
    const init = { type: "animark:init", embedId: "a1", dsl: "flowchart", theme: "auto", chaos: true, controls: false, autoPlay: false } as const;
    expect(parseHostMessage(structuredClone(serializeMessage(init)), "a1")).toEqual(init);
    const resize = { type: "animark:resize", embedId: "a1", height: 420 } as const;
    expect(parseFrameMessage(serializeMessage(resize), "a1")).toEqual(resize);
  });

  it("isolates instances by embedId", () => {
    const message = serializeMessage({ type: "animark:set-dsl", embedId: "first", dsl: "flowchart" });
    expect(parseHostMessage(message, "second")).toBeNull();
    expect(parseFrameMessage(serializeMessage({ type: "animark:ready", embedId: "first" }), "second")).toBeNull();
  });

  it("rejects foreign, malformed and oversized data", () => {
    for (const data of [null, "animark:init", 1, {}, { type: "animark:init", embedId: "a" }, { source: "other", type: "animark:init", embedId: "a" }]) {
      expect(parseHostMessage(data, "a")).toBeNull();
    }
    const base = { source: "animark", embedId: "a" };
    expect(parseHostMessage({ ...base, type: "animark:set-dsl", dsl: 1 }, "a")).toBeNull();
    expect(parseHostMessage({ ...base, type: "animark:set-dsl", dsl: "x".repeat(MAX_DSL_LENGTH + 1) }, "a")).toBeNull();
    expect(parseHostMessage({ ...base, type: "animark:init", dsl: {} }, "a")).toBeNull();
    expect(parseHostMessage({ ...base, type: "animark:set-theme", theme: "blue" }, "a")).toBeNull();
    expect(parseHostMessage({ ...base, type: "animark:set-chaos", enabled: "yes" }, "a")).toBeNull();
    expect(parseHostMessage({ ...base, type: "animark:resize", height: 1 }, "a")).toBeNull();
    for (const height of [0, -1, NaN, Infinity, 1e9, "400"]) expect(parseFrameMessage({ ...base, type: "animark:resize", height }, "a")).toBeNull();
  });

  it("drops unknown fields and invalid optional settings", () => {
    expect(parseHostMessage({ source: "animark", embedId: "a", type: "animark:init", theme: "neon", chaos: 1, extra: "x" }, "a")).toEqual({ type: "animark:init", embedId: "a" });
  });
});

describe("animark:error frame message", () => {
  it("accepts a valid status and truncates the message", () => {
    expect(parseFrameMessage({ source: "animark", embedId: "a", type: "animark:error", status: 403, message: "x".repeat(500) }, "a")).toEqual({ type: "animark:error", embedId: "a", status: 403, message: "x".repeat(300) });
    expect(parseFrameMessage({ source: "animark", embedId: "a", type: "animark:error", status: "oops" }, "a")).toEqual({ type: "animark:error", embedId: "a" });
  });
});
