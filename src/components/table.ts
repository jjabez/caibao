/**
 * Table Component - Tabular data display with selection
 */

import type { KeyMsg, Msg } from "../types";
import { fg, style as ansiStyle } from "../ansi";
import { visibleLength } from "../ansi";

export interface Column {
  /** Column title */
  title: string;
  /** Column width in characters */
  width: number;
}

export type Row = string[];

export interface TableOptions {
  /** Column definitions */
  columns?: Column[];
  /** Row data */
  rows?: Row[];
  /** Visible height (number of rows) */
  height?: number;
  /** Style for header row */
  headerStyle?: { bold?: boolean; foreground?: string };
  /** Style for regular cells */
  cellStyle?: { foreground?: string };
  /** Style for selected row */
  selectedStyle?: { bold?: boolean; foreground?: string; inverse?: boolean };
  /** Show row cursor indicator */
  showCursor?: boolean;
  /** Cursor character */
  cursorChar?: string;
}

export interface TableSelectMsg {
  type: "table";
  action: "select";
  row: number;
  data: Row;
}

/**
 * Table component for displaying tabular data
 */
export class Table {
  columns: Column[];
  rows: Row[];
  height: number;
  headerStyle: { bold?: boolean; foreground?: string };
  cellStyle: { foreground?: string };
  selectedStyle: { bold?: boolean; foreground?: string; inverse?: boolean };
  showCursor: boolean;
  cursorChar: string;

  private cursor: number = 0;
  private yOffset: number = 0;
  private focused: boolean = false;

  constructor(options: TableOptions = {}) {
    this.columns = options.columns ?? [];
    this.rows = options.rows ?? [];
    this.height = options.height ?? 10;
    this.headerStyle = options.headerStyle ?? { bold: true };
    this.cellStyle = options.cellStyle ?? {};
    this.selectedStyle = options.selectedStyle ?? {
      bold: true,
      foreground: "#7571F9",
    };
    this.showCursor = options.showCursor ?? true;
    this.cursorChar = options.cursorChar ?? ">";
  }

  /**
   * Focus the table
   */
  focus(): this {
    this.focused = true;
    return this;
  }

  /**
   * Blur the table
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
   * Set columns
   */
  setColumns(columns: Column[]): this {
    this.columns = columns;
    return this;
  }

  /**
   * Set rows
   */
  setRows(rows: Row[]): this {
    this.rows = rows;
    if (this.cursor >= rows.length) {
      this.cursor = Math.max(0, rows.length - 1);
    }
    this.updateViewport();
    return this;
  }

  /**
   * Get current cursor position
   */
  cursorIndex(): number {
    return this.cursor;
  }

  /**
   * Set cursor position
   */
  setCursor(index: number): this {
    this.cursor = clamp(index, 0, Math.max(0, this.rows.length - 1));
    this.updateViewport();
    return this;
  }

  /**
   * Get selected row
   */
  selectedRow(): Row | null {
    if (this.cursor < 0 || this.cursor >= this.rows.length) {
      return null;
    }
    return this.rows[this.cursor];
  }

  /**
   * Move cursor up
   */
  moveUp(n: number = 1): this {
    this.cursor = clamp(this.cursor - n, 0, Math.max(0, this.rows.length - 1));
    this.updateViewport();
    return this;
  }

  /**
   * Move cursor down
   */
  moveDown(n: number = 1): this {
    this.cursor = clamp(this.cursor + n, 0, Math.max(0, this.rows.length - 1));
    this.updateViewport();
    return this;
  }

  /**
   * Go to first row
   */
  gotoTop(): this {
    this.cursor = 0;
    this.yOffset = 0;
    return this;
  }

  /**
   * Go to last row
   */
  gotoBottom(): this {
    this.cursor = Math.max(0, this.rows.length - 1);
    this.updateViewport();
    return this;
  }

  /**
   * Page up
   */
  pageUp(): this {
    return this.moveUp(this.height);
  }

  /**
   * Page down
   */
  pageDown(): this {
    return this.moveDown(this.height);
  }

