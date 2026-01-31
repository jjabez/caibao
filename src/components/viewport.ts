/**
 * Viewport Component - Scrollable content container
 */

import type { KeyMsg, MouseMsg, Msg } from "../types";
import { stripAnsi, visibleLength } from "../ansi";

export interface ViewportOptions {
  /** Width of the viewport */
  width?: number;
  /** Height of the viewport (visible lines) */
  height?: number;
  /** Initial content */
  content?: string;
  /** Enable mouse wheel scrolling */
  mouseWheel?: boolean;
  /** Lines to scroll per mouse wheel event */
  mouseWheelDelta?: number;
  /** Show scroll indicator */
  showScrollbar?: boolean;
  /** Scrollbar character */
  scrollbarChar?: string;
  /** Scrollbar track character */
  scrollbarTrack?: string;
}

/**
 * Viewport component for scrollable content
 */
export class Viewport {
  width: number;
  height: number;
  mouseWheel: boolean;
  mouseWheelDelta: number;
  showScrollbar: boolean;
  scrollbarChar: string;
  scrollbarTrack: string;

  private lines: string[] = [];
  private yOffset: number = 0;
  private xOffset: number = 0;
  private longestLine: number = 0;

  constructor(options: ViewportOptions = {}) {
    this.width = options.width ?? 80;
    this.height = options.height ?? 20;
    this.mouseWheel = options.mouseWheel ?? true;
    this.mouseWheelDelta = options.mouseWheelDelta ?? 3;
    this.showScrollbar = options.showScrollbar ?? true;
    this.scrollbarChar = options.scrollbarChar ?? "█";
    this.scrollbarTrack = options.scrollbarTrack ?? "░";

    if (options.content) {
      this.setContent(options.content);
    }
  }

  /**
   * Set the viewport content
   */
  setContent(content: string): this {
    // Normalize line endings
    content = content.replace(/\r\n/g, "\n");
    this.lines = content.split("\n");

    // Find longest line for horizontal scrolling
    this.longestLine = 0;
    for (const line of this.lines) {
      const width = visibleLength(line);
      if (width > this.longestLine) {
        this.longestLine = width;
      }
    }

    // Adjust offset if content shrunk
    if (this.yOffset > this.maxYOffset()) {
      this.yOffset = this.maxYOffset();
    }

    return this;
  }

  /**
   * Get the content
   */
  getContent(): string {
    return this.lines.join("\n");
  }

  /**
   * Get total line count
   */
  totalLines(): number {
    return this.lines.length;
  }

  /**
   * Get current Y offset
   */
  getYOffset(): number {
    return this.yOffset;
  }

  /**
   * Set Y offset directly
   */
  setYOffset(offset: number): this {
    this.yOffset = Math.max(0, Math.min(this.maxYOffset(), offset));
    return this;
  }

  /**
   * Maximum Y offset
   */
  maxYOffset(): number {
    return Math.max(0, this.lines.length - this.height);
  }

  /**
   * Check if at top
   */
  atTop(): boolean {
    return this.yOffset <= 0;
  }

  /**
   * Check if at bottom
   */
  atBottom(): boolean {
    return this.yOffset >= this.maxYOffset();
  }

  /**
   * Get scroll percentage (0-1)
   */
  scrollPercent(): number {
    if (this.height >= this.lines.length) {
      return 1.0;
    }
    const max = this.maxYOffset();
    if (max === 0) return 1.0;
    return Math.max(0, Math.min(1, this.yOffset / max));
  }

  /**
   * Scroll up by n lines
   */
  scrollUp(n: number = 1): this {
    this.yOffset = Math.max(0, this.yOffset - n);
    return this;
  }

  /**
   * Scroll down by n lines
   */
  scrollDown(n: number = 1): this {
    this.yOffset = Math.min(this.maxYOffset(), this.yOffset + n);
    return this;
  }

  /**
   * Scroll to top
   */
  gotoTop(): this {
    this.yOffset = 0;
    return this;
  }

  /**
   * Scroll to bottom
   */
  gotoBottom(): this {
    this.yOffset = this.maxYOffset();
    return this;
  }

  /**
   * Page up
   */
  pageUp(): this {
    return this.scrollUp(this.height - 1);
  }

  /**
   * Page down
   */
  pageDown(): this {
    return this.scrollDown(this.height - 1);
  }

  /**
   * Half page up
   */
  halfPageUp(): this {
    return this.scrollUp(Math.floor(this.height / 2));
  }

  /**
   * Half page down
   */
  halfPageDown(): this {
    return this.scrollDown(Math.floor(this.height / 2));
  }

