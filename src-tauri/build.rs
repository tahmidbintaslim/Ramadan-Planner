fn main() {
  // Named here, a command is refused to every page that a capability does not allow (capabilities/).
  let commands = tauri_build::AppManifest::new().commands(&["reminders_permission", "reminders_ask", "reminders_replace"]);
  tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands)).expect("tauri build script failed");
}
