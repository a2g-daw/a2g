mod files;

/// Cut, copy, paste and the like in a text field, for the Edit menu. On a Mac the menu
/// takes these keys, and the web view does them only when told to.
#[cfg(target_os = "macos")]
#[tauri::command]
fn edit_text(action: &str) {
  use objc2::{MainThreadMarker, sel};
  let action = match action {
    "undo" => sel!(undo:),
    "redo" => sel!(redo:),
    "cut" => sel!(cut:),
    "copy" => sel!(copy:),
    "paste" => sel!(paste:),
    "delete" => sel!(delete:),
    "selectAll" => sel!(selectAll:),
    _ => return,
  };
  let main = MainThreadMarker::new().expect("commands that are not async run on the main thread");
  // SAFETY: these are the standard actions, which take a sender that may be nil.
  unsafe { objc2_app_kit::NSApplication::sharedApplication(main).sendAction_to_from(action, None, None) };
}

/// Elsewhere the web view has these keys to itself.
#[cfg(not(target_os = "macos"))]
#[tauri::command]
fn edit_text(_action: &str) {}

pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .manage(files::Picked::default())
    .invoke_handler(tauri::generate_handler![
      files::open_project,
      files::save_project,
      files::save_project_as,
      edit_text,
    ])
    .run(tauri::generate_context!())
    .expect("error while running A2G");
}
