/**
 * Commands tests
 * Tests for batch/sequence behavior, sync and async
 */

import { describe, it, expect } from "bun:test";
import {
  batch,
  sequence,
  isBatch,
  isSequence,
  after,
  every,
  tick,
} from "../src/commands";
import type { Cmd, Msg } from "../src/types";

type TestMsg =
  | { type: "a"; value: number }
  | { type: "b"; value: number }
  | { type: "c"; value: number }
  | { type: "batch"; commands: Cmd<TestMsg>[] }
  | { type: "sequence"; commands: Cmd<TestMsg>[] };

describe("batch", () => {
  it("returns null for empty array", () => {
    const result = batch<TestMsg>();
    expect(result).toBeNull();
  });

  it("returns null for all-null commands", () => {
    const result = batch<TestMsg>(null, null, null);
    expect(result).toBeNull();
  });

  it("returns single command unwrapped", () => {
    const cmd = () => ({ type: "a" as const, value: 1 });
    const result = batch<TestMsg>(cmd);
    expect(result).toBe(cmd);
  });

  it("returns BatchMsg for multiple commands", () => {
    const cmd1 = () => ({ type: "a" as const, value: 1 });
    const cmd2 = () => ({ type: "b" as const, value: 2 });

    const result = batch<TestMsg>(cmd1, cmd2);
    expect(result).not.toBeNull();

    const msg = result!();
    expect(isBatch(msg)).toBe(true);
  });

  it("filters out null commands", () => {
    const cmd1 = () => ({ type: "a" as const, value: 1 });
    const cmd2 = () => ({ type: "b" as const, value: 2 });

    const result = batch<TestMsg>(cmd1, null, cmd2, null);
    expect(result).not.toBeNull();

    const msg = result!();
    if (isBatch(msg)) {
      expect(msg.commands).toHaveLength(2);
    }
  });

  it("preserves command order", () => {
    const cmd1 = () => ({ type: "a" as const, value: 1 });
    const cmd2 = () => ({ type: "b" as const, value: 2 });
    const cmd3 = () => ({ type: "c" as const, value: 3 });

    const result = batch<TestMsg>(cmd1, cmd2, cmd3);
    const msg = result!();

    if (isBatch(msg)) {
      expect(msg.commands[0]!()).toEqual({ type: "a", value: 1 });
      expect(msg.commands[1]!()).toEqual({ type: "b", value: 2 });
      expect(msg.commands[2]!()).toEqual({ type: "c", value: 3 });
    }
  });
});

describe("sequence", () => {
  it("returns null for empty array", () => {
    const result = sequence<TestMsg>();
    expect(result).toBeNull();
  });

  it("returns single command unwrapped", () => {
    const cmd = () => ({ type: "a" as const, value: 1 });
    const result = sequence<TestMsg>(cmd);
    expect(result).toBe(cmd);
  });

  it("returns SequenceMsg for multiple commands", () => {
    const cmd1 = () => ({ type: "a" as const, value: 1 });
    const cmd2 = () => ({ type: "b" as const, value: 2 });

    const result = sequence<TestMsg>(cmd1, cmd2);
    expect(result).not.toBeNull();

    const msg = result!();
    expect(isSequence(msg)).toBe(true);
  });

  it("preserves command order for sequential execution", () => {
    const cmd1 = () => ({ type: "a" as const, value: 1 });
    const cmd2 = () => ({ type: "b" as const, value: 2 });
    const cmd3 = () => ({ type: "c" as const, value: 3 });

    const result = sequence<TestMsg>(cmd1, cmd2, cmd3);
    const msg = result!();

    if (isSequence(msg)) {
      expect(msg.commands).toHaveLength(3);
      expect(msg.commands[0]!()).toEqual({ type: "a", value: 1 });
      expect(msg.commands[1]!()).toEqual({ type: "b", value: 2 });
      expect(msg.commands[2]!()).toEqual({ type: "c", value: 3 });
    }
  });
});

