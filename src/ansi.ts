/**
 * ANSI escape codes for terminal control
 */

const ESC = "\x1b";
const CSI = `${ESC}[`;

// Screen control
export const screen = {
  /** Enter alternate screen buffer */
  enterAlt: `${CSI}?1049h`,
  /** Exit alternate screen buffer */
  exitAlt: `${CSI}?1049l`,
  /** Clear entire screen */
  clear: `${CSI}2J`,
  /** Clear from cursor to end of screen */
  clearToEnd: `${CSI}0J`,
  /** Clear from cursor to start of screen */
  clearToStart: `${CSI}1J`,
} as const;

// Cursor control
export const cursor = {
  /** Hide cursor */
  hide: `${CSI}?25l`,
  /** Show cursor */
  show: `${CSI}?25h`,
  /** Move cursor to home (1,1) */
  home: `${CSI}H`,
  /** Move cursor to position (1-indexed) */
  to: (row: number, col: number) => `${CSI}${row};${col}H`,
  /** Move cursor up N lines */
  up: (n = 1) => `${CSI}${n}A`,
  /** Move cursor down N lines */
  down: (n = 1) => `${CSI}${n}B`,
  /** Move cursor right N columns */
  right: (n = 1) => `${CSI}${n}C`,
  /** Move cursor left N columns */
  left: (n = 1) => `${CSI}${n}D`,
  /** Save cursor position */
  save: `${CSI}s`,
  /** Restore cursor position */
  restore: `${CSI}u`,
} as const;

// Line control
export const line = {
  /** Clear entire line */
  clear: `${CSI}2K`,
  /** Clear from cursor to end of line */
  clearToEnd: `${CSI}0K`,
  /** Clear from cursor to start of line */
  clearToStart: `${CSI}1K`,
} as const;

// Text styles
export const style = {
  /** Reset all styles */
  reset: `${CSI}0m`,
  /** Bold text */
  bold: `${CSI}1m`,
  /** Dim text */
  dim: `${CSI}2m`,
  /** Italic text */
  italic: `${CSI}3m`,
  /** Underline text */
  underline: `${CSI}4m`,
  /** Blinking text */
  blink: `${CSI}5m`,
  /** Reverse video */
  inverse: `${CSI}7m`,
  /** Hidden text */
  hidden: `${CSI}8m`,
  /** Strikethrough text */
  strikethrough: `${CSI}9m`,
} as const;

// Basic foreground colors (30-37)
export const fg = {
  black: `${CSI}30m`,
  red: `${CSI}31m`,
  green: `${CSI}32m`,
  yellow: `${CSI}33m`,
  blue: `${CSI}34m`,
  magenta: `${CSI}35m`,
  cyan: `${CSI}36m`,
  white: `${CSI}37m`,
  default: `${CSI}39m`,
  // Bright variants
  brightBlack: `${CSI}90m`,
  brightRed: `${CSI}91m`,
  brightGreen: `${CSI}92m`,
  brightYellow: `${CSI}93m`,
  brightBlue: `${CSI}94m`,
  brightMagenta: `${CSI}95m`,
  brightCyan: `${CSI}96m`,
  brightWhite: `${CSI}97m`,
  /** 256 color mode */
  color256: (n: number) => `${CSI}38;5;${n}m`,
  /** RGB color */
  rgb: (r: number, g: number, b: number) => `${CSI}38;2;${r};${g};${b}m`,
  /** Hex color */
  hex: (hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    return `${CSI}38;2;${r};${g};${b}m`;
  },
} as const;

// Basic background colors (40-47)
export const bg = {
  black: `${CSI}40m`,
  red: `${CSI}41m`,
  green: `${CSI}42m`,
  yellow: `${CSI}43m`,
  blue: `${CSI}44m`,
  magenta: `${CSI}45m`,
  cyan: `${CSI}46m`,
  white: `${CSI}47m`,
  default: `${CSI}49m`,
  // Bright variants
  brightBlack: `${CSI}100m`,
  brightRed: `${CSI}101m`,
  brightGreen: `${CSI}102m`,
  brightYellow: `${CSI}103m`,
  brightBlue: `${CSI}104m`,
  brightMagenta: `${CSI}105m`,
  brightCyan: `${CSI}106m`,
  brightWhite: `${CSI}107m`,
  /** 256 color mode */
  color256: (n: number) => `${CSI}48;5;${n}m`,
  /** RGB color */
  rgb: (r: number, g: number, b: number) => `${CSI}48;2;${r};${g};${b}m`,
  /** Hex color */
  hex: (hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    return `${CSI}48;2;${r};${g};${b}m`;
  },
} as const;

// Mouse tracking
export const mouse = {
  /** Enable mouse tracking */
  enable: `${CSI}?1000h${CSI}?1006h`,
  /** Disable mouse tracking */
  disable: `${CSI}?1000l${CSI}?1006l`,
} as const;

