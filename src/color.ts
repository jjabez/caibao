/**
 * Bao Color - Terminal color profile detection and conversion
 *
 * Detects terminal color capabilities and provides functions to
 * convert colors to the appropriate format for the current terminal.
 */

/**
 * Color profile levels
 */
export type ColorProfile = "truecolor" | "ansi256" | "ansi" | "none";

/**
 * Color representation
 */
export interface Color {
  r: number;
  g: number;
  b: number;
}

/**
 * Detect the terminal's color profile based on environment variables
 */
export function detectColorProfile(): ColorProfile {
  // Check NO_COLOR first (https://no-color.org/)
  if (process.env.NO_COLOR !== undefined) {
    return "none";
  }

  // Check FORCE_COLOR
  const forceColor = process.env.FORCE_COLOR;
  if (forceColor !== undefined) {
    if (forceColor === "0") return "none";
    if (forceColor === "1") return "ansi";
    if (forceColor === "2") return "ansi256";
    if (forceColor === "3") return "truecolor";
    // Non-empty FORCE_COLOR enables color
    if (forceColor !== "") return "ansi256";
  }

  // Not a TTY - no colors
  if (!process.stdout.isTTY) {
    return "none";
  }

  // Check COLORTERM for truecolor support
  const colorTerm = process.env.COLORTERM;
  if (colorTerm === "truecolor" || colorTerm === "24bit") {
    return "truecolor";
  }

  // Check TERM for color support
  const term = process.env.TERM ?? "";

  // Truecolor terminals
  if (
    term.includes("truecolor") ||
    term.includes("24bit") ||
    term.includes("direct")
  ) {
    return "truecolor";
  }

  // Many modern terminals support truecolor even without advertising it
  // Check for known truecolor-capable terminals
  const termProgram = process.env.TERM_PROGRAM ?? "";
  const wtSession = process.env.WT_SESSION; // Windows Terminal
  const iterm = process.env.ITERM_SESSION_ID;
  const vscode = process.env.VSCODE_INJECTION;
  const konsole = process.env.KONSOLE_VERSION;

  if (wtSession || iterm || vscode || konsole) {
    return "truecolor";
  }

  if (
    termProgram === "iTerm.app" ||
    termProgram === "Apple_Terminal" ||
    termProgram === "Hyper" ||
    termProgram === "vscode"
  ) {
    return "truecolor";
  }

  // 256 color support
  if (
    term.includes("256color") ||
    term.includes("256") ||
    term === "xterm-kitty" ||
    term === "alacritty"
  ) {
    return "ansi256";
  }

  // Basic color support
  if (
    term.includes("color") ||
    term.includes("ansi") ||
    term.startsWith("xterm") ||
    term.startsWith("screen") ||
    term.startsWith("vt100") ||
    term.startsWith("rxvt") ||
    term === "linux" ||
    term === "cygwin"
  ) {
    return "ansi";
  }

  // Check if running in CI environments (usually support colors)
  if (process.env.CI) {
    return "ansi256";
  }

  // Default to basic colors if we have a TERM
  if (term) {
    return "ansi";
  }

  return "none";
}

// Cached color profile
let cachedProfile: ColorProfile | null = null;

/**
 * Get the current color profile (cached)
 */
export function getColorProfile(): ColorProfile {
  if (cachedProfile === null) {
    cachedProfile = detectColorProfile();
  }
  return cachedProfile;
}

/**
 * Set the color profile manually (useful for testing or overrides)
 */
export function setColorProfile(profile: ColorProfile): void {
  cachedProfile = profile;
}

/**
 * Reset the cached color profile (will re-detect on next call)
 */
export function resetColorProfile(): void {
  cachedProfile = null;
}

/**
 * Check if colors are enabled
 */
export function hasColors(): boolean {
  return getColorProfile() !== "none";
}

/**
 * Check if 256 colors are supported
 */
export function has256Colors(): boolean {
  const profile = getColorProfile();
  return profile === "ansi256" || profile === "truecolor";
}

/**
 * Check if truecolor (24-bit) is supported
 */
export function hasTrueColor(): boolean {
  return getColorProfile() === "truecolor";
}

/**
 * Parse a hex color string to RGB
 */
export function hexToRgb(hex: string): Color {
  const h = hex.replace("#", "");
  const bigint = parseInt(h, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255,
  };
}

/**
 * Convert RGB to hex string
 */
export function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((x) => {
        const hex = x.toString(16);
        return hex.length === 1 ? "0" + hex : hex;
      })
      .join("")
  );
}

/**
 * ANSI 256 color cube values (0-5 mapped to 0-255)
 */
