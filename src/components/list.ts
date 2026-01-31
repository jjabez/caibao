/**
 * List Component - A selectable list of items
 */

import type { KeyMsg, Msg } from "../types";
import { fg, style as ansiStyle } from "../ansi";

export interface ListItem<T = unknown> {
  /** Display title */
  title: string;
  /** Optional description */
  description?: string;
  /** Optional value associated with the item */
  value?: T;
  /** Whether item is disabled */
  disabled?: boolean;
}

export interface ListOptions<T = unknown> {
  /** Items to display */
  items: ListItem<T>[];
  /** Initially selected index */
  selected?: number;
  /** Height (number of visible items) */
  height?: number;
  /** Cursor character */
  cursor?: string;
  /** Style for selected item */
  selectedStyle?: { foreground?: string; bold?: boolean };
  /** Style for normal items */
  normalStyle?: { foreground?: string; dim?: boolean };
  /** Style for disabled items */
  disabledStyle?: { foreground?: string; dim?: boolean };
  /** Show descriptions */
  showDescriptions?: boolean;
}

export interface ListSelectMsg<T = unknown> {
  type: "list";
  action: "select" | "change";
  index: number;
  item: ListItem<T>;
}

/**
 * List component for selecting from a list of items
 */
export class List<T = unknown> {
  items: ListItem<T>[];
  selected: number;
  height: number;
  cursor: string;
  selectedStyle: { foreground?: string; bold?: boolean };
  normalStyle: { foreground?: string; dim?: boolean };
  disabledStyle: { foreground?: string; dim?: boolean };
  showDescriptions: boolean;

  // Viewport offset for scrolling
  private offset: number = 0;

  constructor(options: ListOptions<T>) {
    this.items = options.items;
    this.selected = options.selected ?? 0;
    this.height = options.height ?? 10;
    this.cursor = options.cursor ?? "→";
    this.selectedStyle = options.selectedStyle ?? { foreground: "cyan", bold: true };
    this.normalStyle = options.normalStyle ?? {};
    this.disabledStyle = options.disabledStyle ?? { foreground: "brightBlack", dim: true };
    this.showDescriptions = options.showDescriptions ?? false;

    // Ensure selected is valid
    this.selected = Math.max(0, Math.min(this.items.length - 1, this.selected));
    this.updateOffset();
  }

  /**
   * Get the currently selected item
   */
  selectedItem(): ListItem<T> | undefined {
    return this.items[this.selected];
  }

  /**
   * Set items
   */
  setItems(items: ListItem<T>[]): this {
    this.items = items;
    this.selected = Math.max(0, Math.min(items.length - 1, this.selected));
    this.updateOffset();
    return this;
  }

  /**
   * Select an item by index
   */
  select(index: number): this {
    const newIndex = Math.max(0, Math.min(this.items.length - 1, index));

    // Skip disabled items
    if (this.items[newIndex]?.disabled) {
      return this;
    }

    this.selected = newIndex;
    this.updateOffset();
    return this;
  }

  /**
   * Move selection up
   */
  up(): this {
    let newIndex = this.selected - 1;

    // Skip disabled items
    while (newIndex >= 0 && this.items[newIndex]?.disabled) {
      newIndex--;
    }

    if (newIndex >= 0) {
      this.selected = newIndex;
      this.updateOffset();
    }

    return this;
  }

  /**
   * Move selection down
   */
  down(): this {
    let newIndex = this.selected + 1;

    // Skip disabled items
    while (newIndex < this.items.length && this.items[newIndex]?.disabled) {
      newIndex++;
    }

    if (newIndex < this.items.length) {
      this.selected = newIndex;
      this.updateOffset();
    }

    return this;
  }

  /**
   * Move to first item
   */
  first(): this {
    let newIndex = 0;
    while (newIndex < this.items.length && this.items[newIndex]?.disabled) {
      newIndex++;
    }
    if (newIndex < this.items.length) {
      this.selected = newIndex;
      this.updateOffset();
    }
    return this;
  }

  /**
   * Move to last item
   */
  last(): this {
    let newIndex = this.items.length - 1;
    while (newIndex >= 0 && this.items[newIndex]?.disabled) {
      newIndex--;
    }
    if (newIndex >= 0) {
      this.selected = newIndex;
      this.updateOffset();
    }
    return this;
  }