  /**
   * Handle input messages
   */
  update(msg: Msg): [Viewport, null] {
    const clone = this.clone();

    // Handle key messages
    if (isKeyMsg(msg)) {
      switch (msg.key) {
        case "up":
        case "k":
          clone.scrollUp();
          break;
        case "down":
        case "j":
          clone.scrollDown();
          break;
        case "pageup":
          clone.pageUp();
          break;
        case "pagedown":
        case " ":
          clone.pageDown();
          break;
        case "home":
        case "g":
          clone.gotoTop();
          break;
        case "end":
        case "G":
          clone.gotoBottom();
          break;
        case "u":
          if (msg.ctrl) clone.halfPageUp();
          break;
        case "d":
          if (msg.ctrl) clone.halfPageDown();
          break;
      }
    }

    // Handle mouse wheel
    if (this.mouseWheel && isMouseMsg(msg)) {
      if (msg.button === "wheelUp") {
        clone.scrollUp(this.mouseWheelDelta);
      } else if (msg.button === "wheelDown") {
        clone.scrollDown(this.mouseWheelDelta);
      }
    }

    return [clone, null];
  }

  /**
   * Render the viewport
   */
  view(): string {
    const contentWidth = this.showScrollbar ? this.width - 1 : this.width;
    const visibleLines = this.lines.slice(
      this.yOffset,
      this.yOffset + this.height
    );

    const result: string[] = [];

    for (let i = 0; i < this.height; i++) {
      let line = visibleLines[i] ?? "";

      // Truncate or pad line to fit width
      const lineWidth = visibleLength(line);
      if (lineWidth > contentWidth) {
        // Truncate - need to handle ANSI codes
        line = truncateWithAnsi(line, contentWidth);
      } else if (lineWidth < contentWidth) {
        // Pad
        line = line + " ".repeat(contentWidth - lineWidth);
      }

      // Add scrollbar
      if (this.showScrollbar) {
        line += this.renderScrollbarChar(i);
      }

      result.push(line);
    }

    return result.join("\n");
  }

  /**
   * Render a single scrollbar character at position i
   */
  private renderScrollbarChar(i: number): string {
    if (this.lines.length <= this.height) {
      // No scrollbar needed - content fits
      return " ";
    }

    const scrollbarHeight = Math.max(
      1,
      Math.floor((this.height / this.lines.length) * this.height)
    );
    const scrollbarStart = Math.floor(this.scrollPercent() * (this.height - scrollbarHeight));
    const scrollbarEnd = scrollbarStart + scrollbarHeight;

    if (i >= scrollbarStart && i < scrollbarEnd) {
      return this.scrollbarChar;
    }
    return this.scrollbarTrack;
  }

  /**
   * Clone the viewport
   */
  clone(): Viewport {
    const v = new Viewport({
      width: this.width,
      height: this.height,
      mouseWheel: this.mouseWheel,
      mouseWheelDelta: this.mouseWheelDelta,
      showScrollbar: this.showScrollbar,
      scrollbarChar: this.scrollbarChar,
      scrollbarTrack: this.scrollbarTrack,
    });
    v.lines = [...this.lines];
    v.yOffset = this.yOffset;
    v.xOffset = this.xOffset;
    v.longestLine = this.longestLine;
    return v;
  }
}

/**
 * Create a new viewport
 */
export function viewport(options?: ViewportOptions): Viewport {
  return new Viewport(options);
}

/**
 * Type guard for KeyMsg
 */
function isKeyMsg(msg: Msg): msg is KeyMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "key"
  );
}

/**
 * Type guard for MouseMsg
 */
function isMouseMsg(msg: Msg): msg is MouseMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "mouse"
  );
}

/**
 * Truncate a string with ANSI codes to a visible width
 */
function truncateWithAnsi(str: string, maxWidth: number): string {
  // Simple approach: strip ANSI, truncate, then we lose styling
  // For a proper implementation, we'd need to track ANSI state
  // This is a simplified version
  const stripped = stripAnsi(str);
  if (stripped.length <= maxWidth) {
    return str;
  }

  // Find position in original string that corresponds to maxWidth visible chars
  let visibleCount = 0;
  let i = 0;
  const ansiRegex = /\x1b\[[0-9;]*[a-zA-Z]/g;
  let lastIndex = 0;
  let result = "";

  // Reset regex
  ansiRegex.lastIndex = 0;

  while (i < str.length && visibleCount < maxWidth) {
    // Check for ANSI sequence at current position
    ansiRegex.lastIndex = i;
    const match = ansiRegex.exec(str);

    if (match && match.index === i) {
      // Include the ANSI sequence
      result += match[0];
      i += match[0].length;
    } else {
      // Regular character
      result += str[i];
      visibleCount++;
      i++;
    }
  }

  return result;
}
