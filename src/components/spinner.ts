/**
 * Spinner Component - Animated loading indicator
 */

import type { Msg } from "../types";
import { fg, style as ansiStyle } from "../ansi";

// Spinner frame sets
export const spinnerFrames = {
  dots: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"],
  line: ["-", "\\", "|", "/"],
  arc: ["◜", "◠", "◝", "◞", "◡", "◟"],
  circle: ["◐", "◓", "◑", "◒"],
  square: ["◰", "◳", "◲", "◱"],
  bounce: ["⠁", "⠂", "⠄", "⠂"],
  pulse: ["█", "▓", "▒", "░", "▒", "▓"],
  points: ["∙∙∙", "●∙∙", "∙●∙", "∙∙●"],
  globe: ["🌍", "🌎", "🌏"],
  moon: ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"],
  clock: ["🕐", "🕑", "🕒", "🕓", "🕔", "🕕", "🕖", "🕗", "🕘", "🕙", "🕚", "🕛"],
  arrows: ["←", "↖", "↑", "↗", "→", "↘", "↓", "↙"],
  triangles: ["◢", "◣", "◤", "◥"],
  hamburger: ["☱", "☲", "☴"],
  grow: ["▏", "▎", "▍", "▌", "▋", "▊", "▉", "█", "▉", "▊", "▋", "▌", "▍", "▎", "▏"],
  noise: ["▓", "▒", "░"],
  meter: ["▱▱▱", "▰▱▱", "▰▰▱", "▰▰▰", "▰▰▱", "▰▱▱"],
} as const;

export type SpinnerType = keyof typeof spinnerFrames;

export interface SpinnerOptions {
  /** Spinner type or custom frames */
  type?: SpinnerType | string[];
  /** Text to show next to spinner */
  text?: string;
  /** Style for the spinner */
  style?: { foreground?: string };
  /** Style for the text */
  textStyle?: { foreground?: string; dim?: boolean };
  /** Interval between frames in ms (for tick calculation) */
  interval?: number;
}

export interface SpinnerTickMsg {
  type: "spinnerTick";
}

/**
 * Create a spinner tick message
 */
export function spinnerTick(): SpinnerTickMsg {
  return { type: "spinnerTick" };
}

/**
 * Check if a message is a spinner tick
 */
export function isSpinnerTick(msg: Msg): msg is SpinnerTickMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "spinnerTick"
  );
}

/**
 * Spinner component for showing loading state
 */
export class Spinner {
  frames: readonly string[];
  text: string;
  style: { foreground?: string };
  textStyle: { foreground?: string; dim?: boolean };
  interval: number;

  private frame: number = 0;

  constructor(options: SpinnerOptions = {}) {
    if (Array.isArray(options.type)) {
      this.frames = options.type;
    } else {
      this.frames = spinnerFrames[options.type ?? "dots"];
    }
    this.text = options.text ?? "";
    this.style = options.style ?? { foreground: "cyan" };
    this.textStyle = options.textStyle ?? {};
    this.interval = options.interval ?? 80;
  }

  /**
   * Set the text
   */
  setText(text: string): this {
    this.text = text;
    return this;
  }

  /**
   * Advance to next frame
   */
  tick(): this {
    this.frame = (this.frame + 1) % this.frames.length;
    return this;
  }

  /**
   * Reset to first frame
   */
  reset(): this {
    this.frame = 0;
    return this;
  }

  /**
   * Handle a tick message
   */
  update(msg: Msg): [Spinner, null] {
    if (isSpinnerTick(msg)) {
      const clone = this.clone();
      clone.tick();
      return [clone, null];
    }
    return [this, null];
  }

  /**
   * Render the spinner
   */
  view(): string {
    let spinnerChar = this.frames[this.frame];

    // Apply spinner style
    if (this.style.foreground) {
      const color = this.style.foreground;
      if (color in fg) {
        spinnerChar =
          (fg as Record<string, string>)[color] + spinnerChar + ansiStyle.reset;
      } else if (color.startsWith("#")) {
        spinnerChar = fg.hex(color) + spinnerChar + ansiStyle.reset;
      }
    }

    if (!this.text) {
      return spinnerChar;
    }

    // Apply text style
    let textStr = this.text;
    if (this.textStyle.foreground) {
      const color = this.textStyle.foreground;
      if (color in fg) {
        textStr = (fg as Record<string, string>)[color] + textStr + ansiStyle.reset;
      }
    }
    if (this.textStyle.dim) {
      textStr = ansiStyle.dim + textStr + ansiStyle.reset;
    }

    return spinnerChar + " " + textStr;
  }

  /**
   * Clone the spinner
   */
  private clone(): Spinner {
    const clone = new Spinner({
      type: [...this.frames],
      text: this.text,
      style: this.style,
      textStyle: this.textStyle,
      interval: this.interval,
    });
    clone.frame = this.frame;
    return clone;
  }
}

/**
 * Create a new spinner
 */
export function spinner(options?: SpinnerOptions): Spinner {
  return new Spinner(options);
}

/**
 * Create a command that sends a spinner tick after the spinner's interval
 */
export function tickSpinner(s: Spinner): () => Promise<SpinnerTickMsg> {
  return async () => {
    await Bun.sleep(s.interval);
    return spinnerTick();
  };
}
