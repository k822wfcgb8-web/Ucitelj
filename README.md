# Učitelj

A flashcard web app for learning Croatian, following the *Tako Lako* course, with Claude built in as a tutor. It runs in Safari on Mac, iPad and iPhone and can be installed to the Dock or Home Screen. See `specification.md` for the full plan.

Current stage: **Phase 3, Claude buttons.** The real class decks live in the learner's private `tutor-data` repo (never in this public repo). The app downloads them, shows each new card for approval, opens cards lesson by lesson, and syncs every answer through `tutor-data` so each device carries on where the last one stopped. With a Claude key in Settings, buttons on each card and on the Today screen call Claude to explain, check, make sentences, answer questions and look words up. The Phase 0 test page is still available as `checks.html` (Settings → Device checks).

## Setting up a device

1. **Croatian voice.** iPhone and iPad: Settings → Accessibility → Spoken Content → Voices → Croatian, then download a voice. Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → Croatian.
2. **Croatian dictation** (for speaking practice). iPhone and iPad: Settings → General → Keyboard → Enable Dictation on, and add a Croatian keyboard (Keyboards → Add New Keyboard → Croatian). Mac: System Settings → Keyboard → Dictation on, and add Croatian under Languages.
3. **Open the app in Safari** and install it: on iPhone and iPad, Share → Add to Home Screen; on the Mac, File → Add to Dock.
4. **Keys** are typed into the app on each device. They are never stored in this repo.

## For developers

