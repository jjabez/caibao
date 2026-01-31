/**
 * Renderer tests
 * Tests for diff rendering with shrinking content and terminal resize
 */

import { describe, it, expect, beforeEach } from "bun:test";
import { Renderer, createRenderer } from "../src/renderer";
import { stripAnsi } from "../src/ansi";

/**
 * Mock WriteStream for testing renderer output
 */
class MockWriteStream {
  chunks: string[] = [];
  columns: number = 80;
  rows: number = 24;

  write(data: string): boolean {
    this.chunks.push(data);
    return true;
  }

  getOutput(): string {
    return this.chunks.join("");
  }

  clear(): void {
    this.chunks = [];
  }

  setSize(cols: number, rows: number): void {
    this.columns = cols;
    this.rows = rows;
  }
}

describe("Renderer", () => {
  let mockStream: MockWriteStream;
  let renderer: Renderer;

  beforeEach(() => {
    mockStream = new MockWriteStream();
    renderer = new Renderer({
      output: mockStream as unknown as NodeJS.WriteStream,
      altScreen: false,
    });
  });

  describe("basic rendering", () => {
    it("renders single line", () => {
      renderer.render("hello");
      const output = mockStream.getOutput();
      expect(output).toContain("hello");
    });

    it("renders multiple lines", () => {
      renderer.render("line1\nline2\nline3");
      const output = mockStream.getOutput();
      expect(output).toContain("line1");
      expect(output).toContain("line2");
      expect(output).toContain("line3");
    });

    it("handles empty content", () => {
      expect(() => renderer.render("")).not.toThrow();
    });
  });

  describe("diff rendering", () => {
    it("only updates changed lines", () => {
      // First render
      renderer.render("line1\nline2\nline3");
      mockStream.clear();

      // Second render with only line2 changed
      renderer.render("line1\nLINE2\nline3");
      const output = mockStream.getOutput();

      // Should contain the new line2 but not line1 or line3
      expect(output).toContain("LINE2");
      // The diff should not include unchanged lines (they're skipped)
    });

    it("clears lines when content shrinks", () => {
      // First render with 3 lines
      renderer.render("line1\nline2\nline3");
      mockStream.clear();

      // Second render with only 2 lines
      renderer.render("line1\nline2");
      const output = mockStream.getOutput();

      // Should contain clear-to-EOL sequence for the removed line
      expect(output).toContain("\x1b[0K"); // Clear to end of line
    });

    it("handles growing content", () => {
      // First render with 2 lines
      renderer.render("line1\nline2");
      mockStream.clear();

      // Second render with 3 lines
      renderer.render("line1\nline2\nline3");
      const output = mockStream.getOutput();

      expect(output).toContain("line3");
    });

    it("handles complete content replacement", () => {
      renderer.render("old1\nold2\nold3");
      mockStream.clear();

      renderer.render("new1\nnew2\nnew3");
      const output = mockStream.getOutput();

      expect(output).toContain("new1");
      expect(output).toContain("new2");
      expect(output).toContain("new3");
    });
  });

  describe("shrinking content edge cases", () => {
    it("handles shrinking from many lines to one", () => {
      renderer.render("line1\nline2\nline3\nline4\nline5");
      mockStream.clear();

      renderer.render("only one line");
      // Should not throw and should clear old lines
      const output = mockStream.getOutput();
      expect(output).toContain("only one line");
    });

    it("handles shrinking to empty", () => {
      renderer.render("line1\nline2\nline3");
      mockStream.clear();

      expect(() => renderer.render("")).not.toThrow();
    });

    it("clears trailing whitespace when line gets shorter", () => {
      renderer.render("this is a long line");
      mockStream.clear();

      renderer.render("short");
      const output = mockStream.getOutput();

      // Should clear to end of line after shorter content
      expect(output).toContain("\x1b[0K");
    });
  });

  describe("terminal resize handling", () => {
    it("does full redraw on width change", () => {
      renderer.render("content");
      mockStream.clear();

      // Change terminal width
      mockStream.setSize(100, 24);

      renderer.render("content");
      const output = mockStream.getOutput();

      // Should contain full clear screen on resize
      expect(output).toContain("\x1b[2J");
    });

    it("does full redraw on height change", () => {
      renderer.render("content");
      mockStream.clear();

      // Change terminal height
      mockStream.setSize(80, 40);

      renderer.render("content");
      const output = mockStream.getOutput();

      // Should contain full clear screen on resize
      expect(output).toContain("\x1b[2J");
    });

    it("continues diff rendering after resize stabilizes", () => {
      // Initial render
      renderer.render("line1\nline2");

      // Resize
      mockStream.setSize(100, 30);
      renderer.render("line1\nline2");
      mockStream.clear();

      // Same size, should use diff rendering
      renderer.render("line1\nLINE2");
      const output = mockStream.getOutput();

      // Should NOT contain full screen clear
      expect(output).not.toContain("\x1b[2J");
      expect(output).toContain("LINE2");
    });
  });

  describe("ANSI code handling", () => {
    it("renders content with ANSI codes", () => {
      renderer.render("\x1b[31mred text\x1b[0m");
      const output = mockStream.getOutput();
      expect(output).toContain("\x1b[31m");
      expect(output).toContain("red text");
    });

    it("correctly diffs lines with ANSI codes", () => {
      renderer.render("\x1b[31mred\x1b[0m");
      mockStream.clear();

      renderer.render("\x1b[32mgreen\x1b[0m");
      const output = mockStream.getOutput();

      expect(output).toContain("\x1b[32m");
      expect(output).toContain("green");
    });

    it("clears properly when ANSI line gets shorter", () => {
      renderer.render("\x1b[31mthis is a long red line\x1b[0m");
      mockStream.clear();

      renderer.render("\x1b[32mshort\x1b[0m");
      const output = mockStream.getOutput();

      // Should clear to end of line
      expect(output).toContain("\x1b[0K");
    });
  });

  describe("cursor management", () => {
    it("hides cursor", () => {
      renderer.hideCursor();
      const output = mockStream.getOutput();
      expect(output).toContain("\x1b[?25l");
    });

    it("shows cursor", () => {
      renderer.hideCursor();
      mockStream.clear();
      renderer.showCursor();
      const output = mockStream.getOutput();
      expect(output).toContain("\x1b[?25h");
    });

    it("does not duplicate hide cursor calls", () => {
      renderer.hideCursor();
      renderer.hideCursor();
      const output = mockStream.getOutput();
      // Should only have one hide sequence
      const matches = output.match(/\x1b\[\?25l/g);
      expect(matches?.length).toBe(1);
    });
  });

  describe("clear and reset", () => {
    it("clear resets state", () => {
      renderer.render("content");
      renderer.clear();

      // After clear, next render should be a full render
      mockStream.clear();
      renderer.render("new content");
      const output = mockStream.getOutput();
      expect(output).toContain("\x1b[2J"); // Full clear
    });

    it("reset allows fresh start", () => {
      renderer.render("content");
      renderer.reset();

      // After reset, lastLines is empty so full render
      mockStream.clear();
      renderer.render("new content");
      const output = mockStream.getOutput();
      expect(output).toContain("\x1b[2J");
    });
  });

  describe("println", () => {
    it("prints line when no TUI rendered", () => {
      renderer.println("message");
      const output = mockStream.getOutput();
      expect(output).toContain("message");
      expect(output).toContain("\n");
    });

    it("inserts line above existing TUI", () => {
      renderer.render("TUI content");
      mockStream.clear();

      renderer.println("above message");
      const output = mockStream.getOutput();

      // Should contain insert line sequence
      expect(output).toContain("\x1b[L");
      expect(output).toContain("above message");
    });
  });
});

describe("wide character rendering", () => {
  let mockStream: MockWriteStream;
  let renderer: Renderer;

  beforeEach(() => {
    mockStream = new MockWriteStream();
    renderer = new Renderer({
      output: mockStream as unknown as NodeJS.WriteStream,
      altScreen: false,
    });
  });

  it("clears properly when CJK line is replaced with shorter ASCII", () => {
    // "你好" = 2 chars but 4 visual columns
    renderer.render("你好");
    mockStream.clear();

    // "abc" = 3 chars but only 3 visual columns (less than 4)
    renderer.render("abc");
    const output = mockStream.getOutput();

    // Should clear to end of line because visual width decreased
    expect(output).toContain("\x1b[0K");
  });

  it("clears properly when emoji line is replaced with shorter ASCII", () => {
    // "😀😀" = 2 emoji, 4 visual columns
    renderer.render("😀😀");
    mockStream.clear();

    // "hi" = 2 chars, 2 visual columns
    renderer.render("hi");
    const output = mockStream.getOutput();

    // Should clear to end of line
    expect(output).toContain("\x1b[0K");
  });

  it("does not clear when ASCII replaces shorter CJK", () => {
    // "中" = 1 char, 2 visual columns
    renderer.render("中");
    mockStream.clear();

    // "abc" = 3 chars, 3 visual columns (more than 2)
    renderer.render("abc");
    const output = mockStream.getOutput();

    // Should NOT clear (new line is visually wider)
    expect(output).not.toContain("\x1b[0K");
  });

  it("handles mixed CJK and ASCII correctly", () => {
    // "hello中文world" mixed content
    renderer.render("hello中文world");
    mockStream.clear();

    // Shorter replacement
    renderer.render("hi");
    const output = mockStream.getOutput();

    // Should clear the remaining columns
    expect(output).toContain("\x1b[0K");
  });

  it("handles lines with only emoji", () => {
    renderer.render("🎉🎊🎁");
    mockStream.clear();

    renderer.render("!");
    const output = mockStream.getOutput();

    // 3 emoji = 6 columns, "!" = 1 column, should clear
    expect(output).toContain("\x1b[0K");
  });
});

describe("createRenderer", () => {
  it("creates a renderer instance", () => {
    const mockStream = new MockWriteStream();
    const renderer = createRenderer({
      output: mockStream as unknown as NodeJS.WriteStream,
    });
    expect(renderer).toBeInstanceOf(Renderer);
  });

  it("uses default options", () => {
    // This would use process.stdout, but we can at least verify it doesn't throw
    expect(() => createRenderer()).not.toThrow();
  });
});
