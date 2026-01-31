/**
 * Bao - A BubbleTea-inspired TUI framework for Bun
 *
 * @example
 * ```typescript
 * import { run, style, quit, isKey } from "bao";
 * import type { Model, Cmd, KeyMsg } from "bao";
 *
 * type Msg = KeyMsg;
 *
 * class Counter implements Model<Msg> {
 *   constructor(public count: number = 0) {}
 *
 *   init(): Cmd<Msg> { return null; }
 *
 *   update(msg: Msg): [Model<Msg>, Cmd<Msg>] {
 *     if (isKey(msg, "up")) return [new Counter(this.count + 1), null];
 *     if (isKey(msg, "q")) return [this, () => quit()];
 *     return [this, null];
 *   }
 *
 *   view(): string {
 *     return style().border("rounded").padding(1).render(`Count: ${this.count}`);
 *   }
 * }
 *
 * await run(new Counter());
 * ```
 */

// Core types
export type {
  Model,
  Msg,
  Cmd,
  KeyMsg,
  ResizeMsg,
  MouseMsg,
  PasteMsg,
  FocusMsg,
  InputMsg,
  QuitMsg,
  WindowSizeMsg,
} from "./types";
export {
  batch,
  sequence,
  none,
  quit,
  isQuit,
  isKey,
  isCtrl,
  isMouse,
  isMouseClick,
  isMouseWheel,
  isPaste,
  isFocus,
  getWindowSize,
} from "./types";

// Runtime
export { run, createProgram, Program } from "./runtime";
export type { ProgramOptions, AsyncCmd } from "./runtime";

// Renderer
export { Renderer, createRenderer } from "./renderer";
export type { RendererOptions } from "./renderer";

// Commands
export {
  quitCmd,
  batch as batchCmd,
  sequence as sequenceCmd,
  isBatch,
  isSequence,
  tick,
  tickMsg,
  after,
  every,
  isTick,
  exec,
  fetchUrl,
  readFile,
  writeFile,
  setWindowTitle,
  isSetTitle,
  println,
  printlnMulti,
  isPrintln,
} from "./commands";
export type {
  BatchMsg,
  SequenceMsg,
  TickMsg,
  ExecResultMsg,
  FetchResultMsg,
  FileResultMsg,
  WriteResultMsg,
  SetTitleMsg,
  PrintlnMsg,
} from "./commands";

// Styling
export { style, render, joinHorizontal, joinVertical } from "./style";
export type { Style } from "./style";

// ANSI utilities
export {
  fg,
  bg,
  style as ansi,
  cursor,
  screen,
  paste,
  focus,
  stripAnsi,
  visibleLength,
  getTerminalSize,
} from "./ansi";

// Color profiles and theming
export {
  // Color profile detection
  detectColorProfile,
  getColorProfile,
  setColorProfile,
  resetColorProfile,
  hasColors,
  has256Colors,
  hasTrueColor,
  // Color conversion
  hexToRgb,
  rgbToHex,
  rgbToAnsi256,
  rgbToAnsi,
  // Profile-aware colors
  fgColor,
  bgColor,
  fgHex,
  bgHex,
  adaptiveFg,
  adaptiveBg,
  // Theme detection
  detectThemeMode,
  getThemeMode,
  setThemeMode,
  resetThemeMode,
  isDarkMode,
  isLightMode,
  // Themed colors
  themed,
  themedFg,
  themedBg,
  completeAdaptiveFg,
  completeAdaptiveBg,
  // Semantic colors
  semanticColors,
  semantic,
  semanticFg,
  semanticBg,
} from "./color";
export type {
  ColorProfile,
  Color,
  AdaptiveColor,
  ThemeMode,
  ThemedColor,
  CompleteAdaptiveColor,
} from "./color";

// ANSI compression
export {
  compress,
  optimizeCursor,
  optimize,
  countSequences,
  compressionRatio,
} from "./compress";

// Input parsing
export { parseInput } from "./input";

// Components
export {
  TextInput,
  textInput,
  List,
  list,
  Spinner,
  spinner,
  spinnerTick,
  tickSpinner,
  isSpinnerTick,
  spinnerFrames,
  Progress,
  progress,
  Viewport,
  viewport,
  Textarea,
  textarea,
  Table,
  table,
  Timer,
  timer,
  Stopwatch,
  stopwatch,
  formatDuration,
  isTimerMsg,
  isStopwatchMsg,
  isTimerTimeout,
  Paginator,
  paginator,
  Help,
  help,
  keyBinding,
  kb,
  Filepicker,
  filepicker,
  isFilepickerSelect,
} from "./components";
export type {
  TextInputOptions,
  TextInputMsg,
  ListItem,
  ListOptions,
  ListSelectMsg,
  SpinnerOptions,
  SpinnerType,
  SpinnerTickMsg,
  ProgressOptions,
  ViewportOptions,
  TextareaOptions,
  TextareaMsg,
  TableOptions,
  TableSelectMsg,
  Column,
  Row,
  TimerOptions,
  TimerMsg,
  TimerTickMsg,
  TimerTimeoutMsg,
  StopwatchOptions,
  StopwatchMsg,
  StopwatchTickMsg,
  PaginatorOptions,
  PaginatorType,
  HelpOptions,
  HelpStyles,
  KeyBinding,
  FilepickerOptions,
  FilepickerMsg,
  FilepickerSelectMsg,
  FileEntry,
} from "./components";
