/**
 * Bao Input - Parse raw terminal input into structured messages
 */

import type { InputMsg, KeyMsg, MouseMsg, PasteMsg, FocusMsg } from "./types";

/**
 * InputBuffer handles buffering for partial escape sequences
 * that may arrive across multiple reads
 */
export class InputBuffer {
  private buffer: Buffer = Buffer.alloc(0);
  private timeout: ReturnType<typeof setTimeout> | null = null;
  private timeoutMs: number;

  constructor(timeoutMs: number = 50) {
    this.timeoutMs = timeoutMs;
  }

  /**
   * Add data to the buffer and return any complete messages
   */
  parse(data: Buffer, onMessage: (msg: InputMsg) => void): void {
    // Clear any pending timeout
    if (this.timeout) {
      clearTimeout(this.timeout);
      this.timeout = null;
    }

    // Append to buffer
    this.buffer = Buffer.concat([this.buffer, data]);

    // Try to parse complete sequences
    this.flush(onMessage);
  }

  /**
   * Flush the buffer, parsing all complete sequences
   */
  private flush(onMessage: (msg: InputMsg) => void): void {
    while (this.buffer.length > 0) {
      const result = this.tryParse();
      if (result === null) {
        // Incomplete sequence - wait for more data or timeout
        this.timeout = setTimeout(() => {
          // Timeout: treat remaining buffer as individual bytes
          while (this.buffer.length > 0) {
            const msg = parseInput(this.buffer.slice(0, 1));
            onMessage(msg);
            this.buffer = this.buffer.slice(1);
          }
        }, this.timeoutMs);
        break;
      }

      const [msg, consumed] = result;
      onMessage(msg);
      this.buffer = this.buffer.slice(consumed);
    }
  }

  /**
   * Try to parse a complete sequence from the buffer
   * Returns [message, bytes consumed] or null if incomplete
   */
  private tryParse(): [InputMsg, number] | null {
    const bytes = [...this.buffer];
    const str = this.buffer.toString("utf8");

    // Check for bracketed paste (need both start and end)
    if (str.startsWith(PASTE_START)) {
      const endIdx = str.indexOf(PASTE_END);
      if (endIdx === -1) {
        return null; // Wait for end sequence
      }
      const msg = parseBracketedPasteFromString(str);
      return [msg, Buffer.byteLength(str.slice(0, endIdx + PASTE_END.length))];
    }

    // Check for SGR mouse (need complete sequence ending in M or m)
    if (bytes[0] === 27 && bytes[1] === 91 && bytes[2] === 60) {
      const mIdx = str.search(/[Mm]/);
      if (mIdx === -1) {
        return null; // Wait for terminator
      }
      const seqLen = mIdx + 1;
      const msg = parseInput(this.buffer.slice(0, seqLen));
      return [msg, seqLen];
    }

    // Check for CSI sequences (ESC [ ... ending in letter)
    if (bytes[0] === 27 && bytes[1] === 91) {
      // Find terminating byte (letter or ~)
      for (let i = 2; i < bytes.length; i++) {
        const b = bytes[i];
        if ((b >= 65 && b <= 90) || (b >= 97 && b <= 122) || b === 126) {
          const msg = parseInput(this.buffer.slice(0, i + 1));
          return [msg, i + 1];
        }
      }
      return null; // Wait for terminator
    }

    // Check for SS3 sequences (ESC O ...)
    if (bytes[0] === 27 && bytes[1] === 79) {
      if (bytes.length < 3) {
        return null; // Wait for third byte
      }
      const msg = parseInput(this.buffer.slice(0, 3));
      return [msg, 3];
    }

    // Check for simple escape
    if (bytes[0] === 27 && bytes.length === 1) {
      // Could be start of sequence or bare escape - use timeout
      return null;
    }

    // Check for Alt+key (ESC + char)
    if (bytes[0] === 27 && bytes.length >= 2 && bytes[1] >= 32 && bytes[1] < 127) {
      // Check if this could be start of a longer sequence
      if (bytes[1] === 91 || bytes[1] === 79) {
        return null; // Wait for more
      }
      const msg = parseInput(this.buffer.slice(0, 2));
      return [msg, 2];
    }

    // Single byte or UTF-8 character
    const charLen = this.getUtf8CharLength(bytes[0]);
    if (bytes.length < charLen) {
      return null; // Incomplete UTF-8
    }
    const msg = parseInput(this.buffer.slice(0, charLen));
    return [msg, charLen];
  }

