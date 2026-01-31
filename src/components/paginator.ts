/**
 * Paginator Component - Pagination controls and display
 *
 * This component handles pagination logic and rendering.
 * It does not render actual pages - just navigation and status display.
 */

import type { KeyMsg, Msg } from "../types";

export type PaginatorType = "arabic" | "dots";

export interface PaginatorOptions {
  /** Display type: "arabic" (1/5) or "dots" (●○○○○) */
  type?: PaginatorType;
  /** Current page (0-indexed) */
  page?: number;
  /** Items per page */
  perPage?: number;
  /** Total number of pages */
  totalPages?: number;
  /** Active dot character for dots type */
  activeDot?: string;
  /** Inactive dot character for dots type */
  inactiveDot?: string;
  /** Format string for arabic type (use %d for page, %t for total) */
  arabicFormat?: string;
}

/**
 * Paginator component for handling pagination
 */
export class Paginator {
  type: PaginatorType;
  page: number;
  perPage: number;
  totalPages: number;
  activeDot: string;
  inactiveDot: string;
  arabicFormat: string;

  private focused: boolean = false;

  constructor(options: PaginatorOptions = {}) {
    this.type = options.type ?? "arabic";
    this.page = options.page ?? 0;
    this.perPage = options.perPage ?? 10;
    this.totalPages = options.totalPages ?? 1;
    this.activeDot = options.activeDot ?? "●";
    this.inactiveDot = options.inactiveDot ?? "○";
    this.arabicFormat = options.arabicFormat ?? "%d/%t";
  }

  /**
   * Focus the paginator (enables keyboard navigation)
   */
  focus(): this {
    this.focused = true;
    return this;
  }

  /**
   * Blur the paginator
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
   * Set total pages from item count
   */
  setTotalPages(totalItems: number): this {
    if (totalItems < 1) {
      return this;
    }
    this.totalPages = Math.ceil(totalItems / this.perPage);
    // Ensure current page is valid
    if (this.page >= this.totalPages) {
      this.page = Math.max(0, this.totalPages - 1);
    }
    return this;
  }

  /**
   * Get number of items on current page
   */
  itemsOnPage(totalItems: number): number {
    if (totalItems < 1) return 0;
    const [start, end] = this.getSliceBounds(totalItems);
    return end - start;
  }

  /**
   * Get slice bounds for current page
   * @returns [start, end] indices for slicing
   */
  getSliceBounds(totalItems: number): [number, number] {
    const start = this.page * this.perPage;
    const end = Math.min(start + this.perPage, totalItems);
    return [start, end];
  }

  /**
   * Go to previous page
   */
  prevPage(): this {
    if (this.page > 0) {
      this.page--;
    }
    return this;
  }

  /**
   * Go to next page
   */
  nextPage(): this {
    if (!this.onLastPage()) {
      this.page++;
    }
    return this;
  }

  /**
   * Go to first page
   */
  firstPage(): this {
    this.page = 0;
    return this;
  }

  /**
   * Go to last page
   */
  lastPage(): this {
    this.page = Math.max(0, this.totalPages - 1);
    return this;
  }

  /**
   * Go to specific page
   */
  gotoPage(page: number): this {
    this.page = Math.max(0, Math.min(this.totalPages - 1, page));
    return this;
  }

  /**
   * Check if on first page
   */
  onFirstPage(): boolean {
    return this.page === 0;
  }

  /**
   * Check if on last page
   */
  onLastPage(): boolean {
    return this.page >= this.totalPages - 1;
  }

  /**
   * Handle input messages
   */
  update(msg: Msg): [Paginator, null] {
    if (!this.focused) return [this, null];

    if (!isKeyMsg(msg)) return [this, null];

    const clone = this.clone();

    switch (msg.key) {
      case "left":
      case "h":
      case "pageup":
        clone.prevPage();
        break;

      case "right":
      case "l":
      case "pagedown":
        clone.nextPage();
        break;

      case "home":
        clone.firstPage();
        break;

      case "end":
        clone.lastPage();
        break;
    }

    return [clone, null];
  }

  /**
   * Render the paginator
   */
  view(): string {
    if (this.type === "dots") {
      return this.dotsView();
    }
    return this.arabicView();
  }

  private dotsView(): string {
    let result = "";
    for (let i = 0; i < this.totalPages; i++) {
      result += i === this.page ? this.activeDot : this.inactiveDot;
    }
    return result;
  }

  private arabicView(): string {
    return this.arabicFormat
      .replace("%d", String(this.page + 1))
      .replace("%t", String(this.totalPages));
  }

  private clone(): Paginator {
    const p = new Paginator({
      type: this.type,
      page: this.page,
      perPage: this.perPage,
      totalPages: this.totalPages,
      activeDot: this.activeDot,
      inactiveDot: this.inactiveDot,
      arabicFormat: this.arabicFormat,
    });
    p.focused = this.focused;
    return p;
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
 * Create a new paginator
 */
export function paginator(options?: PaginatorOptions): Paginator {
  return new Paginator(options);
}
