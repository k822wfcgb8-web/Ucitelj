# Učitelj (Croatian Tutor) — specification.md

Status: **Revision 4 approved by the learner (29 Nov 2026).** Next: Build Phase 0.
Revision 2 (24 Nov 2026): single learner only; personal details removed for the public repo; A1 stages and the source-alignment check added.
Revision 3 (24 Nov 2026): changes from the spec review (privacy safeguards, shared-site storage, sync without clashes, spend limit, units prepared on the Mac, revised build plan).
Revision 4.21 (27 Dec 2026): Today's lesson is the daily review and replaces the plain review (Section 4.1), asked for by the learner.
Revision 4.20 (25 Dec 2026): New sentence is highlighted on a card that goes back and forth, right for days and then missed (Section 4.6), asked for by the learner.
Revision 4.19 (25 Dec 2026): the Progress page shows days studied per week and no longer a streak (Section 4.8), agreed by the learner.
Revision 4.18 (20 Dec 2026): Ask the professor is a conversation: the learner can ask follow-up questions and Claude sees the earlier ones, up to 10 per conversation; saving to notes keeps the whole conversation (Section 4.6), asked for by the learner.
Revision 4.17 (19 Dec 2026): a card leaves Problem words and Getting close once it is right 3 times in a row since its last miss, or its next review is 21 days or more away (Section 4.5), asked for by the learner.
Revision 4.16 (19 Dec 2026): the app is at version 1.0.0, and versions follow a three-step rule (Section 7.4), chosen by the learner.
Revision 4.15 (9 Dec 2026): a Travel deck of travel phrases, each card filed under the Tako Lako lesson where its key word first comes up, with a Settings switch that opens them all early for a trip (Section 3.4), chosen by the learner. Each phrase is one card, never copied into a unit deck, so nothing is reviewed twice.
Revision 4.14 (4 Dec 2026): the approval screen lists only the cards that need a look, flagged as unsure or changed since approved, and one tap approves them with the rest (Section 5.2), asked for by the learner because decks of a thousand cards are too long to check one by one.
Revision 4.13 (4 Dec 2026): stretch (T2/T3) cards are dropped from Build Phase 4 (Section 8), agreed by the learner. Since revision 4.4 the matching CSOB tier is chosen when a deck is prepared, so no card carries a tier to switch on.
Revision 4.12 (4 Dec 2026): how the Phase 4 features work, written while building them (Sections 3.4, 4.5, 4.8, 4.10), agreed by the learner: filters are extra practice sessions, problem words show why they were missed with a "getting close" list, the Progress page's lessons done and goal line are defined, and Say it aloud's cards and rating are set.
Revision 4.11 (3 Dec 2026): Settings explains that the daily limit counts new cards only (Section 4.1), asked for by the learner.
Revision 4.10 (3 Dec 2026): Quick lookup has Hear it and Slower for the Croatian word (Section 4.6), asked for by the learner.
Revision 4.9 (3 Dec 2026): "I don't remember" and "I don't know" buttons on typed and meaning cards (Section 4.2), asked for by the learner. Both rate Again; the review log records which one, so Problem words and the Progress page can tell forgetting from never learned (Phase 4).
Revision 4.8 (2 Dec 2026): answers accepted by "Was I right?" apply on every device, not just the one used (Section 4.3), asked for by the learner.
Revision 4.7 (2 Dec 2026): the CSOB week setting is removed; only the Tako Lako lesson is set (Sections 2, 3.4), asked for by the learner.
Revision 4.6 (1 Dec 2026): pictures on cards. Words a picture shows clearly carry an emoji, and get a third card, picture → type the Croatian (Section 4.2), asked for by the learner.
Revision 4.5 (1 Dec 2026): each card shows its Tako Lako lesson, and earlier lessons are reinforced more (Section 4.1), asked for by the learner.
Revision 4.4 (1 Dec 2026): CSOB follows Tako Lako. Every CSOB word, phrase and sentence opens at the Tako Lako lesson that teaches its topic or grammar, not at its class week, and the T1/T2/T3 version used is whichever matches Tako Lako, not the tier label (Sections 2, 3.2, 3.4), agreed by the learner.
Revision 4.3 (1 Dec 2026): verb cards open only when Tako Lako reaches each verb, not earlier by CSOB week (Section 3.4), agreed by the learner.
Revision 4.2 (1 Dec 2026): recognition cards are answered by picking the meaning from four instead of self-rating (Section 4.2), agreed by the learner.
Revision 4.1 (30 Nov 2026): the key check matches real-looking keys, not the bare prefixes (Section 7.4), agreed by the learner.
Revision 4 (29 Nov 2026): **slimmed down to a flashcard app with Claude built in.** Tako Lako order is the course; CSOB weeks are attached to the Tako Lako unit that teaches their grammar; the verb sheets become conjugation cards; FSRS replaces Leitner boxes; Claude is used on demand from buttons. Speech recognition is tested in Phase 0 and, if it works, added as an optional "say it aloud" card, with a foundation for a later speech lab (Sections 4.10, 7.5). Dropped for now: A1 stage gates and tests, the schedule and calendar file, the conversation lab, homework photos, and placement. They are listed in Section 9 in case they come back. The revision 3 text is kept outside the repo as a backup.

