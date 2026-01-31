/**
 * Counter Example - A simple counter app demonstrating Bao basics
 *
 * Run with: bun run examples/counter.ts
 */

import { run, style, quit, isKey, type Model, type Cmd, type KeyMsg } from "../src";

// Define our message types
type Msg = KeyMsg | { type: "quit" };

// Our model - just a counter
class Counter implements Model<Msg> {
  constructor(public count: number = 0) {}

  init(): Cmd<Msg> {
    // No startup command needed
    return null;
  }

  update(msg: Msg): [Model<Msg>, Cmd<Msg>] {
    // Handle key presses
    if (isKey(msg, "up") || isKey(msg, "k")) {
      return [new Counter(this.count + 1), null];
    }

    if (isKey(msg, "down") || isKey(msg, "j")) {
      return [new Counter(this.count - 1), null];
    }

    if (isKey(msg, "r")) {
      return [new Counter(0), null];
    }

    if (isKey(msg, "q")) {
      return [this, () => quit()];
    }

    return [this, null];
  }

  view(): string {
    const counter = style()
      .foreground("#f5c2e7")
      .bold()
      .render(String(this.count));

    const box = style()
      .border("rounded")
      .borderForeground("#89b4fa")
      .padding([1, 3])
      .align("center")
      .render(
        `✨ Counter ✨\n\n${counter}\n\n` +
          style().dim().render("↑/k increment  ↓/j decrement\n") +
          style().dim().render("r reset  q quit")
      );

    return box;
  }
}

// Run the app
console.log("Starting counter example...");
const finalModel = await run(new Counter(), {
  altScreen: true,
  title: "Bao Counter",
});

console.log(`Final count: ${(finalModel as Counter).count}`);
