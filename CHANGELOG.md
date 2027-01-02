# Changelog

Versions follow [Semantic Versioning](https://semver.org). Each release is a `vX.Y.Z` tag on `main`; the web
deploys from `main`, and the Android and iOS store builds are made from the tag.

## 1.0.0 (unreleased)

The first public release: web (PWA), Android (Google Play) and iOS (App Store).

### Times
- Sehri, iftar and the five prayers for all 64 districts of Bangladesh and cities worldwide, with the calculation method
  and source in Settings and on the printed timetable. For Ramadan 2027 the districts use the official Islamic Foundation Bangladesh 1448 AH timetable.
- A public timetable page for each of the 64 districts, found by typing its name in Bengali or English, and a sehri and iftar picture to share.
- Your own place and times are in the page as it arrives, so Today and the timetable open fast on slow connections.
- The very first visit goes straight to choosing a place, without loading the home screen first.
- Every new device asks for your place, signed in or not, so no one sees another city's times under their own name.
- One tap finds your place, or search for it. The language follows it, Bengali in Bangladesh and English elsewhere,
  until you pick one yourself.
- The 30-day Ramadan timetable with the three ashras, printable.
- A pause for the days of a period, or any reason: prayer tracking and prayer reminders stop together, and the same reminders come back afterwards. The app never asks why.
- On a phone, Today fits one screen: the dates on one line, the five prayers in one row, and the next three deeds.
- Fine-tune each prayer time by up to 30 minutes for your own mosque; Settings says when times are adjusted.
- Next-prayer countdown on Today; 12- or 24-hour clock with Bengali day periods.
- Until the moon is sighted the app says that the first fast, and Eid, are expected; the confirmed dates then reach everyone within minutes.
- Outside Bangladesh the Hijri date follows the Umm al-Qura calendar all year (a day later in countries that usually sight the moon later), the same in the header and the timetable.
- The countdown to Ramadan and the Hijri date stay correct when the prayer-time source cannot be reached.

### Worship
- The Quran reader opens on the text: the reciter and the second translation are in its settings, and the translation credit is at the end of the surah.
- Daily amal planner, prayer tracking, one Quran tracker (a 30-para khatam plan whose daily share adapts to what
  is left), and a Ramadan journal.
- Pause mode for prayer tracking, with a private count of fasts to make up.
- Quran reader with Arabic, Bengali and English, and recitation audio; open by surah or para (juz), and bookmark ayahs
  on the device.
- Keep the whole Quran on the device, or only the surahs you open, and read them without a connection. The first screen
  asks, and the download then runs by itself and goes on after a break.
- Search the Quran by surah name, reference (2:255) or words in either translation; copy or share an ayah with its
  reference; Arabic text size, recitation speed, repeat and a sleep timer.
- Sourced duas with search, favourites, copy and share; a tasbih with a bead ring, undo and daily totals; and a zakat
  calculator with a fitra calculator beside it. An Eid preparation checklist in the last ten days.
- Qibla direction for your place: a live compass on phones; on a computer a map you can move, with the line to the Kaaba, a dial you turn yourself, the direction while you walk, and a code to open it on a phone.
- "Home" in the sidebar and the phone's More menu leads to the homepage, signed in or not.
- Settings open over the page you are on, from every gear, so you keep your place in the Quran; language, theme and text size change with one tap.

### Reminders
- Sehri, iftar and prayer reminders by web push and email, and as a calendar feed (ICS, Google Calendar), all on one Reminders page.

### AI assistants
- A public, read-only connector (MCP) for Claude, ChatGPT and other assistants: prayer times, the Ramadan timetable
  and Quran verses (`docs/ai.md`), and `/llms.txt`.

### Everyone
- Works fully as a guest, with data kept on the device; an optional account keeps it across devices, and offers to add
  what the device already holds.
- Usable by keyboard and screen reader, and with text at 150%.
- Bengali first, with English; light and dark; installable, and without a connection the times saved
  for your place still show.
- Session recordings on the public pages only with your permission (cookie banner), changeable on the privacy page.
- Pages run only the site's own scripts and named services (an enforced Content Security Policy).
- Terms of use page.
- Settings: switches for language, theme and text size on top, then rows with their current value.
- Settings is a list of rows with their current value, each opening its own screen.
- iPhone and Mac apps (new builds): the device itself keeps the reminders of up to 7 days ahead, also with the app closed or offline.
- The iftar dua's source opens the hadith, and an ayah's menu opens it on Quran.com.
- Sign-in and sign-up in the app's own colours, light and dark, with full-size buttons.
- Tablet and desktop layouts: the timetable, amal and zakat screens use two columns where there is room; the text size
  setting changes the text everywhere the shared type styles are used.
- Free, with no ads. Donations are taken on the website only; the store apps show none.