// Bracketed paste mode
export const paste = {
  /** Enable bracketed paste mode */
  enable: `${CSI}?2004h`,
  /** Disable bracketed paste mode */
  disable: `${CSI}?2004l`,
  /** Start sequence (received when paste begins) */
  start: `${ESC}[200~`,
  /** End sequence (received when paste ends) */
  end: `${ESC}[201~`,
} as const;

// Focus reporting
export const focus = {
  /** Enable focus reporting */
  enable: `${CSI}?1004h`,
  /** Disable focus reporting */
  disable: `${CSI}?1004l`,
} as const;

/**
 * Convert hex color to RGB
 */
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const bigint = parseInt(h, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

/**
 * Get terminal size
 */
export function getTerminalSize(): { rows: number; cols: number } {
  return {
    rows: process.stdout.rows ?? 24,
    cols: process.stdout.columns ?? 80,
  };
}

/**
 * Strip ANSI escape codes from a string
 */
export function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "");
}

/**
 * Check if a code point is a wide character (takes 2 columns)
 * Covers CJK, fullwidth forms, and some symbols
 */
function isWideCodePoint(cp: number): boolean {
  return (
    // CJK Unified Ideographs and extensions
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x20000 && cp <= 0x2a6df) ||
    (cp >= 0x2a700 && cp <= 0x2ebef) ||
    (cp >= 0x30000 && cp <= 0x323af) ||
    // CJK Compatibility Ideographs
    (cp >= 0xf900 && cp <= 0xfaff) ||
    // Hangul Syllables
    (cp >= 0xac00 && cp <= 0xd7af) ||
    // Hangul Jamo
    (cp >= 0x1100 && cp <= 0x11ff) ||
    // CJK Symbols and Punctuation
    (cp >= 0x3000 && cp <= 0x303f) ||
    // Hiragana
    (cp >= 0x3040 && cp <= 0x309f) ||
    // Katakana
    (cp >= 0x30a0 && cp <= 0x30ff) ||
    // Fullwidth Forms
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    // Enclosed CJK Letters and Months
    (cp >= 0x3200 && cp <= 0x32ff) ||
    // CJK Compatibility
    (cp >= 0x3300 && cp <= 0x33ff) ||
    // Bopomofo
    (cp >= 0x3100 && cp <= 0x312f)
  );
}

/**
 * Check if a code point is a zero-width character
 */
function isZeroWidth(cp: number): boolean {
  return (
    // Combining marks
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0xfe20 && cp <= 0xfe2f) ||
    // Zero-width characters
    cp === 0x200b || // ZERO WIDTH SPACE
    cp === 0x200c || // ZERO WIDTH NON-JOINER
    cp === 0x200d || // ZERO WIDTH JOINER
    cp === 0xfeff || // BYTE ORDER MARK / ZERO WIDTH NO-BREAK SPACE
    // Variation selectors
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  );
}

/**
 * Get the display width of a single grapheme cluster
 */
function graphemeWidth(grapheme: string): number {
  // Empty grapheme
  if (grapheme.length === 0) return 0;

  // Get first code point
  const cp = grapheme.codePointAt(0)!;

  // Check for emoji (most emoji are wide)
  // Emoji ranges are complex; this is a simplified check
  if (
    (cp >= 0x1f300 && cp <= 0x1f9ff) || // Misc Symbols and Pictographs, Emoticons, etc.
    (cp >= 0x2600 && cp <= 0x26ff) || // Misc Symbols
    (cp >= 0x2700 && cp <= 0x27bf) || // Dingbats
    (cp >= 0x1f600 && cp <= 0x1f64f) || // Emoticons
    (cp >= 0x1f680 && cp <= 0x1f6ff) || // Transport and Map Symbols
    (cp >= 0x1fa00 && cp <= 0x1faff) // Chess, Extended-A
  ) {
    return 2;
  }

  // Check for regional indicators (flags) - always come in pairs forming wide chars
  if (cp >= 0x1f1e6 && cp <= 0x1f1ff) {
    return grapheme.length >= 4 ? 2 : 1; // Flag emoji (2 regional indicators)
  }

  // Zero-width characters
  if (isZeroWidth(cp)) return 0;

  // Wide CJK characters
  if (isWideCodePoint(cp)) return 2;

  // Default: 1 column
  return 1;
}

/**
 * Get visible display width of a string (excluding ANSI codes)
 * Accounts for wide characters (CJK, emoji) and zero-width characters
 */
export function visibleLength(str: string): number {
  const stripped = stripAnsi(str);

  // Use Intl.Segmenter for proper grapheme segmentation
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let width = 0;

  for (const { segment } of segmenter.segment(stripped)) {
    width += graphemeWidth(segment);
  }

  return width;
}
