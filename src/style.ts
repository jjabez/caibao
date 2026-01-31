/**
 * Bao Style - Lip Gloss inspired styling
 * Composable style functions for terminal UI
 */

import { fg, bg, style as ansiStyle, stripAnsi, visibleLength } from "./ansi";

export interface Style {
  // Colors
  foreground?: string;
  background?: string;

  // Text styles
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  inverse?: boolean;
  blink?: boolean;

  // Text transformation
  transform?: "uppercase" | "lowercase" | "capitalize" | "none";

  // Layout
  width?: number;
  height?: number;
  maxWidth?: number;
  maxHeight?: number;
  padding?: number | [number, number] | [number, number, number, number];
  margin?: number | [number, number] | [number, number, number, number];

  // Alignment
  align?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";

  // Border
  border?: "none" | "single" | "double" | "rounded" | "thick" | "hidden";
  borderTop?: boolean;
  borderRight?: boolean;
  borderBottom?: boolean;
  borderLeft?: boolean;
  borderForeground?: string;
  borderBackground?: string;

  // Inline mode (no block formatting)
  inline?: boolean;

  // Tab width for tab character rendering
  tabWidth?: number;
}

// Border character sets
const borders = {
  single: { tl: "┌", tr: "┐", bl: "└", br: "┘", h: "─", v: "│" },
  double: { tl: "╔", tr: "╗", bl: "╚", br: "╝", h: "═", v: "║" },
  rounded: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
  thick: { tl: "┏", tr: "┓", bl: "┗", br: "┛", h: "━", v: "┃" },
  hidden: { tl: " ", tr: " ", bl: " ", br: " ", h: " ", v: " " },
};

/**
 * Apply text transformation
 */
function applyTransform(text: string, transform?: string): string {
  if (!transform || transform === "none") return text;

  switch (transform) {
    case "uppercase":
      return text.toUpperCase();
    case "lowercase":
      return text.toLowerCase();
    case "capitalize":
      return text.replace(/\b\w/g, (c) => c.toUpperCase());
    default:
      return text;
  }
}

/**
 * Expand tabs to spaces
 */
function expandTabs(text: string, tabWidth: number = 4): string {
  return text.replace(/\t/g, " ".repeat(tabWidth));
}

/**
 * Truncate text to max width, adding ellipsis if needed
 * Properly handles ANSI codes, wide chars, and grapheme clusters
 */
function truncateWidth(text: string, maxWidth: number): string {
  if (visibleLength(text) <= maxWidth) return text;

  // Reserve 1 column for ellipsis
  const targetWidth = maxWidth - 1;
  if (targetWidth <= 0) return "…";

  // Use Intl.Segmenter for proper grapheme segmentation
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let result = "";
  let currentWidth = 0;
  let inAnsi = false;
  let ansiBuffer = "";

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    // Track ANSI sequences
    if (char === "\x1b") {
      inAnsi = true;
      ansiBuffer = char;
      continue;
    }

    if (inAnsi) {
      ansiBuffer += char;
      if (char >= "A" && char <= "Z" || char >= "a" && char <= "z") {
        // End of ANSI sequence - include it in result
        result += ansiBuffer;
        inAnsi = false;
        ansiBuffer = "";
      }
      continue;
    }

    // Check if this starts a multi-byte grapheme
    const remaining = text.slice(i);
    const segments = [...segmenter.segment(remaining)];
    if (segments.length === 0) break;

    const grapheme = segments[0].segment;
    const graphemeLen = grapheme.length;

    // Calculate width of this grapheme
    const stripped = stripAnsi(grapheme);
    const width = visibleLength(stripped);

    if (currentWidth + width > targetWidth) {
      break;
    }

    result += grapheme;
    currentWidth += width;
    i += graphemeLen - 1; // -1 because loop will increment
  }

  return result + "…";
}

/**
 * Apply a style to text
 */
