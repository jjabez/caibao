/**
 * Bao Runtime - The TEA event loop
 */

import { parseInput, InputBuffer } from "./input";
import { screen, cursor } from "./ansi";
import type { Model, Msg, Cmd, ResizeMsg, ResumeMsg } from "./types";
import { isQuit, isSuspend, getWindowSize } from "./types";
import { isBatch, isSequence, isSetTitle, isPrintln, type BatchMsg, type SequenceMsg } from "./commands";
import { Renderer } from "./renderer";

export interface ProgramOptions {
  /** Use alternate screen buffer (fullscreen mode) */
  altScreen?: boolean;
  /** Enable mouse cell motion (click, release, wheel, drag) */
  mouse?: boolean;
  /** Enable all mouse motion (including hover) */
  mouseAllMotion?: boolean;
  /** Initial window title */
  title?: string;
  /** Catch panics and restore terminal (default: true) */
  catchPanics?: boolean;
  /** Enable bracketed paste mode (default: true) */
  bracketedPaste?: boolean;
  /** Enable focus reporting (default: false) */
  reportFocus?: boolean;
  /** Use line-diffing renderer for better performance (default: true) */
  lineDiffing?: boolean;
}

// Mouse tracking escape sequences
const mouseEnable = {
  cellMotion: "\x1b[?1002h", // Enable cell motion tracking
  allMotion: "\x1b[?1003h", // Enable all motion tracking
  sgrMode: "\x1b[?1006h", // Enable SGR extended mode
};

const mouseDisable = {
  cellMotion: "\x1b[?1002l",
  allMotion: "\x1b[?1003l",
  sgrMode: "\x1b[?1006l",
};

// Bracketed paste escape sequences
const bracketedPaste = {
  enable: "\x1b[?2004h",
  disable: "\x1b[?2004l",
};

// Focus reporting escape sequences
const focusReporting = {
  enable: "\x1b[?1004h",
  disable: "\x1b[?1004l",
};

/**
 * @deprecated Use Cmd<M> instead - it now supports both sync and async commands
 */
export type AsyncCmd<M extends Msg = Msg> = (() => Promise<M | null>) | null;

/** Program state for external access */
interface ProgramState<M extends Msg> {
  model: Model<M>;
  running: boolean;
  messageHandler: ((msg: M) => void) | null;
}

interface TerminalState {
  altScreen: boolean;
  mouseEnabled: boolean;
  bracketedPasteEnabled: boolean;
  focusReportingEnabled: boolean;
}

/**
 * Restore terminal to usable state
 */
function restoreTerminal(state: TerminalState): void {
  try {
    // Disable focus reporting
    if (state.focusReportingEnabled) {
      process.stdout.write(focusReporting.disable);
    }
  } catch {
    // Ignore
  }
  try {
    // Disable bracketed paste
    if (state.bracketedPasteEnabled) {
      process.stdout.write(bracketedPaste.disable);
    }
  } catch {
    // Ignore
  }
  try {
    // Disable mouse tracking
    if (state.mouseEnabled) {
      process.stdout.write(mouseDisable.allMotion);
      process.stdout.write(mouseDisable.cellMotion);
      process.stdout.write(mouseDisable.sgrMode);
    }
  } catch {
    // Ignore
  }
  try {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
  } catch {
    // Ignore errors during cleanup
  }
  try {
    process.stdin.pause();
  } catch {
    // Ignore
  }
  try {
    process.stdout.write(cursor.show);
    if (state.altScreen) {
      process.stdout.write(screen.exitAlt);
    }
  } catch {
    // Ignore
  }
}

/**
 * Run a Bao program
 */
export async function run<M extends Msg>(
  model: Model<M>,
  options: ProgramOptions = {}
): Promise<Model<M>> {
  const {
    altScreen = true,
    catchPanics = true,
    mouse = false,
    mouseAllMotion = false,
    bracketedPaste: bpEnabled = true,
    reportFocus = false,
  } = options;

  const termState: TerminalState = {
    altScreen,
    mouseEnabled: mouse || mouseAllMotion,
    bracketedPasteEnabled: bpEnabled,
    focusReportingEnabled: reportFocus,
  };

  // State
  const state: ProgramState<M> = {
    model,
    running: true,
    messageHandler: null,
  };

  // Cleanup function
  const cleanup = () => {
    state.running = false;
    restoreTerminal(termState);
  };

  // Panic handler
  const handlePanic = (error: unknown) => {
    cleanup();
    console.error("\n\n🔥 Bao caught a panic and restored the terminal:\n");
    if (error instanceof Error) {
      console.error(error.stack || error.message);
    } else {
      console.error(error);
    }
    console.error("\n");
  };

  // Wrap everything in try/catch if catchPanics is enabled
  if (catchPanics) {
    try {
      return await runInternal(state, options, cleanup);
    } catch (error) {
      handlePanic(error);
      throw error;
    }
  } else {
    return await runInternal(state, options, cleanup);
  }
}

/**
 * Internal run implementation
 */
