# arpa-tuner

A free tuner for the Paraguayan harp, made to be easy for older players.
It runs in the phone's browser. No account, no ads, and sound never leaves the phone.

It shows which string to pluck, says **Tighten**, **Loosen** or **Good**, and moves on by itself.

## Use it

1. Open the page in Safari on the iPhone.
2. In **Harp settings**, choose the key, the longest string (or pluck it and let the app listen), the number of strings and the colours. Save.
3. Tap Share, then **Add to Home Screen**. Do this after saving, so the icon keeps the settings.

To set it up for someone else, use **Copy a link with these settings** and send them the link. Example:

    ?key=F&n=36&low=F1&red=C&blue=F&a4=440&voice=0&lang=es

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
- `js/app.js` holds the screens

Tested so far with simulated strings in desktop Chromium, not yet with a real harp or iPhone.

Font: Atkinson Hyperlegible, SIL Open Font License (`fonts/LICENSE.txt`).