  /**
   * Get the expected length of a UTF-8 character from its first byte
   */
  private getUtf8CharLength(firstByte: number): number {
    if ((firstByte & 0x80) === 0) return 1;
    if ((firstByte & 0xe0) === 0xc0) return 2;
    if ((firstByte & 0xf0) === 0xe0) return 3;
    if ((firstByte & 0xf8) === 0xf0) return 4;
    return 1; // Invalid UTF-8, treat as single byte
  }

  /**
   * Clear the buffer and any pending timeout
   */
  clear(): void {
    this.buffer = Buffer.alloc(0);
    if (this.timeout) {
      clearTimeout(this.timeout);
      this.timeout = null;
    }
  }
}

/**
 * Parse bracketed paste from string (helper for InputBuffer)
 */
function parseBracketedPasteFromString(str: string): PasteMsg {
  let content = str.slice(PASTE_START.length);
  const endIdx = content.indexOf(PASTE_END);
  if (endIdx !== -1) {
    content = content.slice(0, endIdx);
  }
  return { type: "paste", text: content };
}

/**
 * Mouse button types
 */
export type MouseButton =
  | "left"
  | "middle"
  | "right"
  | "none"
  | "wheelUp"
  | "wheelDown"
  | "wheelLeft"
  | "wheelRight"
  | "backward"
  | "forward";

/**
 * Mouse action types
 */
export type MouseAction = "press" | "release" | "motion";

/**
 * Bracketed paste start/end sequences
 */
const PASTE_START = "\x1b[200~";
const PASTE_END = "\x1b[201~";

/**
 * Parse raw terminal input into structured messages
 */
export function parseInput(data: Buffer): InputMsg {
  const bytes = [...data];
  const str = data.toString("utf8");

  // Check for bracketed paste: ESC [ 200 ~
  if (str.startsWith(PASTE_START)) {
    return parseBracketedPaste(str);
  }

  // Check for focus in: ESC [ I
  if (str === "\x1b[I") {
    return { type: "focus", focused: true };
  }

  // Check for focus out: ESC [ O (but not ESC O which is SS3)
  if (str === "\x1b[O") {
    return { type: "focus", focused: false };
  }

  // Check for SGR mouse event: ESC [ < ...
  if (
    bytes[0] === 27 &&
    bytes[1] === 91 &&
    bytes[2] === 60
  ) {
    return parseSGRMouse(data);
  }

  // Check for X10 mouse event: ESC [ M ...
  if (
    bytes[0] === 27 &&
    bytes[1] === 91 &&
    bytes[2] === 77 &&
    bytes.length >= 6
  ) {
    return parseX10Mouse(bytes);
  }

  // Ctrl+C
  if (bytes[0] === 3) {
    return { type: "key", key: "c", ctrl: true, alt: false, shift: false };
  }

  // Ctrl+D
  if (bytes[0] === 4) {
    return { type: "key", key: "d", ctrl: true, alt: false, shift: false };
  }

  // Ctrl+Z
  if (bytes[0] === 26) {
    return { type: "key", key: "z", ctrl: true, alt: false, shift: false };
  }

  // Escape sequences
  if (bytes[0] === 27) {
    // Just escape
    if (bytes.length === 1) {
      return { type: "key", key: "escape", ctrl: false, alt: false, shift: false };
    }

    // Alt+key (ESC followed by character)
    if (bytes.length === 2 && bytes[1] >= 32) {
      return {
        type: "key",
        key: String.fromCharCode(bytes[1]).toLowerCase(),
        ctrl: false,
        alt: true,
        shift: bytes[1] >= 65 && bytes[1] <= 90,
      };
    }

    // CSI sequences (ESC [ ...)
    if (bytes[1] === 91) {
      return parseCSI(bytes.slice(2));
    }

    // SS3 sequences (ESC O ...) - some terminals use these for function keys
    if (bytes[1] === 79) {
      return parseSS3(bytes[2]);
    }
  }

  // Enter
  if (bytes[0] === 13) {
    return { type: "key", key: "enter", ctrl: false, alt: false, shift: false };
  }

  // Tab
  if (bytes[0] === 9) {
    return { type: "key", key: "tab", ctrl: false, alt: false, shift: false };
  }

  // Backspace (127 or 8)
  if (bytes[0] === 127 || bytes[0] === 8) {
    return { type: "key", key: "backspace", ctrl: false, alt: false, shift: false };
  }

  // Ctrl+letter (1-26 map to a-z)
  if (bytes[0] >= 1 && bytes[0] <= 26) {
    return {
      type: "key",
      key: String.fromCharCode(bytes[0] + 96),
      ctrl: true,
      alt: false,
      shift: false,
    };
  }

  // Regular printable character
  return {
    type: "key",
    key: str,
    ctrl: false,
    alt: false,
    shift: str !== str.toLowerCase(),
  };
}

