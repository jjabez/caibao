/**
 * Filepicker Component - File and directory browser
 */

import type { KeyMsg, Msg, Cmd } from "../types";
import { fg, style as ansiStyle } from "../ansi";
import { visibleLength } from "../ansi";
import { readdirSync, statSync, type Stats } from "fs";
import { join, dirname, basename } from "path";

// ============================================================================
// Types
// ============================================================================

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isSymlink: boolean;
  size: number;
  mode: string;
}

export interface FilepickerOptions {
  /** Starting directory */
  currentDirectory?: string;
  /** Visible height in lines */
  height?: number;
  /** Allowed file extensions (empty = all allowed) */
  allowedTypes?: string[];
  /** Allow selecting directories */
  dirAllowed?: boolean;
  /** Allow selecting files */
  fileAllowed?: boolean;
  /** Show hidden files (starting with .) */
  showHidden?: boolean;
  /** Show file permissions */
  showPermissions?: boolean;
  /** Show file sizes */
  showSize?: boolean;
  /** Cursor character */
  cursor?: string;
}

export interface FilepickerSelectMsg {
  type: "filepicker:select";
  path: string;
  isDirectory: boolean;
}

export interface FilepickerDirChangeMsg {
  type: "filepicker:dirchange";
  directory: string;
}

export interface FilepickerReadDirMsg {
  type: "filepicker:readdir";
  id: number;
  entries: FileEntry[];
}

export interface FilepickerErrorMsg {
  type: "filepicker:error";
  error: Error;
}

export type FilepickerMsg =
  | FilepickerSelectMsg
  | FilepickerDirChangeMsg
  | FilepickerReadDirMsg
  | FilepickerErrorMsg;

// Global ID counter
let nextId = 1;

// ============================================================================
// Filepicker Component
// ============================================================================

/**
 * Filepicker component for browsing and selecting files
 */
export class Filepicker {
  readonly id: number;
  currentDirectory: string;
  height: number;
  allowedTypes: string[];
  dirAllowed: boolean;
  fileAllowed: boolean;
  showHidden: boolean;
  showPermissions: boolean;
  showSize: boolean;
  cursor: string;

  private files: FileEntry[] = [];
  private selected: number = 0;
  private min: number = 0;
  private max: number = 0;
  private focused: boolean = false;
  private selectedPath: string = "";

  // Navigation stack for back navigation
  private navStack: { selected: number; min: number; max: number }[] = [];

  constructor(options: FilepickerOptions = {}) {
    this.id = nextId++;
    this.currentDirectory = options.currentDirectory ?? process.cwd();
    this.height = options.height ?? 10;
    this.allowedTypes = options.allowedTypes ?? [];
    this.dirAllowed = options.dirAllowed ?? false;
    this.fileAllowed = options.fileAllowed ?? true;
    this.showHidden = options.showHidden ?? false;
    this.showPermissions = options.showPermissions ?? true;
    this.showSize = options.showSize ?? true;
    this.cursor = options.cursor ?? ">";
    this.max = this.height - 1;
  }

  /**
   * Focus the filepicker
   */
  focus(): this {
    this.focused = true;
    return this;
  }

  /**
   * Blur the filepicker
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
   * Get selected path (empty if nothing selected)
   */
  path(): string {
    return this.selectedPath;
  }

  /**
   * Get current directory
   */
  directory(): string {
    return this.currentDirectory;
  }

  /**
   * Initialize - returns command to read directory
   */
  init(): Cmd<FilepickerMsg> {
    return this.readDir(this.currentDirectory);
  }

  /**
   * Handle messages
   */
  update(msg: Msg): [Filepicker, Cmd<FilepickerMsg>] {
    // Handle readdir message
    if (isReadDirMsg(msg)) {
      if (msg.id !== this.id) return [this, null];
      const clone = this.clone();
      clone.files = msg.entries;
      clone.max = Math.max(clone.max, clone.height - 1);
      return [clone, null];
    }

    if (!this.focused) return [this, null];
    if (!isKeyMsg(msg)) return [this, null];

    const clone = this.clone();

    switch (msg.key) {
      // Navigation
      case "g":
        if (!msg.shift) {
          clone.gotoTop();
        }
        break;

      case "G":
        clone.gotoBottom();
        break;

      case "down":
      case "j":
        clone.moveDown();
        break;

      case "up":
      case "k":
        clone.moveUp();
        break;

      case "pagedown":
      case "J":
        clone.pageDown();
        break;

      case "pageup":
      case "K":
        clone.pageUp();
        break;

      // Back/Parent directory
      case "left":
      case "h":
      case "backspace":
      case "escape":
        return clone.goBack();

      // Open directory or select file
      case "right":
      case "l":
      case "enter":
        return clone.openOrSelect(msg.key === "enter");
    }

    return [clone, null];
  }

