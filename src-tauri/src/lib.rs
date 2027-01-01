// Thin desktop shell: the main window (tauri.conf.json) loads the deployed site; no commands and no IPC, except the
// reminders on macOS (reminders.rs). The shell only answers what the webview cannot: links that belong in the browser or mail app and, on Linux, permission questions
// and the no-connection page (Windows and macOS webviews ask for permissions themselves).
#[cfg(target_os = "linux")]
use tauri::Manager;
use tauri::{
  Url,
  webview::{NewWindowResponse, WebviewWindowBuilder},
};

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod reminders;

/// Links the webview cannot show itself; following one would replace the app with an error page.
fn is_contact_link(url: &Url) -> bool {
  matches!(url.scheme(), "mailto" | "tel")
}

/// Whether a link may be handed to the system. Nothing else (file:, custom schemes) leaves the webview.
fn may_open_outside(url: &Url) -> bool {
  is_contact_link(url) || matches!(url.scheme(), "http" | "https")
}

fn open_outside(url: &Url) {
  if may_open_outside(url)
    && let Err(e) = tauri_plugin_opener::open_url(url.as_str(), None::<&str>)
  {
    eprintln!("could not open the link: {e}");
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default();
  #[cfg(target_os = "macos")]
  let builder = builder.invoke_handler(tauri::generate_handler![
    reminders::reminders_permission,
    reminders::reminders_ask,
    reminders::reminders_replace
  ]);
  builder
    .setup(|app| {
      #[cfg_attr(not(target_os = "macos"), allow(unused_mut))]
      let mut config = app.config().app.windows[0].clone();
      // A Mac shows an empty window when the site cannot be reached at launch. The no-connection page goes first and
      // opens the site itself: when that fails, it is what stays on screen.
      #[cfg(target_os = "macos")]
      {
        config.url = tauri::WebviewUrl::App(format!("index.html#{}", config.url).into());
      }
      let builder = WebviewWindowBuilder::from_config(app, &config)?
        .on_navigation(|url| {
          let contact = is_contact_link(url);
          if contact {
            open_outside(url);
          }
          !contact
        })
        // target="_blank" links (GitHub and the like) open in the browser.
        .on_new_window(|url, _| {
          open_outside(&url);
          NewWindowResponse::Deny
        })
        .on_permission_request(|_webview, _kind| {
          #[cfg(target_os = "linux")]
          return linux::ask(_webview.app_handle(), _kind);
          #[cfg(not(target_os = "linux"))]
          tauri::webview::PermissionResponse::Default
        });
      #[cfg(target_os = "macos")]
      let builder = {
        reminders::prepare();
        builder.initialization_script(reminders::PAGE_SCRIPT)
      };
      let _window = builder.build()?;
      #[cfg(target_os = "linux")]
      linux::prepare(&_window)?;
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn links_go_to_the_right_place() {
    // (link, leaves the page when followed in place, may open outside)
    for (link, contact, outside) in [
      ("mailto:a@example.com?subject=x", true, true),
      ("tel:+8801", true, true),
      ("https://github.com/x", false, true),
      ("https://ramadan.tahmid.space/today", false, true),
      ("file:///etc/passwd", false, false),
      ("javascript:alert(1)", false, false),
      ("vscode://open", false, false),
    ] {
      let url = Url::parse(link).unwrap();
      assert_eq!((is_contact_link(&url), may_open_outside(&url)), (contact, outside), "{link}");
    }
  }
}
