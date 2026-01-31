/**
 * Spinner Demo - Shows different spinner styles with async loading
 *
 * Run with: bun run examples/spinner-demo.ts
 */

import {
  run,
  style,
  quit,
  isKey,
  joinVertical,
  joinHorizontal,
  Spinner,
  spinnerFrames,
  tickSpinner,
  isSpinnerTick,
  type Model,
  type Cmd,
  type KeyMsg,
  type SpinnerTickMsg,
  type SpinnerType,
} from "../src";

// Types
type Msg = KeyMsg | SpinnerTickMsg | { type: "quit" };

const spinnerTypes: SpinnerType[] = [
  "dots",
  "line",
  "arc",
  "circle",
  "square",
  "bounce",
  "pulse",
  "arrows",
  "grow",
];

// Model
class SpinnerDemo implements Model<Msg> {
  spinners: Map<SpinnerType, Spinner>;
  selectedIndex: number;

  constructor(spinners?: Map<SpinnerType, Spinner>, selectedIndex: number = 0) {
    this.selectedIndex = selectedIndex;

    if (spinners) {
      this.spinners = spinners;
    } else {
      this.spinners = new Map();
      for (const type of spinnerTypes) {
        this.spinners.set(
          type,
          new Spinner({
            type,
            text: type,
            style: { foreground: "cyan" },
          })
        );
      }
    }
  }

  init(): Cmd<Msg> {
    // Start the tick loop
    return () => tickSpinner(this.spinners.get("dots")!)();
  }

  update(msg: Msg): [Model<Msg>, Cmd<Msg>] {
    // Handle quit
    if (isKey(msg, "q") || isKey(msg, "escape")) {
      return [this, () => quit()];
    }

    // Handle navigation
    if (isKey(msg, "up") || isKey(msg, "k")) {
      const newIndex = Math.max(0, this.selectedIndex - 1);
      return [new SpinnerDemo(this.spinners, newIndex), null];
    }

    if (isKey(msg, "down") || isKey(msg, "j")) {
      const newIndex = Math.min(spinnerTypes.length - 1, this.selectedIndex + 1);
      return [new SpinnerDemo(this.spinners, newIndex), null];
    }

    // Handle spinner tick - advance all spinners
    if (isSpinnerTick(msg)) {
      const newSpinners = new Map<SpinnerType, Spinner>();
      for (const [type, spinner] of this.spinners) {
        const clone = new Spinner({
          type,
          text: type,
          style: spinner.style,
        });
        // Copy frame state and tick
        (clone as any).frame = ((spinner as any).frame + 1) % spinner.frames.length;
        newSpinners.set(type, clone);
      }

      // Schedule next tick
      const nextTick = () => tickSpinner(newSpinners.get("dots")!)();

      return [new SpinnerDemo(newSpinners, this.selectedIndex), nextTick];
    }

    return [this, null];
  }

  view(): string {
    const title = style()
      .foreground("#f5c2e7")
      .bold()
      .render("🌀 Spinner Gallery");

    const subtitle = style()
      .dim()
      .render("Built-in spinner styles for loading states");

    const divider = style().dim().render("─".repeat(40));

    // Render spinner list
    const lines: string[] = [];
    let i = 0;
    for (const [type, spinner] of this.spinners) {
      const isSelected = i === this.selectedIndex;
      const cursor = isSelected ? "→ " : "  ";

      let line = cursor + spinner.view();
      if (isSelected) {
        line = style().foreground("cyan").bold().render(cursor) + spinner.view();
      }

      lines.push(line);
      i++;
    }

    const spinnerList = lines.join("\n");

    // Show selected spinner info
    const selectedType = spinnerTypes[this.selectedIndex];
    const frames = spinnerFrames[selectedType];
    const info = style()
      .dim()
      .render(`Frames: ${frames.join(" ")} (${frames.length} total)`);

    const help = style()
      .dim()
      .render("↑↓ navigate • q quit");

    const content = joinVertical(
      "left",
      title,
      subtitle,
      divider,
      "",
      spinnerList,
      "",
      info,
      "",
      help
    );

    return style()
      .border("rounded")
      .borderForeground("#89b4fa")
      .padding([1, 2])
      .render(content);
  }
}

await run(new SpinnerDemo(), {
  altScreen: true,
  title: "Bao Spinners",
});
