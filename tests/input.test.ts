/**
 * Input parsing tests
 * Tests for chunk boundaries and multiple sequences per buffer
 */

import { describe, it, expect, beforeEach } from "bun:test";
import { parseInput, InputBuffer } from "../src/input";

describe("parseInput", () => {
  describe("single key parsing", () => {
    it("parses regular characters", () => {
      const msg = parseInput(Buffer.from("a"));
      expect(msg).toEqual({
        type: "key",
        key: "a",
        ctrl: false,
        alt: false,
        shift: false,
      });
    });

    it("parses uppercase as shifted", () => {
      const msg = parseInput(Buffer.from("A"));
      expect(msg).toEqual({
        type: "key",
        key: "A",
        ctrl: false,
        alt: false,
        shift: true,
      });
    });

    it("parses ctrl+c", () => {
      const msg = parseInput(Buffer.from([3]));
      expect(msg).toEqual({
        type: "key",
        key: "c",
        ctrl: true,
        alt: false,
        shift: false,
      });
    });

    it("parses enter", () => {
      const msg = parseInput(Buffer.from([13]));
      expect(msg).toEqual({
        type: "key",
        key: "enter",
        ctrl: false,
        alt: false,
        shift: false,
      });
    });

    it("parses escape", () => {
      const msg = parseInput(Buffer.from([27]));
      expect(msg).toEqual({
        type: "key",
        key: "escape",
        ctrl: false,
        alt: false,
        shift: false,
      });
    });

    it("parses backspace", () => {
      const msg = parseInput(Buffer.from([127]));
      expect(msg).toEqual({
        type: "key",
        key: "backspace",
        ctrl: false,
        alt: false,
        shift: false,
      });
    });
  });

  describe("arrow keys", () => {
    it("parses up arrow", () => {
      const msg = parseInput(Buffer.from("\x1b[A"));
      expect(msg).toEqual({
        type: "key",
        key: "up",
        ctrl: false,
        alt: false,
        shift: false,
      });
    });

    it("parses down arrow", () => {
      const msg = parseInput(Buffer.from("\x1b[B"));
      expect(msg).toEqual({
        type: "key",
        key: "down",
        ctrl: false,
        alt: false,
        shift: false,
      });
    });

    it("parses shift+up", () => {
      const msg = parseInput(Buffer.from("\x1b[1;2A"));
      expect(msg).toEqual({
        type: "key",
        key: "up",
        ctrl: false,
        alt: false,
        shift: true,
      });
    });

    it("parses ctrl+right", () => {
      const msg = parseInput(Buffer.from("\x1b[1;5C"));
      expect(msg).toEqual({
        type: "key",
        key: "right",
        ctrl: true,
        alt: false,
        shift: false,
      });
    });
  });

  describe("alt+key", () => {
    it("parses alt+a", () => {
      const msg = parseInput(Buffer.from("\x1ba"));
      expect(msg).toEqual({
        type: "key",
        key: "a",
        ctrl: false,
        alt: true,
        shift: false,
      });
    });

    it("parses alt+A as shifted", () => {
      const msg = parseInput(Buffer.from("\x1bA"));
      expect(msg).toEqual({
        type: "key",
        key: "a",
        ctrl: false,
        alt: true,
        shift: true,
      });
    });
  });

  describe("mouse events", () => {
    it("parses SGR mouse click", () => {
      // ESC [ < 0 ; 10 ; 5 M  = left click at (10, 5)
      const msg = parseInput(Buffer.from("\x1b[<0;10;5M"));
      expect(msg.type).toBe("mouse");
      if (msg.type === "mouse") {
        expect(msg.x).toBe(9); // 0-indexed
        expect(msg.y).toBe(4);
        expect(msg.button).toBe("left");
        expect(msg.action).toBe("press");
      }
    });

    it("parses SGR mouse release", () => {
      const msg = parseInput(Buffer.from("\x1b[<0;10;5m"));
      expect(msg.type).toBe("mouse");
      if (msg.type === "mouse") {
        expect(msg.action).toBe("release");
      }
    });

    it("returns unknown key for invalid SGR mouse", () => {
      // Incomplete/invalid SGR sequence
      const msg = parseInput(Buffer.from("\x1b[<invalid"));
      expect(msg.type).toBe("key");
    });
  });

  describe("bracketed paste", () => {
    it("parses paste content", () => {
      const msg = parseInput(Buffer.from("\x1b[200~hello world\x1b[201~"));
      expect(msg).toEqual({
        type: "paste",
        text: "hello world",
      });
    });

    it("handles paste with newlines", () => {
      const msg = parseInput(Buffer.from("\x1b[200~line1\nline2\x1b[201~"));
      expect(msg).toEqual({
        type: "paste",
        text: "line1\nline2",
      });
    });
  });

  describe("focus events", () => {
    it("parses focus in", () => {
      const msg = parseInput(Buffer.from("\x1b[I"));
      expect(msg).toEqual({
        type: "focus",
        focused: true,
      });
    });

    it("parses focus out", () => {
      const msg = parseInput(Buffer.from("\x1b[O"));
      expect(msg).toEqual({
        type: "focus",
        focused: false,
      });
    });
  });
});

