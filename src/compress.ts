/**
 * Bao ANSI Compression - Optimize escape sequences
 *
 * Reduces redundant ANSI escape sequences to minimize
 * terminal output size and improve rendering performance.
 */

/**
 * Tracked style state for optimization
 */
interface StyleState {
  fg: string | null; // Current foreground color sequence
  bg: string | null; // Current background color sequence
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  blink: boolean;
  inverse: boolean;
  hidden: boolean;
  strikethrough: boolean;
}

/**
 * Create initial style state
 */
function createStyleState(): StyleState {
  return {
    fg: null,
    bg: null,
    bold: false,
    dim: false,
    italic: false,
    underline: false,
    blink: false,
    inverse: false,
    hidden: false,
    strikethrough: false,
  };
}

/**
 * Parse SGR (Select Graphic Rendition) parameters
 */
function parseSGR(seq: string): number[] {
  // Extract parameters from ESC[...m
  const match = seq.match(/^\x1b\[([\d;]*)m$/);
  if (!match) return [];

  const params = match[1];
  if (params === "") return [0]; // ESC[m is equivalent to ESC[0m

  return params.split(";").map((p) => parseInt(p, 10) || 0);
}

/**
 * Apply SGR parameters to style state and return what changed
 */
function applySGR(state: StyleState, params: number[]): void {
  let i = 0;
  while (i < params.length) {
    const p = params[i];

    if (p === 0) {
      // Reset all
      state.fg = null;
      state.bg = null;
      state.bold = false;
      state.dim = false;
      state.italic = false;
      state.underline = false;
      state.blink = false;
      state.inverse = false;
      state.hidden = false;
      state.strikethrough = false;
    } else if (p === 1) {
      state.bold = true;
    } else if (p === 2) {
      state.dim = true;
    } else if (p === 3) {
      state.italic = true;
    } else if (p === 4) {
      state.underline = true;
    } else if (p === 5) {
      state.blink = true;
    } else if (p === 7) {
      state.inverse = true;
    } else if (p === 8) {
      state.hidden = true;
    } else if (p === 9) {
      state.strikethrough = true;
    } else if (p === 22) {
      state.bold = false;
      state.dim = false;
    } else if (p === 23) {
      state.italic = false;
    } else if (p === 24) {
      state.underline = false;
    } else if (p === 25) {
      state.blink = false;
    } else if (p === 27) {
      state.inverse = false;
    } else if (p === 28) {
      state.hidden = false;
    } else if (p === 29) {
      state.strikethrough = false;
    } else if (p >= 30 && p <= 37) {
      // Basic foreground colors
      state.fg = `\x1b[${p}m`;
    } else if (p === 38) {
      // Extended foreground color
      if (params[i + 1] === 5 && i + 2 < params.length) {
        // 256 color
        state.fg = `\x1b[38;5;${params[i + 2]}m`;
        i += 2;
      } else if (params[i + 1] === 2 && i + 4 < params.length) {
        // RGB color
        state.fg = `\x1b[38;2;${params[i + 2]};${params[i + 3]};${params[i + 4]}m`;
        i += 4;
      }
    } else if (p === 39) {
      // Default foreground
      state.fg = null;
    } else if (p >= 40 && p <= 47) {
      // Basic background colors
      state.bg = `\x1b[${p}m`;
    } else if (p === 48) {
      // Extended background color
      if (params[i + 1] === 5 && i + 2 < params.length) {
        // 256 color
        state.bg = `\x1b[48;5;${params[i + 2]}m`;
        i += 2;
      } else if (params[i + 1] === 2 && i + 4 < params.length) {
        // RGB color
        state.bg = `\x1b[48;2;${params[i + 2]};${params[i + 3]};${params[i + 4]}m`;
        i += 4;
      }
    } else if (p === 49) {
      // Default background
      state.bg = null;
    } else if (p >= 90 && p <= 97) {
      // Bright foreground colors
      state.fg = `\x1b[${p}m`;
    } else if (p >= 100 && p <= 107) {
      // Bright background colors
      state.bg = `\x1b[${p}m`;
    }

    i++;
  }
}

/**
 * Extract SGR parameters from a color sequence
 */
function extractColorParams(colorSeq: string | null, defaultCode: number): number[] {
  if (!colorSeq) return [defaultCode];

  const match = colorSeq.match(/^\x1b\[([\d;]+)m$/);
  if (!match) return [defaultCode];

  return match[1].split(";").map((p) => parseInt(p, 10));
}

/**
 * Generate minimal SGR sequence to transition from one state to another
 */
function generateTransition(from: StyleState, to: StyleState): string {
  const params: number[] = [];

  // Check if we need a reset (turning off any style attribute)
  const needsReset =
    (from.bold && !to.bold) ||
    (from.dim && !to.dim) ||
    (from.italic && !to.italic) ||
    (from.underline && !to.underline) ||
    (from.blink && !to.blink) ||
    (from.inverse && !to.inverse) ||
    (from.hidden && !to.hidden) ||
    (from.strikethrough && !to.strikethrough);

  if (needsReset) {
    // It's more efficient to reset and re-apply than to use individual off codes
    params.push(0);

    // Re-apply styles that should remain
    if (to.bold) params.push(1);
    if (to.dim) params.push(2);
    if (to.italic) params.push(3);
    if (to.underline) params.push(4);
    if (to.blink) params.push(5);
    if (to.inverse) params.push(7);
    if (to.hidden) params.push(8);
    if (to.strikethrough) params.push(9);

    // Add colors if needed (reset clears colors too)
    if (to.fg) params.push(...extractColorParams(to.fg, 39));
    if (to.bg) params.push(...extractColorParams(to.bg, 49));

    return params.length > 0 ? `\x1b[${params.join(";")}m` : "";
  }

  // No reset needed - just apply new styles
  if (!from.bold && to.bold) params.push(1);
  if (!from.dim && to.dim) params.push(2);
  if (!from.italic && to.italic) params.push(3);
  if (!from.underline && to.underline) params.push(4);
  if (!from.blink && to.blink) params.push(5);
  if (!from.inverse && to.inverse) params.push(7);
  if (!from.hidden && to.hidden) params.push(8);
  if (!from.strikethrough && to.strikethrough) params.push(9);

  // Handle colors - combine into same sequence if possible
  if (from.fg !== to.fg) {
    params.push(...extractColorParams(to.fg, 39));
  }
  if (from.bg !== to.bg) {
    params.push(...extractColorParams(to.bg, 49));
  }

  return params.length > 0 ? `\x1b[${params.join(";")}m` : "";
}

/**
 * Compress ANSI escape sequences in a string
 *
 * This function:
 * - Removes redundant sequences
 * - Combines adjacent style sequences
 * - Eliminates no-op transitions
 */
export function compress(input: string): string {
  // Quick check - if no escape sequences, return as-is
  if (!input.includes("\x1b[")) {
    return input;
  }

  const result: string[] = [];
  const currentState = createStyleState();
  const pendingState = createStyleState();

  // Regex to match ANSI escape sequences
  const regex = /\x1b\[[\d;]*[A-Za-z]|\x1b\][^\x07]*\x07/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    // Get text before this sequence
    const textBefore = input.slice(lastIndex, match.index);

    // If there's text, we need to output it with the current pending styles
    if (textBefore) {
      // Generate transition from current state to pending state
      const transition = generateTransition(currentState, pendingState);
      if (transition) {
        result.push(transition);
        // Update current state to match pending
        Object.assign(currentState, pendingState);
      }
      result.push(textBefore);
    }

    const seq = match[0];

    // Check if it's an SGR sequence (ends with 'm')
    if (seq.endsWith("m") && seq.startsWith("\x1b[")) {
      const params = parseSGR(seq);
      applySGR(pendingState, params);
    } else {
      // Non-SGR sequence - pass through as-is
      result.push(seq);
    }

    lastIndex = regex.lastIndex;
  }

  // Handle remaining text after last sequence
  const remainingText = input.slice(lastIndex);
  if (remainingText) {
    const transition = generateTransition(currentState, pendingState);
    if (transition) {
      result.push(transition);
    }
    result.push(remainingText);
  }

  return result.join("");
}

/**
 * Remove all ANSI escape sequences from a string
 */
export function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[\d;]*[A-Za-z]|\x1b\][^\x07]*\x07/g, "");
}

