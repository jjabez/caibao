/**
 * Bao Commands - Built-in commands for common operations
 */

import type { Cmd, Msg } from "./types";
import { quit } from "./types";

/**
 * Quit the program
 */
export function quitCmd<M extends Msg>(): Cmd<M> {
  return () => quit() as M;
}

/**
 * BatchMsg contains multiple commands to run in parallel
 */
export interface BatchMsg<M extends Msg = Msg> {
  type: "batch";
  commands: Cmd<M>[];
}

/**
 * Check if a message is a batch message
 */
export function isBatch<M extends Msg>(msg: Msg): msg is BatchMsg<M> {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "batch" &&
    "commands" in msg
  );
}

/**
 * Batch multiple commands to run in parallel
 * All commands execute concurrently with no ordering guarantees
 */
export function batch<M extends Msg>(...cmds: (Cmd<M> | null)[]): Cmd<M> {
  const validCmds = cmds.filter((c): c is Cmd<M> => c !== null);

  if (validCmds.length === 0) return null;
  if (validCmds.length === 1) return validCmds[0];

  return () => ({ type: "batch", commands: validCmds }) as M;
}

/**
 * SequenceMsg contains multiple commands to run in order
 */
export interface SequenceMsg<M extends Msg = Msg> {
  type: "sequence";
  commands: Cmd<M>[];
}

/**
 * Check if a message is a sequence message
 */
export function isSequence<M extends Msg>(msg: Msg): msg is SequenceMsg<M> {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "sequence" &&
    "commands" in msg
  );
}

/**
 * Sequence multiple commands to run in order
 * Commands execute one after another, waiting for each to complete
 */
export function sequence<M extends Msg>(...cmds: (Cmd<M> | null)[]): Cmd<M> {
  const validCmds = cmds.filter((c): c is Cmd<M> => c !== null);

  if (validCmds.length === 0) return null;
  if (validCmds.length === 1) return validCmds[0];

  return () => ({ type: "sequence", commands: validCmds }) as M;
}

/**
 * TickMsg for timer-based updates
 */
export interface TickMsg {
  type: "tick";
  time: Date;
  id: string;
}

let tickCounter = 0;

/**
 * Create a tick message
 */
export function tickMsg(): TickMsg {
  return {
    type: "tick",
    time: new Date(),
    id: `tick-${++tickCounter}`,
  };
}

/**
 * Check if a message is a tick
 */
export function isTick(msg: Msg): msg is TickMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "tick"
  );
}

/**
 * Create a tick command that fires after a delay
 */
export function tick<M extends Msg>(ms: number, fn: (time: Date) => M): Cmd<M> {
  return () => {
    const start = Date.now();
    while (Date.now() - start < ms) {
      // Busy wait for sync version
    }
    return fn(new Date());
  };
}

/**
 * Create an async tick command (preferred)
 */
export function after<M extends Msg>(
  ms: number,
  fn: (time: Date) => M
): () => Promise<M> {
  return async () => {
    await Bun.sleep(ms);
    return fn(new Date());
  };
}

/**
 * Every creates a command that fires in sync with the system clock
 * Useful for things that should tick at consistent intervals
 */
export function every<M extends Msg>(
  ms: number,
  fn: (time: Date) => M
): () => Promise<M> {
  return async () => {
    const now = Date.now();
    // Calculate time until next interval boundary
    const delay = ms - (now % ms);
    await Bun.sleep(delay);
    return fn(new Date());
  };
}

/**
 * Run a shell command and return the output
 */
export interface ExecResultMsg {
  type: "execResult";
  command: string[];
  stdout: string;
  stderr: string;
  exitCode: number;
  error?: Error;
}

export function exec(command: string[]): () => Promise<ExecResultMsg> {
  return async () => {
    try {
      const proc = Bun.spawn(command, {
        stdout: "pipe",
        stderr: "pipe",
      });

      const stdout = await new Response(proc.stdout).text();
      const stderr = await new Response(proc.stderr).text();
      const exitCode = await proc.exited;

      return {
        type: "execResult",
        command,
        stdout,
        stderr,
        exitCode,
      };
    } catch (error) {
      return {
        type: "execResult",
        command,
        stdout: "",
        stderr: "",
        exitCode: 1,
        error: error as Error,
      };
    }
  };
}

/**
 * Fetch a URL and return the response
 */
export interface FetchResultMsg {
  type: "fetchResult";
  url: string;
  status: number;
  body: string;
  headers: Record<string, string>;
  error?: Error;
}

export function fetchUrl(
  url: string,
  options?: RequestInit
): () => Promise<FetchResultMsg> {
  return async () => {
    try {
      const response = await fetch(url, options);
      const body = await response.text();

      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });

      return {
        type: "fetchResult",
        url,
        status: response.status,
        body,
        headers,
      };
    } catch (error) {
      return {
        type: "fetchResult",
        url,
        status: 0,
        body: "",
        headers: {},
        error: error as Error,
      };
    }
  };
}

/**
 * Read a file and return contents
 */
export interface FileResultMsg {
  type: "fileResult";
  path: string;
  contents: string;
  error?: Error;
}

export function readFile(path: string): () => Promise<FileResultMsg> {
  return async () => {
    try {
      const contents = await Bun.file(path).text();
      return {
        type: "fileResult",
        path,
        contents,
      };
    } catch (error) {
      return {
        type: "fileResult",
        path,
        contents: "",
        error: error as Error,
      };
    }
  };
}

/**
 * Write a file
 */
export interface WriteResultMsg {
  type: "writeResult";
  path: string;
  success: boolean;
  error?: Error;
}

export function writeFile(
  path: string,
  contents: string
): () => Promise<WriteResultMsg> {
  return async () => {
    try {
      await Bun.write(path, contents);
      return {
        type: "writeResult",
        path,
        success: true,
      };
    } catch (error) {
      return {
        type: "writeResult",
        path,
        success: false,
        error: error as Error,
      };
    }
  };
}

/**
 * Set window title command
 */
export interface SetTitleMsg {
  type: "setTitle";
  title: string;
}

export function setWindowTitle(title: string): Cmd<SetTitleMsg> {
  return () => ({ type: "setTitle", title });
}

/**
 * Check if message is setTitle
 */
export function isSetTitle(msg: Msg): msg is SetTitleMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "setTitle"
  );
}

/**
 * Print line above UI command
 *
 * This message prints text above the TUI, pushing the TUI down.
 * Useful for logging or showing notifications without disrupting the UI.
 */
export interface PrintlnMsg {
  type: "println";
  text: string;
}

/**
 * Print a line above the TUI
 */
export function println(text: string): Cmd<PrintlnMsg> {
  return () => ({ type: "println", text });
}

/**
 * Print multiple lines above the TUI
 */
export function printlnMulti(...lines: string[]): Cmd<PrintlnMsg> {
  return () => ({ type: "println", text: lines.join("\n") });
}

/**
 * Check if message is println
 */
export function isPrintln(msg: Msg): msg is PrintlnMsg {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "println"
  );
}
