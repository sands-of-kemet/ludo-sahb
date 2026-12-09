# لودو صحاب — Ludo Sahb

Arabic online Ludo (Android WebView app + Firebase backend).

## Repository layout

- `app/` — Android Gradle project (single `MainActivity` WebView shell with native Google Sign-In).
- `app/src/main/assets/www/` — the game itself: `index.html`, `css/`, `js/` (`app.js`, `ludo.js` rules engine, `three3d.js` board renderer), `vendor/three.min.js`.
- Releases hold the signed APK.

Binary art and sounds (`assets/www/assets/*.png|jpg|wav`, ~17 MB) are **not** in git. They are inside every release APK at `assets/www/assets/`; to restore them into a working tree, unzip the APK from Releases:

```bash
unzip -o ludo-sahb.apk 'assets/www/*' -d /tmp/apk
cp -r /tmp/apk/assets/www/assets app/src/main/assets/www/
```

## Build

Requirements: JDK 17, Android SDK (platform 34, build-tools 34.0.0).

```bash
export JAVA_HOME=/path/to/jdk17
export ANDROID_HOME=/path/to/android-sdk
./gradlew assembleRelease        # or: gradle assembleRelease -x lintVitalRelease
```

Output: `app/build/outputs/apk/release/app-release-unsigned.apk` (unsigned on purpose, see below).

## Signing

No key material lives in this repo. The release keystore is kept outside it:

- Keystore file: Google Drive, "ludo-sahb-release.jks" (Adam's Drive), alias `ludo`.
- Keystore password, key password and the Drive location: vault entry "Ludo Sahb Android release keystore".
- Certificate SHA-1: `C7:47:7C:8A:02:8E:91:47:2D:9A:E8:18:57:2E:04:5B:89:02:00:70`

```bash
BT=$ANDROID_HOME/build-tools/34.0.0
$BT/zipalign -p -f 4 app-release-unsigned.apk aligned.apk
$BT/apksigner sign --ks ludo-release.jks --ks-key-alias ludo \
  --ks-pass file:/path/to/password-file --out ludo-sahb.apk aligned.apk
$BT/apksigner verify --print-certs ludo-sahb.apk
```

**Any change of signing key means the old app must be uninstalled before installing the new one** (Android refuses an update signed with a different key). Keep using the same keystore.

## Publishing a release

GitHub push and release upload need a token (the vault login for `sands-of-kemet` is the account). Create a classic token with `repo` scope, then:

```bash
TOKEN=$(cat /tmp/ghtok)
curl -X POST -H "Authorization: token $TOKEN" \
  -H "Content-Type: application/apk" --data-binary @ludo-sahb.apk \
  "https://uploads.github.com/repos/sands-of-kemet/ludo-sahb/releases/<release_id>/assets?name=ludo-sahb.apk"
```

## Backend

Firebase project `ludo-sahb`: Realtime Database `ludo-sahb-default-rtdb.europe-west1.firebasedatabase.app`, Auth (anonymous, email/password, Google), Hosting for the download site (https://ludo-sahb.web.app). Google Sign-In uses the web client id `547957694564-4b3ekqhfh79vbc5534tobec29toslgct.apps.googleusercontent.com`; the app's certificate SHA-1 must be registered in Firebase for Google Sign-In to work.