const CUBE_STEPS = [0, 95, 135, 175, 215, 255];

/**
 * Convert RGB to the nearest ANSI 256 color code
 */
export function rgbToAnsi256(r: number, g: number, b: number): number {
  // Check for grayscale
  if (r === g && g === b) {
    if (r < 8) return 16; // Black
    if (r > 248) return 231; // White
    // Grayscale ramp (232-255, 24 shades)
    return Math.round((r - 8) / 10) + 232;
  }

  // Find nearest color in the 6x6x6 color cube
  const ri = findNearestCubeIndex(r);
  const gi = findNearestCubeIndex(g);
  const bi = findNearestCubeIndex(b);

  return 16 + 36 * ri + 6 * gi + bi;
}

/**
 * Find the nearest index in the color cube
 */
function findNearestCubeIndex(value: number): number {
  let minDist = Infinity;
  let index = 0;
  for (let i = 0; i < CUBE_STEPS.length; i++) {
    const dist = Math.abs(value - CUBE_STEPS[i]);
    if (dist < minDist) {
      minDist = dist;
      index = i;
    }
  }
  return index;
}

/**
 * ANSI 16 color mapping (basic colors)
 */
const ANSI_COLORS: Array<{ r: number; g: number; b: number; code: number }> = [
  { r: 0, g: 0, b: 0, code: 30 }, // Black
  { r: 128, g: 0, b: 0, code: 31 }, // Red
  { r: 0, g: 128, b: 0, code: 32 }, // Green
  { r: 128, g: 128, b: 0, code: 33 }, // Yellow
  { r: 0, g: 0, b: 128, code: 34 }, // Blue
  { r: 128, g: 0, b: 128, code: 35 }, // Magenta
  { r: 0, g: 128, b: 128, code: 36 }, // Cyan
  { r: 192, g: 192, b: 192, code: 37 }, // White
  { r: 128, g: 128, b: 128, code: 90 }, // Bright Black
  { r: 255, g: 0, b: 0, code: 91 }, // Bright Red
  { r: 0, g: 255, b: 0, code: 92 }, // Bright Green
  { r: 255, g: 255, b: 0, code: 93 }, // Bright Yellow
  { r: 0, g: 0, b: 255, code: 94 }, // Bright Blue
  { r: 255, g: 0, b: 255, code: 95 }, // Bright Magenta
  { r: 0, g: 255, b: 255, code: 96 }, // Bright Cyan
  { r: 255, g: 255, b: 255, code: 97 }, // Bright White
];

/**
 * Convert RGB to the nearest ANSI 16 color code
 */
export function rgbToAnsi(r: number, g: number, b: number): number {
  let minDist = Infinity;
  let code = 37; // Default to white

  for (const color of ANSI_COLORS) {
    const dist = colorDistance(r, g, b, color.r, color.g, color.b);
    if (dist < minDist) {
      minDist = dist;
      code = color.code;
    }
  }

  return code;
}

/**
 * Calculate color distance (simple Euclidean in RGB space)
 */
function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  // Weighted distance (human eye is more sensitive to green)
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
}

/**
 * Generate a foreground color escape sequence for the current profile
 */
export function fgColor(r: number, g: number, b: number): string {
  const profile = getColorProfile();

  if (profile === "none") {
    return "";
  }

  if (profile === "truecolor") {
    return `\x1b[38;2;${r};${g};${b}m`;
  }

  if (profile === "ansi256") {
    const code = rgbToAnsi256(r, g, b);
    return `\x1b[38;5;${code}m`;
  }

  // ANSI 16 colors
  const code = rgbToAnsi(r, g, b);
  return `\x1b[${code}m`;
}

/**
 * Generate a background color escape sequence for the current profile
 */
export function bgColor(r: number, g: number, b: number): string {
  const profile = getColorProfile();

  if (profile === "none") {
    return "";
  }

  if (profile === "truecolor") {
    return `\x1b[48;2;${r};${g};${b}m`;
  }

  if (profile === "ansi256") {
    const code = rgbToAnsi256(r, g, b);
    return `\x1b[48;5;${code}m`;
  }

  // ANSI 16 colors (background codes are fg + 10)
  const code = rgbToAnsi(r, g, b);
  return `\x1b[${code + 10}m`;
}

/**
 * Generate a foreground color from hex for the current profile
 */
export function fgHex(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  return fgColor(r, g, b);
}

/**
 * Generate a background color from hex for the current profile
 */
export function bgHex(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  return bgColor(r, g, b);
}

/**
 * Adaptive color - automatically uses the best available format
 */