  /**
   * Handle a key message
   */
  update(msg: Msg): [List<T>, ListSelectMsg<T> | null] {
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
      case "up":
      case "k":
        const prevSelected = clone.selected;
        clone.up();
        if (clone.selected !== prevSelected) {
          return [
            clone,
            {
              type: "list",
              action: "change",
              index: clone.selected,
              item: clone.items[clone.selected],
            },
          ];
        }
        return [clone, null];

      case "down":
      case "j":
        const prevSelectedDown = clone.selected;
        clone.down();
        if (clone.selected !== prevSelectedDown) {
          return [
            clone,
            {
              type: "list",
              action: "change",
              index: clone.selected,
              item: clone.items[clone.selected],
            },
          ];
        }
        return [clone, null];

      case "home":
      case "g":
        clone.first();
        return [
          clone,
          {
            type: "list",
            action: "change",
            index: clone.selected,
            item: clone.items[clone.selected],
          },
        ];

      case "end":
      case "G":
        clone.last();
        return [
          clone,
          {
            type: "list",
            action: "change",
            index: clone.selected,
            item: clone.items[clone.selected],
          },
        ];

      case "enter":
      case " ":
        const item = clone.items[clone.selected];
        if (item && !item.disabled) {
          return [
            clone,
            {
              type: "list",
              action: "select",
              index: clone.selected,
              item,
            },
          ];
        }
        return [clone, null];
    }

    return [this, null];
  }

  /**
   * Render the list
   */
  view(): string {
    const lines: string[] = [];
    const visibleItems = this.items.slice(this.offset, this.offset + this.height);

    for (let i = 0; i < visibleItems.length; i++) {
      const item = visibleItems[i];
      const actualIndex = this.offset + i;
      const isSelected = actualIndex === this.selected;

      let line = "";

      // Cursor
      if (isSelected) {
        line += this.cursor + " ";
      } else {
        line += " ".repeat(this.cursor.length + 1);
      }

      // Title
      let title = item.title;
      if (item.disabled) {
        if (this.disabledStyle.foreground) {
          const color = this.disabledStyle.foreground;
          if (color in fg) {
            title = (fg as Record<string, string>)[color] + title + ansiStyle.reset;
          }
        }
        if (this.disabledStyle.dim) {
          title = ansiStyle.dim + title + ansiStyle.reset;
        }
      } else if (isSelected) {
        if (this.selectedStyle.foreground) {
          const color = this.selectedStyle.foreground;
          if (color in fg) {
            title = (fg as Record<string, string>)[color] + title + ansiStyle.reset;
          }
        }
        if (this.selectedStyle.bold) {
          title = ansiStyle.bold + title + ansiStyle.reset;
        }
      }

      line += title;

      // Description
      if (this.showDescriptions && item.description) {
        line += "\n" + " ".repeat(this.cursor.length + 1);
        let desc = item.description;
        desc = ansiStyle.dim + desc + ansiStyle.reset;
        line += desc;
      }

      lines.push(line);
    }

    // Add scroll indicators
    const hasMore = this.items.length > this.height;
    if (hasMore) {
      const scrollInfo =
        ansiStyle.dim +
        `[${this.offset + 1}-${Math.min(this.offset + this.height, this.items.length)}/${this.items.length}]` +
        ansiStyle.reset;
      lines.push(scrollInfo);
    }

    return lines.join("\n");
  }

  /**
   * Update viewport offset to keep selection visible
   */
  private updateOffset(): void {
    if (this.selected < this.offset) {
      this.offset = this.selected;
    } else if (this.selected >= this.offset + this.height) {
      this.offset = this.selected - this.height + 1;
    }
  }

  /**
   * Clone the list
   */
  private clone(): List<T> {
    const clone = new List<T>({
      items: [...this.items],
      selected: this.selected,
      height: this.height,
      cursor: this.cursor,
      selectedStyle: this.selectedStyle,
      normalStyle: this.normalStyle,
      disabledStyle: this.disabledStyle,
      showDescriptions: this.showDescriptions,
    });
    clone.offset = this.offset;
    return clone;
  }
}

/**
 * Create a new list
 */
export function list<T = unknown>(options: ListOptions<T>): List<T> {
  return new List(options);
}
