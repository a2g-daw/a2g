//! Opening and saving projects. The dialogs are shown from here, and the web view can
//! only write to files that the user picked in one of them.

use std::{
  collections::HashSet,
  fs::{self, File},
  io::{self, Write},
  path::{Path, PathBuf},
  process,
  sync::Mutex,
};
use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder, FilePath};

#[derive(Default)]
pub struct Picked(Mutex<HashSet<PathBuf>>);

#[derive(serde::Serialize)]
pub struct Opened {
  path: PathBuf,
  text: String,
}

fn dialog(window: &WebviewWindow) -> FileDialogBuilder<tauri::Wry> {
  let dialog = window.dialog().file();
  dialog.set_parent(window).add_filter("A2G project", &["a2g"])
}

fn picked_path(choice: Option<FilePath>) -> Result<Option<PathBuf>, String> {
  let path = choice.map(FilePath::into_path).transpose();
  path.map_err(|e| e.to_string())
}

/// Lets the user pick a project. None if they do not.
#[tauri::command]
pub async fn open_project(window: WebviewWindow, picked: State<'_, Picked>) -> Result<Option<Opened>, String> {
  let Some(path) = picked_path(dialog(&window).blocking_pick_file())? else {
    return Ok(None);
  };
  let text = fs::read_to_string(&path).map_err(|e| format!("Cannot open {}: {e}", path.display()))?;
  picked.0.lock().unwrap().insert(path.clone());
  Ok(Some(Opened { path, text }))
}

/// Lets the user pick where to save, and saves there. None if they do not.
#[tauri::command]
pub async fn save_project_as(
  window: WebviewWindow,
  picked: State<'_, Picked>,
  name: String,
  text: String,
) -> Result<Option<PathBuf>, String> {
  let Some(path) = picked_path(dialog(&window).set_file_name(name).blocking_save_file())? else {
    return Ok(None);
  };
  replace(&path, &text).map_err(|e| e.to_string())?;
  picked.0.lock().unwrap().insert(path.clone());
  Ok(Some(path))
}

/// Saves to a file that was opened or saved before.
#[tauri::command]
pub async fn save_project(picked: State<'_, Picked>, path: PathBuf, text: String) -> Result<(), String> {
  if !picked.0.lock().unwrap().contains(&path) {
    return Err("this file was not picked in a dialog".into());
  }
  replace(&path, &text).map_err(|e| e.to_string())
}

/// Writes a file whole or not at all: a full disk or a crash leaves the old one as it was.
fn replace(path: &Path, text: &str) -> io::Result<()> {
  let target = fs::canonicalize(path).unwrap_or_else(|_| path.into()); // a link stays one
  let old = fs::metadata(&target).map(|m| m.permissions()).ok();
  if old.as_ref().is_some_and(|p| p.readonly()) {
    return Err(io::Error::new(io::ErrorKind::PermissionDenied, "the file is read-only"));
  }
  let mut name = target.file_name().unwrap_or_default().to_owned();
  name.push(format!(".{}.part", process::id()));
  let part = target.with_file_name(name);
  let written = (|| {
    let mut file = File::create(&part)?;
    file.write_all(text.as_bytes())?;
    file.sync_all()?;
    if let Some(permissions) = old {
      fs::set_permissions(&part, permissions)?;
    }
    fs::rename(&part, &target)
  })();
  if written.is_err() {
    let _ = fs::remove_file(&part);
  }
  written
}

#[cfg(test)]
mod tests {
  use super::replace;
  use std::{env, fs, process};

  #[test]
  fn replaces_a_file_whole_or_not_at_all() {
    let dir = env::temp_dir().join(format!("a2g-files-{}", process::id()));
    fs::create_dir_all(&dir).unwrap();
    let file = dir.join("さび.a2g");
    let names = || fs::read_dir(&dir).unwrap().count();

    replace(&file, "a longer first version").unwrap();
    replace(&file, "second").unwrap();
    assert_eq!(fs::read_to_string(&file).unwrap(), "second");
    assert_eq!(names(), 1, "nothing is left beside it");

    let mut locked = fs::metadata(&file).unwrap().permissions();
    let open = locked.clone();
    locked.set_readonly(true);
    fs::set_permissions(&file, locked).unwrap();
    assert!(replace(&file, "third").is_err());
    assert_eq!(fs::read_to_string(&file).unwrap(), "second");
    fs::set_permissions(&file, open).unwrap();

    // The last step fails, because a folder has the name.
    let folder = dir.join("folder.a2g");
    fs::create_dir(&folder).unwrap();
    assert!(replace(&folder, "text").is_err());
    assert_eq!(names(), 2, "nor after a failure");
    fs::remove_dir_all(&dir).unwrap();
  }
}
