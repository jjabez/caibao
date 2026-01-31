/**
 * Bao Renderer - Efficient line-diffing terminal renderer
 *
 * Instead of clearing the screen and redrawing everything on each update,
 * this renderer tracks previous output and only updates lines that changed.
 */

import { cursor, screen, line } from "./ansi";
import { stripAnsi, visibleLength } from "./ansi";

export interface RendererOptions {
  /** Output stream (default: process.stdout) */
  output?: NodeJS.WriteStream;
  /** Use alternate screen buffer */
  altScreen?: boolean;
}

/**
 * Line-diffing renderer for efficient terminal updates
 */
export class Renderer {
  private output: NodeJS.WriteStream;
  private altScreen: boolean;
  private lastLines: string[] = [];
  private lastHeight: number = 0;
  private lastWidth: number = 0;
  private cursorRow: number = 0;
  private cursorCol: number = 0;
  private cursorHidden: boolean = false;

  constructor(options: RendererOptions = {}) {
    this.output = options.output ?? process.stdout;
    this.altScreen = options.altScreen ?? true;
  }

  /**
   * Get current terminal dimensions
   */
  private getSize(): { width: number; height: number } {
    return {
      width: this.output.columns ?? 80,
      height: this.output.rows ?? 24,
    };
  }

  /**
   * Move cursor to a specific position (0-indexed)
   */
  private moveTo(row: number, col: number): void {
    if (this.cursorRow !== row || this.cursorCol !== col) {
      // Terminal uses 1-indexed positions
      this.output.write(cursor.to(row + 1, col + 1));
      this.cursorRow = row;
      this.cursorCol = col;
    }
  }

  /**
   * Write a string at the current cursor position
   */
  private write(str: string): void {
    this.output.write(str);
    // Update cursor position based on visible width (handles wide chars)
    this.cursorCol += visibleLength(str);
  }

  /**
   * Clear to end of line
   */
  private clearToEOL(): void {
    this.output.write(line.clearToEnd);
  }

  /**
   * Hide cursor
   */
  hideCursor(): void {
    if (!this.cursorHidden) {
      this.output.write(cursor.hide);
      this.cursorHidden = true;
    }
  }

  /**
   * Show cursor
   */
  showCursor(): void {
    if (this.cursorHidden) {
      this.output.write(cursor.show);
      this.cursorHidden = false;
    }
  }

  /**
   * Enter alternate screen buffer
   */
  enterAltScreen(): void {
    if (this.altScreen) {
      this.output.write(screen.enterAlt);
    }
  }

  /**
   * Exit alternate screen buffer
   */
  exitAltScreen(): void {
    if (this.altScreen) {
      this.output.write(screen.exitAlt);
    }
  }

  /**
   * Clear the screen and reset state
   */
  clear(): void {
    this.output.write(cursor.home + screen.clear);
    this.lastLines = [];
    this.cursorRow = 0;
    this.cursorCol = 0;
  }

  /**
   * Render content with line diffing
   *
   * Compares the new content against the previously rendered content
   * and only updates lines that have changed.
   */
  render(content: string): void {
    const { width, height } = this.getSize();

    // Check if terminal size changed
    const sizeChanged = width !== this.lastWidth || height !== this.lastHeight;
    this.lastWidth = width;
    this.lastHeight = height;

    // Split content into lines
    const newLines = content.split("\n");

    // If size changed or this is the first render, do a full redraw
    if (sizeChanged || this.lastLines.length === 0) {
      this.fullRender(newLines);
      return;
    }

    // Diff and render only changed lines
    this.diffRender(newLines);
  }

  /**
   * Full screen render (used on first render or size change)
   */
  private fullRender(lines: string[]): void {
    this.moveTo(0, 0);
    this.output.write(screen.clear);

    for (let i = 0; i < lines.length; i++) {
      if (i > 0) {
        this.output.write("\r\n");
        this.cursorRow++;
        this.cursorCol = 0;
      }
      this.write(lines[i]);
    }

    this.lastLines = lines;
    this.cursorRow = lines.length - 1;
  }

  /**
   * Diff-based render (only updates changed lines)
   */
  private diffRender(newLines: string[]): void {
    const maxLines = Math.max(this.lastLines.length, newLines.length);

    for (let i = 0; i < maxLines; i++) {
      const oldLine = this.lastLines[i] ?? "";
      const newLine = newLines[i] ?? "";

      // Skip if line hasn't changed
      if (oldLine === newLine) {
        continue;
      }

      // Move to the start of this line
      this.moveTo(i, 0);

      if (i >= newLines.length) {
        // Line was removed, clear it
        this.clearToEOL();
      } else {
        // Line changed, rewrite it
        this.write(newLine);

        // If new line is shorter than old line, clear the rest
        // Use visibleLength to handle wide characters (CJK, emoji)
        const newVisibleLen = visibleLength(newLine);
        const oldVisibleLen = visibleLength(oldLine);
        if (newVisibleLen < oldVisibleLen) {
          this.clearToEOL();
        }
      }
    }

    this.lastLines = newLines;
  }

  /**
   * Sync render - flush any pending writes
   */
  flush(): void {
    // Node streams auto-flush, but this is here for API completeness
    // Could be used for batching writes in the future
  }

  /**
   * Reset renderer state (call when terminal is restored)
   */
  reset(): void {
    this.lastLines = [];
    this.lastHeight = 0;
    this.lastWidth = 0;
    this.cursorRow = 0;
    this.cursorCol = 0;
    this.cursorHidden = false;
  }

  /**
   * Print a line above the TUI
   *
   * This prints a message above the current TUI content, pushing the TUI down.
   * Works best in non-alternate screen mode.
   *
   * @param message The message to print
   */
  println(message: string): void {
    if (this.lastLines.length === 0) {
      // No TUI rendered yet, just print normally
      this.output.write(message + "\n");
      return;
    }

    const numTuiLines = this.lastLines.length;

    // Save cursor position and move to the top of the TUI
    this.output.write(cursor.save);

    // Move to the first line of the TUI (go up from current position)
    if (this.cursorRow > 0) {
      this.output.write(cursor.up(this.cursorRow + 1));
    } else {
      this.output.write(cursor.up(numTuiLines));
    }

    // Insert a line at the top (scroll region down)
    // ESC[L inserts a blank line at cursor, pushing content down
    this.output.write("\x1b[L");

    // Move to beginning of line and print the message
    this.output.write("\r" + message);

    // Clear to end of line in case message is shorter
    this.output.write(line.clearToEnd);

    // Restore cursor position (now one line lower due to inserted line)
    this.output.write(cursor.restore);

    // The cursor is restored but is now effectively one line higher
    // relative to the terminal since we inserted a line above
    // Move down one to compensate
    this.output.write(cursor.down(1));

    // Update cursor tracking
    this.cursorRow = Math.min(this.cursorRow + 1, this.getSize().height - 1);
  }

  /**
   * Print multiple lines above the TUI
   */
  printlnMulti(lines: string[]): void {
    for (const line of lines) {
      this.println(line);
    }
  }
}

/**
 * Create a new renderer instance
 */
export function createRenderer(options?: RendererOptions): Renderer {
  return new Renderer(options);
}