  /**
   * Handle input messages
   */
  update(msg: Msg): [Table, TableSelectMsg | null] {
    if (!this.focused) return [this, null];

    if (!isKeyMsg(msg)) return [this, null];

    const clone = this.clone();

    switch (msg.key) {
      case "up":
      case "k":
        clone.moveUp();
        break;

      case "down":
      case "j":
        clone.moveDown();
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
        if (msg.ctrl) {
          clone.moveUp(Math.floor(clone.height / 2));
        }
        break;

      case "d":
        if (msg.ctrl) {
          clone.moveDown(Math.floor(clone.height / 2));
        }
        break;

      case "enter":
        const selected = clone.selectedRow();
        if (selected) {
          return [
            clone,
            { type: "table", action: "select", row: clone.cursor, data: selected },
          ];
        }
        break;
    }

    return [clone, null];
  }

  /**
   * Render the table
   */
  view(): string {
    const lines: string[] = [];

    // Render header
    lines.push(this.renderHeader());

    // Calculate visible rows
    const visibleRows = this.rows.slice(
      this.yOffset,
      this.yOffset + this.height
    );

    // Render rows
    for (let i = 0; i < this.height; i++) {
      const rowIdx = this.yOffset + i;
      if (rowIdx < this.rows.length) {
        lines.push(this.renderRow(rowIdx, visibleRows[i]));
      } else {
        // Empty row placeholder
        lines.push(this.renderEmptyRow());
      }
    }

    return lines.join("\n");
  }

  // Private methods

  private renderHeader(): string {
    let line = "";

    // Cursor column spacer
    if (this.showCursor) {
      line += "  ";
    }

    for (let i = 0; i < this.columns.length; i++) {
      const col = this.columns[i];
      let cell = truncateOrPad(col.title, col.width);

      // Apply header style
      if (this.headerStyle.bold) {
        cell = ansiStyle.bold + cell;
      }
      if (this.headerStyle.foreground) {
        cell = getColor(this.headerStyle.foreground) + cell;
      }
      cell += ansiStyle.reset;

      line += cell;
      if (i < this.columns.length - 1) {
        line += " ";
      }
    }

    return line;
  }

  private renderRow(rowIdx: number, row: Row): string {
    let line = "";
    const isSelected = rowIdx === this.cursor;

    // Cursor indicator
    if (this.showCursor) {
      if (isSelected && this.focused) {
        line += this.cursorChar + " ";
      } else {
        line += "  ";
      }
    }

    for (let i = 0; i < this.columns.length; i++) {
      const col = this.columns[i];
      const value = row[i] ?? "";
      let cell = truncateOrPad(value, col.width);

      // Apply styles
      if (isSelected && this.focused) {
        if (this.selectedStyle.bold) {
          cell = ansiStyle.bold + cell;
        }
        if (this.selectedStyle.inverse) {
          cell = ansiStyle.inverse + cell;
        }
        if (this.selectedStyle.foreground) {
          cell = getColor(this.selectedStyle.foreground) + cell;
        }
      } else if (this.cellStyle.foreground) {
        cell = getColor(this.cellStyle.foreground) + cell;
      }
      cell += ansiStyle.reset;

      line += cell;
      if (i < this.columns.length - 1) {
        line += " ";
      }
    }

    return line;
  }

  private renderEmptyRow(): string {
    let line = "";

    if (this.showCursor) {
      line += "  ";
    }

    const totalWidth = this.columns.reduce(
      (sum, col) => sum + col.width + 1,
      0
    );
    line += " ".repeat(Math.max(0, totalWidth - 1));

    return line;
  }

  private updateViewport(): void {
    // Keep cursor in view
    if (this.cursor < this.yOffset) {
      this.yOffset = this.cursor;
    } else if (this.cursor >= this.yOffset + this.height) {
      this.yOffset = this.cursor - this.height + 1;
    }
  }

  private clone(): Table {
    const t = new Table({
      columns: this.columns.map((c) => ({ ...c })),
      rows: this.rows.map((r) => [...r]),
      height: this.height,
      headerStyle: { ...this.headerStyle },
      cellStyle: { ...this.cellStyle },
      selectedStyle: { ...this.selectedStyle },
      showCursor: this.showCursor,
      cursorChar: this.cursorChar,
    });
    t.cursor = this.cursor;
    t.yOffset = this.yOffset;
    t.focused = this.focused;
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
 * Truncate or pad a string to exact width
 */
function truncateOrPad(str: string, width: number): string {
  const len = visibleLength(str);
  if (len > width) {
    // Truncate with ellipsis
    if (width <= 1) return str.slice(0, width);
    return str.slice(0, width - 1) + "…";
  }
  // Pad
  return str + " ".repeat(width - len);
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
 * Clamp a value between min and max
 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Create a new table
 */
export function table(options?: TableOptions): Table {
  return new Table(options);
}
