# Audio Engineering Masterclass

An offline Android app that teaches the 32-week Audio Engineering and Church AV syllabus.

| Path | What it is |
|---|---|
| `content/` | All lessons, quizzes, handbook, fault scenarios and glossary, as plain text. **Edit these to change the course.** |
| `web/` | The app's pages, diagrams and audio tools |
| `android/` | Android project that packages `web/` as an APK |
| `tools/` | Content builder and checks, DSP tests, PDF maker |

## Build

Run these in order. The first step creates `web/data.js`, which the app needs and Git does not store.

    node tools/build.js                      # rebuilds web/data.js and checks the content
    node tools/test.js                       # checks the maths and audio processing
    cd android && ./gradlew assembleRelease  # needs the Android SDK (ANDROID_HOME) and JDK 17+
    node tools/pdf.js Audio-Masterclass-Workbook.pdf   # needs Playwright and pdftotext

Raise `versionCode` in `android/app/build.gradle` for each update.

The content build fails if any weekly lecture has 2,000 words or fewer, or lacks a laboratory, case study, key points, short-answer questions or further reading.

## Voice reader

`web/reader.js` turns a page into spoken passages. `Speaker.java` speaks them with the phone's own speech engine.
To correct how a symbol or unit is spoken, edit the `SPOKEN` list in `web/reader.js`.

## Signing key

`android/release.jks` and `android/keystore.properties` sign the app. Keep both safe and private:
Android accepts an update only if it is signed with the same key. Git ignores them on purpose, so they are not in this repository.
Without them the release build still runs, but the APK is unsigned.

Fonts: Barlow, SIL Open Font License (`web/fonts/OFL.txt`).
