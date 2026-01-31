/**
 * Timer & Stopwatch Components
 *
 * Timer: Countdown timer that ticks down to zero
 * Stopwatch: Count-up timer that tracks elapsed time
 */

import type { Msg, Cmd } from "../types";

// Global ID counter for unique timer instances
let nextId = 1;

// ============================================================================
// Timer Messages
// ============================================================================

export interface TimerTickMsg {
  type: "timer:tick";
  id: number;
  tag: number;
  timeout: boolean;
}

export interface TimerTimeoutMsg {
  type: "timer:timeout";
  id: number;
}

export interface TimerStartStopMsg {
  type: "timer:startstop";
  id: number;
  running: boolean;
}

export type TimerMsg = TimerTickMsg | TimerTimeoutMsg | TimerStartStopMsg;

// ============================================================================
// Stopwatch Messages
// ============================================================================

export interface StopwatchTickMsg {
  type: "stopwatch:tick";
  id: number;
  tag: number;
}

export interface StopwatchStartStopMsg {
  type: "stopwatch:startstop";
  id: number;
  running: boolean;
}

export interface StopwatchResetMsg {
  type: "stopwatch:reset";
  id: number;
}

export type StopwatchMsg =
  | StopwatchTickMsg
  | StopwatchStartStopMsg
  | StopwatchResetMsg;

// ============================================================================
// Timer Component (Countdown)
// ============================================================================

export interface TimerOptions {
  /** Duration in milliseconds */
  timeout: number;
  /** Tick interval in milliseconds (default: 1000) */
  interval?: number;
  /** Start running immediately */
  running?: boolean;
}

/**
 * Timer component - counts down from a duration to zero
 */
export class Timer {
  readonly id: number;
  timeout: number;
  interval: number;

  private _running: boolean;
  private tag: number = 0;

  constructor(options: TimerOptions) {
    this.id = nextId++;
    this.timeout = options.timeout;
    this.interval = options.interval ?? 1000;
    this._running = options.running ?? true;
  }

  /**
   * Check if timer is running
   */
  running(): boolean {
    return this._running && !this.timedOut();
  }

  /**
   * Check if timer has timed out
   */
  timedOut(): boolean {
    return this.timeout <= 0;
  }

  /**
   * Get remaining time in milliseconds
   */
  remaining(): number {
    return Math.max(0, this.timeout);
  }

  /**
   * Initialize the timer - returns command to start ticking
   */
  init(): Cmd<TimerMsg> {
    if (this._running) {
      return this.tick();
    }
    return null;
  }

  /**
   * Start the timer
   */
  start(): Cmd<TimerMsg> {
    return () => ({
      type: "timer:startstop",
      id: this.id,
      running: true,
    });
  }

  /**
   * Stop the timer
   */
  stop(): Cmd<TimerMsg> {
    return () => ({
      type: "timer:startstop",
      id: this.id,
      running: false,
    });
  }

  /**
   * Toggle running state
   */
  toggle(): Cmd<TimerMsg> {
    return () => ({
      type: "timer:startstop",
      id: this.id,
      running: !this._running,
    });
  }

  /**
   * Handle timer messages
   */
  update(msg: Msg): [Timer, Cmd<TimerMsg>] {
    if (!isTimerMsg(msg)) {
      return [this, null];
    }

    const clone = this.clone();

    if (msg.type === "timer:startstop") {
      if (msg.id !== 0 && msg.id !== this.id) {
        return [this, null];
      }
      clone._running = msg.running;
      return [clone, clone.tick()];
    }

    if (msg.type === "timer:tick") {
      if (!clone.running() || (msg.id !== 0 && msg.id !== this.id)) {
        return [this, null];
      }

      // Reject old tags to prevent fast ticking
      if (msg.tag > 0 && msg.tag !== this.tag) {
        return [this, null];
      }

      clone.timeout -= clone.interval;
      clone.tag++;

      // If timed out, also send timeout message
      if (clone.timedOut()) {
        return [clone, () => ({ type: "timer:timeout", id: clone.id })];
      }

      return [clone, clone.tick()];
    }

    return [this, null];
  }

  /**
   * Render the timer (default format: mm:ss or hh:mm:ss)
   */
  view(): string {
    return formatDuration(this.timeout);
  }

  private tick(): Cmd<TimerMsg> {
    const id = this.id;
    const tag = this.tag;
    const interval = this.interval;
    const timedOut = this.timedOut();

    return async () => {
      await Bun.sleep(interval);
      return {
        type: "timer:tick",
        id,
        tag,
        timeout: timedOut,
      };
    };
  }

  private clone(): Timer {
    const t = new Timer({
      timeout: this.timeout,
      interval: this.interval,
      running: this._running,
    });
    (t as any).id = this.id; // Preserve ID
    t.tag = this.tag;
    return t;
  }
}

