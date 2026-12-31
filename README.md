# arpa-tuner

A free tuner for the Paraguayan harp, made to be easy for older players.
**Open it: https://likelystudying.github.io/arpa-tuner/**

It runs in the web browser of a phone or laptop. Nothing to download or install, no account, no ads. Sound never leaves your device.

It shows which string to pluck, says **Tighten**, **Loosen** or **Good**, and moves on by itself.
A dial shows how far off the string is in cents, with the frequency heard and the frequency wanted.

The **Metronome** tab has a steady click, large beat lights, tap to set the speed, and counts of 2, 3, 4 or 6. It does not use the microphone.

## Use it

1. Open the link above and allow the microphone when asked.
2. In **Harp settings**, choose the key, the longest string (or pluck it and let the app listen), the number of strings and the colours. Save.
3. Tap **Start tuning**.

Optional on iPhone: tap Share, then **Add to Home Screen** for an icon. Do this after saving, so the icon keeps the settings.

To set it up for someone else, use **Copy a link with these settings** and send them the link. Example:

    ?key=F&n=38&low=A1&red=F&blue=C&a4=442&voice=0&lang=es

These values are also the defaults.

| Part | Meaning |
|---|---|
| `key` | C G D A F Bb Eb Ab (major) |
| `n` | number of strings, 20 to 47 |
| `low` | letter and octave of the longest string; sharps and flats come from the key |
| `red`, `blue` | letter of the coloured strings, or `-` for none |
| `a4` | 430 to 450 |
| `voice` | 1 speaks the instructions |
| `lang` | `en`, `es`, `ja` |

## Work on it

Plain HTML, CSS and JavaScript with no build step.

    python3 -m http.server     # then open http://localhost:8000
    npm test                   # pitch tests on simulated strings (a few minutes)

The microphone needs HTTPS or localhost.

- `js/pitch.js` finds the pitch, looking only near the expected note
- `js/listener.js` turns pitch into advice and ignores strings that are still ringing
- `js/harp.js` holds notes, keys and colours
- `js/metronome.js` keeps the beat on the audio clock
- `js/app.js` holds the screens

Tested so far with simulated strings in desktop Chromium, not yet with a real harp or iPhone.

Font: Atkinson Hyperlegible, SIL Open Font License (`fonts/LICENSE.txt`).