export function render(text: string, style: Style = {}): string {
  let result = text;

  // Expand tabs first
  if (style.tabWidth !== undefined) {
    result = expandTabs(result, style.tabWidth);
  }

  // Apply text transformation
  if (style.transform) {
    result = applyTransform(result, style.transform);
  }

  // Apply text styles
  let prefix = "";
  let suffix = "";

  if (style.bold) prefix += ansiStyle.bold;
  if (style.dim) prefix += ansiStyle.dim;
  if (style.italic) prefix += ansiStyle.italic;
  if (style.underline) prefix += ansiStyle.underline;
  if (style.strikethrough) prefix += ansiStyle.strikethrough;
  if (style.inverse) prefix += ansiStyle.inverse;
  if (style.blink) prefix += ansiStyle.blink;

  if (style.foreground) {
    if (style.foreground.startsWith("#")) {
      prefix += fg.hex(style.foreground);
    } else if (style.foreground in fg) {
      prefix += (fg as Record<string, string>)[style.foreground];
    }
  }

  if (style.background) {
    if (style.background.startsWith("#")) {
      prefix += bg.hex(style.background);
    } else if (style.background in bg) {
      prefix += (bg as Record<string, string>)[style.background];
    }
  }

  if (prefix) {
    suffix = ansiStyle.reset;
  }

  // For inline mode, just apply styles without block formatting
  if (style.inline) {
    return prefix + result + suffix;
  }

  // Apply prefix/suffix to each line
  let lines = result.split("\n").map((line) => prefix + line + suffix);

  // Apply max width (truncation)
  if (style.maxWidth) {
    lines = lines.map((line) => truncateWidth(line, style.maxWidth!));
  }

  // Apply max height (truncation)
  if (style.maxHeight && lines.length > style.maxHeight) {
    lines = lines.slice(0, style.maxHeight);
  }

  // Get padding values
  const [padTop, padRight, padBottom, padLeft] = normalizeSides(
    style.padding ?? 0
  );

  // Get margin values
  const [marginTop, marginRight, marginBottom, marginLeft] = normalizeSides(
    style.margin ?? 0
  );

  // Calculate content width
  let contentWidth =
    style.width ??
    Math.max(...lines.map((l) => visibleLength(l))) + padLeft + padRight;

  // Apply horizontal padding and alignment
  let paddedLines = lines.map((line) => {
    const lineWidth = visibleLength(line);
    const innerWidth = contentWidth - padLeft - padRight;

    // Align text within the inner width (clamp to 0 to avoid RangeError on repeat)
    let alignedLine = line;
    if (style.align === "center") {
      const space = Math.max(0, innerWidth - lineWidth);
      const leftSpace = Math.floor(space / 2);
      const rightSpace = space - leftSpace;
      alignedLine = " ".repeat(leftSpace) + line + " ".repeat(rightSpace);
    } else if (style.align === "right") {
      alignedLine = " ".repeat(Math.max(0, innerWidth - lineWidth)) + line;
    } else {
      alignedLine = line + " ".repeat(Math.max(0, innerWidth - lineWidth));
    }

    // Add horizontal padding
    return " ".repeat(padLeft) + alignedLine + " ".repeat(padRight);
  });

  // Apply vertical padding
  const emptyLine = " ".repeat(contentWidth);
  for (let i = 0; i < padTop; i++) {
    paddedLines.unshift(emptyLine);
  }
  for (let i = 0; i < padBottom; i++) {
    paddedLines.push(emptyLine);
  }

  // Apply height
  if (style.height) {
    const targetHeight = style.height;
    const currentHeight = paddedLines.length;

    if (currentHeight < targetHeight) {
      const diff = targetHeight - currentHeight;
      if (style.verticalAlign === "middle") {
        const topPad = Math.floor(diff / 2);
        const bottomPad = diff - topPad;
        for (let i = 0; i < topPad; i++) paddedLines.unshift(emptyLine);
        for (let i = 0; i < bottomPad; i++) paddedLines.push(emptyLine);
      } else if (style.verticalAlign === "bottom") {
        for (let i = 0; i < diff; i++) paddedLines.unshift(emptyLine);
      } else {
        for (let i = 0; i < diff; i++) paddedLines.push(emptyLine);
      }
    } else if (currentHeight > targetHeight) {
      paddedLines = paddedLines.slice(0, targetHeight);
    }
  }

  // Apply border
  const hasBorder = style.border && style.border !== "none";
  const hasIndividualBorders =
    style.borderTop || style.borderRight || style.borderBottom || style.borderLeft;

  if (hasBorder || hasIndividualBorders) {
    const borderStyle = style.border && style.border !== "none" ? style.border : "single";
    const b = borders[borderStyle];

    // Determine which borders to draw
    const drawTop = hasIndividualBorders ? style.borderTop !== false : true;
    const drawRight = hasIndividualBorders ? style.borderRight !== false : true;
    const drawBottom = hasIndividualBorders ? style.borderBottom !== false : true;
    const drawLeft = hasIndividualBorders ? style.borderLeft !== false : true;

    // Build border color/style
    let borderPrefix = "";
    let borderSuffix = "";

    if (style.borderForeground) {
      if (style.borderForeground.startsWith("#")) {
        borderPrefix += fg.hex(style.borderForeground);
      } else if (style.borderForeground in fg) {
        borderPrefix += (fg as Record<string, string>)[style.borderForeground];
      }
    }

    if (style.borderBackground) {
      if (style.borderBackground.startsWith("#")) {
        borderPrefix += bg.hex(style.borderBackground);
      } else if (style.borderBackground in bg) {
        borderPrefix += (bg as Record<string, string>)[style.borderBackground];
      }
    }

    if (borderPrefix) {
      borderSuffix = ansiStyle.reset;
    }

    const width = visibleLength(paddedLines[0] || "");

    // Build borders
    const leftChar = drawLeft ? borderPrefix + b.v + borderSuffix : "";
    const rightChar = drawRight ? borderPrefix + b.v + borderSuffix : "";

    paddedLines = paddedLines.map((line) => leftChar + line + rightChar);

    if (drawTop) {
      const tl = drawLeft ? b.tl : b.h;
      const tr = drawRight ? b.tr : b.h;
      const topBorder = borderPrefix + tl + b.h.repeat(width) + tr + borderSuffix;
      paddedLines.unshift(topBorder);
    }

    if (drawBottom) {
      const bl = drawLeft ? b.bl : b.h;
      const br = drawRight ? b.br : b.h;
      const bottomBorder = borderPrefix + bl + b.h.repeat(width) + br + borderSuffix;
      paddedLines.push(bottomBorder);
    }
  }

  // Apply margin
  if (marginTop > 0 || marginBottom > 0 || marginLeft > 0 || marginRight > 0) {
    const lineWidth = visibleLength(paddedLines[0] || "");
    const marginLine = " ".repeat(marginLeft + lineWidth + marginRight);

    paddedLines = paddedLines.map((line) => " ".repeat(marginLeft) + line);

    for (let i = 0; i < marginTop; i++) {
      paddedLines.unshift(marginLine);
    }
    for (let i = 0; i < marginBottom; i++) {
      paddedLines.push(marginLine);
    }
  }

  return paddedLines.join("\n");
}

