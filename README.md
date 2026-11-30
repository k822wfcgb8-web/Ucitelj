# Učitelj

A flashcard web app for learning Croatian, following the *Tako Lako* course, with Claude built in as a tutor. It runs in Safari on Mac, iPad and iPhone and can be installed to the Dock or Home Screen. See `specification.md` for the full plan.

Current stage: **Phase 0, checks.** The page tests the things the app will rely on: the Croatian voice, Croatian speech recognition, saved data, the private sync repo and a Claude call.

## Setting up a device

1. **Croatian voice.** iPhone and iPad: Settings → Accessibility → Spoken Content → Voices → Croatian, then download a voice. Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → Croatian.
2. **Croatian dictation** (for speaking practice). iPhone and iPad: Settings → General → Keyboard → Enable Dictation on, and add a Croatian keyboard (Keyboards → Add New Keyboard → Croatian). Mac: System Settings → Keyboard → Dictation on, and add Croatian under Languages.
3. **Open the app in Safari** and install it: on iPhone and iPad, Share → Add to Home Screen; on the Mac, File → Add to Dock.
4. **Keys** are typed into the app on each device. They are never stored in this repo.

## For developers

- No build step: plain HTML, CSS and JavaScript. Open `index.html` through any web server.
- Before every commit, `scripts/check.sh` must pass. Install it as the git pre-commit hook once with `sh scripts/install-hook.sh`.
- The rules for working on this repo are in `CLAUDE.md`.

## Version history

- **0.0.6** (30 Nov 2026): sound-level meter; live log of what the microphone does for each word (also in the results); a clear signal when the microphone is reset.
- **0.0.5** (30 Nov 2026): only one recogniser at a time, always shut down after use so the iPhone microphone is released; a watchdog if the microphone does not start; a Reset microphone button; microphone problems are listed in the results.
- **0.0.4** (30 Nov 2026): listening keeps going until the learner stops speaking (fixes listening ending at once on iPhone), stops playback first, and quietly retries once if the first try ends straight away.
- **0.0.3** (30 Nov 2026): a refused token (401) no longer points at the account name; it says the token itself was not recognised.
- **0.0.2** (30 Nov 2026): pasted tokens and keys are cleaned of spaces and invisible characters; a refused token now shows how it starts and how long it is; autocorrect off in the key fields.
- **0.0.1** (30 Nov 2026): Phase 0 test page: Croatian voice, Croatian speech recognition (20 words), saved-data check, tutor-data read/write, Claude call with the Content Security Policy, pre-commit check script.
