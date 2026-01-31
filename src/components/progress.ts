/**
 * Progress Bar Component - Visual progress indicator
 */

import { fg, style as ansiStyle } from "../ansi";

export interface ProgressOptions {
  /** Total width of the progress bar */
  width?: number;
  /** Character for filled portion */
  full?: string;
  /** Character for empty portion */
  empty?: string;
  /** Color for filled portion (name or hex) */
  fullColor?: string;
  /** Color for empty portion (name or hex) */
  emptyColor?: string;
  /** Show percentage text */
  showPercentage?: boolean;
  /** Format string for percentage (default: " %3.0f%%") */
  percentFormat?: string;
  /** Use gradient fill */
  gradient?: boolean;
  /** Gradient start color */
  gradientFrom?: string;
  /** Gradient end color */
  gradientTo?: string;
}

/**
 * Progress bar component
 */
export class Progress {
  width: number;
  full: string;
  empty: string;
  fullColor: string;
  emptyColor: string;
  showPercentage: boolean;
  percentFormat: string;
  gradient: boolean;
  gradientFrom: string;
  gradientTo: string;

  private _percent: number = 0;

  constructor(options: ProgressOptions = {}) {
    this.width = options.width ?? 40;
    this.full = options.full ?? "█";
    this.empty = options.empty ?? "░";
    this.fullColor = options.fullColor ?? "#7571F9";
    this.emptyColor = options.emptyColor ?? "#606060";
    this.showPercentage = options.showPercentage ?? true;
    this.percentFormat = options.percentFormat ?? " %3.0f%%";
    this.gradient = options.gradient ?? false;
    this.gradientFrom = options.gradientFrom ?? "#5A56E0";
    this.gradientTo = options.gradientTo ?? "#EE6FF8";
  }

  /**
   * Get current percentage (0-1)
   */
  get percent(): number {
    return this._percent;
  }

  /**
   * Set percentage (0-1)
   */
  setPercent(p: number): this {
    this._percent = Math.max(0, Math.min(1, p));
    return this;
  }

  /**
   * Increment percentage
   */
  increment(amount: number = 0.1): this {
    return this.setPercent(this._percent + amount);
  }

  /**
   * Decrement percentage
   */
  decrement(amount: number = 0.1): this {
    return this.setPercent(this._percent - amount);
  }

  /**
   * Render the progress bar
   */
  view(): string {
    return this.viewAs(this._percent);
  }

  /**
   * Render progress bar at a specific percentage
   */
  viewAs(percent: number): string {
    percent = Math.max(0, Math.min(1, percent));

    // Calculate widths
    const percentText = this.showPercentage
      ? this.formatPercent(percent)
      : "";
    const barWidth = Math.max(0, this.width - percentText.length);
    const filledWidth = Math.round(barWidth * percent);
    const emptyWidth = barWidth - filledWidth;

    let bar = "";

    if (this.gradient && filledWidth > 0) {
      // Gradient fill
      const fromRgb = hexToRgb(this.gradientFrom);
      const toRgb = hexToRgb(this.gradientTo);

      for (let i = 0; i < filledWidth; i++) {
        const t = filledWidth === 1 ? 0.5 : i / (filledWidth - 1);
        const r = Math.round(fromRgb.r + (toRgb.r - fromRgb.r) * t);
        const g = Math.round(fromRgb.g + (toRgb.g - fromRgb.g) * t);
        const b = Math.round(fromRgb.b + (toRgb.b - fromRgb.b) * t);
        bar += fg.rgb(r, g, b) + this.full + ansiStyle.reset;
      }
    } else {
      // Solid fill
      const fullColorCode = this.getColorCode(this.fullColor);
      bar = fullColorCode + this.full.repeat(filledWidth) + ansiStyle.reset;
    }

    // Empty portion
    const emptyColorCode = this.getColorCode(this.emptyColor);
    bar += emptyColorCode + this.empty.repeat(emptyWidth) + ansiStyle.reset;

    // Percentage text
    bar += percentText;

    return bar;
  }

  /**
   * Format percentage text
   */
  private formatPercent(percent: number): string {
    // Simple format string parsing (supports %3.0f%% style)
    const value = percent * 100;
    return this.percentFormat.replace(/%[\d.]*f/, value.toFixed(0));
  }

  /**
   * Get ANSI color code for a color
   */
  private getColorCode(color: string): string {
    if (color.startsWith("#")) {
      return fg.hex(color);
    }
    if (color in fg) {
      return (fg as Record<string, string>)[color];
    }
    return "";
  }

  /**
   * Clone the progress bar
   */
  clone(): Progress {
    const p = new Progress({
      width: this.width,
      full: this.full,
      empty: this.empty,
      fullColor: this.fullColor,
      emptyColor: this.emptyColor,
      showPercentage: this.showPercentage,
      percentFormat: this.percentFormat,
      gradient: this.gradient,
      gradientFrom: this.gradientFrom,
      gradientTo: this.gradientTo,
    });
    p._percent = this._percent;
    return p;
  }
}

/**
 * Create a new progress bar
 */
export function progress(options?: ProgressOptions): Progress {
  return new Progress(options);
}

/**
 * Convert hex color to RGB
 */
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.substring(0, 2), 16),
    g: parseInt(h.substring(2, 4), 16),
    b: parseInt(h.substring(4, 6), 16),
  };
}
