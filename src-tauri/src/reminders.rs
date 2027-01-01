// Reminders the Mac keeps itself (UserNotifications): the site sends the coming days' list and macOS shows them, also
// with the app closed. The page only gets these three commands (capabilities/mac-reminders.json).
use std::{ptr::NonNull, sync::mpsc, time::Duration};

use block2::{DynBlock, RcBlock};
use objc2::{
  ClassType, define_class, msg_send,
  rc::Retained,
  runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject},
};
use objc2_foundation::{NSBundle, NSCalendar, NSCalendarUnit, NSDate, NSError, NSString};
use objc2_user_notifications::{
  UNAuthorizationOptions, UNAuthorizationStatus, UNCalendarNotificationTrigger, UNMutableNotificationContent,
  UNNotification, UNNotificationPresentationOptions, UNNotificationRequest, UNNotificationSettings,
  UNNotificationSound, UNUserNotificationCenter, UNUserNotificationCenterDelegate,
};

/// Gives the page `ramadanPlannerReminders(command, args)`: the site looks for it, so other shells and older Mac apps
/// (which have no commands to answer) are never asked.
pub const PAGE_SCRIPT: &str = "Object.defineProperty(window, 'ramadanPlannerReminders', { value: (command, args) => \
  window.__TAURI_INTERNALS__.invoke('reminders_' + command, args) });";

/// The site keeps to 60 (NATIVE_LIMIT in use-guest-local-reminders.ts).
const MAX: usize = 64;

#[derive(serde::Deserialize)]
pub struct Reminder {
  title: String,
  body: String,
  /// Milliseconds since 1970.
  at: f64,
}

define_class!(
  // SAFETY: NSObject has no subclassing requirements, and the class has no state.
  #[unsafe(super(NSObject))]
  #[name = "RamadanPlannerNotificationDelegate"]
  struct Delegate;

  unsafe impl NSObjectProtocol for Delegate {}

  unsafe impl UNUserNotificationCenterDelegate for Delegate {
    // Without this macOS shows nothing while the app is in front.
    #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
    fn will_present(
      &self,
      _center: &UNUserNotificationCenter,
      _notification: &UNNotification,
      done: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
    ) {
      done.call((UNNotificationPresentationOptions::Banner
        | UNNotificationPresentationOptions::List
        | UNNotificationPresentationOptions::Sound,));
    }
  }
);

/// None outside an app bundle (`tauri dev`), where asking for the center ends the program.
fn center() -> Option<Retained<UNUserNotificationCenter>> {
  NSBundle::mainBundle().bundleIdentifier()?;
  Some(UNUserNotificationCenter::currentNotificationCenter())
}

pub fn prepare() {
  if let Some(center) = center() {
    // SAFETY: a plain `init` of our own NSObject subclass.
    let delegate: Retained<Delegate> = unsafe { msg_send![Delegate::class(), new] };
    center.setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
    // The center only keeps a weak reference; this one lives as long as the app.
    std::mem::forget(delegate);
  }
}

/// "granted", "denied" or "prompt", as the iPhone app's plugin says it.
#[tauri::command(async)]
pub fn reminders_permission() -> &'static str {
  let Some(center) = center() else { return "denied" };
  let (tx, rx) = mpsc::channel();
  center.getNotificationSettingsWithCompletionHandler(&RcBlock::new(move |settings: NonNull<UNNotificationSettings>| {
    // SAFETY: the system passes a valid settings object.
    let _ = tx.send(unsafe { settings.as_ref() }.authorizationStatus());
  }));
  match rx.recv_timeout(Duration::from_secs(5)) {
    // No answer is not a "no": the page may ask.
    Ok(UNAuthorizationStatus::NotDetermined) | Err(_) => "prompt",
    Ok(UNAuthorizationStatus::Authorized | UNAuthorizationStatus::Provisional) => "granted",
    _ => "denied",
  }
}

/// Asks once; macOS remembers the answer. An app without a whole-bundle signature is refused without a question, which
/// is not an answer: the permission itself is read again.
#[tauri::command(async)]
pub fn reminders_ask() -> &'static str {
  let Some(center) = center() else { return "denied" };
  let (tx, rx) = mpsc::channel();
  center.requestAuthorizationWithOptions_completionHandler(
    UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound,
    &RcBlock::new(move |_granted: Bool, error: *mut NSError| {
      // SAFETY: null or a valid error for the length of this call.
      if let Some(error) = unsafe { error.as_ref() } {
        eprintln!("notifications refused: {}", error.localizedDescription());
      }
      let _ = tx.send(());
    }),
  );
  // The person may take a while, or never answer.
  let _ = rx.recv_timeout(Duration::from_secs(300));
  reminders_permission()
}

/// Makes `list` the only scheduled reminders.
#[tauri::command(async)]
pub fn reminders_replace(list: Vec<Reminder>) {
  let Some(center) = center() else { return };
  center.removeAllPendingNotificationRequests();
  let calendar = NSCalendar::currentCalendar();
  let units = NSCalendarUnit::Year
    | NSCalendarUnit::Month
    | NSCalendarUnit::Day
    | NSCalendarUnit::Hour
    | NSCalendarUnit::Minute
    | NSCalendarUnit::Second;
  for (i, reminder) in list.iter().take(MAX).enumerate() {
    let content = UNMutableNotificationContent::new();
    content.setTitle(&NSString::from_str(&reminder.title));
    content.setBody(&NSString::from_str(&reminder.body));
    content.setSound(Some(&UNNotificationSound::defaultSound()));
    // A calendar trigger follows the clock through sleep; the zone keeps the moment when the Mac travels.
    let when = calendar.components_fromDate(units, &NSDate::dateWithTimeIntervalSince1970(reminder.at / 1000.0));
    when.setTimeZone(Some(&calendar.timeZone()));
    let trigger = UNCalendarNotificationTrigger::triggerWithDateMatchingComponents_repeats(&when, false);
    let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
      &NSString::from_str(&format!("reminder-{i}")),
      &content,
      Some(&trigger),
    );
    center.addNotificationRequest_withCompletionHandler(&request, None);
  }
}