- No build step: plain HTML, CSS and JavaScript. Open `index.html` through any web server.
- Files: `js/library.js` (decks from tutor-data, approvals, current lesson, syncing), `js/sync.js` (GitHub API calls), `js/claude.js` (Claude calls and the one model table: which model and effort each button uses, and prices), `js/tutor.js` (the Claude buttons and panel, Questions for my teacher, notes, My cards, the spend meter), `js/fsrs.js` (scheduler), `js/marking.js` (typed-answer marking), `js/cards.js` (decks, card states, today's queue, review log), `js/review.js` (review screen), `js/app.js` (Today, Settings, start-up), `js/speak.js` (the only text-to-speech code), `sw.js` (offline copy), `decks/sample.js` (sample deck: practice words, not class text). `checks.html` with `js/checks.js` and `js/listen.js` is the Phase 0 test page.
- `tutor-data` layout: `decks/*.json` (prepared on the Mac, read by the app), `reviews/<year-month>/<device>-<time>.json` (one file per session of answers) and `events/<year-month>/<device>-<time>.json` (approvals, lesson changes, card edits, Claude usage for the spend meter, questions for the teacher, flags, notes, My cards and answers Claude accepted). Devices only ever add new files, so they never clash; card states are rebuilt from the answers.
- The offline copy is named after the version in `js/version.js`, so raising the version updates every device. A new file the app needs must also be added to the list in `sw.js`.
- Before every commit, `scripts/check.sh` must pass. Install it as the git pre-commit hook once with `sh scripts/install-hook.sh`.
- The rules for working on this repo are in `CLAUDE.md`.

## Version history

- **0.3.4** (3 Dec 2026): Settings explains that New cards per day counts new cards only (reviews have no limit).
- **0.3.3** (3 Dec 2026): Quick lookup has Hear it and Slower for the Croatian word.
- **0.3.2** (3 Dec 2026): "I don't remember" and "I don't know" on typed and meaning cards. Both count as Again; the review log keeps which one. After "I don't know", Teach me this asks Claude to teach the word from scratch; Explain after "I don't remember" gives a memory hook.
- **0.3.1** (2 Dec 2026): Questions for my teacher: each item can be deleted (tap Delete twice). It is removed on every device.
- **0.3.0** (2 Dec 2026): Phase 3, Claude buttons. Settings takes a Claude key (kept on the device only), tests it, and shows estimated spending this month and to date, added up across all devices. After each answer: Explain (after a wrong answer), Was I right? (after a wrong typed answer; if Claude agrees, the answer counts as right from then on and the card can be rated Hard or Good), New sentence (translate a new sentence, Claude marks it), Check my sentence, Ask about this, Ask my teacher and This looks wrong. On the Today screen and during review: Ask the professor (Think harder uses Opus) and Quick lookup (with Add to my cards). Answers Claude is unsure of carry a warning and go to Questions for my teacher, a new screen that also holds flags, saved notes and My cards. Phase 2 leftovers: cards can be edited on the approval screen, and held-back cards can be looked at again and approved.
- **0.2.12** (2 Dec 2026): Plainer wording on Today when the cards left are for words met today: "N more cards for words you met today are ready tomorrow."
- **0.2.11** (2 Dec 2026): The "New cards now from" line also says when earlier lessons are being finished first, and which lesson the cards are open up to.
- **0.2.10** (2 Dec 2026): Removed the CSOB week from Settings. Verb and CSOB cards open with the Tako Lako lesson they belong to, so the week did nothing.
- **0.2.9** (2 Dec 2026): Picture cards show a short hint when the picture alone could mean something else (🌅: "time of day", so jutro, not sunce).
- **0.2.8** (1 Dec 2026): "Study more" only shows when new cards can really come today. When the only new cards left are the other side of words seen today (they wait until tomorrow), the Today screen says so and suggests moving the lesson forward.
- **0.2.7** (1 Dec 2026): Pictures on cards. Cards can carry an emoji picture (Apple's built-in emoji: no files, works offline). It shows with the English prompt, after answering a meaning card, and on a new card type, "picture → type the Croatian", with no English at all.
- **0.2.6** (1 Dec 2026): The Today screen shows which Tako Lako lesson new cards are coming from, and how many unseen cards that lesson still has.
- **0.2.5** (1 Dec 2026): New cards now come strictly lesson by lesson across all decks (all 1.1.1 cards before any 1.1.2 card, and so on), with the Tako Lako cards of a lesson first, then its verb cards, then its class cards. Before, the class deck's cards could jump ahead of earlier Tako Lako lessons.
- **0.2.4** (1 Dec 2026): The app icon now shows the name Učitelj under the checkerboard. The icons are drawn by scripts/make_icons.py.
- **0.2.3** (1 Dec 2026): Fixed "Study more" needing several taps on a device after extra cards were studied on another device that day (one tap now always opens 5 more).
- **0.2.2** (1 Dec 2026): The sync line now says how many answers were sent after a session (they were sent before, but the message only said "Synced"), and says "nothing new to send or get" when there is nothing to do.
- **0.2.1** (1 Dec 2026): Each card shows the Tako Lako lesson it comes from (and the CSOB week for class cards). Earlier lessons are held on to harder: Unit 1 cards aim for 95% remembered (normal is 90%), easing off by 1% a unit, and words forgotten twice or more aim 2% higher, so they come back sooner.
- **0.2.0** (1 Dec 2026): Phase 2, first part. Decks are downloaded from tutor-data; an approval screen shows every new card (with its sources and anything Claude was unsure of) so cards can be approved or held back; Settings has the tutor-data token, the current Tako Lako lesson and CSOB week, and a switch for the sample deck; cards open lesson by lesson; answers sync through tutor-data and every device rebuilds the same progress from them; "Study more" offers 5 extra new cards when the day's cards are done.
- **0.1.1** (1 Dec 2026): Croatian → English word cards are now a quiz: pick the meaning from four (three are other words from the deck), or tap "I don't know". Marked in the app, never by Claude. Keys 1–4 pick on the Mac.
- **0.1.0** (30 Nov 2026): Phase 1, flashcards. Today screen, review screen with FSRS scheduling, six card types (word both ways, listening, verb form, fill-in, sound pair), typed answers marked letter by letter with strict č ć š ž đ, helper keys, Croatian audio with a slower button, a 41-card sample deck, Settings (new cards per day, speaking speed, autoplay, reset), offline copy and install. The Phase 0 test page moved to `checks.html`.
- **0.0.6** (30 Nov 2026): sound-level meter; live log of what the microphone does for each word (also in the results); a clear signal when the microphone is reset.
- **0.0.5** (30 Nov 2026): only one recogniser at a time, always shut down after use so the iPhone microphone is released; a watchdog if the microphone does not start; a Reset microphone button; microphone problems are listed in the results.
- **0.0.4** (30 Nov 2026): listening keeps going until the learner stops speaking (fixes listening ending at once on iPhone), stops playback first, and quietly retries once if the first try ends straight away.
- **0.0.3** (30 Nov 2026): a refused token (401) no longer points at the account name; it says the token itself was not recognised.
- **0.0.2** (30 Nov 2026): pasted tokens and keys are cleaned of spaces and invisible characters; a refused token now shows how it starts and how long it is; autocorrect off in the key fields.
- **0.0.1** (30 Nov 2026): Phase 0 test page: Croatian voice, Croatian speech recognition (20 words), saved-data check, tutor-data read/write, Claude call with the Content Security Policy, pre-commit check script.