  /**
   * Render the filepicker
   */
  view(): string {
    if (this.files.length === 0) {
      return fg.gray + "  (empty directory)" + ansiStyle.reset + "\n".repeat(this.height - 1);
    }

    const lines: string[] = [];

    for (let i = 0; i < this.files.length; i++) {
      if (i < this.min || i > this.max) continue;

      const file = this.files[i];
      const isSelected = i === this.selected;
      const isDisabled = !this.canSelect(file);

      let line = "";

      // Cursor
      if (isSelected && this.focused) {
        line += fg.magenta + this.cursor + ansiStyle.reset;
      } else {
        line += " ";
      }

      // Permissions
      if (this.showPermissions) {
        line += " " + fg.gray + file.mode + ansiStyle.reset;
      }

      // Size
      if (this.showSize) {
        const size = formatSize(file.size);
        line += " " + fg.gray + size.padStart(7) + ansiStyle.reset;
      }

      // Name
      let name = " " + file.name;
      if (file.isDirectory) {
        name += "/";
      }

      if (isSelected && this.focused) {
        if (isDisabled) {
          line += fg.gray + name + ansiStyle.reset;
        } else {
          line += ansiStyle.bold + fg.magenta + name + ansiStyle.reset;
        }
      } else if (file.isDirectory) {
        line += fg.blue + name + ansiStyle.reset;
      } else if (file.isSymlink) {
        line += fg.cyan + name + ansiStyle.reset;
      } else if (isDisabled) {
        line += fg.gray + name + ansiStyle.reset;
      } else {
        line += name;
      }

      lines.push(line);
    }

    // Pad to height
    while (lines.length < this.height) {
      lines.push("");
    }

    return lines.join("\n");
  }

  // Private methods

  private gotoTop(): void {
    this.selected = 0;
    this.min = 0;
    this.max = this.height - 1;
  }

  private gotoBottom(): void {
    this.selected = Math.max(0, this.files.length - 1);
    this.min = Math.max(0, this.files.length - this.height);
    this.max = this.files.length - 1;
  }

  private moveDown(): void {
    if (this.selected < this.files.length - 1) {
      this.selected++;
      if (this.selected > this.max) {
        this.min++;
        this.max++;
      }
    }
  }

  private moveUp(): void {
    if (this.selected > 0) {
      this.selected--;
      if (this.selected < this.min) {
        this.min--;
        this.max--;
      }
    }
  }

  private pageDown(): void {
    this.selected = Math.min(this.files.length - 1, this.selected + this.height);
    this.min += this.height;
    this.max += this.height;
    if (this.max >= this.files.length) {
      this.max = this.files.length - 1;
      this.min = Math.max(0, this.max - this.height + 1);
    }
  }

  private pageUp(): void {
    this.selected = Math.max(0, this.selected - this.height);
    this.min -= this.height;
    this.max -= this.height;
    if (this.min < 0) {
      this.min = 0;
      this.max = Math.min(this.files.length - 1, this.height - 1);
    }
  }

  private goBack(): [Filepicker, Cmd<FilepickerMsg>] {
    const parent = dirname(this.currentDirectory);
    if (parent === this.currentDirectory) {
      // Already at root
      return [this, null];
    }

    this.currentDirectory = parent;

    // Restore navigation state if available
    if (this.navStack.length > 0) {
      const state = this.navStack.pop()!;
      this.selected = state.selected;
      this.min = state.min;
      this.max = state.max;
    } else {
      this.selected = 0;
      this.min = 0;
      this.max = this.height - 1;
    }

    return [this, this.readDir(this.currentDirectory)];
  }

