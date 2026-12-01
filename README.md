# Učitelj

A flashcard web app for learning Croatian, following the *Tako Lako* course, with Claude built in as a tutor. It runs in Safari on Mac, iPad and iPhone and can be installed to the Dock or Home Screen. See `specification.md` for the full plan.

Current stage: **Phase 1, flashcards.** The app reviews a small sample deck with FSRS scheduling, all the card types, strict marking of č ć š ž đ, the Croatian voice, and works offline once installed. The Phase 0 test page is still available as `checks.html` (Settings → Device checks).

## Setting up a device

1. **Croatian voice.** iPhone and iPad: Settings → Accessibility → Spoken Content → Voices → Croatian, then download a voice. Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → Croatian.
2. **Croatian dictation** (for speaking practice). iPhone and iPad: Settings → General → Keyboard → Enable Dictation on, and add a Croatian keyboard (Keyboards → Add New Keyboard → Croatian). Mac: System Settings → Keyboard → Dictation on, and add Croatian under Languages.
3. **Open the app in Safari** and install it: on iPhone and iPad, Share → Add to Home Screen; on the Mac, File → Add to Dock.
4. **Keys** are typed into the app on each device. They are never stored in this repo.

## For developers

- No build step: plain HTML, CSS and JavaScript. Open `index.html` through any web server.
- Files: `js/fsrs.js` (scheduler), `js/marking.js` (typed-answer marking), `js/cards.js` (decks, card states, today's queue, review log), `js/review.js` (review screen), `js/app.js` (Today, Settings, start-up), `js/speak.js` (the only text-to-speech code), `sw.js` (offline copy), `decks/sample.js` (sample deck: practice words, not class text). `checks.html` with `js/checks.js`, `js/listen.js`, `js/sync.js` and `js/claude.js` is the Phase 0 test page.
- The offline copy is named after the version in `js/version.js`, so raising the version updates every device. A new file the app needs must also be added to the list in `sw.js`.
- Before every commit, `scripts/check.sh` must pass. Install it as the git pre-commit hook once with `sh scripts/install-hook.sh`.
- The rules for working on this repo are in `CLAUDE.md`.

## Version history

- **0.1.1** (1 Dec 2026): Croatian → English word cards are now a quiz: pick the meaning from four (three are other words from the deck), or tap "I don't know". Marked in the app, never by Claude. Keys 1–4 pick on the Mac.
- **0.1.0** (30 Nov 2026): Phase 1, flashcards. Today screen, review screen with FSRS scheduling, six card types (word both ways, listening, verb form, fill-in, sound pair), typed answers marked letter by letter with strict č ć š ž đ, helper keys, Croatian audio with a slower button, a 41-card sample deck, Settings (new cards per day, speaking speed, autoplay, reset), offline copy and install. The Phase 0 test page moved to `checks.html`.
- **0.0.6** (30 Nov 2026): sound-level meter; live log of what the microphone does for each word (also in the results); a clear signal when the microphone is reset.
- **0.0.5** (30 Nov 2026): only one recogniser at a time, always shut down after use so the iPhone microphone is released; a watchdog if the microphone does not start; a Reset microphone button; microphone problems are listed in the results.
- **0.0.4** (30 Nov 2026): listening keeps going until the learner stops speaking (fixes listening ending at once on iPhone), stops playback first, and quietly retries once if the first try ends straight away.
- **0.0.3** (30 Nov 2026): a refused token (401) no longer points at the account name; it says the token itself was not recognised.
- **0.0.2** (30 Nov 2026): pasted tokens and keys are cleaned of spaces and invisible characters; a refused token now shows how it starts and how long it is; autocorrect off in the key fields.
- **0.0.1** (30 Nov 2026): Phase 0 test page: Croatian voice, Croatian speech recognition (20 words), saved-data check, tutor-data read/write, Claude call with the Content Security Policy, pre-commit check script.
