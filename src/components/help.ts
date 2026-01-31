/**
 * Help Component - Keybinding help display
 *
 * Renders keybinding help in short (single line) or full (multi-column) format.
 */

import { fg, style as ansiStyle } from "../ansi";
import { visibleLength } from "../ansi";

export interface KeyBinding {
  /** Key(s) to display (e.g., "ctrl+c", "↑/k") */
  key: string;
  /** Description of what the key does */
  desc: string;
  /** Whether this binding is enabled (default: true) */
  enabled?: boolean;
}

export interface HelpStyles {
  /** Style for key text */
  keyForeground?: string;
  /** Style for description text */
  descForeground?: string;
  /** Style for separator */
  separatorForeground?: string;
}

export interface HelpOptions {
  /** Maximum width for rendering */
  width?: number;
  /** Show full help (multi-column) or short help (single line) */
  showAll?: boolean;
  /** Separator between items in short view */
  shortSeparator?: string;
  /** Separator between columns in full view */
  fullSeparator?: string;
  /** Ellipsis when truncating */
  ellipsis?: string;
  /** Styling options */
  styles?: HelpStyles;
}

/**
 * Help component for displaying keybinding information
 */
export class Help {
  width: number;
  showAll: boolean;
  shortSeparator: string;
  fullSeparator: string;
  ellipsis: string;
  styles: HelpStyles;

  constructor(options: HelpOptions = {}) {
    this.width = options.width ?? 80;
    this.showAll = options.showAll ?? false;
    this.shortSeparator = options.shortSeparator ?? " • ";
    this.fullSeparator = options.fullSeparator ?? "    ";
    this.ellipsis = options.ellipsis ?? "…";
    this.styles = options.styles ?? {
      keyForeground: "#909090",
      descForeground: "#626262",
      separatorForeground: "#4A4A4A",
    };
  }

  /**
   * Toggle between short and full help
   */
  toggle(): this {
    this.showAll = !this.showAll;
    return this;
  }

  /**
   * Render help from keybindings
   * @param bindings - For short help, array of bindings. For full help, array of binding groups.
   */
  view(bindings: KeyBinding[] | KeyBinding[][]): string {
    if (this.showAll && Array.isArray(bindings[0])) {
      return this.fullHelpView(bindings as KeyBinding[][]);
    }
    // Flatten if needed
    const flat = Array.isArray(bindings[0])
      ? (bindings as KeyBinding[][]).flat()
      : (bindings as KeyBinding[]);
    return this.shortHelpView(flat);
  }

  /**
   * Render short (single line) help
   */
  shortHelpView(bindings: KeyBinding[]): string {
    if (bindings.length === 0) return "";

    const parts: string[] = [];
    let totalWidth = 0;

    const sepStyled = this.styleSeparator(this.shortSeparator);
    const sepWidth = visibleLength(this.shortSeparator);

    for (let i = 0; i < bindings.length; i++) {
      const binding = bindings[i];
      if (binding.enabled === false) continue;

      // Build item: key + space + desc
      const item = this.styleKey(binding.key) + " " + this.styleDesc(binding.desc);
      const itemWidth = visibleLength(binding.key) + 1 + visibleLength(binding.desc);

      // Calculate width with separator
      const addSep = parts.length > 0;
      const widthNeeded = (addSep ? sepWidth : 0) + itemWidth;

      // Check if we need to truncate
      if (this.width > 0 && totalWidth + widthNeeded > this.width) {
        // Try to add ellipsis
        const ellipsisStyled = " " + this.styleSeparator(this.ellipsis);
        const ellipsisWidth = 1 + visibleLength(this.ellipsis);
        if (totalWidth + ellipsisWidth <= this.width) {
          parts.push(ellipsisStyled);
        }
        break;
      }

      if (addSep) {
        parts.push(sepStyled);
        totalWidth += sepWidth;
      }
      parts.push(item);
      totalWidth += itemWidth;
    }

    return parts.join("");
  }

  /**
   * Render full (multi-column) help
   */
  fullHelpView(groups: KeyBinding[][]): string {
    if (groups.length === 0) return "";

    const columns: string[] = [];
    let totalWidth = 0;

    const sepStyled = this.fullSeparator;
    const sepWidth = visibleLength(this.fullSeparator);

    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      if (!group || group.length === 0) continue;

      // Filter enabled bindings
      const enabled = group.filter((b) => b.enabled !== false);
      if (enabled.length === 0) continue;

      // Build column: keys on left, descriptions on right
      const keys = enabled.map((b) => b.key);
      const descs = enabled.map((b) => b.desc);

      // Find max key width for alignment
      const maxKeyWidth = Math.max(...keys.map((k) => visibleLength(k)));

      // Build column lines
      const lines: string[] = [];
      for (let i = 0; i < enabled.length; i++) {
        const key = keys[i].padEnd(maxKeyWidth);
        lines.push(this.styleKey(key) + " " + this.styleDesc(descs[i]));
      }

      const column = lines.join("\n");
      const columnWidth = Math.max(
        ...lines.map((l) => visibleLength(this.stripStyles(l)))
      );

      // Check width
      const addSep = columns.length > 0;
      const widthNeeded = (addSep ? sepWidth : 0) + columnWidth;

      if (this.width > 0 && totalWidth + widthNeeded > this.width) {
        // Add ellipsis
        const ellipsisStyled = this.fullSeparator + this.ellipsis;
        if (totalWidth + sepWidth + 1 <= this.width) {
          columns.push(ellipsisStyled);
        }
        break;
      }

      if (addSep) {
        // For multi-line, we need to add separator to each line
        const existingLines = columns[columns.length - 1].split("\n");
        const newLines = column.split("\n");
        const maxLines = Math.max(existingLines.length, newLines.length);

        const merged: string[] = [];
        for (let i = 0; i < maxLines; i++) {
          const left = existingLines[i] ?? "";
          const right = newLines[i] ?? "";
          merged.push(left + sepStyled + right);
        }
        columns[columns.length - 1] = merged.join("\n");
      } else {
        columns.push(column);
      }
      totalWidth += widthNeeded;
    }

    return columns.join("");
  }

  private styleKey(text: string): string {
    if (this.styles.keyForeground) {
      return getColor(this.styles.keyForeground) + text + ansiStyle.reset;
    }
    return text;
  }

  private styleDesc(text: string): string {
    if (this.styles.descForeground) {
      return getColor(this.styles.descForeground) + text + ansiStyle.reset;
    }
    return text;
  }

  private styleSeparator(text: string): string {
    if (this.styles.separatorForeground) {
      return getColor(this.styles.separatorForeground) + text + ansiStyle.reset;
    }
    return text;
  }

  private stripStyles(text: string): string {
    // Simple ANSI strip for width calculation
    return text.replace(/\x1b\[[0-9;]*m/g, "");
  }
}

/**
 * Get ANSI color code
 */
function getColor(color: string): string {
  if (color.startsWith("#")) {
    return fg.hex(color);
  }
  if (color in fg) {
    return (fg as Record<string, string>)[color];
  }
  return "";
}

/**
 * Create a new help component
 */
export function help(options?: HelpOptions): Help {
  return new Help(options);
}

/**
 * Shorthand for creating keybindings
 */
export function keyBinding(key: string, desc: string, enabled = true): KeyBinding {
  return { key, desc, enabled };
}

/**
 * Alias for keyBinding
 */
export const kb = keyBinding;
