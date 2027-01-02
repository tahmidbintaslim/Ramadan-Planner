# Device testing before launch

The Android, iPhone and desktop apps, tested on real devices before they go to people. Nusrat tests; the founder handles
the Apple and Google Play accounts, the store uploads and the 12 testers ([launch-steps.md](launch-steps.md)).

## Results

| App | Device and system version | Date | Result |
| --- | --- | --- | --- |
| Android | | | Not tested |
| iPhone | | | Not tested |
| Mac | | | Not tested |
| Windows | | | Not tested |
| Linux | | | Not tested |

**Suggested order:** Android by 8 January (the closed test starts then), iPhone by 18 January, desktop after that.

The apps open the live site, so use your own test account. Please don't put email addresses or other personal details in this public repository, including in screenshots.

## Get the apps

Start from an up-to-date `main` and run `npm ci`. Full build notes: [docs/apps.md](apps.md).

**Android (Android Studio, real phone)**
```bash
cd android && ./gradlew assembleDebug
adb install app/build/outputs/apk/debug/app-debug.apk
```
This debug build is expected to show Chrome's address bar, because only the release key is trusted. Uninstall it before installing the Google Play version later: the signatures differ.

**iPhone (Xcode)**
```bash
npx cap sync ios && npx cap open ios
```
Pick your own team under Signing & Capabilities. **Change the bundle identifier to a temporary one first**, for example `space.tahmid.ramadanplanner.dev`, and don't commit that. Registering the real one under your team could block it for the founder's Apple account. A real iPhone is best; say so if you used the simulator.

**Desktop**
Download the installers from the [latest Desktop release run](https://github.com/tahmidbintaslim/Ramadan-Planner/actions/runs/53166859666) (available until 31 January; the desktop code on `main` has not changed since). They are not signed by a registered developer, so a warning on first open is expected. On a Mac: System Settings → Privacy & Security → Open Anyway.

## Check on every app

- [ ] Installs and opens, with the right icon and name
- [ ] First-time welcome and choosing a place work; prayer, sehri and iftar times match that place
- [ ] Bengali and English, light and dark: nothing cut off or overlapping
- [ ] Today, calendar, Quran (with audio), duas and tasbih, and settings all open and work
- [ ] Create a new account, sign out, sign in again. Then delete that test account
- [ ] No donate or sponsor link on Android or iPhone (a store rule)
- [ ] Links to other sites open in the browser, and you can get back to the app

## Android only

- [ ] The back button or gesture behaves as expected
- [ ] Airplane mode: pages you already opened still show
- [ ] Signed in, set a reminder a few minutes ahead and close the app: does it arrive, and how late?
- [ ] Google sign-in works, if it is offered

## iPhone only

- [ ] Nothing hides behind the notch or the home bar; the keyboard doesn't cover fields
- [ ] Set a reminder a few minutes ahead, allow notifications, close the app: it arrives, also in airplane mode
- [ ] Opening with no internet shows the "No connection" page, and its retry button works
- [ ] Email and password sign-in works

## Desktop only

- [ ] Mac: a reminder arrives with the app closed
- [ ] Mac: opening with no internet shows the "No connection" page
- [ ] Resizing the window, the side menu and keyboard use all work
- [ ] Windows and Linux, only if you have one; otherwise write "not tested"

## Known limits, no need to report

- iPhone and Mac reminders cover the next 7 days and stop if the app isn't opened for 7 days.
- Google sign-in doesn't work inside the iPhone app.
- Windows shows its own error page with no internet.

## Report back

Comment on the pull request with the device, the system version and what passed or failed; the ticks and the results table
are filled in from that. For each problem, open a
[bug report](https://github.com/tahmidbintaslim/Ramadan-Planner/issues/new?template=bug_report.yml) with the steps and a
screenshot, and link it. Put anything that stops a person from using the app at the top.
