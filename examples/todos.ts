/**
 * Todo App Example - Demonstrates TextInput and List components
 *
 * Run with: bun run examples/todos.ts
 */

import {
  run,
  style,
  quit,
  isKey,
  isCtrl,
  joinVertical,
  TextInput,
  List,
  type Model,
  type Cmd,
  type KeyMsg,
  type TextInputMsg,
  type ListSelectMsg,
} from "../src";

// Types
interface Todo {
  id: number;
  text: string;
  done: boolean;
}

type Mode = "list" | "add";

type Msg =
  | KeyMsg
  | TextInputMsg
  | ListSelectMsg<Todo>
  | { type: "quit" };

// Model
class TodoApp implements Model<Msg> {
  todos: Todo[];
  mode: Mode;
  input: TextInput;
  list: List<Todo>;
  nextId: number;

  constructor(
    todos: Todo[] = [],
    mode: Mode = "list",
    input?: TextInput,
    list?: List<Todo>
  ) {
    this.todos = todos;
    this.mode = mode;
    this.nextId = todos.length > 0 ? Math.max(...todos.map((t) => t.id)) + 1 : 1;

    this.input =
      input ??
      new TextInput({
        placeholder: "What needs to be done?",
        prompt: "  ",
        width: 40,
      });

    this.list =
      list ??
      new List<Todo>({
        items: this.todosToListItems(),
        height: 10,
        cursor: "❯",
        selectedStyle: { foreground: "cyan", bold: true },
      });
  }

  private todosToListItems() {
    return this.todos.map((todo) => ({
      title: `${todo.done ? "✓" : "○"} ${todo.text}`,
      value: todo,
    }));
  }

  init(): Cmd<Msg> {
    return null;
  }

  update(msg: Msg): [Model<Msg>, Cmd<Msg>] {
    // Handle quit
    if (isKey(msg, "q") && this.mode === "list") {
      return [this, () => quit()];
    }
    if (isCtrl(msg, "c")) {
      return [this, () => quit()];
    }

    // Mode-specific handling
    if (this.mode === "add") {
      return this.handleAddMode(msg);
    } else {
      return this.handleListMode(msg);
    }
  }

  private handleAddMode(msg: Msg): [Model<Msg>, Cmd<Msg>] {
    // Handle escape to cancel
    if (isKey(msg, "escape")) {
      const newInput = new TextInput({
        placeholder: "What needs to be done?",
        prompt: "  ",
        width: 40,
      });
      return [new TodoApp(this.todos, "list", newInput, this.list), null];
    }

    // Handle text input
    if (
      typeof msg === "object" &&
      msg !== null &&
      "type" in msg &&
      msg.type === "key"
    ) {
      const [newInput, inputMsg] = this.input.update(msg);

      if (inputMsg?.action === "submit" && inputMsg.value.trim()) {
        // Add the todo
        const newTodo: Todo = {
          id: this.nextId,
          text: inputMsg.value.trim(),
          done: false,
        };
        const newTodos = [...this.todos, newTodo];
        const resetInput = new TextInput({
          placeholder: "What needs to be done?",
          prompt: "  ",
          width: 40,
        });
        const newList = new List<Todo>({
          items: newTodos.map((todo) => ({
            title: `${todo.done ? "✓" : "○"} ${todo.text}`,
            value: todo,
          })),
          height: 10,
          cursor: "❯",
          selectedStyle: { foreground: "cyan", bold: true },
        });
        return [new TodoApp(newTodos, "list", resetInput, newList), null];
      }

      return [new TodoApp(this.todos, "add", newInput, this.list), null];
    }

    return [this, null];
  }

  private handleListMode(msg: Msg): [Model<Msg>, Cmd<Msg>] {
    // Handle 'a' to add
    if (isKey(msg, "a") || isKey(msg, "n")) {
      const focusedInput = this.input.focus();
      return [new TodoApp(this.todos, "add", focusedInput, this.list), null];
    }

    // Handle space/enter to toggle
    if (isKey(msg, " ") || isKey(msg, "enter")) {
      const selected = this.list.selectedItem();
      if (selected?.value) {
        const newTodos = this.todos.map((todo) =>
          todo.id === selected.value!.id ? { ...todo, done: !todo.done } : todo
        );
        const newList = new List<Todo>({
          items: newTodos.map((todo) => ({
            title: `${todo.done ? "✓" : "○"} ${todo.text}`,
            value: todo,
          })),
          height: 10,
          cursor: "❯",
          selected: this.list.selected,
          selectedStyle: { foreground: "cyan", bold: true },
        });
        return [new TodoApp(newTodos, "list", this.input, newList), null];
      }
    }

    // Handle 'd' to delete
    if (isKey(msg, "d") || isKey(msg, "x")) {
      const selected = this.list.selectedItem();
      if (selected?.value) {
        const newTodos = this.todos.filter((t) => t.id !== selected.value!.id);
        const newList = new List<Todo>({
          items: newTodos.map((todo) => ({
            title: `${todo.done ? "✓" : "○"} ${todo.text}`,
            value: todo,
          })),
          height: 10,
          cursor: "❯",
          selected: Math.min(this.list.selected, newTodos.length - 1),
          selectedStyle: { foreground: "cyan", bold: true },
        });
        return [new TodoApp(newTodos, "list", this.input, newList), null];
      }
    }

    // Handle list navigation
    if (
      typeof msg === "object" &&
      msg !== null &&
      "type" in msg &&
      msg.type === "key"
    ) {
      const [newList] = this.list.update(msg);
      return [new TodoApp(this.todos, "list", this.input, newList), null];
    }

    return [this, null];
  }

  view(): string {
    const title = style()
      .foreground("#f5c2e7")
      .bold()
      .render("📝 Todo List");

    const divider = style().dim().render("─".repeat(40));

    let content: string;
    if (this.mode === "add") {
      content = joinVertical(
        "left",
        "",
        style().foreground("yellow").render("Add new todo:"),
        "",
        this.input.view(),
        "",
        style().dim().render("Enter to add • Escape to cancel")
      );
    } else if (this.todos.length === 0) {
      content = joinVertical(
        "left",
        "",
        style().dim().render("No todos yet!"),
        "",
        style().dim().render("Press 'a' to add one")
      );
    } else {
      const done = this.todos.filter((t) => t.done).length;
      const total = this.todos.length;
      const progress = style()
        .dim()
        .render(`${done}/${total} completed`);

      content = joinVertical("left", "", this.list.view(), "", progress);
    }

    const help =
      this.mode === "list"
        ? style()
            .dim()
            .render("↑↓ navigate • Space toggle • a add • d delete • q quit")
        : "";

    const box = style()
      .border("rounded")
      .borderForeground("#89b4fa")
      .padding([1, 2])
      .render(joinVertical("left", title, divider, content, "", help));

    return box;
  }
}

// Run the app with some initial todos
const initialTodos: Todo[] = [
  { id: 1, text: "Learn Bao framework", done: true },
  { id: 2, text: "Build something cool", done: false },
  { id: 3, text: "Share with friends", done: false },
];

await run(new TodoApp(initialTodos), {
  altScreen: true,
  title: "Bao Todos",
});

console.log("Goodbye! 👋");