async function runInternal<M extends Msg>(
  state: ProgramState<M>,
  options: ProgramOptions,
  cleanup: () => void
): Promise<Model<M>> {
  const {
    altScreen = true,
    title,
    mouse = false,
    mouseAllMotion = false,
    bracketedPaste: bpEnabled = true,
    reportFocus = false,
    lineDiffing = true,
  } = options;

  // Create renderer if line-diffing is enabled
  const renderer = lineDiffing ? new Renderer({ altScreen: false }) : null;

  // Setup terminal mode (can be called to re-enable after suspend)
  const setupTerminal = () => {
    if (altScreen) {
      process.stdout.write(screen.enterAlt);
    }
    process.stdout.write(cursor.hide);

    if (mouseAllMotion) {
      process.stdout.write(mouseEnable.allMotion);
      process.stdout.write(mouseEnable.sgrMode);
    } else if (mouse) {
      process.stdout.write(mouseEnable.cellMotion);
      process.stdout.write(mouseEnable.sgrMode);
    }

    if (bpEnabled) {
      process.stdout.write(bracketedPaste.enable);
    }

    if (reportFocus) {
      process.stdout.write(focusReporting.enable);
    }

    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }
    process.stdin.resume();
  };

  // Release terminal (for suspend)
  const releaseTerminal = () => {
    if (reportFocus) {
      process.stdout.write(focusReporting.disable);
    }
    if (bpEnabled) {
      process.stdout.write(bracketedPaste.disable);
    }
    if (mouse || mouseAllMotion) {
      process.stdout.write(mouseDisable.allMotion);
      process.stdout.write(mouseDisable.cellMotion);
      process.stdout.write(mouseDisable.sgrMode);
    }
    process.stdout.write(cursor.show);
    if (altScreen) {
      process.stdout.write(screen.exitAlt);
    }
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
  };

  // Suspend the program
  const suspendProgram = async () => {
    releaseTerminal();

    // Send SIGTSTP to suspend (Unix only)
    // This will block until SIGCONT is received
    await new Promise<void>((resolve) => {
      const handler = () => {
        process.off("SIGCONT", handler);
        resolve();
      };
      process.on("SIGCONT", handler);
      process.kill(process.pid, "SIGTSTP");
    });

    // Restore terminal and send resume message
    setupTerminal();
    // Reset renderer state after suspend (screen was cleared)
    if (renderer) {
      renderer.reset();
    }
    render();
    if (state.messageHandler) {
      state.messageHandler({ type: "resume" } as M);
    }
  };

  // Set up terminal
  setupTerminal();

  if (title) {
    process.stdout.write(`\x1b]0;${title}\x07`);
  }

  // Render function
  const render = () => {
    const output = state.model.view();
    if (renderer) {
      renderer.render(output);
    } else {
      process.stdout.write(cursor.home + screen.clear + output);
    }
  };

  // Execute a command and route its result
  const executeCmd = (cmd: Cmd<M>) => {
    if (!cmd) return;

    const result = cmd();
    if (result instanceof Promise) {
      result
        .then((asyncResult) => {
          if (asyncResult !== null && state.messageHandler && state.running) {
            state.messageHandler(asyncResult as M);
          }
        })
        .catch((error) => {
          console.error("Async command error:", error);
        });
    } else if (result !== null) {
      // Queue sync result for processing
      if (state.messageHandler && state.running) {
        state.messageHandler(result as M);
      }
    }
  };

  // Handle a message
  const handleMsg = (msg: M): boolean => {
    // Check for quit
    if (isQuit(msg)) {
      return false;
    }

    // Check for suspend
    if (isSuspend(msg)) {
      suspendProgram().catch((err) => {
        console.error("Suspend error:", err);
      });
      return true;
    }

    // Handle batch messages - execute all commands in parallel
    if (isBatch(msg)) {
      const batchMsg = msg as unknown as BatchMsg<M>;
      for (const cmd of batchMsg.commands) {
        executeCmd(cmd);
      }
      return true;
    }

    // Handle sequence messages - execute commands one after another
    if (isSequence(msg)) {
      const seqMsg = msg as unknown as SequenceMsg<M>;
      const executeSequence = async () => {
        for (const cmd of seqMsg.commands) {
          if (!cmd || !state.running) continue;

          const result = cmd();
          if (result instanceof Promise) {
            const asyncResult = await result;
            if (asyncResult !== null && state.messageHandler && state.running) {
              state.messageHandler(asyncResult as M);
            }
          } else if (result !== null && state.messageHandler && state.running) {
            state.messageHandler(result as M);
          }
        }
      };
      executeSequence().catch((error) => {
        console.error("Sequence error:", error);
      });
      return true;
    }

    // Handle setTitle messages
    if (isSetTitle(msg)) {
      process.stdout.write(`\x1b]0;${msg.title}\x07`);
      return true;
    }

    // Handle println messages
    if (isPrintln(msg)) {
      if (renderer) {
        const lines = msg.text.split("\n");
        for (const line of lines) {
          renderer.println(line);
        }
      } else {
        // Fallback for non-diffing mode: just print at top
        process.stdout.write(cursor.save);
        process.stdout.write(cursor.home);
        process.stdout.write("\x1b[L"); // Insert line
        process.stdout.write(msg.text);
        process.stdout.write(cursor.restore);
        process.stdout.write(cursor.down(1));
      }
      return true;
    }

    // Update model
    const [newModel, cmd] = state.model.update(msg);
    state.model = newModel;

    // Render
    render();

    // Process command
    if (cmd) {
      executeCmd(cmd);
    }

    return true;
  };

  // Handle resize
  const handleResize = () => {
    if (state.running) {
      const size = getWindowSize();
      handleMsg(size as unknown as M);
    }
  };

  process.stdout.on("resize", handleResize);

  // Run init command
  const initCmd = state.model.init();
  if (initCmd) {
    const result = initCmd();
    if (result instanceof Promise) {
      result.then((asyncResult) => {
        if (asyncResult !== null && state.messageHandler && state.running) {
          state.messageHandler(asyncResult as M);
        }
      }).catch((error) => {
        console.error("Init command error:", error);
      });
    } else if (result !== null) {
      handleMsg(result as M);
    }
  }

  // Initial render
  render();

  // Input loop with buffered parsing
  const inputBuffer = new InputBuffer();

  return new Promise<Model<M>>((resolve) => {
    state.messageHandler = (msg: M) => {
      if (!state.running) return;

      const shouldContinue = handleMsg(msg);
      if (!shouldContinue) {
        inputBuffer.clear();
        cleanup();
        process.stdout.removeListener("resize", handleResize);
        process.stdin.removeListener("data", onData);
        resolve(state.model);
      }
    };

    const processMessage = (msg: M) => {
      if (!state.running) return;

      // Handle ctrl+c as quit
      if (
        typeof msg === "object" &&
        msg !== null &&
        "type" in msg &&
        msg.type === "key" &&
        "key" in msg &&
        msg.key === "c" &&
        "ctrl" in msg &&
        msg.ctrl
      ) {
        inputBuffer.clear();
        cleanup();
        process.stdout.removeListener("resize", handleResize);
        process.stdin.removeListener("data", onData);
        resolve(state.model);
        return;
      }

      const shouldContinue = handleMsg(msg);
      if (!shouldContinue) {
        inputBuffer.clear();
        cleanup();
        process.stdout.removeListener("resize", handleResize);
        process.stdin.removeListener("data", onData);
        resolve(state.model);
      }
    };

    const onData = (data: Buffer) => {
      if (!state.running) return;
      inputBuffer.parse(data, (msg) => processMessage(msg as M));
    };

    process.stdin.on("data", onData);
  });
}

