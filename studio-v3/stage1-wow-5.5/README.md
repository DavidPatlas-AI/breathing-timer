# Breath OS 5.5 — Stage 1, meeting-ready

A single Hebrew, iPhone-first screen: listen, breathe together, then ease down. Research prototype. Not a medical device. Not merged to `main`.

This folder is self-contained. It does not link outside itself, so it can be the publish directory of a Netlify site.

## What opens

**קודם להקשיב, אחר כך להתכוונן**

The lungs sit on a warm card and move with a calm glow while they load. The loader stays on the card and gives up after a couple of seconds, so it cannot cover the headline or the buttons. One tap starts the microphone. Finger marks are the other path. Stop stays in the header.

Below the fold: calm presets, a 3-minute ring stored only in `localStorage`, and the privacy note.

## Two engines, one screen

- Microphone path from Stage 1 listen: Web Audio, breath band 120–900 Hz, impulse rejection, autocorrelation plus hump gaps, 4–20 breaths per minute. No audio is kept or uploaded.
- Edge Coach eases a heard pace downward (or holds it) and steps back on "קשה לי".
- If `lungs/lungs.glb` is in this folder it is parsed locally. Any `http://`, `https://`, or `//` URL inside the glTF is refused and the procedural lungs remain.

## Meeting demo

**הדגמה לפגישה · 45 שניות** is labelled **מצב הדגמה (סימולציה)** the whole time.

| Seconds | What the screen says | Pace |
|---|---|---|
| 0–12 | מקשיב לקצב שלך | 16 / min |
| 12–22 | נושם איתך יחד | 16 / min |
| 22–45 | מאט איתך בהדרגה | Edge Coach 16 → 11 → 7 |

It ends on a summary card and **חזרה לתרגול**. The demo does not open the microphone and does not count toward "היום".

## Run

```bash
cd studio-v3/stage1-wow-5.5
python3 -m http.server 8080
```

Desktop Chrome can use the microphone on `http://localhost:8080`. iPhone Safari allows the microphone on HTTPS or on localhost on that phone. Finger marks and the meeting demo work without a microphone. Hiding the page stops the session. A session also stops at 10 minutes.

## Tests

```bash
cd studio-v3/stage1-wow-5.5
node breath-listen.test.cjs
node shazam-core.test.cjs
node glb-guard.test.cjs
node meeting-demo.test.cjs
node today.test.cjs
python3 test_wow.py
```

`test_wow.py` repeats the Node checks, then opens the page in headless Chrome at desktop, 390×844, and 375×667. Screenshots land in `shots/`.