// ============================================================================
// Stopwatch Component (Count Up)
// ============================================================================

export interface StopwatchOptions {
  /** Tick interval in milliseconds (default: 1000) */
  interval?: number;
  /** Start running immediately */
  running?: boolean;
}

/**
 * Stopwatch component - counts up from zero
 */
export class Stopwatch {
  readonly id: number;
  interval: number;

  private elapsed: number = 0;
  private _running: boolean;
  private tag: number = 0;

  constructor(options: StopwatchOptions = {}) {
    this.id = nextId++;
    this.interval = options.interval ?? 1000;
    this._running = options.running ?? false;
  }

  /**
   * Check if stopwatch is running
   */
  running(): boolean {
    return this._running;
  }

  /**
   * Get elapsed time in milliseconds
   */
  elapsedMs(): number {
    return this.elapsed;
  }

  /**
   * Initialize - returns command to start ticking if running
   */
  init(): Cmd<StopwatchMsg> {
    if (this._running) {
      return this.tick();
    }
    return null;
  }

  /**
   * Start the stopwatch
   */
  start(): Cmd<StopwatchMsg> {
    const id = this.id;
    const tag = this.tag;
    const interval = this.interval;

    // Start with a startstop message, then begin ticking
    return async () => {
      return { type: "stopwatch:startstop", id, running: true };
    };
  }

  /**
   * Stop the stopwatch
   */
  stop(): Cmd<StopwatchMsg> {
    return () => ({
      type: "stopwatch:startstop",
      id: this.id,
      running: false,
    });
  }

  /**
   * Toggle running state
   */
  toggle(): Cmd<StopwatchMsg> {
    if (this._running) {
      return this.stop();
    }
    return this.start();
  }

  /**
   * Reset to zero
   */
  reset(): Cmd<StopwatchMsg> {
    return () => ({
      type: "stopwatch:reset",
      id: this.id,
    });
  }

  /**
   * Handle stopwatch messages
   */
  update(msg: Msg): [Stopwatch, Cmd<StopwatchMsg>] {
    if (!isStopwatchMsg(msg)) {
      return [this, null];
    }

    const clone = this.clone();

    if (msg.type === "stopwatch:startstop") {
      if (msg.id !== this.id) {
        return [this, null];
      }
      clone._running = msg.running;
      if (msg.running) {
        return [clone, clone.tick()];
      }
      return [clone, null];
    }

    if (msg.type === "stopwatch:reset") {
      if (msg.id !== this.id) {
        return [this, null];
      }
      clone.elapsed = 0;
      return [clone, null];
    }

    if (msg.type === "stopwatch:tick") {
      if (!clone._running || msg.id !== this.id) {
        return [this, null];
      }

      // Reject old tags
      if (msg.tag > 0 && msg.tag !== this.tag) {
        return [this, null];
      }

      clone.elapsed += clone.interval;
      clone.tag++;
      return [clone, clone.tick()];
    }

    return [this, null];
  }

  /**
   * Render the stopwatch (default format: mm:ss or hh:mm:ss)
   */
  view(): string {
    return formatDuration(this.elapsed);
  }

  private tick(): Cmd<StopwatchMsg> {
    const id = this.id;
    const tag = this.tag;
    const interval = this.interval;

    return async () => {
      await Bun.sleep(interval);
      return {
        type: "stopwatch:tick",
        id,
        tag,
      };
    };
  }

  private clone(): Stopwatch {
    const s = new Stopwatch({
      interval: this.interval,
      running: this._running,
    });
    (s as any).id = this.id; // Preserve ID
    s.elapsed = this.elapsed;
    s.tag = this.tag;
    return s;
  }
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Format duration in milliseconds to string (hh:mm:ss or mm:ss)
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(Math.abs(ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const sign = ms < 0 ? "-" : "";

  if (hours > 0) {
    return `${sign}${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${sign}${minutes}:${pad(seconds)}`;
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

/**
 * Type guard for timer messages
 */
export function isTimerMsg(msg: Msg): msg is TimerMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    typeof msg.type === "string" &&
    msg.type.startsWith("timer:")
  );
}

/**
 * Type guard for stopwatch messages
 */
export function isStopwatchMsg(msg: Msg): msg is StopwatchMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    typeof msg.type === "string" &&
    msg.type.startsWith("stopwatch:")
  );
}

/**
 * Type guard for timer timeout
 */
export function isTimerTimeout(msg: Msg, timerId?: number): msg is TimerTimeoutMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "timer:timeout" &&
    (timerId === undefined || (msg as TimerTimeoutMsg).id === timerId)
  );
}

/**
 * Create a new timer
 */
export function timer(options: TimerOptions): Timer {
  return new Timer(options);
}

/**
 * Create a new stopwatch
 */
export function stopwatch(options?: StopwatchOptions): Stopwatch {
  return new Stopwatch(options);
}
