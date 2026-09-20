use tauri::Emitter;

/// Returns the .md file path passed to the app on startup (file association),
/// if a valid file was given.
#[tauri::command]
fn get_startup_file() -> Option<String> {
  std::env::args()
    .skip(1)
    .find(|a| {
      let lower = a.to_lowercase();
      (lower.ends_with(".md") || lower.ends_with(".markdown"))
        && std::path::Path::new(a).is_file()
    })
}

/// Forward a file path from a second instance to the running window.
#[tauri::command]
fn open_md_file(app: tauri::AppHandle, path: String) {
  use tauri::Manager;
  if let Some(window) = app.get_webview_window("main") {
    let _ = window.emit("open-md-file", path);
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
      // A second instance was launched (e.g. double-clicked .md file):
      // forward its file argument to the already-running app.
      use tauri::Manager;
      if let Some(window) = app.get_webview_window("main") {
        if let Some(path) = argv.iter().skip(1).find(|a| {
          let lower = a.to_lowercase();
          (lower.ends_with(".md") || lower.ends_with(".markdown"))
            && std::path::Path::new(a).is_file()
        }) {
          let _ = window.emit("open-md-file", path.to_string());
        }
        let _ = window.set_focus();
      }
    }))
    .plugin(tauri_plugin_store::Builder::new().build())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![get_startup_file, open_md_file])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
