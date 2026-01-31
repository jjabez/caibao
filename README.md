<p align="center">
  <img src="caibao.png" alt="CaiBao" width="400">
</p>

<!-- Full resolution logo: assets/caibao-full.png -->

# Caibao 菜包

A [BubbleTea](https://github.com/charmbracelet/bubbletea)-inspired TUI framework for [Bun](https://bun.sh).

Build terminal user interfaces using The Elm Architecture (TEA) - a simple pattern of Model, Update, and View.

> **Note:** Caibao is an independent TypeScript implementation inspired by BubbleTea's design and API.
> It is not affiliated with [Charmbracelet](https://github.com/charmbracelet). If you're using Go,
> check out the original [BubbleTea](https://github.com/charmbracelet/bubbletea) and
> [Lip Gloss](https://github.com/charmbracelet/lipgloss) - they're excellent!

## Features

- **The Elm Architecture** - Predictable state management with immutable updates
- **Rich Components** - TextInput, List, Spinner, Progress, Viewport, Table, Timer, Filepicker, and more
- **Lip Gloss-style Styling** - Chainable, composable styles with borders, colors, and alignment
- **Full Input Support** - Keyboard, mouse (click, scroll, drag), paste, focus events
- **Adaptive Colors** - Auto-detects terminal capabilities (truecolor, 256, 16, none) and light/dark mode
- **Efficient Rendering** - Line-diffing renderer only updates what changed
- **Suspend/Resume** - Proper ctrl+z handling with terminal state restoration

## Installation

```bash
bun add caibao
```

## Quick Start

```typescript
import { run, style, quit, isKey } from "caibao";
import type { Model, Cmd, KeyMsg } from "caibao";

type Msg = KeyMsg;

class Counter implements Model<Msg> {
  constructor(public count: number = 0) {}

  init(): Cmd<Msg> {
    return null;
  }

  update(msg: Msg): [Model<Msg>, Cmd<Msg>] {
    if (isKey(msg, "up")) return [new Counter(this.count + 1), null];
    if (isKey(msg, "down")) return [new Counter(this.count - 1), null];
    if (isKey(msg, "q")) return [this, () => quit()];
    return [this, null];
  }

  view(): string {
    return style()
      .border("rounded")
      .padding(1)
      .render(`Count: ${this.count}\n\nPress up/down to change, q to quit`);
  }
}

await run(new Counter());
```

## Core Concepts

### The Model

Your application state implements the `Model` interface:

```typescript
interface Model<M extends Msg> {
  init(): Cmd<M>;                    // Initial command (or null)
  update(msg: M): [Model<M>, Cmd<M>]; // Handle messages, return new state
  view(): string;                     // Render to string
}
```

### Messages

Messages are events that trigger state updates. Use discriminated unions:

```typescript
type Msg =
  | { type: "increment" }
  | { type: "decrement" }
  | { type: "reset"; value: number }
  | KeyMsg;  // Built-in keyboard events
```

### Commands

Commands are side effects that produce messages:

```typescript
// Async command
const fetchData = (): Cmd<Msg> => async () => {
  const res = await fetch("/api/data");
  return { type: "dataLoaded", data: await res.json() };
};

// Timed command
import { after } from "caibao";
const delayedMsg = after(1000, () => ({ type: "timeout" }));
```

## Styling

Bao includes a Lip Gloss-inspired styling system:

```typescript
import { style } from "caibao";

const styled = style()
  .foreground("#ff0000")
  .background("#000000")
  .bold()
  .padding(1)
  .margin([0, 2])
  .border("rounded")
  .borderForeground("#00ff00")
  .align("center")
  .width(40)
  .render("Hello, World!");
```

### Available Style Methods

**Colors:** `foreground()`, `background()`, `fg()`, `bg()`

**Text:** `bold()`, `dim()`, `italic()`, `underline()`, `strikethrough()`, `inverse()`, `blink()`

**Transform:** `uppercase()`, `lowercase()`, `capitalize()`

**Layout:** `width()`, `height()`, `maxWidth()`, `maxHeight()`, `padding()`, `margin()`, `paddingTop()`, `paddingRight()`, etc.

**Alignment:** `align("left" | "center" | "right")`, `verticalAlign("top" | "middle" | "bottom")`

**Borders:** `border("single" | "double" | "rounded" | "thick")`, `borderTop()`, `borderForeground()`, etc.

**Other:** `inline()`, `tabWidth()`, `copy()`, `inherit()`

## Components

### TextInput

```typescript
import { TextInput, textInput } from "caibao";

const input = textInput({ placeholder: "Enter name...", width: 30 });
// In update: input.update(msg)
// In view: input.view()
```

### List

```typescript
import { List, list } from "caibao";

const myList = list({
  items: ["Apple", "Banana", "Cherry"],
  height: 5,
});
```

### Spinner

```typescript
import { Spinner, spinner, tickSpinner } from "caibao";

const spin = spinner({ type: "dots" });
// Send tickSpinner(spin.id) periodically to animate
```

### Progress

```typescript
import { Progress, progress } from "caibao";

const bar = progress({ width: 40, showPercentage: true });
bar.setPercent(0.75);
```

### Viewport (Scrollable)

```typescript
import { Viewport, viewport } from "caibao";

const vp = viewport({ width: 60, height: 20 });
vp.setContent(longText);
// Handle up/down keys to scroll
```

### Table

```typescript
import { Table, table } from "caibao";

const tbl = table({
  columns: [
    { title: "Name", width: 20 },
    { title: "Age", width: 10 },
  ],
  rows: [
    ["Alice", "30"],
    ["Bob", "25"],
  ],
});
```

### Timer & Stopwatch

```typescript
import { Timer, timer, Stopwatch, stopwatch } from "caibao";

const countdown = timer({ timeout: 60000 }); // 60 seconds
const elapsed = stopwatch();
```

### Filepicker

```typescript
import { Filepicker, filepicker } from "caibao";

const picker = filepicker({
  currentDirectory: process.cwd(),
  height: 15,
});
```

### Help (Keybindings)

```typescript
import { Help, help, kb } from "caibao";

const h = help({
  bindings: [
    kb("↑/↓", "Navigate"),
    kb("enter", "Select"),
    kb("q", "Quit"),
  ],
});
```

## Input Handling

```typescript
import { isKey, isCtrl, isMouse, isMouseClick, isPaste } from "caibao";

update(msg: Msg): [Model<Msg>, Cmd<Msg>] {
  // Keyboard
  if (isKey(msg, "enter")) { /* ... */ }
  if (isCtrl(msg, "c")) { /* ... */ }

  // Mouse
  if (isMouseClick(msg, "left")) {
    const { x, y } = msg;
  }

  // Paste
  if (isPaste(msg)) {
    const text = msg.text;
  }

  return [this, null];
}
```

## Color Profiles

Bao auto-detects terminal color support:

```typescript
import { getColorProfile, hasTrueColor, isDarkMode } from "caibao";

console.log(getColorProfile()); // "truecolor" | "ansi256" | "ansi" | "none"
console.log(hasTrueColor());    // true/false
console.log(isDarkMode());      // true/false
```

### Adaptive Colors

```typescript
import { fgHex, semantic, semanticFg } from "caibao";

// Auto-downgrades to 256/16 colors if needed
const red = fgHex("#ff0000");

// Theme-aware semantic colors
const primary = semantic("primary");     // Different in light/dark mode
const error = semanticFg("danger");
```

## Program Options

```typescript
await run(model, {
  altScreen: true,       // Use alternate screen buffer (default: true)
  mouse: true,           // Enable mouse support
  bracketedPaste: true,  // Enable paste detection (default: true)
  reportFocus: false,    // Report focus/blur events
  lineDiffing: true,     // Efficient line-based rendering (default: true)
  title: "My App",       // Set window title
});
```

## Advanced: External Message Injection

```typescript
import { createProgram } from "caibao";

const program = createProgram(model);

// Start the program
const resultPromise = program.run();

// Send messages from outside (e.g., from a WebSocket)
program.send({ type: "externalEvent", data: "..." });

// Quit programmatically
program.quit();
```

## Acknowledgments

Bao is heavily inspired by the excellent work of [Charmbracelet](https://github.com/charmbracelet):

- [BubbleTea](https://github.com/charmbracelet/bubbletea) - The original Go TUI framework that inspired Bao's architecture
- [Lip Gloss](https://github.com/charmbracelet/lipgloss) - The styling library that inspired Bao's `style()` API
- [Bubbles](https://github.com/charmbracelet/bubbles) - Component patterns that inspired Bao's components

If you're working in Go, definitely check out their ecosystem!

## License

MIT