/**
 * Create a styled text renderer
 */
export function style(baseStyle: Style = {}) {
  const s = {
    render: (text: string) => render(text, baseStyle),

    // Get the underlying style object
    style: () => ({ ...baseStyle }),

    // Copy/inherit styles
    copy: () => style({ ...baseStyle }),
    inherit: (other: Style) => style({ ...baseStyle, ...other }),

    // Chainable style methods - Colors
    foreground: (color: string) => style({ ...baseStyle, foreground: color }),
    background: (color: string) => style({ ...baseStyle, background: color }),
    fg: (color: string) => style({ ...baseStyle, foreground: color }),
    bg: (color: string) => style({ ...baseStyle, background: color }),

    // Text styles
    bold: (v = true) => style({ ...baseStyle, bold: v }),
    dim: (v = true) => style({ ...baseStyle, dim: v }),
    italic: (v = true) => style({ ...baseStyle, italic: v }),
    underline: (v = true) => style({ ...baseStyle, underline: v }),
    strikethrough: (v = true) => style({ ...baseStyle, strikethrough: v }),
    inverse: (v = true) => style({ ...baseStyle, inverse: v }),
    blink: (v = true) => style({ ...baseStyle, blink: v }),

    // Text transformation
    transform: (t: "uppercase" | "lowercase" | "capitalize" | "none") =>
      style({ ...baseStyle, transform: t }),
    uppercase: () => style({ ...baseStyle, transform: "uppercase" }),
    lowercase: () => style({ ...baseStyle, transform: "lowercase" }),
    capitalize: () => style({ ...baseStyle, transform: "capitalize" }),

    // Layout
    width: (w: number) => style({ ...baseStyle, width: w }),
    height: (h: number) => style({ ...baseStyle, height: h }),
    maxWidth: (w: number) => style({ ...baseStyle, maxWidth: w }),
    maxHeight: (h: number) => style({ ...baseStyle, maxHeight: h }),
    padding: (p: number | [number, number] | [number, number, number, number]) =>
      style({ ...baseStyle, padding: p }),
    paddingTop: (p: number) => {
      const [, r, b, l] = normalizeSides(baseStyle.padding ?? 0);
      return style({ ...baseStyle, padding: [p, r, b, l] });
    },
    paddingRight: (p: number) => {
      const [t, , b, l] = normalizeSides(baseStyle.padding ?? 0);
      return style({ ...baseStyle, padding: [t, p, b, l] });
    },
    paddingBottom: (p: number) => {
      const [t, r, , l] = normalizeSides(baseStyle.padding ?? 0);
      return style({ ...baseStyle, padding: [t, r, p, l] });
    },
    paddingLeft: (p: number) => {
      const [t, r, b] = normalizeSides(baseStyle.padding ?? 0);
      return style({ ...baseStyle, padding: [t, r, b, p] });
    },
    margin: (m: number | [number, number] | [number, number, number, number]) =>
      style({ ...baseStyle, margin: m }),
    marginTop: (m: number) => {
      const [, r, b, l] = normalizeSides(baseStyle.margin ?? 0);
      return style({ ...baseStyle, margin: [m, r, b, l] });
    },
    marginRight: (m: number) => {
      const [t, , b, l] = normalizeSides(baseStyle.margin ?? 0);
      return style({ ...baseStyle, margin: [t, m, b, l] });
    },
    marginBottom: (m: number) => {
      const [t, r, , l] = normalizeSides(baseStyle.margin ?? 0);
      return style({ ...baseStyle, margin: [t, r, m, l] });
    },
    marginLeft: (m: number) => {
      const [t, r, b] = normalizeSides(baseStyle.margin ?? 0);
      return style({ ...baseStyle, margin: [t, r, b, m] });
    },

    // Alignment
    align: (a: "left" | "center" | "right") => style({ ...baseStyle, align: a }),
    alignLeft: () => style({ ...baseStyle, align: "left" }),
    alignCenter: () => style({ ...baseStyle, align: "center" }),
    alignRight: () => style({ ...baseStyle, align: "right" }),
    verticalAlign: (a: "top" | "middle" | "bottom") =>
      style({ ...baseStyle, verticalAlign: a }),

    // Border
    border: (b: "none" | "single" | "double" | "rounded" | "thick" | "hidden") =>
      style({ ...baseStyle, border: b }),
    borderTop: (v = true) => style({ ...baseStyle, borderTop: v }),
    borderRight: (v = true) => style({ ...baseStyle, borderRight: v }),
    borderBottom: (v = true) => style({ ...baseStyle, borderBottom: v }),
    borderLeft: (v = true) => style({ ...baseStyle, borderLeft: v }),
    borderForeground: (color: string) =>
      style({ ...baseStyle, borderForeground: color }),
    borderBackground: (color: string) =>
      style({ ...baseStyle, borderBackground: color }),

    // Inline mode
    inline: (v = true) => style({ ...baseStyle, inline: v }),

    // Tab width
    tabWidth: (w: number) => style({ ...baseStyle, tabWidth: w }),

    // Unset methods
    unsetForeground: () => style({ ...baseStyle, foreground: undefined }),
    unsetBackground: () => style({ ...baseStyle, background: undefined }),
    unsetBold: () => style({ ...baseStyle, bold: undefined }),
    unsetDim: () => style({ ...baseStyle, dim: undefined }),
    unsetItalic: () => style({ ...baseStyle, italic: undefined }),
    unsetUnderline: () => style({ ...baseStyle, underline: undefined }),
    unsetStrikethrough: () => style({ ...baseStyle, strikethrough: undefined }),
    unsetInverse: () => style({ ...baseStyle, inverse: undefined }),
    unsetBlink: () => style({ ...baseStyle, blink: undefined }),
    unsetWidth: () => style({ ...baseStyle, width: undefined }),
    unsetHeight: () => style({ ...baseStyle, height: undefined }),
    unsetMaxWidth: () => style({ ...baseStyle, maxWidth: undefined }),
    unsetMaxHeight: () => style({ ...baseStyle, maxHeight: undefined }),
    unsetPadding: () => style({ ...baseStyle, padding: undefined }),
    unsetMargin: () => style({ ...baseStyle, margin: undefined }),
    unsetAlign: () => style({ ...baseStyle, align: undefined }),
    unsetBorder: () => style({ ...baseStyle, border: undefined }),
  };

  return s;
}

