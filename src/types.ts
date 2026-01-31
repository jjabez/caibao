/**
 * Bao - A BubbleTea-inspired TUI framework for Bun
 * Core types following The Elm Architecture
 */

/**
 * Msg is any message that can be sent to the update function.
 * Use discriminated unions for type-safe message handling.
 */
export type Msg = unknown;

/**
 * Cmd is an IO operation that returns a message when complete.
 * Return null for no command.
 */
export type Cmd<M extends Msg = Msg> = (() => M | null) | null;

/**
 * Batch multiple commands together. They run concurrently.
 */
export function batch<M extends Msg>(...cmds: Cmd<M>[]): Cmd<M> {
  const validCmds = cmds.filter((c): c is () => M | null => c !== null);
  if (validCmds.length === 0) return null;

  return () => {
    // Run all commands, return first non-null result
    for (const cmd of validCmds) {
      const result = cmd();
      if (result !== null) return result;
    }
    return null;
  };
}

/**
 * Sequence commands - they run one after another.
 */
export function sequence<M extends Msg>(...cmds: Cmd<M>[]): Cmd<M> {
  return batch(...cmds); // For now, same as batch
}

/**
 * No command - convenience constant
 */
export const none: null = null;

/**
 * Model interface - your app state must implement this
 */
export interface Model<M extends Msg = Msg> {
  /**
   * Initialize the model, optionally returning a startup command
   */
  init(): Cmd<M>;

  /**
   * Handle a message and return the new model and optional command
   */
  update(msg: M): [Model<M>, Cmd<M>];

  /**
   * Render the model to a string for display
   */
  view(): string;
}

/**
 * QuitMsg signals the program should exit
 */
export interface QuitMsg {
  readonly type: "quit";
}

/**
 * Create a quit message
 */
export function quit(): QuitMsg {
  return { type: "quit" };
}

/**
 * Check if a message is a quit message
 */
export function isQuit(msg: Msg): msg is QuitMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "quit"
  );
}

// Input message types

export interface KeyMsg {
  readonly type: "key";
  readonly key: string;
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
}

export interface ResizeMsg {
  readonly type: "resize";
  readonly width: number;
  readonly height: number;
}

export interface MouseMsg {
  readonly type: "mouse";
  readonly x: number;
  readonly y: number;
  readonly button:
    | "left"
    | "middle"
    | "right"
    | "none"
    | "wheelUp"
    | "wheelDown"
    | "wheelLeft"
    | "wheelRight"
    | "backward"
    | "forward";
  readonly action: "press" | "release" | "motion";
  readonly shift: boolean;
  readonly alt: boolean;
  readonly ctrl: boolean;
}

/**
 * Check if a message is a mouse event
 */
export function isMouse(msg: Msg): msg is MouseMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "mouse"
  );
}

/**
 * Check if a message is a mouse click (press)
 */
export function isMouseClick(
  msg: Msg,
  button?: "left" | "middle" | "right"
): msg is MouseMsg {
  if (!isMouse(msg) || msg.action !== "press") return false;
  if (button && msg.button !== button) return false;
  return true;
}

/**
 * Check if a message is a wheel event
 */
export function isMouseWheel(msg: Msg): msg is MouseMsg {
  return (
    isMouse(msg) &&
    (msg.button === "wheelUp" ||
      msg.button === "wheelDown" ||
      msg.button === "wheelLeft" ||
      msg.button === "wheelRight")
  );
}

/**
 * PasteMsg is sent when text is pasted in bracketed paste mode
 */
export interface PasteMsg {
  readonly type: "paste";
  readonly text: string;
}

/**
 * Check if a message is a paste event
 */
export function isPaste(msg: Msg): msg is PasteMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "paste"
  );
}

/**
 * FocusMsg is sent when the terminal gains or loses focus
 */
export interface FocusMsg {
  readonly type: "focus";
  readonly focused: boolean;
}

/**
 * Check if a message is a focus event
 */
export function isFocus(msg: Msg): msg is FocusMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "focus"
  );
}

/**
 * SuspendMsg signals the program should suspend (like ctrl+z)
 */
export interface SuspendMsg {
  readonly type: "suspend";
}

/**
 * Create a suspend message
 */
export function suspend(): SuspendMsg {
  return { type: "suspend" };
}

/**
 * Check if a message is a suspend message
 */
export function isSuspend(msg: Msg): msg is SuspendMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "suspend"
  );
}

/**
 * ResumeMsg is sent when the program resumes after being suspended
 */
export interface ResumeMsg {
  readonly type: "resume";
}

/**
 * Check if a message is a resume message
 */
export function isResume(msg: Msg): msg is ResumeMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "resume"
  );
}

export type InputMsg = KeyMsg | ResizeMsg | MouseMsg | PasteMsg | FocusMsg;

/**
 * Helper to check if a message is a specific key
 */
export function isKey(msg: Msg, key: string): msg is KeyMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "key" &&
    "key" in msg &&
    msg.key === key
  );
}

/**
 * Helper to check for ctrl+key combo
 */
export function isCtrl(msg: Msg, key: string): msg is KeyMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "key" &&
    "key" in msg &&
    msg.key === key &&
    "ctrl" in msg &&
    msg.ctrl === true
  );
}

/**
 * WindowSizeMsg is sent when the terminal is resized
 */
export interface WindowSizeMsg {
  readonly type: "windowSize";
  readonly width: number;
  readonly height: number;
}

/**
 * Get the current terminal size
 */
export function getWindowSize(): WindowSizeMsg {
  return {
    type: "windowSize",
    width: process.stdout.columns ?? 80,
    height: process.stdout.rows ?? 24,
  };
}
