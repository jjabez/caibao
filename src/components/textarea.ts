/**
 * Textarea Component - Multi-line text input
 */

import type { KeyMsg, Msg } from "../types";
import { fg, style as ansiStyle } from "../ansi";
import { visibleLength } from "../ansi";

export interface TextareaOptions {
  /** Width of the textarea */
  width?: number;
  /** Height (visible lines) */
  height?: number;
  /** Placeholder text */
  placeholder?: string;
  /** Maximum character limit (0 = no limit) */
  charLimit?: number;
  /** Maximum height in lines (0 = no limit) */
  maxHeight?: number;
  /** Show line numbers */
  showLineNumbers?: boolean;
  /** Prompt string at start of each line */
  prompt?: string;
  /** End of buffer character */
  endOfBufferChar?: string;
}

export interface TextareaMsg {
  type: "textarea";
  action: "change" | "submit";
  value: string;
}

/**
 * Textarea component for multi-line text editing
 */
export class Textarea {
  width: number;
  height: number;
  placeholder: string;
  charLimit: number;
  maxHeight: number;
  showLineNumbers: boolean;
  prompt: string;
  endOfBufferChar: string;

  private lines: string[] = [""];
  private row: number = 0;
  private col: number = 0;
  private yOffset: number = 0;
  private focused: boolean = false;
  private lastColOffset: number = 0;

  constructor(options: TextareaOptions = {}) {
    this.width = options.width ?? 40;
    this.height = options.height ?? 6;
    this.placeholder = options.placeholder ?? "";
    this.charLimit = options.charLimit ?? 0;
    this.maxHeight = options.maxHeight ?? 99;
    this.showLineNumbers = options.showLineNumbers ?? false;
    this.prompt = options.prompt ?? "";
    this.endOfBufferChar = options.endOfBufferChar ?? "~";
  }

  /**
   * Focus the textarea
   */
  focus(): this {
    this.focused = true;
    return this;
  }

  /**
   * Blur the textarea
   */
  blur(): this {
    this.focused = false;
    return this;
  }

  /**
   * Check if focused
   */
  isFocused(): boolean {
    return this.focused;
  }

  /**
   * Get the current value as a string
   */
  value(): string {
    return this.lines.join("\n");
  }

  /**
   * Set the value
   */
  setValue(text: string): this {
    text = text.replace(/\r\n/g, "\n");
    this.lines = text.split("\n");
    if (this.lines.length === 0) {
      this.lines = [""];
    }
    this.row = 0;
    this.col = 0;
    this.yOffset = 0;
    return this;
  }

  /**
   * Get total character count
   */
  length(): number {
    let len = 0;
    for (const line of this.lines) {
      len += line.length;
    }
    // Add newlines
    return len + this.lines.length - 1;
  }

  /**
   * Get line count
   */
  lineCount(): number {
    return this.lines.length;
  }

  /**
   * Get current row
   */
  cursorRow(): number {
    return this.row;
  }

  /**
   * Get current column
   */
  cursorCol(): number {
    return this.col;
  }

  /**
   * Reset the textarea
   */
  reset(): this {
    this.lines = [""];
    this.row = 0;
    this.col = 0;
    this.yOffset = 0;
    return this;
  }

  /**
   * Insert text at cursor position
   */
  insertString(text: string): this {
    // Check char limit
    if (this.charLimit > 0) {
      const available = this.charLimit - this.length();
      if (available <= 0) return this;
      if (text.length > available) {
        text = text.slice(0, available);
      }
    }

    // Split input by newlines
    const parts = text.replace(/\r\n/g, "\n").split("\n");

    // Check max height
    const newLineCount = this.lines.length + parts.length - 1;
    if (this.maxHeight > 0 && newLineCount > this.maxHeight) {
      const allowedNewLines = Math.max(0, this.maxHeight - this.lines.length);
      if (allowedNewLines === 0 && parts.length > 1) {
        // Can't add more lines, just insert first part on current line
        parts.length = 1;
      } else {
        parts.length = allowedNewLines + 1;
      }
    }

    // Save tail of current line
    const tail = this.lines[this.row].slice(this.col);

    // Insert first part at cursor
    this.lines[this.row] = this.lines[this.row].slice(0, this.col) + parts[0];
    this.col += parts[0].length;

    // Insert remaining lines
    if (parts.length > 1) {
      const remaining = parts.slice(1);
      const afterLines = this.lines.slice(this.row + 1);
      this.lines = this.lines.slice(0, this.row + 1);

      for (const part of remaining) {
        this.row++;
        this.lines.push(part);
        this.col = part.length;
      }

      this.lines.push(...afterLines);
    }

    // Add tail back
    this.lines[this.row] += tail;

    return this;
  }

