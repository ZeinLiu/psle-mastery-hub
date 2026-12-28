# PSLE Mastery Hub

A study hub for Primary School Leaving Examination (PSLE) Math, Science and English: an inventory of topics with summaries and practice packs, timed flashcards with spaced review, photo submission of written work, marked feedback, and a Progress tab that rates every topic automatically, tracks gaps by error type and schedules retests.

**This repository holds code only.** Every card, pack, result and photo lives privately in the signed-in user's Google Drive, in a folder named `PSLE Mastery Hub data`. Visitors without access to that folder see only a sign-in button.

## How it works

| File | Purpose |
| --- | --- |
| `index.html` | The hub app (inventory, practise, submitted work, progress). |
| `drive-shim.js` | Storage adapter: Google sign-in (Google Identity Services) and the Google Drive REST API, exposed to the app as a small document store. |
| `extras.js` | Footer: account info, one-time import, sign out. |
| `config.js` | Public settings: the OAuth Client ID and the Drive folder name. No secrets. |

### Data layout in Drive (`PSLE Mastery Hub data`)

- A document at path `a/b/c` is the JSON file `a~b~c.json`.
- Read-only bundles: `bundle~decks.json`, `bundle~packs.json`, `bundle~catalog.json`, each `{"docs": [ {id, ...}, ... ]}`. A per-document file with the same id overrides the bundle entry.
- Content: `decks~<id>.json`, `packs~<id>.json`, `catalog~main.json`.
- Topic summaries: `summaries~<code>.json` (key points, tricky highlights, exam focus).
- Written by the app: `data~users~<uid>~progress.json`, `~extra`, `~att-<time>` (marked papers, gap-fix rounds and card drills), `reports~<uid>.json` (gap report), `submissions~<id>.json`, `requests~<code>--<time>.json` (gap-fix round requests).
- Feedback on submitted work: `reviews~<submission id>.json`.
- Photos and PDFs: the `uploads` sub-folder.

## Sync with the claude.ai hub

The claude.ai hub is the main copy. Whenever it is open (on load, after each save, and every 10 minutes) it uses its Google Drive connector to mirror everything into this folder: `bundle~<collection>.json` for catalog, packs, decks, summaries, reviews and gap-fix requests, and the student's record as `data~users~main~*`. It also pulls back marks, flashcard progress and gap-fix requests saved on this website. `config.js` sets `uid: "main"` so every Google account that signs in sees that one record. While a file is being swapped the newest copy wins.

## Ratings and gaps

Ratings are worked out by the hub, never set by hand. A gap is a knowledge point plus an error type (C concept, K knowledge, A application, R reading, M mechanical slip, T time/technique). Retests fall due 1, 3, 7 and 14 days after a gap opens; a gap closes after two clean retests at least 7 days apart (at least one on paper) and reopens on a miss. Topic rating: 3 every knowledge point secure; 2 80%+ of marks secure or building with no concept/knowledge gap; 1 evidence with gaps; 0 nothing secure.

## Setup

1. In Google Cloud Console, create a project and enable the **Google Drive API**.
2. Configure the **OAuth consent screen** (External, Testing) and add the Google accounts that may sign in as **test users**.
3. Create an **OAuth Client ID** (Web application) with authorised JavaScript origin `https://<github-user>.github.io`.
4. Put the Client ID in `config.js`.
5. Enable GitHub Pages: Settings → Pages → Deploy from branch → `main` / root.
6. Share the `PSLE Mastery Hub data` folder with any other Google account that should use the hub.

The app asks for full Drive access because its content files are also written by other tools; Google shows an "unverified app" notice for apps in Testing mode.
