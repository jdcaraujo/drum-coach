# Export review (Drum Coach bot)

Runs unattended on Octavia, in `~/workspace/drum-coach`, every Sunday at 18:00 Europe/Lisbon, and whenever Daniel
says he has dropped a new export. Read `CLAUDE.md` first: the "Improving from real usage" section is the brief.

## 1. Find new exports

- Daniel exports from Settings → Export data on his phone and saves the file (`drum-coach-YYYY-MM-DD.json`) to the
  Google Drive folder **Drum Coach exports** (id `1ErhXV_sMCkX39sDJqtCf3YZ6EYgtID1E`,
  https://drive.google.com/drive/folders/1ErhXV_sMCkX39sDJqtCf3YZ6EYgtID1E).
- List the folder with the Google Drive connector. An export is new when it isn't in `exports/` here yet
  (gitignored: practice data never goes into git).
- Nothing new: if the last export in `exports/` is more than 7 days old, post one short reminder ("Export from
  Settings → Export data and save it to the Drum Coach exports folder"), in EN and PT. Otherwise stay quiet. Stop.

## 2. Analyse

- Download each new file into `exports/` (keep the Drive filename). Use the newest one for the analysis; earlier
  ones only for trends.
- Write the analysis with a script (`uv run --no-project python -I …` on Octavia, or node), not by reading the
  JSON by eye. Compare with the previous export when there is one.
- Cover what the CLAUDE.md lists: sessions (length, how they ended and why: `session_end.reason`), skips,
  tempo planned vs played vs stop, ratings, FSRS state, gating and stage progress, mic hit rate per step and per bar,
  offsets, onset levels, calibration events, errors.
- Check the "Open questions / ideas" in CLAUDE.md: say which ones this export answers.
- An `undo` event takes back the `rate` or `item_skip` before it: don't count that one. If a session has two `session_end`,
  the last one counts.
- Be honest about what the data can't show (too few sessions, mic unreliable, a field missing).

## 3. Report and propose

Post in the bot's chat:
- 3–6 lines on what the export shows, in plain words.
- Proposed changes, numbered, each with the evidence behind it and what it would change in the app. At most 5.
- Ask Daniel which to build. Don't build anything before he answers.

## 4. Build what Daniel approves

- `git pull`, make the changes, keep UI copy in EN and PT (`src/i18n/en.ts`, `pt.ts`), add or update tests.
- `npm test` and `npm run build` must pass. Then commit and push to `main`: that deploys to GitHub Pages.
- Add a dated line to "Changelog of usage-driven changes" in CLAUDE.md (export date, what it showed, what changed)
  and update "Open questions / ideas". Commit that with the change.
- Report the commits and that the deploy started. If tests fail, say so with the output and stop.

Never transcribe or commit the *4-Way Coordination* book. Never commit files from `exports/`.
