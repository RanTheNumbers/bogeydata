# Bogey Data

Bogey Data (https://bogeydata.com) tracks Joe's and Luke's GSPro launch monitor sessions by club.
Two people edit this site, each with his own Claude. Keep every change small and safe to undo.

## How it is built

- Plain HTML, CSS and JavaScript modules; no build step. GitHub Pages serves the `main` branch.
- `index.html` holds the page and its CSS. `js/` holds the code, split by job:
  - `app.js`: page state and drawing; `upload.js`: the Add session dialog
  - `parse.js`: reads GSPro CSV files; `stats.js`: averages, mishits, Best 3
  - `clubs.js`: club names, codes, order and colors
  - `charts.js`, `clubcharts.js`, `flight.js`: the charts
  - `store.js`: reads and saves sessions in Supabase; `notify.js`: the new-session email
- Data lives in Supabase, table `public.sessions`: `id`, `player`, `date`, `file`, `uploaded`,
  `shots` (JSON list of shots), `excluded` (shot numbers left out), `thought` (swing thought).
  The key in `js/config.js` is public on purpose.
- `.github/workflows/backup.yml` copies every session into `backup/sessions.json` twice a week.

## Before every push

1. `git pull` first, since the other person may have pushed.
2. `npm install` once, then `npm run check`. It formats, lints, runs the tests and stamps version
   numbers on the scripts. Without the stamp, browsers keep running the old code.
3. Open the page (`python3 -m http.server`) and click through what changed, on a laptop width and a
   phone width.
4. Commit with a short message that says what changed, then push. The site updates in a minute or two.

## Rules for the site

- No explanatory text, captions, notes or glossaries on the page. Definitions go in hover tips.
- Large type for readers over 65: body 19px; buttons and controls at least 48px tall.
- UVA colors: blue #232D4B, orange #E57200. The site is always dark.
- Plain American English. No em dashes or exclamation points.
- Putts never count anywhere. Shots the monitor missed (clubhead speed 0) keep their ball numbers
  and leave out clubhead speed, smash, attack and path.
  A clubhead speed more than 20% above his usual for that club counts as missed the same way,
  but only when its smash is also below 85% of his usual smash for that club.
- Best 3: the 3 longest carries with each club in each session, counting only clean strikes.
- Ask Luke or Joe before deleting a session or changing stored shots. Fix wrong club labels by
  changing the `club` field on those shots only.