/**
 * Normalize padding/margin to [top, right, bottom, left]
 */
function normalizeSides(
  value: number | [number, number] | [number, number, number, number]
): [number, number, number, number] {
  if (typeof value === "number") {
    return [value, value, value, value];
  }
  if (value.length === 2) {
    return [value[0], value[1], value[0], value[1]];
  }
  return value;
}

// Convenience functions

/**
 * Join strings horizontally
 */
export function joinHorizontal(
  align: "top" | "middle" | "bottom",
  ...strs: string[]
): string {
  const blocks = strs.map((s) => s.split("\n"));
  const maxHeight = Math.max(...blocks.map((b) => b.length));

  // Pad blocks to same height
  const paddedBlocks = blocks.map((block) => {
    const width = Math.max(...block.map((l) => visibleLength(l)));
    const emptyLine = " ".repeat(width);
    const diff = maxHeight - block.length;

    if (diff === 0) return block;

    if (align === "middle") {
      const top = Math.floor(diff / 2);
      const bottom = diff - top;
      return [
        ...Array(top).fill(emptyLine),
        ...block,
        ...Array(bottom).fill(emptyLine),
      ];
    } else if (align === "bottom") {
      return [...Array(diff).fill(emptyLine), ...block];
    } else {
      return [...block, ...Array(diff).fill(emptyLine)];
    }
  });

  // Join horizontally
  const result: string[] = [];
  for (let i = 0; i < maxHeight; i++) {
    result.push(paddedBlocks.map((b) => b[i]).join(""));
  }

  return result.join("\n");
}

/**
 * Join strings vertically
 */
export function joinVertical(
  align: "left" | "center" | "right",
  ...strs: string[]
): string {
  const blocks = strs.map((s) => s.split("\n"));
  const maxWidth = Math.max(
    ...blocks.flat().map((l) => visibleLength(l))
  );

  // Align each line
  const alignedBlocks = blocks.map((block) =>
    block.map((line) => {
      const width = visibleLength(line);
      const diff = maxWidth - width;

      if (diff === 0) return line;

      if (align === "center") {
        const left = Math.floor(diff / 2);
        const right = diff - left;
        return " ".repeat(left) + line + " ".repeat(right);
      } else if (align === "right") {
        return " ".repeat(diff) + line;
      } else {
        return line + " ".repeat(diff);
      }
    })
  );

  return alignedBlocks.flat().join("\n");
}