/**
 * Parse CSI (Control Sequence Introducer) sequences
 */
function parseCSI(bytes: number[]): InputMsg {
  const seq = String.fromCharCode(...bytes);

  // Arrow keys
  if (seq === "A") return key("up");
  if (seq === "B") return key("down");
  if (seq === "C") return key("right");
  if (seq === "D") return key("left");

  // Home/End
  if (seq === "H" || seq === "1~") return key("home");
  if (seq === "F" || seq === "4~") return key("end");

  // Insert/Delete
  if (seq === "2~") return key("insert");
  if (seq === "3~") return key("delete");

  // Page Up/Down
  if (seq === "5~") return key("pageup");
  if (seq === "6~") return key("pagedown");

  // Function keys (some terminals)
  if (seq === "11~") return key("f1");
  if (seq === "12~") return key("f2");
  if (seq === "13~") return key("f3");
  if (seq === "14~") return key("f4");
  if (seq === "15~") return key("f5");
  if (seq === "17~") return key("f6");
  if (seq === "18~") return key("f7");
  if (seq === "19~") return key("f8");
  if (seq === "20~") return key("f9");
  if (seq === "21~") return key("f10");
  if (seq === "23~") return key("f11");
  if (seq === "24~") return key("f12");

  // Shift+arrow (1;2A etc)
  if (seq === "1;2A") return key("up", { shift: true });
  if (seq === "1;2B") return key("down", { shift: true });
  if (seq === "1;2C") return key("right", { shift: true });
  if (seq === "1;2D") return key("left", { shift: true });

  // Ctrl+arrow (1;5A etc)
  if (seq === "1;5A") return key("up", { ctrl: true });
  if (seq === "1;5B") return key("down", { ctrl: true });
  if (seq === "1;5C") return key("right", { ctrl: true });
  if (seq === "1;5D") return key("left", { ctrl: true });

  // Alt+arrow (1;3A etc)
  if (seq === "1;3A") return key("up", { alt: true });
  if (seq === "1;3B") return key("down", { alt: true });
  if (seq === "1;3C") return key("right", { alt: true });
  if (seq === "1;3D") return key("left", { alt: true });

  // Unknown - return the sequence as the key
  return key(`[${seq}`);
}

/**
 * Parse SS3 sequences (ESC O ...)
 */
function parseSS3(byte: number): InputMsg {
  const char = String.fromCharCode(byte);

  // Arrow keys (some terminals)
  if (char === "A") return key("up");
  if (char === "B") return key("down");
  if (char === "C") return key("right");
  if (char === "D") return key("left");

  // Function keys
  if (char === "P") return key("f1");
  if (char === "Q") return key("f2");
  if (char === "R") return key("f3");
  if (char === "S") return key("f4");

  // Home/End (some terminals)
  if (char === "H") return key("home");
  if (char === "F") return key("end");

  return key(`O${char}`);
}