export interface AdaptiveColor {
  /** Truecolor hex value */
  truecolor?: string;
  /** ANSI 256 color code (0-255) */
  ansi256?: number;
  /** ANSI 16 color code (30-37, 90-97 for fg) */
  ansi?: number;
}

/**
 * Create a foreground color that adapts to terminal capabilities
 */
export function adaptiveFg(color: AdaptiveColor): string {
  const profile = getColorProfile();

  if (profile === "none") {
    return "";
  }

  if (profile === "truecolor" && color.truecolor) {
    return fgHex(color.truecolor);
  }

  if (profile === "ansi256" || profile === "truecolor") {
    if (color.ansi256 !== undefined) {
      return `\x1b[38;5;${color.ansi256}m`;
    }
    if (color.truecolor) {
      const { r, g, b } = hexToRgb(color.truecolor);
      return `\x1b[38;5;${rgbToAnsi256(r, g, b)}m`;
    }
  }

  if (color.ansi !== undefined) {
    return `\x1b[${color.ansi}m`;
  }

  if (color.ansi256 !== undefined) {
    // Convert 256 to 16
    // This is a rough approximation
    if (color.ansi256 < 16) {
      return `\x1b[${color.ansi256 < 8 ? 30 + color.ansi256 : 82 + color.ansi256}m`;
    }
  }

  if (color.truecolor) {
    const { r, g, b } = hexToRgb(color.truecolor);
    return `\x1b[${rgbToAnsi(r, g, b)}m`;
  }

  return "";
}

/**
 * Create a background color that adapts to terminal capabilities
 */
export function adaptiveBg(color: AdaptiveColor): string {
  const profile = getColorProfile();

  if (profile === "none") {
    return "";
  }

  if (profile === "truecolor" && color.truecolor) {
    return bgHex(color.truecolor);
  }

  if (profile === "ansi256" || profile === "truecolor") {
    if (color.ansi256 !== undefined) {
      return `\x1b[48;5;${color.ansi256}m`;
    }
    if (color.truecolor) {
      const { r, g, b } = hexToRgb(color.truecolor);
      return `\x1b[48;5;${rgbToAnsi256(r, g, b)}m`;
    }
  }

  if (color.ansi !== undefined) {
    return `\x1b[${color.ansi + 10}m`;
  }

  if (color.ansi256 !== undefined) {
    if (color.ansi256 < 16) {
      return `\x1b[${color.ansi256 < 8 ? 40 + color.ansi256 : 92 + color.ansi256}m`;
    }
  }

  if (color.truecolor) {
    const { r, g, b } = hexToRgb(color.truecolor);
    return `\x1b[${rgbToAnsi(r, g, b) + 10}m`;
  }

  return "";
}

// ============================================================================
// Light/Dark Mode Detection
// ============================================================================

/**
 * Theme mode
 */
export type ThemeMode = "light" | "dark" | "unknown";

// Cached theme mode
let cachedThemeMode: ThemeMode | null = null;

/**
 * Detect terminal theme (light or dark background)
 *
 * Detection methods in order of reliability:
 * 1. COLORFGBG environment variable
 * 2. Terminal-specific environment variables
 * 3. Default based on common terminal defaults
 */
export function detectThemeMode(): ThemeMode {
  // Check COLORFGBG (format: "fg;bg" where values are color indices)
  const colorFgBg = process.env.COLORFGBG;
  if (colorFgBg) {
    const parts = colorFgBg.split(";");
    if (parts.length >= 2) {
      const bg = parseInt(parts[parts.length - 1], 10);
      // Color indices 0, 8 are black/dark gray (dark mode)
      // Color indices 7, 15 are white/light gray (light mode)
      if (bg === 0 || bg === 8) return "dark";
      if (bg === 7 || bg === 15) return "light";
      // For 256 colors, lower values tend to be darker
      if (bg < 8) return "dark";
      if (bg > 230) return "light";
    }
  }

  // Check for macOS dark mode
  if (process.env.TERM_PROGRAM === "Apple_Terminal") {
    // Apple Terminal follows system appearance
    // Unfortunately we can't easily detect this without spawning a process
    return "unknown";
  }

  // iTerm2 has a profile name that might indicate theme
  const itermProfile = process.env.ITERM_PROFILE;
  if (itermProfile) {
    const lowerProfile = itermProfile.toLowerCase();
    if (lowerProfile.includes("light")) return "light";
    if (lowerProfile.includes("dark")) return "dark";
  }

  // VS Code terminal
  if (process.env.VSCODE_INJECTION || process.env.TERM_PROGRAM === "vscode") {
    // VS Code default is dark
    return "dark";
  }

  // Windows Terminal
  if (process.env.WT_SESSION) {
    // Windows Terminal default is dark
    return "dark";
  }

  // Most modern terminals default to dark mode
  const term = process.env.TERM ?? "";
  if (
    term.includes("xterm") ||
    term.includes("screen") ||
    term.includes("tmux") ||
    term === "linux"
  ) {
    return "dark";
  }

  return "unknown";
}

