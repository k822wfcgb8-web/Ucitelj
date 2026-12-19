# Učitelj: brief for Claude

Učitelj is a flashcard web app for one beginner learner of Croatian. It follows the Tako Lako course, adds the Croatian School of Boston (CSOB) class material, and drills verb forms. Claude is built in and is called only from buttons.

**specification.md is the master plan.** Follow it. If something in it turns out to be wrong or impossible, stop, tell the learner, propose a change, and edit specification.md only after the learner agrees. Build in the order of its Section 8, and finish each phase with something the learner can test on Mac, iPad and iPhone. Wait for the learner's OK before starting the next phase.

The learner is the product owner and a beginner programmer. Explain decisions in plain language and say exactly what to test.

## Rule one: no secrets
- Never put an API key, GitHub token or anything key-like in any file. Keys and tokens are typed into the app on each device and kept only in that device's storage.
- Settings placeholders must not look like keys (use "Paste your key here").
- `scripts/check.sh` runs before every commit (installed as the pre-commit hook by `scripts/install-hook.sh`). It must pass. If the hook did not run, run `sh scripts/check.sh` yourself before any commit.

## Rule two: no personal information in this public repo
- No names, home-folder paths, account names or personal study data in any committed file. Prompts say "the learner", never a name.
- Machine-specific settings (such as the class-folder location) live in the git-ignored `local.config.json`.
- Words that must never be committed are listed in the git-ignored `.private-terms`. The check script refuses to run if that file is missing or empty.
- Never commit `pdf-style-guide.md`, `local.config.json`, `.private-terms` or any `.odt` file.
- Real class text is never used as sample data, test data or prompt examples here. Tako Lako and CSOB text belongs only in the private `tutor-data` repo.
- Personal data and study history sync to the private `tutor-data` repo, never this one.

## Code rules
- Plain HTML, CSS and JavaScript. No build tools, no external libraries, scripts, CDNs, fonts or analytics.
- Nothing from Meta or Alphabet (Google): no Google services, fonts, or Chrome speech APIs. Speech uses Safari only.
- Render Claude replies and any data-file text with `textContent`, never `innerHTML` (fixed button icons only).
- Everything saved in the browser starts with `ucitelj.` (the site is shared with another app). The service worker is limited to `/Ucitelj/`.
- `index.html` carries a Content Security Policy allowing connections only to `api.anthropic.com` and `api.github.com`, and only the app's own scripts.
- `js/speak.js` and `js/listen.js` are the only files that touch Safari's speech features.
- Model IDs and prices live in the one table in `js/claude.js`.
- Every change: raise the version in `js/version.js` (shown under the app name) and add a line to the README version history. Big new feature or phase: raise the first number (2.0.0); smaller feature: the second (1.1.0); fix or wording: the third (1.0.1). The offline copy in `sw.js` is named after that version, so raising it updates every device; add any new file the app needs to the list in `sw.js`.
- Typed answers are marked in `js/marking.js`, in code, never by Claude. Diacritics are strict.
- Deck text (sample or real) is data: show it with `textContent`. The sample deck holds practice words only, never class text.
- Generated files are rebuilt by their script, never hand-edited.

## Croatian
- All Croatian must be correct standard Croatian: ijekavian, Croatian vocabulary, correct diacritics (č ć š ž đ). When unsure, say so and flag it for the learner's review instead of guessing.
- When Tako Lako and CSOB differ, Tako Lako's standard form wins and the other is shown as a note.

## Git
- Commit only when the learner asks. The learner creates the GitHub repos and tokens and does GitHub steps in GitHub Desktop.
- The first commit holds only `.gitignore` and `CLAUDE.md`.
- Commits use the learner's GitHub "noreply" email and a public display name.
