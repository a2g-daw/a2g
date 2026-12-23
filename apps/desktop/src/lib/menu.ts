/* The menus of the desktop app, made from command-list.ts: in the menu bar on a Mac,
   in the window on Windows. */

import { getVersion } from "@tauri-apps/api/app";
import { CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { COMMANDS, keysOn, MENUS, type CommandId, type Listed, type MenuList } from "./command-list";
import { commands, type Command } from "./commands";
import { mac } from "./format";

/** What the Edit menu does to the text in a field while one is in use. */
export const TEXT_COMMANDS: ReadonlySet<CommandId> = new Set(["undo", "redo", "cut", "copy", "paste", "delete", "selectAll"]);

/** Puts the menus up. Call what it resolves to whenever something changes, to dim what
    cannot run and tick what is on. */
export async function installMenus(run: (id: CommandId) => void): Promise<(typing: boolean) => void> {
  const updates: ((typing: boolean) => void)[] = [];

  const line = () => PredefinedMenuItem.new({ item: "Separator" });
  const system = (...names: ("Hide" | "HideOthers" | "ShowAll" | "Minimize" | "Maximize")[]) =>
    Promise.all(names.map((name) => PredefinedMenuItem.new({ item: name })));
  async function item(id: CommandId, label?: string) {
    const listed: Listed = COMMANDS[id];
    let text = label ?? listed.label;
    if (listed.waits) return MenuItem.new({ text: `${text} – ${listed.waits}`, enabled: false });
    // Keys without Cmd or Ctrl would be taken from text fields, so the menus leave them out.
    const keys = keysOn(mac ? "mac" : "windows", listed).find((k) => /^(Cmd|Ctrl|Alt)\+/.test(k));
    // On Windows the page gets the keys, and the menu only shows them.
    if (keys && !mac) text += `\t${keys}`;
    const command: Command | undefined = commands[id as keyof typeof commands];
    const on = command?.on;
    const action = () => {
      run(id);
      // A click flips the tick by itself, whether or not anything was switched.
      if (on && made instanceof CheckMenuItem) made.setChecked(on());
    };
    const options = { text, action, accelerator: mac ? keys : undefined };
    const made = on ? await CheckMenuItem.new({ ...options, checked: on() }) : await MenuItem.new(options);

    let was = { enabled: true, on: on?.() };
    updates.push((typing) => {
      const enabled = (typing && TEXT_COMMANDS.has(id)) || command?.blocked?.() === undefined;
      const now = { enabled, on: on?.() };
      if (now.enabled !== was.enabled) made.setEnabled(now.enabled);
      if (now.on !== was.on && made instanceof CheckMenuItem) made.setChecked(now.on === true);
      was = now;
    });
    return made;
  }
  const list = (menu: MenuList): Promise<(MenuItem | CheckMenuItem | PredefinedMenuItem | Submenu)[]> =>
    Promise.all(
      menu.items.map(async (entry) => {
        if (entry === "-") return line();
        if (typeof entry === "string") return item(entry);
        return Submenu.new({ text: entry.title, items: await list(entry) });
      }),
    );

  const menus = await Promise.all(MENUS.map(async (menu) => ({ text: menu.title, items: await list(menu) })));
  const [file] = menus;
  const help = menus[menus.length - 1];
  const about = await PredefinedMenuItem.new({
    text: "About A2G",
    item: { About: { name: "A2G", version: await getVersion(), license: "GPL-3.0" } },
  });
  if (mac) {
    file.items.push(await line(), await item("close"));
    const hide = await system("Hide", "HideOthers", "ShowAll");
    menus.unshift({ text: "A2G", items: [about, await line(), ...hide, await line(), await item("quit")] });
    menus.splice(-1, 0, { text: "Window", items: await system("Minimize", "Maximize") });
  } else {
    file.items.push(await line(), await item("quit", "Exit"));
    help.items.push(await line(), about);
  }
  const menu = await Menu.new({ items: await Promise.all(menus.map((m) => Submenu.new(m))) });
  await menu.setAsAppMenu();
  return (typing) => updates.forEach((update) => update(typing));
}