  /**
   * Handle input messages
   */
  update(msg: Msg): [Textarea, TextareaMsg | null] {
    if (!this.focused) return [this, null];

    if (!isKeyMsg(msg)) return [this, null];

    const clone = this.clone();
    let changed = false;

    switch (msg.key) {
      // Navigation
      case "up":
        clone.cursorUp();
        break;

      case "down":
        clone.cursorDown();
        break;

      case "left":
        if (msg.alt) {
          clone.wordLeft();
        } else if (msg.ctrl) {
          clone.wordLeft();
        } else {
          clone.cursorLeft();
        }
        break;

      case "right":
        if (msg.alt) {
          clone.wordRight();
        } else if (msg.ctrl) {
          clone.wordRight();
        } else {
          clone.cursorRight();
        }
        break;

      case "home":
        if (msg.ctrl) {
          clone.gotoStart();
        } else {
          clone.col = 0;
          clone.lastColOffset = 0;
        }
        break;

      case "end":
        if (msg.ctrl) {
          clone.gotoEnd();
        } else {
          clone.col = clone.lines[clone.row].length;
          clone.lastColOffset = clone.col;
        }
        break;

      // Editing
      case "backspace":
        if (clone.col > 0) {
          clone.lines[clone.row] =
            clone.lines[clone.row].slice(0, clone.col - 1) +
            clone.lines[clone.row].slice(clone.col);
          clone.col--;
          changed = true;
        } else if (clone.row > 0) {
          // Merge with previous line
          const prevLen = clone.lines[clone.row - 1].length;
          clone.lines[clone.row - 1] += clone.lines[clone.row];
          clone.lines.splice(clone.row, 1);
          clone.row--;
          clone.col = prevLen;
          changed = true;
        }
        break;

      case "delete":
        if (clone.col < clone.lines[clone.row].length) {
          clone.lines[clone.row] =
            clone.lines[clone.row].slice(0, clone.col) +
            clone.lines[clone.row].slice(clone.col + 1);
          changed = true;
        } else if (clone.row < clone.lines.length - 1) {
          // Merge with next line
          clone.lines[clone.row] += clone.lines[clone.row + 1];
          clone.lines.splice(clone.row + 1, 1);
          changed = true;
        }
        break;

      case "enter":
        // Check max height
        if (clone.maxHeight > 0 && clone.lines.length >= clone.maxHeight) {
          break;
        }
        // Split line at cursor
        const tail = clone.lines[clone.row].slice(clone.col);
        clone.lines[clone.row] = clone.lines[clone.row].slice(0, clone.col);
        clone.lines.splice(clone.row + 1, 0, tail);
        clone.row++;
        clone.col = 0;
        clone.lastColOffset = 0;
        changed = true;
        break;

      // Line editing shortcuts
      case "k":
        if (msg.ctrl) {
          // Delete to end of line
          clone.lines[clone.row] = clone.lines[clone.row].slice(0, clone.col);
          changed = true;
        }
        break;

      case "u":
        if (msg.ctrl) {
          // Delete to start of line
          clone.lines[clone.row] = clone.lines[clone.row].slice(clone.col);
          clone.col = 0;
          changed = true;
        }
        break;

      case "a":
        if (msg.ctrl) {
          // Go to line start
          clone.col = 0;
          clone.lastColOffset = 0;
        }
        break;

      case "e":
        if (msg.ctrl) {
          // Go to line end
          clone.col = clone.lines[clone.row].length;
          clone.lastColOffset = clone.col;
        }
        break;

      case "w":
        if (msg.ctrl) {
          // Delete word backward
          clone.deleteWordBackward();
          changed = true;
        }
        break;

      case "d":
        if (msg.alt) {
          // Delete word forward
          clone.deleteWordForward();
          changed = true;
        }
        break;

      default:
        // Regular character input
        if (msg.key.length === 1 && !msg.ctrl && !msg.alt) {
          if (clone.charLimit === 0 || clone.length() < clone.charLimit) {
            clone.lines[clone.row] =
              clone.lines[clone.row].slice(0, clone.col) +
              msg.key +
              clone.lines[clone.row].slice(clone.col);
            clone.col++;
            clone.lastColOffset = clone.col;
            changed = true;
          }
        }
    }

    // Keep viewport in sync
    clone.updateViewport();

    if (changed) {
      return [clone, { type: "textarea", action: "change", value: clone.value() }];
    }
    return [clone, null];
  }

