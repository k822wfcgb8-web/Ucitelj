// cards.js: decks, each card's memory state, today's queue, and the review log.
// Everything is saved on the device straight away, so a session can stop at any point.
// (Phase 2 adds syncing the review log to the private tutor-data repo.)
var Cards = (function () {
  'use strict';

  var DAY_START_HOUR = 4;          // a study day runs from 4 am to 4 am
  var LEARN_AHEAD = 20 * 60 * 1000; // at the end, show learning cards up to 20 min early
  var DEFAULTS = { newPerDay: 10, rate: 1, autoplay: true };

  var deck = null;     // { deck, title, cards: [...] }
  var byId = {};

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
  function loadDeck(d) {
    deck = d;
    byId = {};
    d.cards.forEach(function (c, i) { c.order = i; byId[c.id] = c; });
    return d;
  }
  function card(id) { return byId[id]; }
  function allCards() { return deck ? deck.cards : []; }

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

  // ---------- the queue ----------
  // Due reviews first, then new cards up to the daily limit. Learning cards come back when due.
  function buildQueue(now) {
    var st = states();
    var t = today(now);
    var end = endOfDay(now);
    var reviews = [], learning = [], fresh = [];
    var newLeft = Math.max(0, settings().newPerDay - t.newDone);
    var pairsUsed = {};
    t.pairsSeen.forEach(function (p) { pairsUsed[p] = true; });

    allCards().forEach(function (c) {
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

    allCards().forEach(function (c) {
      if (fresh.length >= newLeft) return;
      var s = st[c.id];
      if (s && s.state !== 'new') return;
      if (c.pair && pairsUsed[c.pair]) return;
      if (c.pair) pairsUsed[c.pair] = true;
      fresh.push(c);
    });
    return { reviews: reviews, learning: learning, fresh: fresh };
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

  function counts(queue) {
    return { learning: queue.learning.length, reviews: queue.reviews.length, fresh: queue.fresh.length };
  }

  // Save a rating: new memory state, today's counters, and a review record (spec 7.2).
  function answer(queue, c, grade, info, now) {
    var all = states();
    var before = all[c.id] || FSRS.newCard();
    var after = FSRS.rate(before, grade, now);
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
      card: c.id, deck: deck.deck, t: now, rating: grade,
      how: info.how,                // 'typed', 'tapped' or 'self' (spoken comes in Phase 4)
      given: info.given || '',      // what was typed or tapped
      correct: info.correct === undefined ? null : info.correct,
      ms: info.ms || 0,             // time spent on the card
      from: before.state, to: after.state, due: after.due
    });
    Store.set('reviews', log);

    // Take it out of the waiting lists; learning cards stay in the learning list.
    queue.reviews = queue.reviews.filter(function (x) { return x.id !== c.id; });
    queue.fresh = queue.fresh.filter(function (x) { return x.id !== c.id; });
    queue.learning = queue.learning.filter(function (x) { return x.id !== c.id; });
    if (after.state === 'learning' || after.state === 'relearning') queue.learning.push(c);
    return after;
  }

  // Numbers for the home screen.
  function overview(now) {
    var st = states();
    var n = { total: 0, fresh: 0, learning: 0, review: 0, dueTomorrow: 0 };
    var end = endOfDay(now), end2 = end + FSRS.DAY;
    allCards().forEach(function (c) {
      var s = st[c.id];
      n.total += 1;
      if (!s || s.state === 'new') n.fresh += 1;
      else if (s.state === 'review') { n.review += 1; if (s.due >= end && s.due < end2) n.dueTomorrow += 1; }
      else n.learning += 1;
    });
    return n;
  }

  // Start the sample deck again from scratch (only this deck's cards).
  function resetDeck() {
    var all = states();
    allCards().forEach(function (c) { delete all[c.id]; });
    Store.set('cardstate', all);
    Store.remove('today');
    var log = Store.get('reviews', []).filter(function (r) { return r.deck !== deck.deck; });
    Store.set('reviews', log);
  }

  return {
    settings: settings, saveSetting: saveSetting,
    loadDeck: loadDeck, card: card, allCards: allCards, deck: function () { return deck; },
    stateOf: stateOf, today: today, buildQueue: buildQueue, next: next, counts: counts,
    answer: answer, overview: overview, resetDeck: resetDeck, endOfDay: endOfDay
  };
})();
