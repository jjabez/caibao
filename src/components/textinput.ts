/**
 * TextInput Component - A single-line text input field
 */

import type { KeyMsg, Msg } from "../types";
import { style as createStyle } from "../style";
import { fg, style as ansiStyle } from "../ansi";

export interface TextInputOptions {
  /** Placeholder text shown when empty */
  placeholder?: string;
  /** Maximum character limit */
  charLimit?: number;
  /** Width of the input field */
  width?: number;
  /** Whether to mask input (for passwords) */
  password?: boolean;
  /** Character to use for password masking */
  passwordChar?: string;
  /** Prompt shown before input */
  prompt?: string;
  /** Style for the prompt */
  promptStyle?: { foreground?: string; bold?: boolean };
  /** Style for the placeholder */
  placeholderStyle?: { foreground?: string; dim?: boolean };
  /** Style for the cursor */
  cursorStyle?: { foreground?: string; background?: string };
}

export interface TextInputMsg {
  type: "textinput";
  action: "change" | "submit";
  value: string;
}

/**
 * TextInput component for single-line text entry
 */
export class TextInput {
  value: string = "";
  cursorPos: number = 0;
  focused: boolean = false;

  placeholder: string;
  charLimit: number;
  width: number;
  password: boolean;
  passwordChar: string;
  prompt: string;
  promptStyle: { foreground?: string; bold?: boolean };
  placeholderStyle: { foreground?: string; dim?: boolean };
  cursorStyle: { foreground?: string; background?: string };

  // Blink state for cursor
  private cursorVisible: boolean = true;

  constructor(options: TextInputOptions = {}) {
    this.placeholder = options.placeholder ?? "";
    this.charLimit = options.charLimit ?? 0;
    this.width = options.width ?? 20;
    this.password = options.password ?? false;
    this.passwordChar = options.passwordChar ?? "•";
    this.prompt = options.prompt ?? "> ";
    this.promptStyle = options.promptStyle ?? { foreground: "cyan" };
    this.placeholderStyle = options.placeholderStyle ?? { dim: true };
    this.cursorStyle = options.cursorStyle ?? { background: "white" };
  }

  /**
   * Focus the input
   */
  focus(): this {
    this.focused = true;
    return this;
  }

  /**
   * Blur the input
   */
  blur(): this {
    this.focused = false;
    return this;
  }

  /**
   * Set the value
   */
  setValue(value: string): this {
    if (this.charLimit > 0 && value.length > this.charLimit) {
      this.value = value.slice(0, this.charLimit);
    } else {
      this.value = value;
    }
    this.cursorPos = Math.min(this.cursorPos, this.value.length);
    return this;
  }

  /**
   * Reset the input
   */
  reset(): this {
    this.value = "";
    this.cursorPos = 0;
    return this;
  }

  /**
   * Handle a key message and return updated component + optional message
   */
  update(msg: Msg): [TextInput, TextInputMsg | null] {
    if (!this.focused) return [this, null];

    if (
      typeof msg !== "object" ||
      msg === null ||
      !("type" in msg) ||
      msg.type !== "key"
    ) {
      return [this, null];
    }

    const keyMsg = msg as KeyMsg;
    const clone = this.clone();

    switch (keyMsg.key) {
      case "backspace":
        if (clone.cursorPos > 0) {
          clone.value =
            clone.value.slice(0, clone.cursorPos - 1) +
            clone.value.slice(clone.cursorPos);
          clone.cursorPos--;
        }
        return [clone, { type: "textinput", action: "change", value: clone.value }];

      case "delete":
        if (clone.cursorPos < clone.value.length) {
          clone.value =
            clone.value.slice(0, clone.cursorPos) +
            clone.value.slice(clone.cursorPos + 1);
        }
        return [clone, { type: "textinput", action: "change", value: clone.value }];

      case "left":
        if (keyMsg.ctrl) {
          // Move to previous word
          clone.cursorPos = findPrevWordBoundary(clone.value, clone.cursorPos);
        } else {
          clone.cursorPos = Math.max(0, clone.cursorPos - 1);
        }
        return [clone, null];

      case "right":
        if (keyMsg.ctrl) {
          // Move to next word
          clone.cursorPos = findNextWordBoundary(clone.value, clone.cursorPos);
        } else {
          clone.cursorPos = Math.min(clone.value.length, clone.cursorPos + 1);
        }
        return [clone, null];

      case "home":
        clone.cursorPos = 0;
        return [clone, null];

      case "end":
        clone.cursorPos = clone.value.length;
        return [clone, null];

      case "enter":
        return [clone, { type: "textinput", action: "submit", value: clone.value }];

      default:
        // Regular character input
        if (keyMsg.key.length === 1 && !keyMsg.ctrl && !keyMsg.alt) {
          if (clone.charLimit === 0 || clone.value.length < clone.charLimit) {
            clone.value =
              clone.value.slice(0, clone.cursorPos) +
              keyMsg.key +
              clone.value.slice(clone.cursorPos);
            clone.cursorPos++;
          }
          return [clone, { type: "textinput", action: "change", value: clone.value }];
        }
    }

    return [clone, null];
  }

