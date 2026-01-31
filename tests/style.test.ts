/**
 * Style tests
 * Tests for width alignment edge cases and wide character handling
 */

import { describe, it, expect } from "bun:test";
import { style, render } from "../src/style";
import { visibleLength, stripAnsi } from "../src/ansi";

describe("style alignment", () => {
  describe("width smaller than content", () => {
    it("does not throw with center alignment", () => {
      // Width 5, content is longer
      expect(() => {
        style().width(5).align("center").render("hello world");
      }).not.toThrow();
    });

    it("does not throw with right alignment", () => {
      expect(() => {
        style().width(5).align("right").render("hello world");
      }).not.toThrow();
    });

    it("does not throw with left alignment", () => {
      expect(() => {
        style().width(5).align("left").render("hello world");
      }).not.toThrow();
    });

    it("handles width of 0", () => {
      expect(() => {
        style().width(0).align("center").render("test");
      }).not.toThrow();
    });

    it("handles width of 1 with long content", () => {
      expect(() => {
        style().width(1).align("right").render("very long content");
      }).not.toThrow();
    });
  });

  describe("width with padding", () => {
    it("does not throw when width < content + padding", () => {
      expect(() => {
        style().width(5).padding(3).align("center").render("hello");
      }).not.toThrow();
    });

    it("handles asymmetric padding", () => {
      expect(() => {
        style().width(10).padding([1, 5, 1, 5]).align("center").render("hi");
      }).not.toThrow();
    });
  });

  describe("alignment correctness", () => {
    it("centers content correctly", () => {
      const result = style().width(10).align("center").render("hi");
      const stripped = stripAnsi(result);
      // "hi" is 2 chars, width 10, so 4 spaces on each side
      expect(stripped).toBe("    hi    ");
    });

    it("right-aligns content correctly", () => {
      const result = style().width(10).align("right").render("hi");
      const stripped = stripAnsi(result);
      expect(stripped).toBe("        hi");
    });

    it("left-aligns content correctly", () => {
      const result = style().width(10).align("left").render("hi");
      const stripped = stripAnsi(result);
      expect(stripped).toBe("hi        ");
    });
  });

  describe("multiline alignment", () => {
    it("aligns each line independently", () => {
      const result = style().width(10).align("center").render("a\nbb\nccc");
      const lines = result.split("\n").map(stripAnsi);

      // Each line should be 10 chars wide
      expect(lines.every((l) => l.length === 10)).toBe(true);
    });

    it("handles lines of different lengths", () => {
      const result = style().width(20).align("right").render("short\nmuch longer line");
      const lines = result.split("\n").map(stripAnsi);

      expect(lines[0].endsWith("short")).toBe(true);
      expect(lines[1].endsWith("much longer line")).toBe(true);
    });
  });
});

describe("style borders", () => {
  it("renders rounded border", () => {
    const result = style().border("rounded").render("hi");
    expect(result).toContain("╭");
    expect(result).toContain("╯");
  });

  it("renders single border", () => {
    const result = style().border("single").render("hi");
    expect(result).toContain("┌");
    expect(result).toContain("┘");
  });

  it("renders double border", () => {
    const result = style().border("double").render("hi");
    expect(result).toContain("╔");
    expect(result).toContain("╝");
  });
});

describe("style text transforms", () => {
  it("transforms to uppercase", () => {
    const result = style().uppercase().inline().render("hello");
    expect(stripAnsi(result)).toBe("HELLO");
  });

  it("transforms to lowercase", () => {
    const result = style().lowercase().inline().render("HELLO");
    expect(stripAnsi(result)).toBe("hello");
  });

  it("capitalizes words", () => {
    const result = style().capitalize().inline().render("hello world");
    expect(stripAnsi(result)).toBe("Hello World");
  });
});