describe("isBatch / isSequence", () => {
  it("isBatch returns true for batch messages", () => {
    const msg = { type: "batch", commands: [] };
    expect(isBatch(msg)).toBe(true);
  });

  it("isBatch returns false for non-batch messages", () => {
    expect(isBatch({ type: "other" })).toBe(false);
    expect(isBatch(null)).toBe(false);
    expect(isBatch(undefined)).toBe(false);
    expect(isBatch({ type: "sequence", commands: [] })).toBe(false);
  });

  it("isSequence returns true for sequence messages", () => {
    const msg = { type: "sequence", commands: [] };
    expect(isSequence(msg)).toBe(true);
  });

  it("isSequence returns false for non-sequence messages", () => {
    expect(isSequence({ type: "other" })).toBe(false);
    expect(isSequence(null)).toBe(false);
    expect(isSequence({ type: "batch", commands: [] })).toBe(false);
  });
});

describe("async commands", () => {
  describe("after", () => {
    it("returns a command function", () => {
      const cmd = after(10, () => ({ type: "timeout" }));
      expect(typeof cmd).toBe("function");
    });

    it("resolves after delay", async () => {
      const start = Date.now();
      const cmd = after(50, (time) => ({ type: "done", time }));

      const result = await cmd!();
      const elapsed = Date.now() - start;

      expect(elapsed).toBeGreaterThanOrEqual(45); // Allow some variance
      expect(result).toHaveProperty("type", "done");
      expect(result).toHaveProperty("time");
    });

    it("passes current time to callback", async () => {
      const cmd = after(10, (time) => ({ type: "tick", time }));
      const result = await cmd!();

      expect(result!.time).toBeInstanceOf(Date);
      // Time should be recent (within last second)
      expect(Date.now() - result!.time.getTime()).toBeLessThan(1000);
    });
  });

  describe("every", () => {
    it("returns a command function", () => {
      const cmd = every(100, () => ({ type: "tick" }));
      expect(typeof cmd).toBe("function");
    });

    it("aligns to interval boundaries", async () => {
      const interval = 100;
      const cmd = every(interval, (time) => ({ type: "tick", time }));

      const result = await cmd!();

      // The result time should be approximately aligned to interval
      const ms = result!.time.getTime();
      const offset = ms % interval;
      // Allow some variance for execution time
      expect(offset).toBeLessThan(20);
    });
  });

  describe("tick (deprecated)", () => {
    it("returns a command function", () => {
      const cmd = tick(10, () => ({ type: "tick" }));
      expect(typeof cmd).toBe("function");
    });

    it("resolves after delay (now async)", async () => {
      const start = Date.now();
      const cmd = tick(50, (time) => ({ type: "done", time }));

      const result = await cmd!();
      const elapsed = Date.now() - start;

      expect(elapsed).toBeGreaterThanOrEqual(45);
      expect(result).toHaveProperty("type", "done");
    });
  });
});

describe("command type compatibility", () => {
  it("sync command is valid Cmd", () => {
    const cmd: Cmd<{ type: "test" }> = () => ({ type: "test" });
    expect(cmd).not.toBeNull();
    expect(cmd!()).toEqual({ type: "test" });
  });

  it("async command is valid Cmd", () => {
    const cmd: Cmd<{ type: "test" }> = async () => ({ type: "test" });
    expect(cmd).not.toBeNull();
  });

  it("null is valid Cmd", () => {
    const cmd: Cmd<{ type: "test" }> = null;
    expect(cmd).toBeNull();
  });

  it("command returning null is valid", () => {
    const cmd: Cmd<{ type: "test" }> = () => null;
    expect(cmd!()).toBeNull();
  });

  it("async command returning null is valid", async () => {
    const cmd: Cmd<{ type: "test" }> = async () => null;
    expect(await cmd!()).toBeNull();
  });
});
