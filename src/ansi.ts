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
 * Get visible length of a string (excluding ANSI codes)
 */
export function visibleLength(str: string): number {
  return stripAnsi(str).length;
}