  private openOrSelect(isEnter: boolean): [Filepicker, Cmd<FilepickerMsg>] {
    if (this.files.length === 0) return [this, null];

    const file = this.files[this.selected];

    // If it's a directory, navigate into it
    if (file.isDirectory) {
      // Save current state
      this.navStack.push({
        selected: this.selected,
        min: this.min,
        max: this.max,
      });

      this.currentDirectory = file.path;
      this.selected = 0;
      this.min = 0;
      this.max = this.height - 1;

      return [this, this.readDir(this.currentDirectory)];
    }

    // If enter was pressed and file can be selected
    if (isEnter && this.canSelect(file)) {
      this.selectedPath = file.path;
      return [
        this,
        () => ({
          type: "filepicker:select",
          path: file.path,
          isDirectory: false,
        }),
      ];
    }

    return [this, null];
  }

  private canSelect(file: FileEntry): boolean {
    if (file.isDirectory) {
      return this.dirAllowed;
    }
    if (!this.fileAllowed) {
      return false;
    }
    if (this.allowedTypes.length === 0) {
      return true;
    }
    return this.allowedTypes.some((ext) => file.name.endsWith(ext));
  }

  private readDir(path: string): Cmd<FilepickerMsg> {
    const id = this.id;
    const showHidden = this.showHidden;

    return () => {
      try {
        const entries = readdirSync(path, { withFileTypes: true });
        const files: FileEntry[] = [];

        for (const entry of entries) {
          // Skip hidden files if not showing them
          if (!showHidden && entry.name.startsWith(".")) {
            continue;
          }

          const fullPath = join(path, entry.name);
          let stats: Stats;
          try {
            stats = statSync(fullPath);
          } catch {
            continue;
          }

          files.push({
            name: entry.name,
            path: fullPath,
            isDirectory: entry.isDirectory(),
            isSymlink: entry.isSymbolicLink(),
            size: stats.size,
            mode: formatMode(stats.mode),
          });
        }

        // Sort: directories first, then alphabetically
        files.sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) {
            return a.isDirectory ? -1 : 1;
          }
          return a.name.localeCompare(b.name);
        });

        return { type: "filepicker:readdir", id, entries: files };
      } catch (err) {
        return { type: "filepicker:error", error: err as Error };
      }
    };
  }

  private clone(): Filepicker {
    const fp = new Filepicker({
      currentDirectory: this.currentDirectory,
      height: this.height,
      allowedTypes: [...this.allowedTypes],
      dirAllowed: this.dirAllowed,
      fileAllowed: this.fileAllowed,
      showHidden: this.showHidden,
      showPermissions: this.showPermissions,
      showSize: this.showSize,
      cursor: this.cursor,
    });
    (fp as any).id = this.id;
    fp.files = [...this.files];
    fp.selected = this.selected;
    fp.min = this.min;
    fp.max = this.max;
    fp.focused = this.focused;
    fp.selectedPath = this.selectedPath;
    fp.navStack = this.navStack.map((s) => ({ ...s }));
    return fp;
  }
}

// ============================================================================
// Helpers
// ============================================================================

function isKeyMsg(msg: Msg): msg is KeyMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "key"
  );
}

function isReadDirMsg(msg: Msg): msg is FilepickerReadDirMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "filepicker:readdir"
  );
}

/**
 * Format file size in human-readable form
 */
function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + "B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + "K";
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + "M";
  return (bytes / (1024 * 1024 * 1024)).toFixed(1) + "G";
}

/**
 * Format file mode as permission string
 */
function formatMode(mode: number): string {
  const types = ["-", "p", "c", "?", "d", "?", "b", "?", "-", "?", "l", "?", "s"];
  const typeIndex = (mode >> 12) & 0xf;
  const typeChar = types[typeIndex] ?? "?";

  const owner = ((mode >> 6) & 7).toString(8);
  const group = ((mode >> 3) & 7).toString(8);
  const other = (mode & 7).toString(8);

  const toRwx = (n: string) => {
    const num = parseInt(n, 10);
    return (
      (num & 4 ? "r" : "-") + (num & 2 ? "w" : "-") + (num & 1 ? "x" : "-")
    );
  };

  return typeChar + toRwx(owner) + toRwx(group) + toRwx(other);
}

/**
 * Check if file is a filepicker select message
 */
export function isFilepickerSelect(msg: Msg): msg is FilepickerSelectMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "filepicker:select"
  );
}

/**
 * Create a new filepicker
 */
export function filepicker(options?: FilepickerOptions): Filepicker {
  return new Filepicker(options);
}