describe("InputBuffer", () => {
  let buffer: InputBuffer;
  let messages: any[];

  beforeEach(() => {
    buffer = new InputBuffer(10); // Short timeout for tests
    messages = [];
  });

  const collect = (msg: any) => messages.push(msg);

  describe("complete sequences", () => {
    it("handles single character", () => {
      buffer.parse(Buffer.from("a"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("a");
    });

    it("handles multiple characters in one chunk", () => {
      buffer.parse(Buffer.from("abc"), collect);
      expect(messages).toHaveLength(3);
      expect(messages.map((m) => m.key)).toEqual(["a", "b", "c"]);
    });

    it("handles complete escape sequence", () => {
      buffer.parse(Buffer.from("\x1b[A"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("up");
    });
  });

  describe("chunk boundaries", () => {
    it("buffers partial escape sequence", async () => {
      // Send ESC alone
      buffer.parse(Buffer.from("\x1b"), collect);
      expect(messages).toHaveLength(0); // Should buffer

      // Send rest of sequence
      buffer.parse(Buffer.from("[A"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("up");
    });

    it("buffers partial CSI sequence", async () => {
      // Send ESC [
      buffer.parse(Buffer.from("\x1b["), collect);
      expect(messages).toHaveLength(0);

      // Send terminator
      buffer.parse(Buffer.from("A"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("up");
    });

    it("handles escape sequence split across 3 chunks", async () => {
      buffer.parse(Buffer.from("\x1b"), collect);
      expect(messages).toHaveLength(0);

      buffer.parse(Buffer.from("["), collect);
      expect(messages).toHaveLength(0);

      buffer.parse(Buffer.from("1;2A"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("up");
      expect(messages[0].shift).toBe(true);
    });

    it("handles SGR mouse split across chunks", async () => {
      buffer.parse(Buffer.from("\x1b[<0;1"), collect);
      expect(messages).toHaveLength(0);

      buffer.parse(Buffer.from("0;5M"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].type).toBe("mouse");
    });
  });

  describe("multiple sequences per buffer", () => {
    it("handles multiple arrow keys", () => {
      buffer.parse(Buffer.from("\x1b[A\x1b[B\x1b[C"), collect);
      expect(messages).toHaveLength(3);
      expect(messages.map((m) => m.key)).toEqual(["up", "down", "right"]);
    });

    it("handles mixed characters and sequences", () => {
      buffer.parse(Buffer.from("a\x1b[Ab"), collect);
      expect(messages).toHaveLength(3);
      expect(messages[0].key).toBe("a");
      expect(messages[1].key).toBe("up");
      expect(messages[2].key).toBe("b");
    });
  });

  describe("timeout behavior", () => {
    it("flushes incomplete sequence after timeout", async () => {
      buffer.parse(Buffer.from("\x1b"), collect);
      expect(messages).toHaveLength(0);

      // Wait for timeout
      await Bun.sleep(50);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("escape");
    });
  });

  describe("UTF-8 handling", () => {
    it("handles complete UTF-8 character", () => {
      buffer.parse(Buffer.from("中"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("中");
    });

    it("handles emoji", () => {
      buffer.parse(Buffer.from("🎉"), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("🎉");
    });

    it("buffers incomplete UTF-8", async () => {
      const fullBuffer = Buffer.from("中");
      // Send first 2 bytes of 3-byte UTF-8
      buffer.parse(fullBuffer.slice(0, 2), collect);
      expect(messages).toHaveLength(0);

      // Send final byte
      buffer.parse(fullBuffer.slice(2), collect);
      expect(messages).toHaveLength(1);
      expect(messages[0].key).toBe("中");
    });
  });
});