This file is committed to a **public** GitHub repo. It must contain no personal information: no names, no home-folder paths, no account names. Machine-specific settings live in git-ignored files (Section 7.4).

---

## 1. Purpose — Approved

**Učitelj** ("teacher/tutor") is a flashcard web app for one beginner learner of Croatian. It follows the *Tako Lako* course unit by unit, adds the Croatian School of Boston (CSOB) material used in the learner's class, and drills the learner's verb sheets. Its main job is to make vocabulary and forms **stick**. Claude is built in as a tutor the learner can call on from any card: to explain a mistake, make a new practice sentence, check a sentence the learner wrote, or answer a question.

### Who it's for
**One learner**, a beginner (CSOB level T1) taking a class that is Tako Lako–focused and draws on CSOB material. No profiles.

### How it differs from Prevoditelj
Prevoditelj, the separate translator app, is user-driven: you type and it translates. Učitelj is course-driven: it decides which cards are due and which unlock next. It has its own quick lookup, and the two remain separate apps.

### Core ideas
- **Spaced repetition first:** a short daily review (10–15 minutes) scheduled by FSRS, so each card comes back just before it would be forgotten.
- **One course order:** Tako Lako units 1–10, with CSOB weeks and verb sheets attached (Section 3).
- **Hear everything:** every Croatian word and sentence can be spoken with Apple's Croatian voice.
- **Claude on demand:** Claude is called only when the learner presses a Claude button (Section 4.6). Studying never waits on Claude, and the app works for reviews without it.
- **Reviewed content:** every card deck is drafted by Claude on the Mac from the lessons, checked, and approved by the learner before it is used (Section 5).

### Scope
- Finish all of Tako Lako (10 units, 111 lessons counting review and test lessons).
- One learner. The app supports the learner's class; it does not replace it.

### Platform
- Runs in Safari on Mac, iPad and iPhone, installed to the Dock / Home Screen (Section 7.3).
- Uses Safari's Croatian (hr-HR) text-to-speech voice, downloaded on each device (Settings → Accessibility → Spoken Content → Voices). The README's setup steps say so.

### What success looks like
- **Pace:** about 2 Tako Lako lessons a week, finishing the book in about a year (around the end of 2027).
- **Retention:** at least 85% of review cards answered correctly over any 30 days, as measured by the app.

---

## 2. The Learner — Approved

- **Single learner:** no profile picker. The app opens on today's reviews.
- **Where they are:** the learner sets the current Tako Lako lesson in Settings. Cards up to that lesson unlock, including the verb and CSOB cards filed under it (Section 3.4). This replaces the placement check.
- **Level:** the learner does not choose CSOB tiers. When decks are prepared, Claude compares the T1, T2 and T3 versions of each CSOB item and uses the one that matches what Tako Lako has taught by then (revision 4.4).
- **Across devices:** progress syncs automatically (Section 6). The Claude API key and GitHub token stay on each device and are never synced. They are typed once per device in the installed app.

---

## 3. Curriculum — Approved

