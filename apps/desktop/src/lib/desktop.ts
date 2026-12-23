/* What only the desktop app can do. In a browser `desktop` is false, and nothing else
   here may be called. The other side is src-tauri/src. */

import { invoke, isTauri } from "@tauri-apps/api/core";

export const desktop = isTauri();

/** Lets the user pick a project file. Null if they do not. Rejects with the reason. */
export const openFile = () => invoke<{ path: string; text: string } | null>("open_project");
/** Lets the user pick where to save, and saves. Resolves to the path, or null if they do not. */
export const saveFileAs = (name: string, text: string) => invoke<string | null>("save_project_as", { name, text });
/** Saves to a file that came from one of the two above. */
export const saveFile = (path: string, text: string) => invoke<void>("save_project", { path, text });
/** An Edit command, such as "paste", in the text field that has the focus. */
export const editText = (action: string) => invoke<void>("edit_text", { action });
