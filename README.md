# SSKZM Alumni Careers & Mentors (website)

The public website for **careers.sskzmoba.org**: the careers bulletin, the
"Share a notice" page and the Mentors circle for OBA life members.

Plain HTML, CSS and JavaScript. No build step, no frameworks, so office staff
and future ECs can edit it in the GitHub web editor.

The data and logic live in the private backend repo
`sskzmoba/sskzm-oba-careers-bulletin` (Google Apps Script). This site only
displays what the backend returns.

## Files

| File | What it is |
|---|---|
| `index.html` | The bulletin: open posts, closing date first, filters and search. |
| `share.html` | Share a notice: photo, PDF or typed text (or forward it to careers@sskzmoba.org). |
| `mentors.html` | "Coming soon" page for Mentors until the pilot opens. |
| `preflight/mentors.html` | The real Mentors page (login with an emailed code, find a mentor, inbox, profile). Preview only, behind a sign-in; moves back to `mentors.html` at launch. |
| `archive.html` | Past posts by month. |
| `privacy.html` | Plain-language privacy notice (DPDP Act 2023). |
| `404.html` | Page shown for an address that does not exist. |
| `assets/js/config.js` | **The settings file**: backend URL, help email, life-membership link. |
| `assets/js/common.js` | Shared helpers (API calls, safe rendering, text size). |
| `assets/js/theme.js` | Light/dark switch (follows the phone until tapped). |
| `assets/js/bulletin.js`, `share.js`, `mentors.js`, `archive.js`, `coming-soon.js` | Page logic. |
| `assets/css/site.css` | All styles. Colours at the top come from the OBA crest. |
| `assets/fonts/` | Newsreader (headings) and Atkinson Hyperlegible Next (text), self-hosted (SIL Open Font Licence). |
| `assets/img/` | OBA crest and the school building photo. |
| `manifest.webmanifest` | Name and icon when the site is added to a phone's home screen. |
| `_headers` | Security headers for every page (which scripts and connections are allowed), and how long phones may keep fonts, pictures, styles and scripts. |
| `wrangler.jsonc` | Hosting settings (Cloudflare). Not a page. |
| `worker.js` | Keeps a copy of the open posts at Cloudflare (`/api/read`) so they load in a fraction of a second. Not a page. Switch off: `EDGE_READ_URL: ''` in `config.js`. |
| `.assetsignore` | Files in the repo that are never served (this README, settings files). |

## Common edits

- **Change the help email or the life-membership link:** edit `assets/js/config.js`.
- **Change wording:** edit the text in the `.html` files directly.
- **Backend moved to a new deployment:** paste the new `/exec` URL into `API_URL` in `assets/js/config.js` **and** `BACKEND_URL` in `wrangler.jsonc`. If its address no longer starts with `script.google.com`, also update `connect-src` in `_headers`, or the site cannot reach it.
- **Added a new script file:** load it with `<script src=...>`. Scripts written inside the HTML page are blocked by `_headers`.
- **Links between pages** use the short address (`share`, `mentors`, `./` for the bulletin), not `share.html`: Cloudflare would redirect the `.html` form, which costs every tap an extra trip.
- **Changed a style or script and it does not show:** phones keep styles and scripts for 10 minutes (`_headers`). Wait, or reload twice.

## Publishing

The site is hosted on Cloudflare (Workers static assets), connected to this
repo. Every push to `main` is live at careers.sskzmoba.org in about a minute.
There is no build step: the repo root is the website.

- Merge to `main` only with the General Secretary's go-ahead.
- To undo a change: revert the commit on `main`, or roll back to the previous
  version in the Cloudflare dashboard (the Worker's Deployments page).
- Only careers.sskzmoba.org is shared with members. mentors.sskzmoba.org
  redirects to careers.sskzmoba.org/mentors.
- Domain and Cloudflare settings belong to the OBA platform team; ask them
  before changing anything there.

## Safety rules for anyone editing

- Never put content from the backend into the page with `innerHTML`. Use the
  `el()` helper in `common.js`, which uses plain text only.
- Only plain `http`/`https` links may be made clickable (`OBA.safeUrl`).
- Never publish phone numbers, UPI IDs or member emails on any page.
- Check the page at phone width (375 px) before merging.