  /**
   * Render the textarea
   */
  view(): string {
    const lines: string[] = [];
    const lineNumWidth = this.showLineNumbers
      ? String(this.lines.length).length + 2
      : 0;
    const promptWidth = visibleLength(this.prompt);
    const contentWidth = this.width - lineNumWidth - promptWidth;

    // Calculate visible lines
    const visibleLines = this.lines.slice(
      this.yOffset,
      this.yOffset + this.height
    );

    for (let i = 0; i < this.height; i++) {
      const lineIdx = this.yOffset + i;
      let line = "";

      // Add prompt
      if (this.prompt) {
        line += fg.gray + this.prompt + ansiStyle.reset;
      }

      // Add line number
      if (this.showLineNumbers) {
        if (lineIdx < this.lines.length) {
          const num = String(lineIdx + 1).padStart(lineNumWidth - 1, " ");
          if (lineIdx === this.row) {
            line += fg.yellow + num + ansiStyle.reset + " ";
          } else {
            line += fg.gray + num + ansiStyle.reset + " ";
          }
        } else {
          line += " ".repeat(lineNumWidth);
        }
      }

      // Add content or placeholder/end-of-buffer
      if (lineIdx < this.lines.length) {
        let content = this.lines[lineIdx];

        // Handle placeholder for empty textarea
        if (
          this.lines.length === 1 &&
          this.lines[0] === "" &&
          this.placeholder &&
          i === 0
        ) {
          if (this.focused) {
            // Show cursor at start with placeholder
            line += ansiStyle.inverse + " " + ansiStyle.reset;
            line += fg.gray + this.placeholder + ansiStyle.reset;
          } else {
            line += fg.gray + this.placeholder + ansiStyle.reset;
          }
        } else if (lineIdx === this.row && this.focused) {
          // Render with cursor
          const before = content.slice(0, this.col);
          const cursorChar = content[this.col] ?? " ";
          const after = content.slice(this.col + 1);

          line += before;
          line += ansiStyle.inverse + cursorChar + ansiStyle.reset;
          line += after;
        } else {
          line += content;
        }
      } else {
        // End of buffer
        line += fg.gray + this.endOfBufferChar + ansiStyle.reset;
      }

      lines.push(line);
    }

    return lines.join("\n");
  }

  // Private methods

  private cursorUp(): void {
    if (this.row > 0) {
      this.row--;
      this.col = Math.min(this.lastColOffset, this.lines[this.row].length);
    }
  }

  private cursorDown(): void {
    if (this.row < this.lines.length - 1) {
      this.row++;
      this.col = Math.min(this.lastColOffset, this.lines[this.row].length);
    }
  }

  private cursorLeft(): void {
    if (this.col > 0) {
      this.col--;
      this.lastColOffset = this.col;
    } else if (this.row > 0) {
      this.row--;
      this.col = this.lines[this.row].length;
      this.lastColOffset = this.col;
    }
  }

  private cursorRight(): void {
    if (this.col < this.lines[this.row].length) {
      this.col++;
      this.lastColOffset = this.col;
    } else if (this.row < this.lines.length - 1) {
      this.row++;
      this.col = 0;
      this.lastColOffset = 0;
    }
  }

  private wordLeft(): void {
    // Skip whitespace
    while (this.col > 0 && /\s/.test(this.lines[this.row][this.col - 1])) {
      this.col--;
    }
    // Skip word characters
    while (this.col > 0 && !/\s/.test(this.lines[this.row][this.col - 1])) {
      this.col--;
    }
    this.lastColOffset = this.col;
  }

  private wordRight(): void {
    const line = this.lines[this.row];
    // Skip word characters
    while (this.col < line.length && !/\s/.test(line[this.col])) {
      this.col++;
    }
    // Skip whitespace
    while (this.col < line.length && /\s/.test(line[this.col])) {
      this.col++;
    }
    this.lastColOffset = this.col;
  }

  private deleteWordBackward(): void {
    if (this.col === 0) return;
    const start = this.col;
    // Skip whitespace
    while (this.col > 0 && /\s/.test(this.lines[this.row][this.col - 1])) {
      this.col--;
    }
    // Skip word characters
    while (this.col > 0 && !/\s/.test(this.lines[this.row][this.col - 1])) {
      this.col--;
    }
    this.lines[this.row] =
      this.lines[this.row].slice(0, this.col) +
      this.lines[this.row].slice(start);
    this.lastColOffset = this.col;
  }

  private deleteWordForward(): void {
    const line = this.lines[this.row];
    if (this.col >= line.length) return;
    let end = this.col;
    // Skip whitespace
    while (end < line.length && /\s/.test(line[end])) {
      end++;
    }
    // Skip word characters
    while (end < line.length && !/\s/.test(line[end])) {
      end++;
    }
    this.lines[this.row] =
      this.lines[this.row].slice(0, this.col) +
      this.lines[this.row].slice(end);
  }

  private gotoStart(): void {
    this.row = 0;
    this.col = 0;
    this.lastColOffset = 0;
    this.yOffset = 0;
  }

  private gotoEnd(): void {
    this.row = this.lines.length - 1;
    this.col = this.lines[this.row].length;
    this.lastColOffset = this.col;
    this.updateViewport();
  }

  private updateViewport(): void {
    // Keep cursor in view
    if (this.row < this.yOffset) {
      this.yOffset = this.row;
    } else if (this.row >= this.yOffset + this.height) {
      this.yOffset = this.row - this.height + 1;
    }
  }

  private clone(): Textarea {
    const t = new Textarea({
      width: this.width,
      height: this.height,
      placeholder: this.placeholder,
      charLimit: this.charLimit,
      maxHeight: this.maxHeight,
      showLineNumbers: this.showLineNumbers,
      prompt: this.prompt,
      endOfBufferChar: this.endOfBufferChar,
    });
    t.lines = [...this.lines];
    t.row = this.row;
    t.col = this.col;
    t.yOffset = this.yOffset;
    t.focused = this.focused;
    t.lastColOffset = this.lastColOffset;
    return t;
  }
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
 * Create a new textarea
 */
export function textarea(options?: TextareaOptions): Textarea {
  return new Textarea(options);
}
