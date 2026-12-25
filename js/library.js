// library.js: the decks from the private tutor-data repo, which cards are approved,
// how far the learner has got (lesson and CSOB week), and syncing with tutor-data.
//
// Devices never edit a shared file (spec 6.1). Each device only adds new files:
//   reviews/<year-month>/<device>-<time>.json   the answers from one session
//   events/<year-month>/<device>-<time>.json    approvals and "where I am" changes
// Every device reads every file and rebuilds the same card states from them.
// Decks are read from decks/*.json; this app never writes them.
var Library = (function () {
  'use strict';

  // ---------- this device ----------
  function guessDevice() {
    var ua = navigator.userAgent || '';
    if (/iPhone/.test(ua)) return 'iphone';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ipad';
    return 'mac';
  }
  // A short name plus four random letters, so the Mac's Safari tab and its Dock app
  // (which keep separate storage) never write a file with the same name.
  function deviceId() {
    var id = Store.get('deviceId', '');
    if (!id) {
      var name = String(Store.get('deviceName', '') || guessDevice()).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'device';
      id = name + '-' + Math.random().toString(36).slice(2, 6);
      Store.set('deviceId', id);
    }
    return id;
  }

  // ---------- decks ----------
  function decks() { return Store.get('decks', {}); }
  // Each deck as downloaded, with the learner's own edits made on the approval screen laid
  // over it (spec 5.2). The deck file itself is never changed by the app; edits are listed
  // for the next deck review on the Mac.
  function deckList() {
    var d = decks();
    var ed = Store.get('edits', {});
    return Object.keys(d).sort().map(function (k) {
      var deck = d[k];
      var mine = ed[k];
      if (!mine) return deck;
      var copy = {};
      for (var f in deck) copy[f] = deck[f];
      copy.cards = deck.cards.map(function (c) {
        var e = mine[c.id];
        if (!e) return c;
        var o = {};
        for (var x in c) o[x] = c[x];
        EDITABLE.forEach(function (x) { if (e[x] !== undefined) o[x] = e[x]; });
        o._edited = true;
        return o;
      });
      return copy;
    });
  }
  var EDITABLE = ['front', 'back', 'alt', 'note', 'hint', 'speak', 'example', 'pic'];
  function editCard(deckId, cardId, fields) {
    var e = { kind: 'edit', deck: deckId, card: cardId, fields: fields, t: Date.now(), dev: deviceId() };
    applyEdit(e);
    queueEvent(e);
  }
  function applyEdit(e) {
    if (!e.deck || !e.card || !e.fields) return;
    var all = Store.get('edits', {});
    var d = all[e.deck] || {};
    var cur = d[e.card] || {};
    if (e.t && cur._t && cur._t > e.t) return;   // a newer edit already won
    EDITABLE.forEach(function (x) { if (e.fields[x] !== undefined) cur[x] = e.fields[x]; });
    cur._t = e.t || Date.now();
    d[e.card] = cur;
    all[e.deck] = d;
    Store.set('edits', all);
  }
  function edits() { return Store.get('edits', {}); }

  // Other modules (tutor.js) keep their own lists in the same event files:
  // onEvent(kind, fn) is called for every event of that kind, from this device or another.
  var handlers = {};
  function onEvent(kind, fn) { handlers[kind] = fn; }
  function addEvent(e) {
    e.t = e.t || Date.now();
    e.dev = e.dev || deviceId();
    queueEvent(e);
    return e;
  }
  function validDeck(d) {
    return d && typeof d.deck === 'string' && /^[a-z0-9-]+$/.test(d.deck) && d.deck !== 'sample' && Array.isArray(d.cards);
  }

  // ---------- approvals ----------
  // approvals[deck] = { version, ok: [card ids], held: [card ids] }
  // Kept in memory as well: the review queue asks about every card, and reading the saved
  // copy each time made big decks slow (0.4.2).
  var apCache = null, okSet = null;
  function approvals() {
    if (!apCache) apCache = Store.get('approvals', {});
    return apCache;
  }
  // Another tab changed the saved lists: read them afresh.
  function forget() { apCache = null; okSet = null; studyCache = undefined; }
  function saveApprovals(all) {
    Store.set('approvals', all);
    apCache = all;
    okSet = null;
  }
  function isApproved(c) {
    if (!okSet) {
      okSet = {};
      var all = approvals();
      for (var d in all) all[d].ok.forEach(function (id) { okSet[d + '\u0001' + id] = true; });
    }
    return !!okSet[c._deck + '\u0001' + c.id];
  }
  // Cards in a deck that have not been approved or held back yet.
  function pending(d) {
    var a = approvals()[d.deck] || { ok: [], held: [] };
    return d.cards.filter(function (c) { return a.ok.indexOf(c.id) < 0 && a.held.indexOf(c.id) < 0; });
  }
  function pendingDecks() {
    return deckList().filter(function (d) { return pending(d).length > 0 || changed(d).length > 0; });
  }

  // ---------- which cards need a look (spec 5.2, rev 4.14) ----------
  // A short fingerprint of what a card asks and accepts, taken from the deck file as downloaded
  // (not the learner's own edits). It is saved when a card is approved, so a later deck version
  // that changes an approved card can show it again.
  function sig(c) {
    var t = [c.type, c.front, c.back, (c.alt || []).join('|'), c.pic || '', c.example || ''].join('\u0001');
    var h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function rawCards(deckId) {
    var d = decks()[deckId];
    return d && Array.isArray(d.cards) ? d.cards : [];
  }
  // Approved cards whose text changed in a newer deck version (shown with the learner's edits laid over).
  function changed(d) {
    var a = approvals()[d.deck];
    if (!a || !a.sig) return [];
    var now = {};
    rawCards(d.deck).forEach(function (c) { now[c.id] = sig(c); });
    return d.cards.filter(function (c) {
      return a.ok.indexOf(c.id) >= 0 && a.sig[c.id] && now[c.id] && a.sig[c.id] !== now[c.id];
    });
  }
  // The Croatian a card is about.
  function croatian(c) {
    if (c.type === 'recognition' || c.type === 'listening') return c.front;
    if (c.type === 'fillin') return c.example || c.back;
    return c.back;
  }
  function norm(x) { return ' ' + String(x || '').toLocaleLowerCase('hr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '; }
  // The Croatian quoted in the deck's notes: text in quotes or brackets. The notes are in
  // English, so plain words in them (most, luka) must not count as Croatian.
  function quoted(note) {
    var out = [], re = /'([^']+)'|"([^"]+)"|‘([^’]+)’|“([^”]+)”|\(([^)]+)\)/g, m;
    while ((m = re.exec(String(note || '')))) out.push(norm(m[1] || m[2] || m[3] || m[4] || m[5]));
    return out;
  }
  // New cards that need the learner's eye: the deck marks them (check: "why"), or their
  // Croatian is quoted in one of the deck's "Claude was not sure about" notes.
  function flagged(d, cards) {
    var notes = [];
    (d.unsure || []).forEach(function (n) { notes = notes.concat(quoted(n)); });
    return cards.filter(function (c) {
      if (c.check) return true;
      var hr = norm(croatian(c));
      if (hr.trim().length < 4) return false;
      return notes.some(function (n) { return n.indexOf(hr) >= 0; });
    });
  }
  function held(d) {
    var a = approvals()[d.deck];
    return a ? a.held.slice() : [];
  }
  function applyApproval(all, e) {
    var a = all[e.deck] || { version: 0, ok: [], held: [] };
    (e.ok || []).forEach(function (id) {
      if (a.ok.indexOf(id) < 0) a.ok.push(id);
      a.held = a.held.filter(function (x) { return x !== id; });
    });
    (e.held || []).forEach(function (id) {
      if (a.held.indexOf(id) < 0) a.held.push(id);
      a.ok = a.ok.filter(function (x) { return x !== id; });
    });
    a.version = Math.max(a.version || 0, e.version || 0);
    if (e.sigs) { a.sig = a.sig || {}; for (var k in e.sigs) a.sig[k] = e.sigs[k]; }
    all[e.deck] = a;
  }
  // okIds are saved with their fingerprints, and so are earlier approved cards that have none yet
  // (approved before version 0.4.2), so later changes to any of them show up.
  function approve(deckId, version, okIds, heldIds) {
    var before = approvals()[deckId] || { ok: [], sig: {} };
    var known = before.sig || {};
    var want = {};
    okIds.forEach(function (id) { want[id] = true; });
    before.ok.forEach(function (id) { if (!known[id]) want[id] = true; });
    (heldIds || []).forEach(function (id) { delete want[id]; });
    var sigs = {};
    rawCards(deckId).forEach(function (c) { if (want[c.id]) sigs[c.id] = sig(c); });
    var e = { kind: 'approve', deck: deckId, version: version, ok: okIds, held: heldIds, sigs: sigs, t: Date.now(), dev: deviceId() };
    var all = approvals();
    applyApproval(all, e);
    saveApprovals(all);
    queueEvent(e);
  }

  // ---------- where the learner is ----------
  var studyCache;
  function study() {
    if (studyCache === undefined) studyCache = Store.get('study', null);
    // No lesson set yet: start at the first lesson of the decks (worked out once, not per card).
    if (!studyCache) studyCache = { lesson: firstLesson(), csob: 0, t: 0, guess: true };
    return studyCache;
  }
  function firstLesson() {
    var l = lessons();
    return l.length ? l[0].id : '1.1.1';
  }
  function setStudy(lesson, csob) {
    var s = { lesson: lesson, csob: csob, t: Date.now() };
    Store.set('study', s);
    studyCache = s;
    queueEvent({ kind: 'study', lesson: lesson, csob: csob, t: s.t, dev: deviceId() });
  }
  // Travel phrases switch (spec 3.4, rev 4.15): travel cards (travel: true) normally open at their
  // Tako Lako lesson; switched on, they all open now. Synced to every device as an event.
  function travelOn() { return !!Store.get('travel', { on: false, t: 0 }).on; }
  function setTravel(on) {
    var t = Date.now();
    Store.set('travel', { on: !!on, t: t });
    queueEvent({ kind: 'travel', on: !!on, t: t, dev: deviceId() });
  }
  // Every lesson named in the decks, in course order.
  function lessons() {
    var seen = {}, out = [];
    deckList().forEach(function (d) {
      (d.lessons || []).forEach(function (l) {
        if (l && l.id && !seen[l.id]) { seen[l.id] = true; out.push({ id: String(l.id), title: String(l.title || '') }); }
      });
    });
    return out.sort(function (a, b) { return compareLessons(a.id, b.id); });
  }
  // "1.1.2" < "1.1.10" < "1.2.1"
  function compareLessons(a, b) {
    var x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var p = x[i] || 0, q = y[i] || 0;
      if (p !== q) return p - q;
    }
    return 0;
  }
  // Is a card open yet? Tako Lako lesson reached, CSOB week reached, and T1 only (T2/T3 come in Phase 4).
  function unlocked(c) {
    var s = study();
    if (c.tier && c.tier !== 'T1') return false;
    if (c.travel === true && travelOn()) return true;
    if (c.lesson && compareLessons(c.lesson, s.lesson) > 0) return false;
    // CSOB cards follow Tako Lako (rev 4.4): no separate CSOB week check.
    if (c.tier && c.tier !== 'T1') return false;
    return true;
  }

  // ---------- events waiting to be uploaded ----------
  function queueEvent(e) {
    var q = Store.get('events.pending', []);
    q.push(e);
    Store.set('events.pending', q);
  }
  function applyEvents(list) {
    var all = approvals();
    var s = Store.get('study', null);
    list.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (e) {
      if (e.kind === 'approve' && e.deck) applyApproval(all, e);
      else if (e.kind === 'study' && e.lesson && (!s || e.t > s.t)) s = { lesson: e.lesson, csob: e.csob || 0, t: e.t };
      else if (e.kind === 'edit') applyEdit(e);
      else if (e.kind === 'travel') { if (e.t > Store.get('travel', { on: false, t: 0 }).t) Store.set('travel', { on: !!e.on, t: e.t }); }
      else if (handlers[e.kind]) { try { handlers[e.kind](e, false); } catch (err) { /* skip a bad event */ } }
    });
    saveApprovals(all);
    if (s) { Store.set('study', s); studyCache = s; }
  }

  // ---------- sync ----------
  function stamp(t) { return new Date(t).toISOString().replace(/[:.]/g, '-'); }
  function month(t) { return new Date(t).toISOString().slice(0, 7); }

  function status() { return Store.get('sync.status', { at: 0, ok: null, text: '' }); }
  function setStatus(ok, text) { Store.set('sync.status', { at: Date.now(), ok: ok, text: text }); }

  function noteExpiry(r) {
    if (r && r.tokenExpires) Store.set('github.expires', r.tokenExpires);
  }
  // Days until the token runs out, or null if GitHub did not say.
  function tokenDaysLeft() {
    var e = Store.get('github.expires', '');
    if (!e) return null;
    var t = Date.parse(String(e).replace(' UTC', 'Z').replace(' ', 'T'));
    if (isNaN(t)) return null;
    return Math.floor((t - Date.now()) / 86400000);
  }

  var running = null;

  // Upload this device's new answers and events, then (unless uploadOnly) fetch the decks
  // and everyone else's files. Resolves with { ok, text, changed }.
  function sync(opts) {
    opts = opts || {};
    if (running) return running;
    if (!Sync.configured()) return Promise.resolve({ ok: false, text: 'Not connected to tutor-data yet.' });
    if (!navigator.onLine) return Promise.resolve({ ok: false, text: 'Offline: your answers are kept and will sync later.' });
    var cfg = Sync.config();
    var seen = Store.get('sync.seen', []);
    var seenSet = {};
    seen.forEach(function (p) { seenSet[p] = true; });
    var dev = deviceId();
    var got = { reviews: 0, events: 0, sent: 0 };
    var changed = false;

    function fail(r) { var e = new Error(Sync.explain(r.status, r.message)); e.sync = true; throw e; }
    function remember(p) { if (!seenSet[p]) { seenSet[p] = true; seen.push(p); } }

    var chain = Promise.resolve();

    // 1. events (approvals, lesson changes)
    chain = chain.then(function () {
      var q = Store.get('events.pending', []);
      if (!q.length) return;
      var t = Date.now();
      var path = 'events/' + month(t) + '/' + dev + '-' + stamp(t) + '.json';
      return Sync.writeFile(cfg, path, JSON.stringify({ device: dev, events: q }, null, 1), 'Učitelj: events from ' + dev).then(function (r) {
        noteExpiry(r);
        if (!r.ok) fail(r);
        // Only drop the events we sent (more may have been added meanwhile).
        Store.set('events.pending', Store.get('events.pending', []).slice(q.length));
        remember(path);
      });
    });

    // 2. this device's answers (the sample deck stays on the device)
    chain = chain.then(function () {
      var log = Store.get('reviews', []);
      var out = log.filter(function (r) { return r.up === false && r.deck !== 'sample'; });
      if (!out.length) return;
      var t = Date.now();
      var path = 'reviews/' + month(t) + '/' + dev + '-' + stamp(t) + '.json';
      var records = out.map(function (r) {
        var o = {};
        for (var k in r) if (k !== 'up') o[k] = r[k];
        return o;
      });
      return Sync.writeFile(cfg, path, JSON.stringify({ device: dev, records: records }, null, 0), 'Učitelj: ' + records.length + ' answers from ' + dev).then(function (r) {
        noteExpiry(r);
        if (!r.ok) fail(r);
        var sent = {};
        out.forEach(function (x) { sent[x.card + '|' + x.t] = true; });
        var now = Store.get('reviews', []);
        now.forEach(function (x) { if (sent[x.card + '|' + x.t]) x.up = true; });
        Store.set('reviews', now);
        got.sent = records.length;
        remember(path);
      });
    });

    if (!opts.uploadOnly) {
      // 3. decks
      chain = chain.then(function () {
        return Sync.listDir(cfg, 'decks').then(function (r) {
          noteExpiry(r);
          if (!r.ok) fail(r);
          var files = r.items.filter(function (x) { return x.type === 'file' && /\.json$/i.test(x.name); });
          var fresh = {};
          return files.reduce(function (p, f) {
            return p.then(function () {
              return Sync.readFile(cfg, f.path).then(function (rf) {
                if (!rf.ok) fail(rf);
                var d;
                try { d = JSON.parse(rf.text); } catch (e) { throw new Error('The deck file ' + f.name + ' is not valid JSON.'); }
                if (!validDeck(d)) throw new Error('The deck file ' + f.name + ' is missing its deck name or cards.');
                fresh[d.deck] = d;
              });
            });
          }, Promise.resolve()).then(function () {
            if (JSON.stringify(fresh) !== JSON.stringify(decks())) changed = true;
            Store.set('decks', fresh);
          });
        });
      });

      // 4. everyone's events and answers that this device has not read yet
      ['events', 'reviews'].forEach(function (top) {
        chain = chain.then(function () {
          return Sync.listDir(cfg, top).then(function (r) {
            if (!r.ok) fail(r);
            var months = r.items.filter(function (x) { return x.type === 'dir'; }).map(function (x) { return x.path; }).sort();
            return months.reduce(function (p, m) {
              return p.then(function () {
                return Sync.listDir(cfg, m).then(function (rm) {
                  if (!rm.ok) fail(rm);
                  var todo = rm.items.filter(function (x) { return x.type === 'file' && /\.json$/.test(x.name) && !seenSet[x.path]; });
                  return todo.reduce(function (p2, f) {
                    return p2.then(function () {
                      return Sync.readFile(cfg, f.path).then(function (rf) {
                        if (!rf.ok) fail(rf);
                        var data = null;
                        try { data = JSON.parse(rf.text); } catch (e) { data = null; }
                        if (data && top === 'events' && Array.isArray(data.events)) { applyEvents(data.events); got.events += 1; changed = true; }
                        if (data && top === 'reviews' && Array.isArray(data.records)) {
                          if (Cards.mergeRecords(data.records)) changed = true;
                          got.reviews += 1;
                        }
                        remember(f.path);
                        Store.set('sync.seen', seen);
                      });
                    });
                  }, Promise.resolve());
                });
              });
            }, Promise.resolve());
          });
        });
      });
    }

    running = chain.then(function () {
      Store.set('sync.seen', seen);
      if (changed) Cards.rebuild();
      // Quiet uploads (after a session, during a review) don't change the sync line,
      // so their answers are counted up and reported by the next full sync.
      var held = Store.get('sync.sentQuiet', 0);
      if (opts.uploadOnly) { Store.set('sync.sentQuiet', held + got.sent); }
      var sent = opts.uploadOnly ? got.sent : got.sent + held;
      var bits = [];
      if (sent) bits.push('sent ' + sent + (sent === 1 ? ' answer' : ' answers'));
      if (got.reviews) bits.push('got answers from ' + got.reviews + (got.reviews === 1 ? ' session' : ' sessions') + ' on other devices');
      var text = bits.length ? 'Synced: ' + bits.join(', ') + '.' : 'Synced: nothing new to send or get.';
      if (!opts.uploadOnly) { Store.set('sync.sentQuiet', 0); setStatus(true, text); }
      return { ok: true, text: text, changed: changed };
    }).catch(function (e) {
      Store.set('sync.seen', seen);
      if (changed) Cards.rebuild();
      var text = (e && e.message) || 'Sync failed.';
      setStatus(false, text);
      return { ok: false, text: text, changed: changed };
    }).then(function (res) { running = null; return res; });
    return running;
  }

  return {
    forget: forget, deviceId: deviceId, decks: decks, deckList: deckList,
    editCard: editCard, edits: edits, onEvent: onEvent, addEvent: addEvent,
    approvals: approvals, isApproved: isApproved, pending: pending, pendingDecks: pendingDecks, held: held, approve: approve, changed: changed, flagged: flagged,
    study: study, setStudy: setStudy, travelOn: travelOn, setTravel: setTravel, lessons: lessons, compareLessons: compareLessons, unlocked: unlocked,
    sync: sync, status: status, tokenDaysLeft: tokenDaysLeft
  };
})();
