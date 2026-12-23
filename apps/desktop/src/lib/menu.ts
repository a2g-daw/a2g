/* The menus of the desktop app, made from command-list.ts: in the menu bar on a Mac,
   in the window on Windows. Commands are not dimmed: one that cannot run says why. */

import { Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { getVersion } from "@tauri-apps/api/app";
import { COMMANDS, keysOn, MENUS, type CommandId } from "./command-list";
import { mac } from "./format";

export async function installMenus(run: (id: CommandId) => void) {
  const line = () => PredefinedMenuItem.new({ item: "Separator" });
  const system = (...names: ("Hide" | "HideOthers" | "ShowAll" | "Minimize" | "Maximize" | "CloseWindow")[]) =>
    Promise.all(names.map((name) => PredefinedMenuItem.new({ item: name })));
  const item = (id: CommandId, label: string = COMMANDS[id].label) => {
    const [keys] = keysOn(mac ? "mac" : "windows", COMMANDS[id]);
    const action = () => run(id);
    // Keys without Cmd or Ctrl would be taken from text fields, so the menus leave them out.
    if (!keys?.includes("+")) return MenuItem.new({ text: label, action });
    // On Windows the page gets the keys, and the menu only shows them.
    return MenuItem.new(mac ? { text: label, accelerator: keys, action } : { text: `${label}\t${keys}`, action });
  };
  const menus = await Promise.all(
    MENUS.map(async ({ title, items }) => ({
      text: title,
      items: await Promise.all(items.map((id) => (id === "-" ? line() : item(id)))),
    })),
  );
  const about = await PredefinedMenuItem.new({
    text: "About A2G",
    item: { About: { name: "A2G", version: await getVersion(), license: "GPL-3.0" } },
  });
  if (mac) {
    const hide = await system("Hide", "HideOthers", "ShowAll");
    menus.unshift({ text: "A2G", items: [about, await line(), ...hide, await line(), await item("quit")] });
    menus.splice(-1, 0, { text: "Window", items: await system("Minimize", "Maximize", "CloseWindow") });
  } else {
    menus[0].items.push(await line(), await item("quit", "Exit"));
    menus[menus.length - 1].items.push(await line(), about);
  }
  const menu = await Menu.new({ items: await Promise.all(menus.map((m) => Submenu.new(m))) });
  await menu.setAsAppMenu();
}