  /**
   * Render the input field
   */
  view(): string {
    let promptStr = "";
    if (this.prompt) {
      if (this.promptStyle.foreground) {
        const color = this.promptStyle.foreground;
        if (color in fg) {
          promptStr = (fg as Record<string, string>)[color] + this.prompt + ansiStyle.reset;
        } else {
          promptStr = fg.hex(color) + this.prompt + ansiStyle.reset;
        }
      } else {
        promptStr = this.prompt;
      }
      if (this.promptStyle.bold) {
        promptStr = ansiStyle.bold + promptStr;
      }
    }

    let displayValue = this.value;
    if (this.password) {
      displayValue = this.passwordChar.repeat(this.value.length);
    }

    // Show placeholder if empty and not focused
    if (displayValue === "" && !this.focused && this.placeholder) {
      let placeholderStr = this.placeholder;
      if (this.placeholderStyle.dim) {
        placeholderStr = ansiStyle.dim + placeholderStr + ansiStyle.reset;
      }
      if (this.placeholderStyle.foreground) {
        const color = this.placeholderStyle.foreground;
        if (color in fg) {
          placeholderStr = (fg as Record<string, string>)[color] + placeholderStr + ansiStyle.reset;
        }
      }
      return promptStr + placeholderStr;
    }

    // Render with cursor if focused
    if (this.focused && this.cursorVisible) {
      const before = displayValue.slice(0, this.cursorPos);
      const cursorChar = displayValue[this.cursorPos] ?? " ";
      const after = displayValue.slice(this.cursorPos + 1);

      // Style the cursor
      let cursorStr = cursorChar;
      if (this.cursorStyle.background) {
        const color = this.cursorStyle.background;
        if (color in fg) {
          // Use inverse for background effect
          cursorStr = ansiStyle.inverse + cursorChar + ansiStyle.reset;
        } else {
          cursorStr = ansiStyle.inverse + cursorChar + ansiStyle.reset;
        }
      }

      return promptStr + before + cursorStr + after;
    }

    return promptStr + displayValue;
  }

  /**
   * Clone the component
   */
  private clone(): TextInput {
    const clone = new TextInput({
      placeholder: this.placeholder,
      charLimit: this.charLimit,
      width: this.width,
      password: this.password,
      passwordChar: this.passwordChar,
      prompt: this.prompt,
      promptStyle: this.promptStyle,
      placeholderStyle: this.placeholderStyle,
      cursorStyle: this.cursorStyle,
    });
    clone.value = this.value;
    clone.cursorPos = this.cursorPos;
    clone.focused = this.focused;
    clone.cursorVisible = this.cursorVisible;
    return clone;
  }
}

/**
 * Find previous word boundary
 */
function findPrevWordBoundary(str: string, pos: number): number {
  if (pos === 0) return 0;
  let i = pos - 1;
  // Skip whitespace
  while (i > 0 && /\s/.test(str[i])) i--;
  // Skip word characters
  while (i > 0 && !/\s/.test(str[i - 1])) i--;
  return i;
}

/**
 * Find next word boundary
 */
function findNextWordBoundary(str: string, pos: number): number {
  if (pos >= str.length) return str.length;
  let i = pos;
  // Skip current word
  while (i < str.length && !/\s/.test(str[i])) i++;
  // Skip whitespace
  while (i < str.length && /\s/.test(str[i])) i++;
  return i;
}

/**
 * Create a new text input
 */
export function textInput(options?: TextInputOptions): TextInput {
  return new TextInput(options);
}