/**
 * Get the current theme mode (cached)
 */
export function getThemeMode(): ThemeMode {
  if (cachedThemeMode === null) {
    cachedThemeMode = detectThemeMode();
  }
  return cachedThemeMode;
}

/**
 * Set the theme mode manually
 */
export function setThemeMode(mode: ThemeMode): void {
  cachedThemeMode = mode;
}

/**
 * Reset the cached theme mode (will re-detect on next call)
 */
export function resetThemeMode(): void {
  cachedThemeMode = null;
}

/**
 * Check if terminal is in dark mode
 */
export function isDarkMode(): boolean {
  const mode = getThemeMode();
  // Default to dark if unknown (most common)
  return mode !== "light";
}

/**
 * Check if terminal is in light mode
 */
export function isLightMode(): boolean {
  return getThemeMode() === "light";
}

/**
 * Themed color - different colors for light and dark mode
 */
export interface ThemedColor {
  /** Color for light mode */
  light: string;
  /** Color for dark mode */
  dark: string;
}

/**
 * Get the appropriate color based on current theme
 */
export function themed(color: ThemedColor): string {
  return isDarkMode() ? color.dark : color.light;
}

/**
 * Create a themed foreground color
 */
export function themedFg(color: ThemedColor): string {
  return fgHex(themed(color));
}

/**
 * Create a themed background color
 */
export function themedBg(color: ThemedColor): string {
  return bgHex(themed(color));
}

/**
 * Complete adaptive color with theme support
 */
export interface CompleteAdaptiveColor {
  /** Light mode colors */
  light?: AdaptiveColor;
  /** Dark mode colors */
  dark?: AdaptiveColor;
}

/**
 * Create a fully adaptive foreground color (theme + capability aware)
 */
export function completeAdaptiveFg(color: CompleteAdaptiveColor): string {
  const themeColor = isDarkMode() ? color.dark : color.light;
  if (!themeColor) {
    // Fall back to the other theme's color
    const fallback = isDarkMode() ? color.light : color.dark;
    if (!fallback) return "";
    return adaptiveFg(fallback);
  }
  return adaptiveFg(themeColor);
}

/**
 * Create a fully adaptive background color (theme + capability aware)
 */
export function completeAdaptiveBg(color: CompleteAdaptiveColor): string {
  const themeColor = isDarkMode() ? color.dark : color.light;
  if (!themeColor) {
    const fallback = isDarkMode() ? color.light : color.dark;
    if (!fallback) return "";
    return adaptiveBg(fallback);
  }
  return adaptiveBg(themeColor);
}

// ============================================================================
// Predefined Color Palettes
// ============================================================================

/**
 * Standard semantic colors that adapt to light/dark mode
 */
export const semanticColors = {
  /** Primary action color */
  primary: { light: "#0066cc", dark: "#58a6ff" },
  /** Secondary/muted color */
  secondary: { light: "#586069", dark: "#8b949e" },
  /** Success/positive color */
  success: { light: "#22863a", dark: "#3fb950" },
  /** Warning color */
  warning: { light: "#b08800", dark: "#d29922" },
  /** Error/danger color */
  danger: { light: "#cb2431", dark: "#f85149" },
  /** Info color */
  info: { light: "#0366d6", dark: "#58a6ff" },
  /** Muted/subtle text */
  muted: { light: "#6a737d", dark: "#8b949e" },
  /** Default text */
  text: { light: "#24292e", dark: "#c9d1d9" },
  /** Background color */
  background: { light: "#ffffff", dark: "#0d1117" },
  /** Border color */
  border: { light: "#e1e4e8", dark: "#30363d" },
} as const;

/**
 * Get a semantic color for the current theme
 */
export function semantic(name: keyof typeof semanticColors): string {
  return themed(semanticColors[name]);
}

/**
 * Get a semantic foreground color
 */
export function semanticFg(name: keyof typeof semanticColors): string {
  return themedFg(semanticColors[name]);
}

/**
 * Get a semantic background color
 */
export function semanticBg(name: keyof typeof semanticColors): string {
  return themedBg(semanticColors[name]);
}
