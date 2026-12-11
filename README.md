# PSLE Mastery Hub

A study hub for Primary School Leaving Examination (PSLE) Math and Science: an inventory of topics and practice packs, timed flashcards with spaced review and gap analysis, photo submission of written work, and marked feedback.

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
- Written by the app: `data~users~<uid>~progress.json`, `~extra`, `~ratings`, `~att-<time>` (marked papers), `reports~<uid>.json` (gap report), `submissions~<id>.json`.
- Feedback on submitted work: `reviews~<submission id>.json`.
- Photos and PDFs: the `uploads` sub-folder.

## Setup

1. In Google Cloud Console, create a project and enable the **Google Drive API**.
2. Configure the **OAuth consent screen** (External, Testing) and add the Google accounts that may sign in as **test users**.
3. Create an **OAuth Client ID** (Web application) with authorised JavaScript origin `https://<github-user>.github.io`.
4. Put the Client ID in `config.js`.
5. Enable GitHub Pages: Settings → Pages → Deploy from branch → `main` / root.
6. Share the `PSLE Mastery Hub data` folder with any other Google account that should use the hub.

The app asks for full Drive access because its content files are also written by other tools; Google shows an "unverified app" notice for apps in Testing mode.
