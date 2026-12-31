// lesson.js: "Today's lesson" (1.4.0), the way to study since 2.0.0, when the plain review was taken off.
// Every scheduled answer here is saved by Cards.answer, so the schedule and the statistics carry on
// from the answers given before.
// Extra practice inside a lesson (writing, building sentences, telling two words apart,
// the last check, the second look) is never saved, so it cannot disturb the schedule.
//
// The parts of a lesson:
//   1 Warm-up     due meaning cards (quick)
//   2 Recall      due cards that are typed; a miss is put right at once and comes back after other cards
//   3 New         small groups: meet each word first, then answer, then write it from memory
//   4 Mix-ups     pairs of words the learner confused in this lesson, side by side
//   5 Last check  what was missed or new, once more
// All card text is shown with textContent. No Claude.
var Lesson = (function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var x = document.createElement(tag);
    if (cls) x.className = cls;
    if (text !== undefined) x.textContent = text;
    return x;
  }
  function button(label, cls, fn) {
    var b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function clear(x) { while (x.firstChild) x.removeChild(x.firstChild); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var HOUR = 60 * 60 * 1000;
  // How a lesson is put together.
  var PLAN = {
    minutes: 25,         // reviews are taken until the lesson is about this long; the rest wait for the next one
    newCards: 10,        // new cards in one lesson (the daily limit in Settings still applies)
    newCardsBusy: 5,     // when more than two lessons of reviews are waiting
    catchUpDays: 14,     // catch-up mode: only after a day without study in the last two weeks
    catchUpLessons: 2,   // lessons a day while catching up; one a day only keeps the pile level
    warm: 12,            // quick meaning cards at the start
    warmSame: 2,         // of those, how many may be about one subject (colours, jobs…) while others are waiting
    recallSame: 5,       // the same for the typed cards
    group: 5,            // new cards taught at a time
    gap: 6,              // cards in between before a missed or new card comes back
    maxMisses: 3,        // missed this often in one lesson: leave it for the second look
    mixups: 3,           // mix-ups gone over in one lesson
    lastCheck: 8,        // cards in the last check
    look: 15,            // cards in the second look
    lookAfter: 3 * HOUR, // the second look opens this long after the card was last answered
    meet: true, write: true, build: true, fix: true, contrast: true
  };
  var PARTS = {
    warm: ['Warm-up', 'Zagrijavanje'],
    recall: ['Recall', 'Ponavljanje'],
    fresh: ['New today', 'Novo danas'],
    mix: ['Easy to mix up', 'Lako je pobrkati'],
    last: ['Last check', 'Za kraj'],
    look: ['Second look', 'Još jednom']
  };

  // ---------- small helpers about cards ----------
  function norm(t) { return Marking.normalize(t); }
  function words(t) { return norm(t).split(' ').filter(Boolean); }
  function isTyped(c) { return c.type !== 'recognition' && c.type !== 'soundpair'; }
  function wordCount(c) { return words(c.back).length; }
  function state(c) { return Cards.stateOf(c.id).state; }
  function answersOf(c) { return [c.back].concat(c.alt || [], Tutor.altsFor(c.id)).filter(Boolean); }

  // Looked up once per lesson: the cards by linked pair, by Croatian answer and by verb.
  var index = null;
  function buildIndex() {
    index = { pair: {}, answer: {}, verb: {}, known: {}, names: {}, phrases: [] };
    Cards.studyCards().forEach(function (c) {
      if (c.pair) (index.pair[c.pair] = index.pair[c.pair] || []).push(c);
      if (c.type === 'verb') {
        var inf = String(c.front).split('+').slice(1).join('+').trim();
        (index.verb[inf] = index.verb[inf] || []).push(c);
      }
      if (c.type === 'production' || c.type === 'verb') {
        var k = norm(c.back);
        (index.answer[k] = index.answer[k] || []).push(c);
      }
      var hr = c.type === 'recognition' ? c.front : c.type === 'fillin' ? c.example : c.back;
      String(hr || '').split(/\s+/).forEach(function (w, i) {
        var bare = w.replace(/[^\p{L}\p{N}-]/gu, '');
        if (!bare) return;
        index.known[bare.toLocaleLowerCase('hr')] = true;
        if (i > 0 && bare !== bare.toLocaleLowerCase('hr')) index.names[bare] = true;
      });
      if (c.type === 'recognition' && /\s/.test(c.front)) index.phrases.push(c);
    });
  }
  function sibling(c, type) {
    if (!c.pair) return null;
    return (index.pair[c.pair] || []).filter(function (x) { return x.type === type; })[0] || null;
  }
  // The card used to practise writing: the English → Croatian side when there is one.
  function writeSide(c) { return isTyped(c) ? c : sibling(c, 'production'); }
  // Croatian and English of a card, whichever way round it asks.
  function sides(c) {
    var r = c.type === 'recognition' ? c : sibling(c, 'recognition');
    if (r) return { hr: r.front, en: r.back };
    if (c.type === 'production') return { hr: c.back, en: c.front };
    if (c.type === 'verb') return { hr: c.speak || c.back, en: c.note || c.front };
    if (c.type === 'fillin') return { hr: c.example || c.back, en: c.note || '' };
    return { hr: c.back, en: c.note || '' };
  }
  // A sentence from the course that uses this word: the same lesson first, then the nearest earlier one.
  function sentenceFor(c, hr) {
    var w = words(hr);
    if (w.length !== 1) return null;
    var best = null;
    index.phrases.forEach(function (p) {
      if (p.pair && p.pair === c.pair) return;
      if (words(p.front).indexOf(w[0]) < 0) return;
      if (String(p.lesson) === String(c.lesson)) { if (!best || String(best.lesson) !== String(c.lesson)) best = p; }
      else if (!best) best = p;
    });
    return best;
  }

  // ---------- how long things take, from the learner's own answers ----------
  var USUAL = { recognition: 8, production: 24, verb: 24, fillin: 22, listening: 45, picture: 14, soundpair: 8 };
  function paces() {
    var sum = {}, n = {}, out = {};
    Store.get('reviews', []).slice(-1500).forEach(function (r) {
      var c = Cards.card(r.card);
      if (!c || !r.ms) return;
      sum[c.type] = (sum[c.type] || 0) + Math.min(r.ms, 90000) / 1000;
      n[c.type] = (n[c.type] || 0) + 1;
    });
    for (var t in USUAL) out[t] = n[t] >= 20 ? sum[t] / n[t] : USUAL[t];
    return out;
  }
  function cost(c, pace, isNew) {
    var s = pace[c.type] || 20;
    if (!isNew) return isTyped(c) ? s * 1.5 : s;       // a share of typed cards is missed, put right and comes back
    return s * 2 + (isTyped(c) ? 20 : 15 + pace.production);
  }

  // ---------- catching up after missed days (1.5.0) ----------
  // On when a day was missed in the last two weeks and the reviews left over from before today
  // would take more than one lesson. New cards then wait, and two lessons a day work through the pile.
  // Worked out afresh each time from the answers and card states, so every device agrees.
  function missedDay(now) {
    var from = Cards.dayStart(now), first = 0, studied = {};
    Store.get('reviews', []).forEach(function (r) {
      if (r.deck === 'sample') return;
      if (!first || r.t < first) first = r.t;
      if (r.t < from && r.t >= from - (PLAN.catchUpDays + 1) * FSRS.DAY) studied[Cards.dayKey(r.t)] = true;
    });
    for (var d = 1; d <= PLAN.catchUpDays; d++) {
      var t = from + 12 * HOUR - d * FSRS.DAY;       // the middle of that day, so clock changes do not matter
      if (first && t > first && !studied[Cards.dayKey(t)]) return true;
    }
    return false;
  }
  function catchUp(now, due, pace, room) {
    var st = Cards.states(), from = Cards.dayStart(now);
    function sum(cards) { return cards.reduce(function (n, c) { return n + cost(c, pace, false); }, 0); }
    var old = sum(due.filter(function (c) { return st[c.id].due < from; }));
    if (old <= room || !missedDay(now)) return null;
    // Today's share: the cards answered in lessons since the day began, in the same minutes the plan uses.
    var seen = {};
    Store.get('reviews', []).forEach(function (r) { if (r.t >= from && r.mode === 'lesson') seen[r.card] = true; });
    var done = sum(Object.keys(seen).map(Cards.card).filter(Boolean));
    return { lessons: Math.ceil(sum(due) / room), share: done >= (PLAN.catchUpLessons - 0.5) * room };
  }

  // ---------- planning ----------
  // Words learned together fall due together. When more cards are waiting than fit in one lesson,
  // one subject may not fill it: after `most` cards of a subject, its other cards go behind the rest.
  // Nothing is dropped: if there is room they still come today, otherwise in a later lesson.
  function fair(list, most) {
    var n = {}, first = [], after = [];
    list.forEach(function (c) {
      var t = Topics.topic(c);
      n[t] = (n[t] || 0) + 1;
      (t && n[t] > most && state(c) === 'review' ? after : first).push(c);
    });
    return first.concat(after);
  }
  function plan(now) {
    var q = Cards.buildQueue(now), pace = paces(), st = Cards.states();
    var due = q.learning.concat(q.reviews);
    var total = due.reduce(function (n, c) { return n + cost(c, pace, false); }, 0);
    var room = PLAN.minutes * 60;
    var behind = catchUp(now, due, pace, room);
    var newN = behind ? 0 : Math.min(q.fresh.length, total > 2 * room ? PLAN.newCardsBusy : PLAN.newCards);
    var fresh = q.fresh.slice(0, newN);
    var used = fresh.reduce(function (n, c) { return n + cost(c, pace, true); }, PLAN.lastCheck * pace.production);
    // The most forgettable first: the lowest chance of remembering right now.
    function chance(c) {
      var s = st[c.id];
      return s.state === 'review' ? FSRS.retrievability((now - s.last) / FSRS.DAY, s.stability) : 0;
    }
    due.sort(function (a, b) { return chance(a) - chance(b); });
    // A few quick meaning cards open the lesson; the rest of the time goes to typed recall.
    var easy = fair(due.filter(function (c) { return !isTyped(c); }), PLAN.warmSame), take = easy.slice(0, PLAN.warm), later = 0;
    take.forEach(function (c) { used += cost(c, pace, false); });
    fair(due.filter(isTyped), PLAN.recallSame).concat(easy.slice(PLAN.warm)).forEach(function (c) {
      var k = cost(c, pace, false);
      // Always leave room for some reviews, even when the new cards fill the lesson.
      if (used + k <= room || take.length < PLAN.warm + 10) { take.push(c); used += k; } else later += 1;
    });
    return {
      queue: q, fresh: fresh, later: later, behind: behind, moreNew: q.fresh.length - fresh.length,
      warm: Topics.mix(take.filter(function (c) { return !isTyped(c); })),
      recall: Topics.mix(take.filter(isTyped)),
      minutes: Math.max(1, Math.round(used / 60))
    };
  }

  // ---------- the lesson itself: decides what comes next (used by review.js) ----------
  var run = null;       // the lesson in progress, or the last one finished
  function coach(kind) {
    return {
      kind: kind, phases: [], phase: null, items: [], waiting: [], fixes: [], n: 0,
      served: {}, misses: {}, missed: [], met: [], mix: [], left: []
    };
  }

  function start() {
    buildIndex();
    var p = plan(Date.now());
    run = coach('lesson');
    run.queue = p.queue;
    run.later = p.later;
    if (p.warm.length) run.phases.push({ id: 'warm', items: function () { return p.warm.map(asCard); } });
    if (p.recall.length) run.phases.push({ id: 'recall', items: function () { return p.recall.map(asCard); } });
    var groups = [];
    for (var i = 0; i < p.fresh.length; i += PLAN.group) groups.push(p.fresh.slice(i, i + PLAN.group));
    if (groups.length) run.phases.push({ id: 'fresh', items: function () {
      return groups.reduce(function (all, g) { return all.concat(teach(g)); }, []);
    } });
    if (PLAN.contrast) run.phases.push({ id: 'mix', flush: true, items: function () {
      return run.mix.slice(0, PLAN.mixups).map(function (m) { return { step: contrastStep, data: m }; });
    } });
    run.phases.push({ id: 'last', flush: true, items: lastCheck });
    var q = p.queue;
    q.practice = false;
    q.coach = api;
    return q;
  }
  function asCard(c) { return { card: c }; }

  // Has another side of this word been studied already?
  function known(c) {
    return !!c.pair && (index.pair[c.pair] || []).some(function (x) { return x.id !== c.id && state(x) !== 'new'; });
  }

  // One group of new cards: meet, answer, write.
  function teach(g) {
    var meet = [], test = [], write = [];
    g.forEach(function (c) {
      run.met.push(c);
      // Pictures of a word already met need no introduction. Everything else is shown first,
      // also a word known from its meaning but never written yet.
      if (PLAN.build && c.type === 'production' && wordCount(c) >= 3 && known(c)) meet.push({ step: buildStep, data: c });
      else if (PLAN.meet && !(c.type === 'picture' && known(c))) meet.push({ step: meetStep, data: c });
      test.push(asCard(c));
      var w = c.type === 'recognition' ? writeSide(c) : null;
      if (PLAN.write && w) {
        if (PLAN.build && wordCount(w) >= 3) write.push({ step: buildStep, data: w });
        else write.push({ card: w, dry: true });
      }
    });
    function cardOf(x) { return x.card || x.data; }
    return meet.concat(Topics.mix(test, cardOf), Topics.mix(write, cardOf));
  }

  // What was missed today, then what was new, longest ago first.
  function lastCheck() {
    var seen = {}, out = [];
    function add(c) {
      var w = writeSide(c);
      if (!w || seen[w.id]) return;
      seen[w.id] = true;
      out.push(w);
    }
    function oldest(a, b) { return (run.served[a.id] || 0) - (run.served[b.id] || 0); }
    run.missed.slice().sort(oldest).forEach(add);
    run.met.filter(function (c) { return wordCount(writeSide(c) || c) <= 4; }).sort(oldest).forEach(add);
    // Anything seen a moment ago would only test short-term memory.
    return Topics.mix(out.filter(function (c) { return run.n - (run.served[c.id] || 0) >= 4; })
      .slice(0, PLAN.lastCheck)).map(function (c) { return { card: c, dry: true }; });
  }

  // ---------- second look, later the same day ----------
  // Cards missed or started today (from any synced device), last answered three hours ago or more.
  function lookList(now) {
    var from = Cards.dayStart(now), pick = {}, order = [], last = {};
    var done = Store.get('look', null);
    var doneIds = done && done.day === Cards.dayKey(now) ? done.ids : {};
    Store.get('reviews', []).forEach(function (r) {
      if (r.t < from || r.deck === 'sample') return;
      var c = Cards.card(r.card);
      if (!c || c.type === 'soundpair') return;
      last[r.card] = Math.max(last[r.card] || 0, r.t);
      if (r.rating !== 1 && r.from !== 'new') return;
      if (!pick[r.card]) { pick[r.card] = { c: c, miss: 0 }; order.push(r.card); }
      if (r.rating === 1) pick[r.card].miss += 1;
    });
    var ready = [], next = 0;
    order.forEach(function (id) {
      var at = last[id] + PLAN.lookAfter;
      if (doneIds[id] && doneIds[id] >= last[id]) return;
      if (at <= now) ready.push(pick[id]);
      else if (!next || at < next) next = at;
    });
    ready.sort(function (a, b) { return b.miss - a.miss; });
    return { cards: ready.slice(0, PLAN.look).map(function (x) { return x.c; }), next: next };
  }
  function startLook() {
    buildIndex();
    var now = Date.now();
    var list = lookList(now).cards;
    run = coach('look');
    run.look = {};
    var seen = {};
    var items = [];
    list.forEach(function (c) {
      var w = writeSide(c) || c;
      run.look[w.id] = (run.look[w.id] || []).concat(c.id);
      if (seen[w.id]) return;
      seen[w.id] = true;
      items.push({ card: w, dry: true });
    });
    run.phases.push({ id: 'look', items: function () { return Topics.mix(items, function (x) { return x.card; }); } });
    if (PLAN.contrast) run.phases.push({ id: 'mix', flush: true, items: function () {
      return run.mix.slice(0, PLAN.mixups).map(function (m) { return { step: contrastStep, data: m }; });
    } });
    return { reviews: [], learning: [], fresh: [], practice: true, dry: true, coach: api };
  }
  function lookDone(id, now) {
    var key = Cards.dayKey(now), s = Store.get('look', null);
    if (!s || s.day !== key) s = { day: key, ids: {} };
    (run.look[id] || []).forEach(function (x) { s.ids[x] = now; });
    Store.set('look', s);
  }

  // ---------- what comes next ----------
  // Returns { card, dry } or { step } or { done }.
  function next(lastId) {
    if (run.fixes.length) return { step: run.fixes.shift() };
    var i = -1;
    run.waiting.some(function (w, k) { if (w.at <= run.n) { i = k; return true; } return false; });
    if (i >= 0) return serve(run.waiting.splice(i, 1)[0]);
    if (run.items.length) return serve(run.items.shift());
    // This part is finished. Cards still waiting are finished before the closing parts.
    if (run.waiting.length && (!run.phases.length || run.phases[0].flush)) {
      var k = 0;
      if (run.waiting[0].card.id === lastId && run.waiting.length > 1) k = 1;
      return serve(run.waiting.splice(k, 1)[0]);
    }
    if (!run.phases.length) return { done: true };
    var p = run.phases.shift();
    run.phase = p.id;
    run.items = p.items();
    return next(lastId);
  }
  function serve(it) {
    if (it.step) return { step: function (box, done) { it.step(box, it.data, done); } };
    run.n += 1;
    run.served[it.card.id] = run.n;
    return { card: it.card, dry: !!it.dry };
  }

  function rated(c, g, info, after, dry) {
    var miss = g === FSRS.AGAIN;
    if (run.kind === 'look') lookDone(c.id, Date.now());
    if (miss) {
      run.misses[c.id] = (run.misses[c.id] || 0) + 1;
      if (run.missed.indexOf(c) < 0) run.missed.push(c);
      var other = mixedWith(c, info.given);
      if (other) noteMix(c, other);
      if (PLAN.fix && isTyped(c)) {
        run.fixes.push(function (box, done) { (PLAN.build && wordCount(c) >= 3 && c.type !== 'fillin' ? buildStep : copyStep)(box, c, done); });
      }
    }
    // Still being learned (new, or just missed): it comes back after some other cards.
    var again = dry ? (miss && run.phase !== 'last') : (after.state === 'learning' || after.state === 'relearning');
    if (!again) return;
    if ((run.misses[c.id] || 0) >= PLAN.maxMisses) { if (run.left.indexOf(c) < 0) run.left.push(c); return; }
    if (dry && run.misses[c.id] >= 2) return;
    run.waiting.push({ card: c, dry: dry, at: run.n + PLAN.gap });
  }

  function progress() {
    var p = PARTS[run.phase] || ['', ''];
    var left = run.items.length + run.waiting.length;
    return { part: p[0], hr: p[1], left: left };
  }

  // ---------- what a teacher would say about a wrong answer ----------
  // The learner wrote a word that belongs to another card.
  function mixedWith(c, given) {
    var t = norm(given);
    if (!t || !index) return null;
    var mine = answersOf(c).map(norm);
    if (mine.indexOf(t) >= 0) return null;
    var hits = (index.answer[t] || []).filter(function (x) { return x.id !== c.id && (!x.pair || x.pair !== c.pair) && state(x) !== 'new'; });
    hits.sort(function (a, b) { return (a.type === c.type ? 0 : 1) - (b.type === c.type ? 0 : 1); });
    return hits[0] || null;
  }
  function noteMix(a, b) {
    var key = [a.id, b.id].sort().join('|');
    if (run.mix.some(function (m) { return m.key === key; })) return;
    run.mix.push({ key: key, a: a, b: b });
  }
  function ask(c) { return c.type === 'picture' ? (sides(c).en || c.pic) : c.type === 'fillin' ? c.front + (c.hint ? ' (' + c.hint + ')' : '') : c.front; }

  function comment(c, info) {
    if (info.correct || !isTyped(c)) return '';
    var t = norm(info.given), lines = [];
    if (!t) return '';
    var other = mixedWith(c, info.given);
    if (other) lines.push('You wrote “' + other.back + '”. That is: ' + ask(other) + '. You know both words; they got swapped.');
    var want = words(c.back);
    if (!other && want.length >= 3) {
      var have = words(info.given), ok = 0;
      want.forEach(function (w) { var i = have.indexOf(w); if (i >= 0) { ok += 1; have.splice(i, 1); } });
      if (ok === want.length && !have.length) lines.push('Every word is right. Only the order is different.');
      else if (ok) lines.push(ok + ' of ' + want.length + ' words are exactly right.');
    }
    var before = Store.get('reviews', []).filter(function (r) { return r.card === c.id && r.rating === 1 && r.given && norm(r.given) === t; }).length;
    if (before) lines.push('You have written this one the same way before (' + (before + 1) + ' times now), so it is worth a slow look.');
    return lines.join('\n');
  }

  // ---------- teaching steps (each one draws into the box and calls done) ----------
  function head(box, title, hr) {
    clear(box);
    var k = el('p', 'kind', title);
    box.appendChild(k);
    if (hr) { var h = el('p', 'from-lesson', hr); h.setAttribute('lang', 'hr'); box.appendChild(h); }
  }
  function croatian(cls, text) { var p = el('p', cls, text); p.setAttribute('lang', 'hr'); return p; }
  function say(text) { Speak.say(text, { rate: Cards.settings().rate }); }
  function speakers(text) {
    var r = el('div', 'row center');
    r.appendChild(button('🔊 Hear it', 'speak', function () { say(text); }));
    r.appendChild(button('🐢 Slower', 'speak', function () { Speak.slow(text, Cards.settings().rate); }));
    return r;
  }

  // Meet a new card before being asked about it.
  function meetStep(box, c, done) {
    var s = sides(c);
    head(box, c.type === 'verb' ? 'New verb form' : c.type === 'fillin' ? 'New pattern' : known(c) ? 'You know this one. Now to write it' : 'New: meet it first', '');
    box.appendChild(el('p', 'from-lesson', Cards.lessonLabel(c)));
    if (c.pic) box.appendChild(el('p', 'pic', c.pic));
    box.appendChild(croatian('prompt', s.hr));
    if (s.en) box.appendChild(el('p', 'meet-en', s.en));
    box.appendChild(speakers(c.speak || s.hr));
    if (c.type === 'verb') {
      var inf = String(c.front).split('+').slice(1).join('+').trim();
      var forms = index.verb[inf] || [];
      if (forms.length > 1) {
        var t = el('table', 'meet-verb');
        forms.forEach(function (f) {
          var tr = el('tr', f.id === c.id ? 'now' : '');
          var a = el('td', '', String(f.front).split('+')[0].trim()), b = el('td', '', f.back);
          a.setAttribute('lang', 'hr'); b.setAttribute('lang', 'hr');
          tr.appendChild(a); tr.appendChild(b); t.appendChild(tr);
        });
        box.appendChild(croatian('meet-inf', inf));
        box.appendChild(t);
      }
    } else if (c.note && c.note !== s.en) box.appendChild(el('p', 'note', c.note));
    var ex = c.type === 'recognition' || c.type === 'production' ? sentenceFor(c, s.hr) : null;
    if (ex) {
      var e = el('div', 'meet-ex');
      e.appendChild(croatian('', ex.front));
      e.appendChild(el('p', 'hint', ex.back));
      box.appendChild(e);
    }
    box.appendChild(el('p', 'hint center', 'Listen, then say it aloud twice. ' + (isTyped(c) ? 'In a moment you will be asked to write it in Croatian.' : 'In a moment you will be asked what it means.')));
    var b2 = button('Got it', 'primary big', done);
    box.appendChild(b2);
    b2.focus();
    if (Cards.settings().autoplay) say(c.speak || s.hr);
  }

  // Put a miss right: write it once while looking at it.
  function copyStep(box, c, done) {
    head(box, 'Put it right', '');
    var full = c.back;
    box.appendChild(el('p', 'meet-en', ask(c)));
    box.appendChild(croatian('prompt', full));
    box.appendChild(speakers(c.speak || full));
    box.appendChild(el('p', 'hint center', 'Now copy it in Croatian: type “' + full + '” in the box. It comes back in a few minutes.'));
    var inp = el('input', 'step-input');
    inp.setAttribute('lang', 'hr');
    ['autocomplete', 'autocapitalize', 'autocorrect'].forEach(function (a) { inp.setAttribute(a, 'off'); });
    inp.spellcheck = false;
    inp.setAttribute('enterkeyhint', 'done');
    inp.setAttribute('aria-label', 'Type the Croatian');
    inp.setAttribute('placeholder', 'Type the Croatian');
    box.appendChild(inp);
    var keys = el('div', 'keys');
    ['č', 'ć', 'š', 'ž', 'đ'].forEach(function (ch) {
      var k = el('button', 'key', ch);
      k.type = 'button';
      k.addEventListener('pointerdown', function (ev) { ev.preventDefault(); put(ch); });
      k.addEventListener('click', function (ev) { if (ev.detail === 0) put(ch); });
      keys.appendChild(k);
    });
    // Same method as the review screen: keeps the iPad keyboard in step.
    function put(ch) {
      inp.focus();
      try { if (document.execCommand('insertText', false, ch)) return; } catch (e) { /* fall back */ }
      inp.value += ch;
    }
    box.appendChild(keys);
    var msg = el('p', 'status', '');
    box.appendChild(msg);
    function check() {
      if (Marking.mark(inp.value, [full]).correct) { done(); return; }
      msg.textContent = norm(inp.value) ? 'Not the same yet. Type the Croatian: “' + full + '”. Compare it letter by letter, č ć š ž đ too.' : 'Type the Croatian “' + full + '” in the box, or tap Skip.';
      msg.className = 'status warn';
      inp.focus();
    }
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); check(); } });
    box.appendChild(button('Next', 'primary big', check));
    var sk = el('div', 'row center');
    sk.appendChild(button('Skip', 'quiet', done));
    box.appendChild(sk);
    inp.focus();
  }

  // Build a sentence from its words. Words the learner wrongly used on this card before are mixed in,
  // but only real words from the course, never a misspelling.
  function tiles(c) {
    var out = String(c.back).split(/\s+/).map(function (w, i) {
      var bare = w.replace(/[^\p{L}\p{N}-]/gu, '');
      return i === 0 && !index.names[bare] ? bare.toLocaleLowerCase('hr') : bare;
    }).filter(Boolean);
    var have = {}, extra = [];
    answersOf(c).forEach(function (a) { words(a).forEach(function (w) { have[w] = true; }); });
    Store.get('reviews', []).forEach(function (r) {
      if (r.card !== c.id || r.rating !== 1) return;
      words(r.given).forEach(function (w) {
        if (w.length > 1 && !have[w] && index.known[w]) { have[w] = true; extra.push(w); }
      });
    });
    return { need: out.length, all: shuffle(out.concat(extra.slice(-2))) };
  }
  function buildStep(box, c, done) {
    var t = tiles(c), chosen = [];
    head(box, 'Build the Croatian sentence', '');
    box.appendChild(el('p', 'prompt build-en', c.type === 'listening' ? '🎧' : ask(c)));
    if (c.type === 'listening') { box.appendChild(speakers(c.speak || c.back)); say(c.speak || c.back); }
    var line = el('div', 'build-line'), pool = el('div', 'row center');
    line.setAttribute('lang', 'hr'); pool.setAttribute('lang', 'hr');
    box.appendChild(line);
    box.appendChild(pool);
    var msg = el('p', 'status', '');
    msg.setAttribute('aria-live', 'polite');
    box.appendChild(msg);
    var foot = el('div', '');
    box.appendChild(foot);
    var tries = 0, over = false, face = 'half';   // face: how close the last try was (Show me counts as half)
    var buttons = t.all.map(function (w) {
      var b = button(w, 'tile', function () { if (over) return; chosen.push(b); draw(); });
      return b;
    });
    var go = button('Check', 'primary big', check);
    foot.appendChild(go);
    var skip = el('div', 'row center');
    skip.appendChild(button('Show me', 'quiet', function () { finish(false); }));
    foot.appendChild(skip);
    function draw() {
      clear(line); clear(pool);
      chosen.forEach(function (b, i) {
        line.appendChild(button(b.textContent, 'tile', function () { if (over) return; chosen.splice(i, 1); msg.textContent = ''; draw(); }));
      });
      buttons.forEach(function (b) { if (chosen.indexOf(b) < 0) pool.appendChild(b); });
      go.disabled = !chosen.length;
    }
    function check() {
      var made = chosen.map(function (b) { return b.textContent; }).join(' ');
      var m = Marking.mark(made, answersOf(c));
      if (m.correct) { finish(true); return; }
      face = Marking.closeness(m);
      tries += 1;
      if (tries >= 2) { finish(false); return; }
      var want = words(c.back), k = 0, got = words(made);
      while (k < got.length && got[k] === want[k]) k += 1;
      msg.className = 'status warn';
      msg.textContent = k ? 'Good up to “' + chosen.slice(0, k).map(function (b) { return b.textContent; }).join(' ') + '”. Change what comes after it.' : 'It starts with another word. Tap a word to take it back.';
    }
    function finish(ok) {
      over = true;
      clear(foot); clear(pool); clear(line);
      msg.className = 'verdict ' + (ok ? 'pass' : '');
      Marking.showResult(msg, ok ? (tries ? 'near' : 'right') : face, ok ? '✓ Correct' : 'It goes like this:');
      foot.appendChild(croatian('answer', c.back));
      foot.appendChild(speakers(c.speak || c.back));
      if (c.note) foot.appendChild(el('p', 'note', c.note));
      foot.appendChild(el('p', 'hint center', 'Say the whole sentence aloud once.'));
      var n = button('Next', 'primary big', done);
      foot.appendChild(n);
      n.focus();
      if (Cards.settings().autoplay) say(c.speak || c.back);
    }
    draw();
  }

  // Two words that were swapped, side by side, then four quick choices between them.
  function contrastStep(box, m, done) {
    var pair = [m.a, m.b];
    head(box, 'Easy to mix up', '');
    var two = el('div', 'versus');
    pair.forEach(function (c) {
      var d = el('div', '');
      if (c.pic) d.appendChild(el('p', 'vs-pic', c.pic));
      d.appendChild(croatian('vs-hr', c.back));
      d.appendChild(el('p', 'hint', ask(c)));
      d.appendChild(button('🔊', 'small-speak', function () { say(c.speak || c.back); }));
      d.lastChild.setAttribute('aria-label', 'Hear ' + c.back);
      two.appendChild(d);
    });
    box.appendChild(two);
    box.appendChild(el('p', 'hint center', 'You swapped these today. Look for one thing that tells them apart, then try.'));
    var go = button('Try it', 'primary big', function () { clear(box); quiz(); });
    box.appendChild(go);
    go.focus();
    var asks = shuffle([0, 1]).concat(shuffle([0, 1])), i = 0;
    function quiz() {
      if (i >= asks.length) { done(); return; }
      var right = asks[i];
      head(box, 'Which one? ' + (i + 1) + ' of ' + asks.length, '');
      box.appendChild(el('p', 'prompt build-en', ask(pair[right])));
      var row = el('div', 'row center'), msg = el('p', 'status', ''), over = false;
      pair.forEach(function (c, k) {
        var b = button(c.back, 'pick', function () {
          if (over) return;
          over = true;
          var ok = k === right;
          row.children[right].classList.add('right');
          if (!ok) b.classList.add('wrong');
          msg.className = 'verdict ' + (ok ? 'pass' : 'fail');
          Marking.showResult(msg, ok ? 'right' : 'off', ok ? '✓ Correct' : '✗ That is: ' + ask(c));
          if (!ok && asks.length < 6) asks.push(right);   // one more go at it
          say(pair[right].speak || pair[right].back);
          i += 1;
          var n = button('Next', 'primary big', quiz);
          box.appendChild(n);
          n.focus();
        });
        b.setAttribute('lang', 'hr');
        row.appendChild(b);
      });
      box.appendChild(row);
      box.appendChild(msg);
    }
  }

  // ---------- the end of a lesson, and the Today screen ----------
  function list(cards) {
    var seen = {}, out = [];
    cards.forEach(function (c) {
      var hr = c.type === 'verb' ? (c.speak || c.back) : sides(c).hr;
      if (!seen[hr]) { seen[hr] = true; out.push(hr); }
    });
    return out;
  }
  function summary() {
    if (!run) return [];
    var out = [];
    if (run.met.length) out.push(['New today', list(run.met.filter(function (c) { return run.served[c.id]; }))]);
    if (run.missed.length) out.push([run.kind === 'look' ? 'Still slippery (they come back in your next lessons)' : 'For the second look later today', list(run.missed)]);
    else out.push(['Nothing missed. Odlično!', []]);
    return out.filter(function (x) { return x[1].length || !x[1].length && /^Nothing/.test(x[0]); });
  }

  function clock(t) { return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function renderHome() {
    var now = Date.now(), p = plan(now);
    var any = p.warm.length + p.recall.length + p.fresh.length > 0;
    $('lesson-start').disabled = !any;
    $('lesson-start').textContent = Cards.today(now).reviews ? '▶ Start the next lesson' : '▶ Start today’s lesson';
    var bits = [];
    if (p.warm.length) bits.push(plural(p.warm.length, 'quick meaning', 'quick meanings'));
    if (p.recall.length) bits.push(p.recall.length + ' to recall');
    if (p.fresh.length) bits.push(p.fresh.length + ' new, taught first');
    var text = any ? 'About ' + p.minutes + ' min: ' + bits.join(', ') + '.' : 'No lesson waiting right now.';
    if (p.later) text += ' ' + (p.later === 1 ? '1 more card is due. It’ll' : p.later + ' more cards are due. They’ll') + ' come up in a later lesson.';
    if (p.behind) {
      text += ' Catching up after missed days: lessons add no new cards until the pile, now about ' + plural(p.behind.lessons, 'lesson', 'lessons') +
        ', is down to about one. ' + (p.behind.share ? 'You have done today’s share. The rest can wait until tomorrow.' :
          'Two lessons a day are enough; the rest can wait.');
    }
    $('lesson-plan').textContent = text;
    var l = lookList(now), n = l.cards.length;
    $('look-start').hidden = !n;
    $('look-start').textContent = '👀 Second look: ' + plural(n, 'word', 'words') + ' from earlier today';
    $('look-hint').textContent = n ? 'A few minutes on what was new or missed. Nothing is saved, so your schedule stays the same.' :
      l.next ? 'A short second look at today’s new and missed words opens at ' + clock(l.next) + '.' : '';
  }

  var api = {
    PLAN: PLAN, start: start, startLook: startLook, next: next, rated: rated, comment: comment,
    progress: progress, summary: summary, renderHome: renderHome, plan: plan, lookList: lookList,
    kind: function () { return run ? run.kind : ''; }, current: function () { return run; }
  };
  return api;
})();
