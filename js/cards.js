// cards.js: decks, each card's memory state, today's queue, and the review log.
// Everything is saved on the device straight away, so a session can stop at any point.
// Several decks can be loaded at once. Which cards are studied is decided by two rules the app sets:
// inPool (approved, or the sample deck) and unlocked (lesson and CSOB week reached).
// The review log is synced through tutor-data by library.js, and card states can be rebuilt from it.
var Cards = (function () {
  'use strict';

  var DAY_START_HOUR = 4;          // a study day runs from 4 am to 4 am
  var LEARN_AHEAD = 20 * 60 * 1000; // at the end, show learning cards up to 20 min early
  var DEFAULTS = { newPerDay: 10, rate: 1, autoplay: true, sample: false, aloud: false, listSlow: false, typo: true };

  var decks = [];      // [{ deck, title, cards: [...] }]
  var byId = {};
  var rules = {
    inPool: function () { return true; },
    unlocked: function () { return true; },
    device: ''
  };

  // ---------- settings ----------
  function settings() {
    var s = Store.get('settings', {});
    var out = {};
    for (var k in DEFAULTS) out[k] = s[k] === undefined ? DEFAULTS[k] : s[k];
    return out;
  }
  function saveSetting(key, value) {
    var s = Store.get('settings', {});
    s[key] = value;
    Store.set('settings', s);
  }

  // ---------- days ----------
  function dayStart(t) {
    var d = new Date(t);
    if (d.getHours() < DAY_START_HOUR) d.setDate(d.getDate() - 1);
    d.setHours(DAY_START_HOUR, 0, 0, 0);
    return d.getTime();
  }
  function dayKey(t) {
    var d = new Date(dayStart(t));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function endOfDay(t) {
    var d = new Date(dayStart(t));
    d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  // ---------- decks ----------
  function loadDecks(list, r) {
    decks = list;
    byId = {};
    var n = 0;
    list.forEach(function (d) {
      d.cards.forEach(function (c) { c.order = n++; c._deck = d.deck; byId[c.id] = c; });
    });
    if (r) for (var k in r) rules[k] = r[k];
    Topics.label(list.reduce(function (all, d) { return all.concat(d.cards); }, []));
  }
  function card(id) { return byId[id]; }
  function deckCards(id) {
    var d = decks.filter(function (x) { return x.deck === id; })[0];
    return d ? d.cards : [];
  }
  // Every approved card (used for the wrong choices on meaning cards too).
  function allCards() {
    var out = [];
    decks.forEach(function (d) { d.cards.forEach(function (c) { if (rules.inPool(c)) out.push(c); }); });
    return out;
  }
  // The approved cards the learner has reached.
  function studyCards() { return allCards().filter(function (c) { return rules.unlocked(c); }); }
  function poolDecks() {
    return decks.filter(function (d) { return d.cards.some(function (c) { return rules.inPool(c); }); });
  }

  // ---------- memory states ----------
  function states() { return Store.get('cardstate', {}); }
  function stateOf(id) { return states()[id] || FSRS.newCard(); }

  // Today's counters: new cards started, and which linked pairs were seen (to space them apart).
  function today(now) {
    var t = Store.get('today', null);
    var key = dayKey(now);
    if (!t || t.day !== key) t = { day: key, newDone: 0, pairsSeen: [], reviews: 0, correct: 0 };
    return t;
  }

  // "Study more": extra new cards for today only.
  function extraToday(now) {
    var e = Store.get('extra', null);
    return e && e.day === dayKey(now) ? e.n : 0;
  }
  // Always opens n more new cards from where today's count stands. New cards started on
  // other devices count toward today's total, so start from that total, not from this device's extras.
  function addExtra(n, now) {
    var base = Math.max(extraToday(now), today(now).newDone - settings().newPerDay);
    Store.set('extra', { day: dayKey(now), n: base + n });
  }
  // New cards that could still come today: unlocked, never started, and not the other side
  // of a word already seen today (those wait until tomorrow).
  function availableNew(now) { return buildQueue(now, true).fresh.length; }
  // Unlocked cards never started.
  function notStarted() {
    var st = states();
    return studyCards().filter(function (c) { var s = st[c.id]; return !s || s.state === 'new'; }).length;
  }

  // ---------- the queue ----------
  // Due reviews first, then new cards up to the daily limit. Learning cards come back when due.
  // noLimit: ignore the daily new limit (used to count the new cards that could come today).
  function buildQueue(now, noLimit) {
    var st = states();
    var t = today(now);
    var end = endOfDay(now);
    var reviews = [], learning = [], fresh = [];
    var newLeft = noLimit ? Infinity : Math.max(0, settings().newPerDay + extraToday(now) - t.newDone);
    var pairsUsed = {};
    t.pairsSeen.forEach(function (p) { pairsUsed[p] = true; });

    var pool = studyCards();
    pool.forEach(function (c) {
      var s = st[c.id];
      if (!s || s.state === 'new') return;
      if (s.state === 'learning' || s.state === 'relearning') learning.push(c);
      else if (s.due < end) {
        // A linked card already seen today waits until tomorrow.
        if (c.pair && pairsUsed[c.pair] && dayKey(s.last) !== t.day) return;
        reviews.push(c);
      }
    });
    reviews.sort(function (a, b) { return st[a.id].due - st[b.id].due; });
    // If both cards of a pair are due, only the first comes today.
    reviews = reviews.filter(function (c) {
      if (!c.pair) return true;
      if (pairsUsed[c.pair] === 'review') return false;
      if (!pairsUsed[c.pair]) pairsUsed[c.pair] = 'review';
      return true;
    });

    // New cards come lesson by lesson across all decks: every 1.1.1 card before any 1.1.2 card,
    // and so on. Within a lesson the subjects take turns (2.1.0), so ten new cards are not ten colours.
    newOrder(pool).forEach(function (c) {
      var s = st[c.id];
      if (s && s.state !== 'new') return;
      if (c.pair && pairsUsed[c.pair]) return;
      if (c.pair) pairsUsed[c.pair] = true;
      fresh.push(c);
    });
    fresh = mixLessons(fresh).slice(0, newLeft);
    return { reviews: reviews, learning: learning, fresh: fresh };
  }

  function lessonKey(l) {
    return String(l || '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
  }
  function deckRank(id) { return /^tl-/.test(id) ? 0 : id === 'verbs' ? 1 : id === 'csob' ? 2 : 3; }
  function newOrder(pool) {
    return pool.slice().sort(function (a, b) {
      var ka = lessonKey(a.lesson), kb = lessonKey(b.lesson);
      for (var i = 0; i < Math.max(ka.length, kb.length); i++) {
        var d = (ka[i] || 0) - (kb[i] || 0);
        if (d) return d;
      }
      return (deckRank(a._deck) - deckRank(b._deck)) || (a.order - b.order);
    });
  }

  // New cards in lesson order, with the subjects of each lesson taking turns.
  function mixLessons(list) {
    var out = [], i = 0;
    while (i < list.length) {
      var lesson = String(list[i].lesson), part = [];
      while (i < list.length && String(list[i].lesson) === lesson) part.push(list[i++]);
      out = out.concat(verbOrder(Topics.inTurn(part)));
    }
    return out;
  }
  // The new cards of one verb (2.2.0): the verb itself first, then its other cards in a mixed order.
  // The places in the line stay as they are. The mix is worked out from the card ids, not by chance,
  // so every device offers the same new cards.
  function verbOrder(list) {
    var at = {}, out = list.slice();
    list.forEach(function (c, i) {
      var v = Verbs.of(c);
      if (v) (at[v.inf] = at[v.inf] || []).push(i);
    });
    Object.keys(at).forEach(function (inf) {
      function rank(c) { return c.type === 'recognition' && c.front === inf ? -1 : scramble(c.id); }
      at[inf].map(function (i) { return list[i]; }).sort(function (a, b) { return rank(a) - rank(b) || a.order - b.order; })
        .forEach(function (c, k) { out[at[inf][k]] = c; });
    });
    return out;
  }
  function scramble(id) {
    var h = 2166136261;
    for (var i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    return (h ^ (h >>> 13)) >>> 0;
  }

  // Where new cards are coming from now: the lesson of the next unseen card,
  // and how many unseen cards that lesson still has open. Null when none are left.
  function nextNew() {
    var st = states();
    var fresh = studyCards().filter(function (c) { var s = st[c.id]; return !s || s.state === 'new'; });
    if (!fresh.length) return null;
    var first = newOrder(fresh)[0];
    var left = fresh.filter(function (c) { return String(c.lesson) === String(first.lesson); }).length;
    return { lesson: first.lesson, left: left };
  }

  // Pick the next card. Returns { card, kind } or { done: true, nextAt }.
  function next(queue, now, skipId) {
    var st = states();
    var lrn = queue.learning.filter(function (c) { return st[c.id] && (st[c.id].state === 'learning' || st[c.id].state === 'relearning'); });
    queue.learning = lrn;
    lrn.sort(function (a, b) { return st[a.id].due - st[b.id].due; });
    var dueL = lrn.filter(function (c) { return st[c.id].due <= now && c.id !== skipId; });
    if (dueL.length) return { card: dueL[0], kind: 'learning' };
    if (queue.reviews.length) return { card: queue.reviews[0], kind: 'review' };
    if (queue.fresh.length) return { card: queue.fresh[0], kind: 'new' };
    var soon = lrn.filter(function (c) { return st[c.id].due <= now + LEARN_AHEAD; });
    if (soon.length) {
      var pick = soon.find(function (c) { return c.id !== skipId; }) || soon[0];
      return { card: pick, kind: 'learning' };
    }
    return { done: true, nextAt: lrn.length ? st[lrn[0].id].due : null };
  }

  // A practice session for a filter (spec 3.4: by unit, verbs only, class cards only, problem words only).
  // Cards of the filter that are due come first; then, up to the limit, other cards of the filter
  // that have been started, soonest due first ("practice ahead"). No new cards: those come in the
  // normal review, lesson by lesson. Answers are rated and scheduled as usual.
  function practiceQueue(match, now, limit) {
    var st = states();
    var end = endOfDay(now);
    var started = studyCards().filter(function (c) { var s = st[c.id]; return s && s.state !== 'new' && match(c, s); });
    started.sort(function (a, b) { return st[a.id].due - st[b.id].due; });
    var due = started.filter(function (c) { return st[c.id].due < end; });
    var rest = started.filter(function (c) { return st[c.id].due >= end; });
    var pick = Topics.mix(due).concat(Topics.mix(rest.slice(0, Math.max(0, (limit || 20) - due.length))));
    return { reviews: pick, learning: [], fresh: [], practice: true, dueCount: due.length };
  }

  // "Go over today's cards again" (0.4.11): every card answered since the day began, on any
  // synced device, in a fresh order. A dry run: answers are not saved, so the memory
  // schedule (FSRS) is untouched. Cards still being learned are left out; they come back
  // in the normal review today anyway.
  function todayQueue(now) {
    var from = dayStart(now), st = states(), seen = {}, pick = [];
    Store.get('reviews', []).forEach(function (r) {
      if (r.t < from || seen[r.card]) return;
      seen[r.card] = true;
      var c = byId[r.card], s = st[r.card];
      if (c && s && s.state === 'review') pick.push(c);
    });
    return { reviews: Topics.mix(pick), learning: [], fresh: [], practice: true, dry: true };
  }

  function counts(queue) {
    return { learning: queue.learning.length, reviews: queue.reviews.length, fresh: queue.fresh.length };
  }

  // Save a rating: new memory state, today's counters, and a review record (spec 7.2).
  // How hard to hold on to a card (spec 4.3, rev 4.5): earlier Tako Lako lessons are the
  // foundation, so they aim for a higher chance of remembering and come back sooner.
  // Unit 1 aims for 95%, falling by 1% a unit to the normal 90% from Unit 6.
  // A problem word (forgotten twice or more) aims 2% higher still, up to 97%.
  // It depends only on the card and its own history, so every device works it out the same.
  function aimFor(c, st) {
    var unit = c && c.lesson ? parseInt(String(c.lesson).split('.')[0], 10) : 0;
    var aim = unit >= 1 ? Math.max(0.90, 0.96 - unit * 0.01) : 0.90;
    if (st && st.lapses >= 2) aim += 0.02;
    return Math.min(0.97, Math.round(aim * 100) / 100);
  }
  function lessonLabel(c) {
    if (!c || !c.lesson) return '';
    var t = 'Tako Lako ' + c.lesson;
    var m = /CSOB week (\d+)/.exec(c.source || '');
    if (m) t += ' · CSOB week ' + m[1];
    return t;
  }

  function answer(queue, c, grade, info, now) {
    var all = states();
    var before = all[c.id] || FSRS.newCard();
    var after = FSRS.rate(before, grade, now, aimFor(c, before));
    all[c.id] = after;
    Store.set('cardstate', all);

    var t = today(now);
    if (before.state === 'new') t.newDone += 1;
    if (c.pair && t.pairsSeen.indexOf(c.pair) < 0) t.pairsSeen.push(c.pair);
    t.reviews += 1;
    if (grade > FSRS.AGAIN) t.correct += 1;
    Store.set('today', t);

    var log = Store.get('reviews', []);
    log.push({
      card: c.id, deck: c._deck, t: now, rating: grade, dev: rules.device, up: false,
      how: info.how,                // 'typed', 'tapped' or 'spoken' (Say it aloud, spec 4.10)
      given: info.given || '',      // what was typed or tapped
      correct: info.correct === undefined ? null : info.correct,
      ms: info.ms || 0,             // time spent on the card
      from: before.state, to: after.state, due: after.due
    });
    // 'forgot' = "I don't remember", 'unknown' = "I don't know" (rev 4.9). Both are rated Again.
    if (info.miss) log[log.length - 1].miss = info.miss;
    // Spoken answers keep everything Safari heard (spec 7.2), for a later speech lab.
    if (info.heard && info.heard.length) log[log.length - 1].heard = info.heard.slice(0, 5);
    // Marked after a "Look again" nudge (1.8.0), so it can be seen later how often it helps.
    if (info.looked) log[log.length - 1].looked = true;
    // Answered inside a lesson (1.4.0), not in extra practice or the plain review used before 2.0.0.
    if (info.mode) log[log.length - 1].mode = info.mode;
    Store.putAside(log[log.length - 1]);
    Store.set('reviews', log);

    // Take it out of the waiting lists; learning cards stay in the learning list.
    queue.reviews = queue.reviews.filter(function (x) { return x.id !== c.id; });
    queue.fresh = queue.fresh.filter(function (x) { return x.id !== c.id; });
    queue.learning = queue.learning.filter(function (x) { return x.id !== c.id; });
    if (after.state === 'learning' || after.state === 'relearning') queue.learning.push(c);
    return after;
  }

  // Numbers for the home screen, for one deck (or all decks).
  function overview(now, deckId) {
    var st = states();
    var n = { total: 0, fresh: 0, learning: 0, review: 0, dueTomorrow: 0, locked: 0 };
    var end = endOfDay(now), end2 = end + FSRS.DAY;
    allCards().forEach(function (c) {
      if (deckId && c._deck !== deckId) return;
      if (!rules.unlocked(c)) { n.locked += 1; return; }
      var s = st[c.id];
      n.total += 1;
      if (!s || s.state === 'new') n.fresh += 1;
      else if (s.state === 'review') { n.review += 1; if (s.due >= end && s.due < end2) n.dueTomorrow += 1; }
      else n.learning += 1;
    });
    return n;
  }

  // Start the sample deck again from scratch (only that deck's cards; it is never synced).
  function resetDeck(id) {
    var log = Store.get('reviews', []).filter(function (r) { return r.deck !== id; });
    Store.set('reviews', log);
    rebuild();
  }

  // ---------- sync support ----------
  // Add answers from other devices. Returns true if anything was new.
  function mergeRecords(records) {
    var log = Store.get('reviews', []);
    var have = {};
    log.forEach(function (r) { have[r.card + '|' + r.t] = true; });
    var added = 0;
    records.forEach(function (r) {
      if (!r || typeof r.card !== 'string' || typeof r.t !== 'number' || !(r.rating >= 1 && r.rating <= 4)) return;
      var k = r.card + '|' + r.t;
      if (have[k]) return;
      have[k] = true;
      var o = {};
      for (var x in r) o[x] = r[x];
      o.up = true;
      log.push(o);
      added += 1;
    });
    if (added) {
      log.sort(function (a, b) { return a.t - b.t; });
      Store.set('reviews', log);
    }
    return added > 0;
  }

  // Work out every card's memory state again by replaying all answers in time order,
  // and today's counters from today's answers. Every device gets the same result.
  function rebuild() {
    var log = Store.get('reviews', []).slice().sort(function (a, b) { return a.t - b.t; });
    var all = {};
    var now = Date.now();
    var key = dayKey(now);
    var t = { day: key, newDone: 0, pairsSeen: [], reviews: 0, correct: 0 };
    log.forEach(function (r) {
      var before = all[r.card] || FSRS.newCard();
      all[r.card] = FSRS.rate(before, r.rating, r.t, aimFor(byId[r.card], before));
      if (dayKey(r.t) === key) {
        if (before.state === 'new') t.newDone += 1;
        t.reviews += 1;
        if (r.rating > FSRS.AGAIN) t.correct += 1;
        var c = byId[r.card];
        if (c && c.pair && t.pairsSeen.indexOf(c.pair) < 0) t.pairsSeen.push(c.pair);
      }
    });
    Store.set('cardstate', all);
    Store.set('today', t);
  }

  return {
    settings: settings, saveSetting: saveSetting, aimFor: aimFor, lessonLabel: lessonLabel, nextNew: nextNew, availableNew: availableNew,
    loadDecks: loadDecks, card: card, allCards: allCards, studyCards: studyCards, deckCards: deckCards,
    poolDecks: poolDecks, stateOf: stateOf, today: today, buildQueue: buildQueue, next: next, counts: counts,
    answer: answer, overview: overview, practiceQueue: practiceQueue, todayQueue: todayQueue, dayKey: dayKey, dayStart: dayStart, states: states, resetDeck: resetDeck, endOfDay: endOfDay,
    extraToday: extraToday, addExtra: addExtra, notStarted: notStarted,
    mergeRecords: mergeRecords, rebuild: rebuild
  };
})();
