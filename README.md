# لودو صحاب — Ludo Sahb

Arabic online Ludo (Android WebView app + Firebase backend).

## Repository layout

- `app/` — Android Gradle project (single `MainActivity` WebView shell with native Google Sign-In).
- `app/src/main/assets/www/` — the game itself: `index.html`, `css/`, `js/` (`app.js`, `ludo.js` rules engine, `three3d.js` board renderer), `vendor/three.min.js`.
- Releases hold the signed APK. Current candidate: **v2.9.1** (versionCode 41), signed with the v3 key.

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

No key material lives in this repo. The **current** release key is **v3**.

- Keystore file: `ludo-release-v3.jks`, alias `ludo`, PKCS12, valid to 2054. Kept in the agent workspace at `/downloads/keys/ludo-release-v3.jks`, with a copy in Google Drive (Adam's Drive, `zayenmalik572@gmail.com`) as `ludo-release-v3.jks`.
- Password: `/downloads/keys/ludo-release-v3.pass` beside the keystore, and in `keystore.properties` for the build. Also stored (write-only) in the vault entry "Ludo Sahb release keystore v3 (Android signing)".
- One-command signing: `/downloads/keys/sign.sh <unsigned.apk> <out.apk>`.
- Certificate SHA-1: `02:A0:A3:30:68:0E:5C:3C:0A:7B:1D:4B:0E:5A:7F:9D:3F:B7:9A:F8` (registered in the Firebase Android app `com.ludosahb.app`)
- Certificate SHA-256: `AE:22:CD:10:02:02:64:C1:C3:8F:A9:8F:91:45:1B:7F:43:5E:6C:78:35:0A:84:71:68:A6:C7:4E:7A:FF:AC:CF`

Retired keys, kept only for the record: v1/v2 (`ludo-release.jks`, SHA-1 `C7:47:7C:8A:...:70`) signed 2.7.6 and 2.8.0. Their password was lost with a sandbox reset, so they cannot sign anything again.

**Installing a v3 build over any earlier install needs one uninstall first** (Android refuses an update signed with a different key). Builds after the first v3 install update normally with no uninstall.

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