### 3.1 Sources
- **Tako Lako** (https://utexas.pressbooks.pub/takolako/): the course. 10 units (Cjeline), each in modules and lessons. Its order is the app's order.
- **Croatian School of Boston** (https://croatianschoolofboston.org/uci): weekly lessons used in class, each with a main lesson (levels T1–T3), a simpler T1 "Words" page, a story, exercises and a pronunciation dictation.
- **The learner's class folder** (on the Mac): verb sheets, grammar-by-unit notes, reference sheets and CSOB worksheet copies. Only its `markdown/` tree and its `.md` files are read. `pdf/` and the `.odt` notes (which may hold personal names) are never read, copied or cataloged.

### 3.2 How CSOB lines up with Tako Lako
Tako Lako adds one grammar point at a time. CSOB loops through a theme a week and reaches most cases within one school year. For CSOB weeks 1–6 the two line up closely (Tako Lako Units 1–2). From week 7 CSOB runs ahead: for example, week 7's *bez* + genitive is Tako Lako Unit 8.

So CSOB follows Tako Lako (revision 4.4): every CSOB word, phrase and grammar card is filed under the Tako Lako lesson that teaches its topic or grammar, and unlocks with that lesson, never earlier because of the class week. Cards keep a "from class" source line naming the CSOB week. Items Tako Lako never teaches are filed at the closest matching lesson, or left out and listed on the approval screen.

The starting map (CSOB weeks 1–18, Sept 2026 to May 2027) is below. Lesson numbers marked * are approximate and are confirmed when each unit's deck is prepared.

| Tako Lako unit | CSOB weeks whose grammar lands here | Verb sheets that unlock (first lesson) |
|---|---|---|
| 1 Dobro došli | 1, 2, 4 | *biti* (1.1.1), *zvati se* (1.1.2), *razumjeti* (as *Ne razumijem*)* |
| 2 Slobodno vrijeme | 5, 6, 10 | *morati* (2.1.1), *imati* (2.1.3), *znati*, *spavati*, *trebati* (2.2.1)*, *voljeti*, *govoriti*, *raditi*, *misliti*, *vidjeti*, *željeti* (2.2.2)*, *ići* (2.3.1), *jesti*, *piti* (2.3.4) |
| 3 Moja obitelj | 3 | *živjeti* (Unit 3)* |
| 4 Stanovanje | 8, 9, 13, 15 | *moći* (4.1.3) |
| 5 Blagdani i tradicija | 17 | *dati* (5.2.1) |
| 6 Pokloni i suveniri | 14, 16 | *htjeti* (6.1.1), *sviđati se* (6.3.1), *biti* conditional* |
| 7 Transport i putovanje | 11 | none new |
| 8 Tradicionalna hrana | 7 | none new |
| 9 U zdravom tijelu zdrav duh | 12 | none new |
| 10 Razgledavanje grada | 18 (review) | none new |

When CSOB adds weeks, the class folder's CSOB sync tool collects them and the map gets new rows.

### 3.3 When sources differ
If Tako Lako and CSOB give different forms, spellings or vocabulary for the same item, **Tako Lako's standard Croatian form wins** and the other form is shown as a note on the card. Any difference Claude is unsure about is listed for the learner on the deck approval screen (Section 5.2) and added to "Questions for my teacher". Nothing is resolved silently.

### 3.4 Decks and unlocking
- **Unit decks:** one per Tako Lako unit, its cards tagged by lesson. Cards unlock lesson by lesson as the learner moves forward.
- **Class deck:** the CSOB words and phrases, each unlocking with its Tako Lako lesson (Section 3.2).
- **Verb deck:** all verb cards; a verb's cards unlock only when Tako Lako reaches that verb (the lesson in the table above, or the earlier lesson where the book first uses it), never earlier because of a CSOB week.
- **Travel deck** (revision 4.15): travel words and phrases (signs, hotel, shops, restaurant, emergencies). Each card is filed under the Tako Lako lesson where its key word first comes up and carries `travel: true`. It unlocks with that lesson like any card, with a note when it uses grammar not yet taught; or, when **Travel phrases** is switched on in Settings (one switch for all devices, off by default), every travel card unlocks at once and comes in at the daily new-card pace. A phrase lives in one deck only: unit decks prepared later skip anything already in the Travel deck, and the Travel deck skips anything already in a unit, class or verb deck.
- **My cards:** cards the learner adds from lookups or from Claude (Section 4.6).
- Filters: by unit, verbs only, class (CSOB) cards only, problem words only (and My cards). A filter starts an **extra practice** session from Today (revision 4.12): that filter's cards that are due come first, then other cards of the filter already started, soonest due first, up to 20. No new cards (those keep coming lesson by lesson in the daily review). Answers are rated and scheduled as normal reviews.

### 3.5 Verb sheets
The 23 present-tense verb sheets and the *Pregled* summary become about 190 cards:
- **Per verb (about 8 cards):** meaning; pattern (-am, -im or -em, and the "I" form); the six person forms (typed, one card each); one example sentence from the sheet as a fill-in.
- **Shared rule cards:** the three sets of endings; negation with *ne*; the one-word negatives *nisam*, *nemam*, *neću* (a card each); questions with *li*; "backwards" verbs with the person in the dative (*sviđa mi se*, *treba mi*).
- New verb forms are introduced two or three a day so a new verb doesn't flood the reviews.
- Cards are built from the individual verb sheets. The *Pregled* sheet's notes section is jumbled in its markdown copy, so only its tables are used.

---

## 4. Features — Approved

### 4.1 Daily review
- Opens on **Today's lesson** (revision 4.21), about 25 minutes: a warm-up, recall of due cards, new cards shown before they are asked, words that were mixed up, and a last check. New cards stop at the daily limit (default 10, adjustable). Reviews have no daily cap: what does not fit waits for the next lesson. After missed days, lessons add no new cards until the pile is down to about one lesson. A short second look opens three hours later and saves nothing.
- **FSRS** schedules every card (default parameters; personal parameters fitted later once there are enough reviews, Section 8). Ratings: Again, Hard, Good, Easy.
- A session can stop at any point; progress so far is kept.
- Each card shows the **Tako Lako lesson** it comes from (and the CSOB week for class cards).
- **Earlier lessons are reinforced more** (revision 4.5): FSRS normally aims for 90% remembered when a card comes due. Unit 1 cards aim for 95%, easing off by 1% a unit to 90% from Unit 6, and a card forgotten twice or more aims 2% higher (at most 97%). A higher aim brings the card back sooner.

### 4.2 Card types
| Type | Front | How it's answered |
|---|---|---|
| Word / phrase, recognition | Croatian (spoken and shown) | learner picks the meaning from four (the other three are meanings of other cards in the deck) or taps "I don't remember" (cards seen before) or "I don't know"; marked in code |
| Word / phrase, production | English | learner types the Croatian; marked in code |
| Listening | Croatian spoken only | learner types what they heard; marked in code |
| Verb form | person + infinitive (*mi* + *piti*) | learner types the form; marked in code |
| Fill-in sentence | a sentence with a gap | learner types the missing word; marked in code |
| Sound pair | one of a close pair spoken (*č* / *ć*, *lj* / *l*) | learner taps which one they heard |
| Picture (revision 4.6) | a picture only, no English | learner types the Croatian (dictionary form; for adjectives the feminine is accepted too); marked in code |
| Say it aloud (optional, Section 4.10) | English, or a person + infinitive | learner says the Croatian; the words heard are marked in code |

Each word card is tested both ways (recognition and production) as two linked cards, spaced apart.

**Pictures (revision 4.6):** a word that a picture shows clearly (food, animals, objects, colours, numbers, weather, feelings, directions) carries a picture, and also gets a picture card linked to its other two. Pictures are Apple's built-in emoji, so there are no image files, nothing to download and they work offline; each emoji is used for one word only. The picture shows with the English prompt and after a recognition card is answered (not before, so it does not give the meaning away). Real images may come later, as small files kept in `tutor-data`, never Tako Lako's own pictures.

### 4.3 Marking and diacritics
- Typed answers are marked **in code** against the card's answer and its accepted alternatives. A typed answer's rating is set from the result (wrong = Again); the learner can raise it to Hard or Good on a near miss. Beside Check, **"I don't remember"** (cards seen before) and **"I don't know"** show the answer and rate Again; the review log keeps which was pressed (`miss: forgot | unknown`). After "I don't know", the first Claude button is **Teach me this** (teach it from scratch); Explain after "I don't remember" gives a memory hook.
- **Diacritics are strict:** a missing or wrong č / ć / š / ž / đ is a mistake, shown letter by letter. Checked in code, never by Claude.
- **Helper keys:** on-screen č ć š ž đ buttons and a reminder of the Apple keyboard shortcuts.
- If the learner thinks their different answer is also right, **"Was I right?"** asks Claude (Section 4.6). If Claude agrees, the answer is added to that card's alternatives on every device (synced through `tutor-data`, revision 4.8) and flagged for the next deck review.

### 4.4 Audio
- Every Croatian word and sentence has a speaker button; cards can autoplay.
- **Slower** button; speed setting in Settings.
- Speaking practice: Section 4.10.

### 4.5 Problem words
- Cards the learner keeps missing ("leeches", FSRS lapses ≥ 4) go to a **Problem words** list. A card **leaves** the list (and the getting close list) once it is answered right 3 times in a row since its last miss, or its next review is 21 days or more away (revision 4.17). A new miss brings it back if it still qualifies.
- From the list: practice them now, ask Claude for help with them (Section 4.6), or add them to **Questions for my teacher**.
- Each problem word shows how often it was "I don't remember", "I don't know" or a wrong answer (revision 4.9's review log), so forgetting can be told from never learning. A **getting close** list holds cards forgotten two or three times, or missed four times or more in all (revision 4.12).

### 4.6 Claude in the app
Every Claude feature starts from a button the learner presses. Each one is told the learner's current lesson and what they have already learned, and is asked to stay inside it. Replies are shown as plain text (Section 7.4). If there is no key or no internet, the buttons are hidden and the rest of the app works.

| Button | Where | What Claude does | Model tier |
|---|---|---|---|
| **Explain** | after a wrong answer | explains why: the rule, the case or ending, with the card's lesson and the matching class handout section named | Sonnet |
| **Was I right?** | after a wrong typed answer | says whether the learner's answer is also correct standard Croatian, and why | Haiku |
| **New sentence** | on any card | writes a short new sentence with that word or form, using only words already learned, for the learner to translate; then marks the learner's translation and explains any mistake | Sonnet |
| **Check my sentence** | on any card | the learner writes their own sentence with the word; Claude corrects it gently and explains | Sonnet |
| **Help with problem words** | Problem words list | writes a short story or memory hook using those words, at the learner's level | Sonnet |
| **Ask the professor** | anywhere | answers a free question about grammar, a word or a handout, then takes **follow-up questions** in the same conversation (up to 10; **New question** starts again; revision 4.18). **Think harder** sends a question to Opus. The conversation can be saved to notes linked to the card | Sonnet / Opus |
| **Quick lookup** | anywhere | English ↔ Croatian lookup with gender and case notes; **Hear it** / Slower for the Croatian word (device voice, revision 4.10); **Add to my cards** | Haiku |

**New sentence is highlighted** (revision 4.20), with a short line saying why, on a card that goes back and forth: missed after being right on 3 or more different days in a row, or twice missed after being right on 2 or more days in a row. Several right answers on one day count as one day. The highlight ends as Problem words does (Section 4.5): right 3 times in a row since the last miss, or next review 21 days or more away. It changes nothing in the schedule, and Claude is asked only when the button is pressed.

Rules for Claude's output:
- **Standard Croatian only:** ijekavian, Croatian vocabulary, correct diacritics. Claude is told to say when it is unsure; unsure answers carry a visible "Unsure — ask your teacher" note and go to Questions for my teacher.
- **Nothing becomes a card silently.** "Add to my cards" is always the learner's choice, and such cards are tagged "from Claude, not reviewed" until the next deck review.
- **This looks wrong:** a button on every Claude reply and every card flags it for review in the next deck review on the Mac.

### 4.7 Questions for my teacher
A list the learner can add any card, Claude reply or problem word to, to take to class. Unsure Claude replies and "This looks wrong" flags go there too. The teacher is the Croatian expert in the loop.

### 4.8 Progress page
- **Course:** current Tako Lako lesson, lessons done of 111, and an **on-track line** for the pace goal (Section 1), with the expected finish date. (Revision 4.12) A lesson counts as done once all its open cards have been started, so lessons done is every lesson before the one new cards come from now. The goal line runs from the first answer on a class card at 2 lessons a week; the chart also shows the furthest lesson reached over time. The expected finish date comes from the pace so far, once there are two weeks of study.
- **Retention:** % correct over the last 30 days; cards due in the next 7 days.
- **Cards:** learned / learning / new, per unit and for the verb deck.
- **Problem words** count, with a link to the list.
- **Time and days studied:** minutes and days studied per week, with no streak, so a missed day never resets anything.
- **Claude spending** (Section 5.3).

### 4.9 Teaching language
English, using Croatian grammar terms (nominativ, akuzativ, lokativ…). Claude's explanations follow the same rule.

### 4.10 Speaking (optional)
Added only if the Phase 0 speech test passes on the learner's devices (Section 8).
- **Say it aloud:** a production card can be answered by speaking instead of typing. Safari turns the speech into text, and the text is marked in code like a typed answer, so the right word with the right ending counts.
- **What it can't do:** it reports the words it heard, not how good the accent was. It guesses the nearest real word, so it cannot reliably tell close sounds apart (*č* / *ć*). The app never claims to judge pronunciation. Diacritics are not marked strictly on spoken answers; sound-pair cards (4.2) cover those sounds.
- **Always optional:** a Settings switch turns spoken answers on or off per device, and any spoken card can be answered by typing instead.
- **Which cards and how they are rated (revision 4.12):** a 🎤 Say it button shows on English → Croatian, picture and verb-form cards (the deck's `aloud` flag, plus every verb form). Every alternative Safari heard is checked and the best is kept. A wrong spoken answer counts as Again, and a near miss may be raised to Hard or Good, as for typing.
- **Foundation for a later speech lab:** speaking goes through one listening module (Section 7.2), every spoken attempt is saved with what was heard, and cards say whether they can be spoken. A future lab (shadowing, role-play with Claude, listen and answer) can be built on these without changing cards or sync.

---

## 5. Content Preparation and Claude — Approved

### 5.1 Deck preparation — on the Mac
- A **Claude Code session on the Mac** prepares each deck: it reads the Tako Lako unit pages, the matching CSOB weeks and the class folder's markdown, and drafts the cards as markdown in the class folder for review, plus the deck file.
- Decks are prepared **one unit ahead** of the learner. The Unit 1 deck, the verb deck and CSOB weeks 1–4 come first.
- A second Claude pass checks every card's Croatian (spelling, diacritics, gender, endings, ijekavian forms) and lists anything it is unsure of. New vocabulary is checked against a standard Croatian dictionary (e.g. Hrvatski jezični portal).
- Once approved, the deck is pushed to `tutor-data` (Section 6). There is no in-app preparation: a Safari web page cannot read the Tako Lako or CSOB websites or the class folder.

### 5.2 Deck approval
- The app shows each new deck on an **approval screen**: every card, the sources it came from, any source differences (Section 3.3), and everything marked unsure.
- The learner can approve all, edit a card, or hold a card back. Only approved cards are studied.
- **Flagged cards only (revision 4.14):** the screen lists just the cards that need a look: new cards Claude was unsure of (marked on the card with a reason, or named in the deck's unsure notes) and approved cards whose text changed in a newer deck version. One tap approves them together with every other new card; those can still be opened and looked through first. Mistakes found later are flagged from the card with This looks wrong (Section 4.6).
- "This looks wrong" flags and "from Claude" cards are shown on the next approval screen.

### 5.3 Models and cost
- Model IDs and each task's effort level live in **one table in the code**, easy to update when new models come out. Prompts are cached where they repeat.
- **Meter:** Settings shows estimated spending this month and to date, from token counts, **totaled across devices** (each device saves its usage to `tutor-data`).
- **Spend limit (outside the app):** a Učitelj-only Claude API key in its own Anthropic Console workspace, with a monthly limit the learner sets (e.g. $20). If a device is lost, that key is deleted in the Console.
- **Expected cost (estimate):** small, because Claude runs only on button presses; a few dollars a month at a few presses a day, plus deck preparation on the Mac. To be measured in Build Phase 3 and written here.

---

## 6. Data Storage and Sync — Approved

### 6.1 Sync store: private GitHub repo `tutor-data`
- A **second, private** GitHub repo, separate from the public app repo. It holds the approved decks, review history, settings that should follow the learner, notes, Questions for my teacher, flags, and Claude usage.
- Each device stores a **fine-grained GitHub token limited to `tutor-data` only** (Contents read/write), typed into Settings and kept only in the app's storage, never in any file. Tokens expire (a year at most); the app warns two weeks before.
- **No clashes between devices:** devices never edit a shared file. Each review session is saved as a **new file of its own** (e.g. `reviews/2026-12/mac-<time>.json`). Card states are rebuilt from those files, with a summary file refreshed now and then. The app saves at the end of each session, and every few minutes during a long one.
- The repo's commit history doubles as a backup.
- Tako Lako and CSOB text stays in `tutor-data` only, never in the public app repo.

### 6.2 Offline
- Reviews, audio and all card types work offline. Results queue and sync when the device is back online. The app asks Safari for persistent storage. Claude buttons need internet.

---

## 7. Technical / Architecture — Approved

### 7.1 Name and repo
- App name **Učitelj**. Repo folder `Ucitelj`, published with GitHub Pages from a **public** repo, like Prevoditelj.
- **Shared site:** GitHub Pages puts both apps on the same site address, so they share browser storage. Učitelj prefixes everything it saves with `ucitelj.`, limits its service worker to `/Ucitelj/`, and its `index.html` carries a Content Security Policy that allows connections only to `api.anthropic.com` and `api.github.com` and runs only the app's own scripts.

### 7.2 Code layout
- `index.html` plus a handful of **plain JavaScript and CSS files** (e.g. review, fsrs, cards, marking, speak, listen, sync, claude, progress). `speak` and `listen` are the only files that touch Safari's speech features; everything else calls them, so a later speech lab reuses them. **No build tools and no external libraries or CDNs.** FSRS is written in plain JavaScript from the published algorithm.
- **Card format** (in deck files): id, front, back, accepted alternatives, text to speak, card type, Tako Lako lesson, CSOB week and tier (if any), verb and person (verb cards), example sentence, note, source, and whether it may be answered aloud.
- **Review records** note how each answer was given (typed, tapped or spoken) and, for spoken answers, the text that was heard.

### 7.3 Install
- Installable web app: **Add to Home Screen** on iPhone/iPad and **Add to Dock** on the Mac, with its own icon, full screen, and a service worker for offline use. Installed apps keep their own storage, which Safari does not clear after a week without a visit.

### 7.4 Conventions and privacy
- **Rule one, no secrets:** no API keys or tokens in any file. Settings placeholders do not look like keys (e.g. "Paste your key here"). Before every commit, the check script searches the staged changes for anything that looks like a real key or token (one of the prefixes `sk-ant-`, `github_pat_` or `ghp_` followed by a long run of key characters) and must find nothing. Mentioning a prefix on its own, as this sentence does, is allowed.
- Claude is called straight from the browser with Anthropic's `anthropic-dangerous-direct-browser-access` header; the safeguards are `textContent`, the Content Security Policy (7.1) and the Console spend limit (5.3).
- **Rule two, no personal information:** the public repo holds no names, home-folder paths, account names or personal study data.
  - Machine-specific settings (e.g. the class-folder location used by the Mac scripts) live in a git-ignored `local.config.json`.
  - A git-ignored `.private-terms` file lists words that must never be committed. Before every commit, `git diff --cached | grep -inf .private-terms` must find nothing.
  - Both checks run in one **check script**, installed as a git pre-commit hook. It **fails** if `.private-terms` is missing or empty. If GitHub Desktop does not run the hook (checked in Build Phase 0), Claude runs the script before every commit.
  - The **first commit** holds only `.gitignore` and `CLAUDE.md`. The `.gitignore` lists at least `pdf-style-guide.md`, `local.config.json`, `.private-terms` and `*.odt`.
  - Commits use the learner's GitHub "noreply" email and a public display name.
  - Real class text is never used as sample data, test data or prompt examples in the public repo. Prompts say "the learner", never a name.
- Render Claude's replies and any data-file text with `textContent`, never `innerHTML` (fixed button icons only).
- No external scripts, CDNs, fonts or analytics. No Google or Meta services, fonts or speech APIs.
- Every change raises the version under the app name and adds a line to the README version history. Versions have three numbers: a big new feature or phase (such as the speech lab) raises the first (1.0.0 → 2.0.0), a smaller feature the second (1.0.0 → 1.1.0), and a fix or wording change the third (1.0.0 → 1.0.1). The app reached 1.0.0 on 19 Dec 2026.
- Generated files are rebuilt by their script, never hand-edited.
- A `CLAUDE.md` brief in the repo, modeled on Prevoditelj's, containing these rules.

### 7.5 Voice
- **Speaking:** Safari speech synthesis with the installed Croatian (hr-HR) voice.
- **Listening:** Safari speech recognition set to Croatian (hr-HR). It uses Apple's dictation, needs Siri & Dictation switched on, and sends the audio to Apple. Never Chrome's or any Google-backed recognition. If Safari's Croatian recognition fails the Phase 0 test, spoken answers stay out; a separate speech-to-text service (another company, its own key) would be a decision for the learner, not a default.

### 7.6 Class PDF style
- Card lists or handouts printed from the Mac follow the learner's class PDF style guide, which is a personal document kept git-ignored. The app itself has a simple print view for a deck's word list.

---

## 8. Build Phases — Approved

Each phase ends with something the learner can test on Mac, iPad and iPhone, and the next phase starts only after the learner's OK.

| Phase | Contents | Test at the end |
|---|---|---|
| **0 Checks** | Croatian voice in Safari (tab and installed); **Croatian speech recognition** in a Safari tab and in the installed app (the learner reads 20 test words and phrases aloud; it passes if most are heard correctly); read/write to private `tutor-data` from Safari with a fine-grained token; a Claude API call from the browser with the Content Security Policy in place; saved data survives a restart; GitHub Desktop runs the pre-commit check | Tiny test page on each device |
| **1 Flashcards** | Install, review screen, FSRS, all card types, marking in code with strict diacritics, helper keys, audio, a small **sample deck** (made-up words, not class text), offline | Install and review the sample deck on each device, offline too |
| **2 Sync + first decks** | Settings (GitHub token), `tutor-data` sync, deck approval screen; on the Mac: deck preparation and check; **Unit 1 deck, verb deck and CSOB weeks 1–4** prepared and approved; unlocking by lesson and CSOB week | Approve the decks; review on the Mac, continue on the iPhone |
| **3 Claude** | Settings (Claude key), model table, spend meter; Explain, Was I right?, New sentence, Check my sentence, Ask the professor, Quick lookup, This looks wrong, Questions for my teacher | Use each button on real cards; check the spend meter on two devices |
| **4 Progress** | Progress page with the on-track line, problem words and Help with problem words, filters, print view; **Say it aloud** cards if Phase 0's speech test passed | A week of normal use |
| **Ongoing** | One deck prepared and approved per unit, a unit ahead of the learner; CSOB weeks added as they come; FSRS personal parameters fitted after about 1,000 reviews | — |

---

## 9. Not in this revision (maybe later) — Approved
Kept here so the ideas aren't lost; none of them is planned.
- A **speech lab**: shadowing, listen and answer, and role-play with Claude. Section 4.10 lays its foundation.
- A proposed study schedule and calendar file.
- Homework photos marked by Claude, and Claude-made custom handouts filed into the class folder.
- CEFR level stages, stage tests and a mock exam.

---

## How to start building (for a new session)
Tell Claude: "Start building Učitelj, phase 0, from the spec." The `Ucitelj` repo folder already exists and contains this file and the class PDF style guide (which must be git-ignored). Claude should read this file, write `CLAUDE.md` from Section 7.4, create `.gitignore` first, then `local.config.json` and `.private-terms` (both git-ignored; the learner fills in `.private-terms`) and the check script, and build the Phase 0 test page. The learner creates the public `Ucitelj` repo and the private `tutor-data` repo on GitHub, and makes the fine-grained token.