/**
 * Parse SGR mouse events: ESC [ < Cb ; Cx ; Cy (M or m)
 */
function parseSGRMouse(data: Buffer): MouseMsg | KeyMsg {
  const str = data.toString("utf8");
  // Format: ESC [ < Cb ; Cx ; Cy M  or  ESC [ < Cb ; Cx ; Cy m
  const match = str.match(/^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/);

  if (!match) {
    // Return as unknown key event instead of phantom mouse click
    return {
      type: "key",
      key: `[<${str.slice(3)}`,
      ctrl: false,
      alt: false,
      shift: false,
    };
  }

  const buttonCode = parseInt(match[1], 10);
  const x = parseInt(match[2], 10) - 1; // Convert to 0-indexed
  const y = parseInt(match[3], 10) - 1;
  const isRelease = match[4] === "m";

  return parseMouseButton(buttonCode, x, y, isRelease, true);
}

/**
 * Parse X10 mouse events: ESC [ M Cb Cx Cy
 */
function parseX10Mouse(bytes: number[]): MouseMsg {
  const buttonCode = bytes[3] - 32;
  const x = bytes[4] - 32 - 1; // Convert to 0-indexed
  const y = bytes[5] - 32 - 1;

  return parseMouseButton(buttonCode, x, y, false, false);
}

/**
 * Parse mouse button code into MouseMsg
 */
function parseMouseButton(
  b: number,
  x: number,
  y: number,
  isRelease: boolean,
  isSGR: boolean
): MouseMsg {
  const bitShift = 0b0000_0100;
  const bitAlt = 0b0000_1000;
  const bitCtrl = 0b0001_0000;
  const bitMotion = 0b0010_0000;
  const bitWheel = 0b0100_0000;
  const bitAdd = 0b1000_0000;
  const bitsMask = 0b0000_0011;

  let button: MouseButton;
  let action: MouseAction = "press";

  if (b & bitAdd) {
    // Additional buttons 8-11
    const btnNum = b & bitsMask;
    button = btnNum === 0 ? "backward" : btnNum === 1 ? "forward" : "none";
  } else if (b & bitWheel) {
    // Wheel events
    const wheelNum = b & bitsMask;
    button =
      wheelNum === 0
        ? "wheelUp"
        : wheelNum === 1
          ? "wheelDown"
          : wheelNum === 2
            ? "wheelLeft"
            : "wheelRight";
  } else {
    // Regular buttons
    const btnNum = b & bitsMask;
    if (btnNum === 3) {
      // X10 release
      button = "none";
      action = "release";
    } else {
      button = btnNum === 0 ? "left" : btnNum === 1 ? "middle" : "right";
    }
  }

  // Motion bit
  if (b & bitMotion) {
    action = "motion";
  }

  // SGR release
  if (isSGR && isRelease && action !== "motion") {
    action = "release";
  }

  // Modifiers
  const shift = (b & bitShift) !== 0;
  const alt = (b & bitAlt) !== 0;
  const ctrl = (b & bitCtrl) !== 0;

  return {
    type: "mouse",
    x,
    y,
    button,
    action,
    shift,
    alt,
    ctrl,
  };
}

/**
 * Parse bracketed paste content
 */
function parseBracketedPaste(str: string): PasteMsg {
  // Remove start sequence
  let content = str.slice(PASTE_START.length);

  // Find and remove end sequence
  const endIdx = content.indexOf(PASTE_END);
  if (endIdx !== -1) {
    content = content.slice(0, endIdx);
  }

  return {
    type: "paste",
    text: content,
  };
}

/**
 * Helper to create a KeyMsg
 */
function key(
  name: string,
  mods: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {}
): KeyMsg {
  return {
    type: "key",
    key: name,
    ctrl: mods.ctrl ?? false,
    alt: mods.alt ?? false,
    shift: mods.shift ?? false,
  };
}