/**
 * Count the number of ANSI escape sequences in a string
 */
export function countSequences(str: string): number {
  const matches = str.match(/\x1b\[[\d;]*[A-Za-z]|\x1b\][^\x07]*\x07/g);
  return matches ? matches.length : 0;
}

/**
 * Calculate compression ratio
 */
export function compressionRatio(original: string, compressed: string): number {
  if (original.length === 0) return 1;
  return compressed.length / original.length;
}

/**
 * Optimize cursor movements
 *
 * Combines multiple cursor movements into single sequences
 * and removes redundant movements.
 */
export function optimizeCursor(input: string): string {
  // Quick check
  if (!input.includes("\x1b[")) {
    return input;
  }

  let result = input;

  // Remove cursor movements that cancel out
  // e.g., ESC[A ESC[B (up then down) = no movement
  result = result.replace(/\x1b\[(\d*)A\x1b\[(\d*)B/g, (_, up, down) => {
    const upN = parseInt(up || "1", 10);
    const downN = parseInt(down || "1", 10);
    const diff = upN - downN;
    if (diff === 0) return "";
    if (diff > 0) return `\x1b[${diff}A`;
    return `\x1b[${-diff}B`;
  });

  result = result.replace(/\x1b\[(\d*)B\x1b\[(\d*)A/g, (_, down, up) => {
    const downN = parseInt(down || "1", 10);
    const upN = parseInt(up || "1", 10);
    const diff = downN - upN;
    if (diff === 0) return "";
    if (diff > 0) return `\x1b[${diff}B`;
    return `\x1b[${-diff}A`;
  });

  // Same for left/right
  result = result.replace(/\x1b\[(\d*)C\x1b\[(\d*)D/g, (_, right, left) => {
    const rightN = parseInt(right || "1", 10);
    const leftN = parseInt(left || "1", 10);
    const diff = rightN - leftN;
    if (diff === 0) return "";
    if (diff > 0) return `\x1b[${diff}C`;
    return `\x1b[${-diff}D`;
  });

  result = result.replace(/\x1b\[(\d*)D\x1b\[(\d*)C/g, (_, left, right) => {
    const leftN = parseInt(left || "1", 10);
    const rightN = parseInt(right || "1", 10);
    const diff = leftN - rightN;
    if (diff === 0) return "";
    if (diff > 0) return `\x1b[${diff}D`;
    return `\x1b[${-diff}C`;
  });

  // Combine consecutive same-direction movements
  result = result.replace(/(\x1b\[(\d*)A)+/g, (match) => {
    const total = match
      .split("\x1b[")
      .filter(Boolean)
      .reduce((sum, part) => {
        const n = parseInt(part.replace("A", "") || "1", 10);
        return sum + n;
      }, 0);
    return total === 1 ? "\x1b[A" : `\x1b[${total}A`;
  });

  result = result.replace(/(\x1b\[(\d*)B)+/g, (match) => {
    const total = match
      .split("\x1b[")
      .filter(Boolean)
      .reduce((sum, part) => {
        const n = parseInt(part.replace("B", "") || "1", 10);
        return sum + n;
      }, 0);
    return total === 1 ? "\x1b[B" : `\x1b[${total}B`;
  });

  result = result.replace(/(\x1b\[(\d*)C)+/g, (match) => {
    const total = match
      .split("\x1b[")
      .filter(Boolean)
      .reduce((sum, part) => {
        const n = parseInt(part.replace("C", "") || "1", 10);
        return sum + n;
      }, 0);
    return total === 1 ? "\x1b[C" : `\x1b[${total}C`;
  });

  result = result.replace(/(\x1b\[(\d*)D)+/g, (match) => {
    const total = match
      .split("\x1b[")
      .filter(Boolean)
      .reduce((sum, part) => {
        const n = parseInt(part.replace("D", "") || "1", 10);
        return sum + n;
      }, 0);
    return total === 1 ? "\x1b[D" : `\x1b[${total}D`;
  });

  return result;
}

/**
 * Full optimization pass - compress styles and optimize cursor
 */
export function optimize(input: string): string {
  return optimizeCursor(compress(input));
}