describe("style maxWidth truncation", () => {
  it("truncates long content", () => {
    const result = style().maxWidth(10).render("this is a very long string");
    const stripped = stripAnsi(result);
    expect(stripped.length).toBeLessThanOrEqual(10);
    expect(stripped).toContain("…");
  });

  it("does not truncate short content", () => {
    const result = style().maxWidth(20).render("short");
    const stripped = stripAnsi(result);
    expect(stripped).toBe("short");
  });
});

describe("visibleLength", () => {
  describe("basic strings", () => {
    it("counts ASCII correctly", () => {
      expect(visibleLength("hello")).toBe(5);
    });

    it("ignores ANSI codes", () => {
      expect(visibleLength("\x1b[31mred\x1b[0m")).toBe(3);
    });

    it("handles empty string", () => {
      expect(visibleLength("")).toBe(0);
    });
  });

  describe("wide characters", () => {
    it("counts CJK as width 2", () => {
      expect(visibleLength("中")).toBe(2);
      expect(visibleLength("中文")).toBe(4);
    });

    it("counts Japanese hiragana as width 2", () => {
      expect(visibleLength("あ")).toBe(2);
    });

    it("counts Japanese katakana as width 2", () => {
      expect(visibleLength("ア")).toBe(2);
    });

    it("counts Korean as width 2", () => {
      expect(visibleLength("한")).toBe(2);
    });

    it("counts fullwidth punctuation as width 2", () => {
      expect(visibleLength("。")).toBe(2);
    });
  });

  describe("emoji", () => {
    it("counts basic emoji as width 2", () => {
      expect(visibleLength("😀")).toBe(2);
    });

    it("counts emoji with skin tone modifier", () => {
      // Emoji + modifier should still be width 2
      const width = visibleLength("👋🏽");
      expect(width).toBe(2);
    });

    it("counts flag emoji as width 2", () => {
      expect(visibleLength("🇺🇸")).toBe(2);
    });

    it("handles emoji sequences", () => {
      // Family emoji (ZWJ sequence)
      const width = visibleLength("👨‍👩‍👧");
      expect(width).toBe(2);
    });
  });

  describe("mixed content", () => {
    it("handles ASCII + CJK", () => {
      expect(visibleLength("hello中文")).toBe(5 + 4);
    });

    it("handles ASCII + emoji", () => {
      expect(visibleLength("hi 👋")).toBe(2 + 1 + 2);
    });

    it("handles ANSI + wide chars", () => {
      expect(visibleLength("\x1b[31m中文\x1b[0m")).toBe(4);
    });
  });

  describe("zero-width characters", () => {
    it("ignores zero-width space", () => {
      expect(visibleLength("a\u200Bb")).toBe(2);
    });

    it("ignores zero-width joiner", () => {
      expect(visibleLength("a\u200Db")).toBe(2);
    });

    it("ignores combining marks", () => {
      // e + combining acute accent should be width 1
      expect(visibleLength("e\u0301")).toBe(1);
    });
  });
});

describe("style with wide characters", () => {
  it("aligns CJK content correctly", () => {
    const result = style().width(10).align("center").render("中");
    const stripped = stripAnsi(result);
    // "中" is width 2, so 4 spaces on each side in width 10
    expect(visibleLength(stripped)).toBe(10);
  });

  it("aligns emoji content correctly", () => {
    const result = style().width(10).align("right").render("👋");
    const stripped = stripAnsi(result);
    expect(visibleLength(stripped)).toBe(10);
    expect(stripped.endsWith("👋")).toBe(true);
  });

  it("truncates CJK content correctly", () => {
    const result = style().maxWidth(5).render("中文字符串");
    const stripped = stripAnsi(result);
    expect(visibleLength(stripped)).toBeLessThanOrEqual(5);
  });

  it("handles mixed ASCII and CJK in alignment", () => {
    const result = style().width(20).align("center").render("hello中文");
    const stripped = stripAnsi(result);
    expect(visibleLength(stripped)).toBe(20);
  });
});