/**
 * Program class for more control over the runtime
 * Allows external message injection via send()
 */
export class Program<M extends Msg> {
  private initialModel: Model<M>;
  private options: ProgramOptions;
  private _state: ProgramState<M> | null = null;

  constructor(model: Model<M>, options: ProgramOptions = {}) {
    this.initialModel = model;
    this.options = options;
  }

  /**
   * Run the program
   */
  async run(): Promise<Model<M>> {
    if (this._state?.running) {
      throw new Error("Program is already running");
    }

    const {
      altScreen = true,
      catchPanics = true,
      mouse = false,
      mouseAllMotion = false,
      bracketedPaste: bpEnabled = true,
      reportFocus = false,
    } = this.options;

    const termState: TerminalState = {
      altScreen,
      mouseEnabled: mouse || mouseAllMotion,
      bracketedPasteEnabled: bpEnabled,
      focusReportingEnabled: reportFocus,
    };

    // Create state that we can access from outside
    this._state = {
      model: this.initialModel,
      running: true,
      messageHandler: null,
    };

    const cleanup = () => {
      if (this._state) {
        this._state.running = false;
      }
      restoreTerminal(termState);
    };

    const handlePanic = (error: unknown) => {
      cleanup();
      console.error("\n\n🔥 Bao caught a panic and restored the terminal:\n");
      if (error instanceof Error) {
        console.error(error.stack || error.message);
      } else {
        console.error(error);
      }
      console.error("\n");
    };

    if (catchPanics) {
      try {
        return await runInternal(this._state, this.options, cleanup);
      } catch (error) {
        handlePanic(error);
        throw error;
      }
    } else {
      return await runInternal(this._state, this.options, cleanup);
    }
  }

  /**
   * Send a message to the running program from outside
   * This allows external systems to inject messages into the event loop
   */
  send(msg: M): void {
    if (this._state?.running && this._state.messageHandler) {
      this._state.messageHandler(msg);
    }
  }

  /**
   * Quit the program
   */
  quit(): void {
    if (this._state?.running && this._state.messageHandler) {
      this._state.messageHandler({ type: "quit" } as M);
    }
  }

  /**
   * Check if program is running
   */
  isRunning(): boolean {
    return this._state?.running ?? false;
  }

  /**
   * Get current model (if running)
   */
  getModel(): Model<M> | null {
    return this._state?.model ?? null;
  }
}

/**
 * Create a new program with external control
 */
export function createProgram<M extends Msg>(
  model: Model<M>,
  options?: ProgramOptions
): Program<M> {
  return new Program(model, options);
}
