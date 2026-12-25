// app.js: starts the app, switches screens, runs Today and Settings,
// and sets up the offline copy (service worker).
// It waits for the saved decks and answers to be read first (Store.ready).
Store.ready().then(function (saved) {
  'use strict';

  function $(id) { return document.getElementById(id); }

  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;

  $('version').textContent = 'Version ' + APP_VERSION;

  // ---------- screens ----------
  var SCREENS = ['home', 'review', 'done', 'settings', 'approve', 'questions', 'progress', 'problems', 'print', 'decks'];
  function go(name) {
    SCREENS.forEach(function (s) { $(s).hidden = s !== name; });
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
    if (name === 'decks') renderDecks();
    if (name === 'settings') renderSettings();
    if (name === 'questions') Tutor.openQuestions();
    if (name === 'progress') Progress.render();
    if (name === 'problems') Progress.renderProblems();
    if (name === 'print') Progress.renderPrintChoices();
    if (name === 'review') $('rev-tools').hidden = !Claude.ready();
  }
  Array.prototype.forEach.call(document.querySelectorAll('.back'), function (b) {
    b.addEventListener('click', function () { go('home'); });
  });

  // ---------- decks ----------
  // Real decks come from tutor-data (saved on the device after each sync). Only approved cards
  // are studied. The sample deck is used until a real deck has approved cards, or if switched on.
  function useSample() {
    if (Cards.settings().sample) return true;
    var a = Library.approvals();
    return !Library.deckList().some(function (d) { return a[d.deck] && a[d.deck].ok.length; });
  }
  function loadDecks() {
    var sample = useSample();
    // My cards (from Quick lookup) are the learner's own choice, so they need no approval.
    Cards.loadDecks(Library.deckList().concat([Tutor.myDeck(), SAMPLE_DECK]), {
      inPool: function (c) { return c._deck === 'sample' ? sample : c._deck === 'mine' ? true : Library.isApproved(c); },
      unlocked: function (c) { return c._deck === 'sample' ? true : Library.unlocked(c); },
      device: Library.deviceId()
    });
  }
  loadDecks();
  if (saved.rebuild) Cards.rebuild();
  // Answers from another open tab arrived.
  Store.hooks.rebuild = function () { Cards.rebuild(); };
  Store.hooks.outside = function () {
    Library.forget();
    if (!$('review').hidden) return;
    loadDecks();
    if (!$('home').hidden) renderHome();
  };

  // Sync in the background; refresh the home screen if anything changed.
  function syncNow(opts) {
    if (!$('review').hidden && !(opts && opts.uploadOnly)) return Promise.resolve(null); // never mid-review
    $('h-sync').textContent = Sync.configured() ? 'Syncing…' : $('h-sync').textContent;
    return Library.sync(opts).then(function (r) {
      if (r.changed) loadDecks();
      if (r.changed && !$('questions').hidden) Tutor.openQuestions();
      if (r.changed && !$('progress').hidden) Progress.render();
      if (!$('home').hidden) renderHome();
      if (!$('decks').hidden) renderDecks();
      if (!$('settings').hidden) renderSyncStatus();
      return r;
    });
  }

  // Your decks page (also refreshed with Today, so the button shows held-back cards).
  function renderDecks() {
    var now = Date.now();
    var list = $('deck-list');
    while (list.firstChild) list.removeChild(list.firstChild);
    var pool = Cards.poolDecks();
    if (!pool.length) {
      var p0 = document.createElement('p');
      p0.className = 'hint';
      p0.textContent = 'No approved cards yet.';
      list.appendChild(p0);
    }
    pool.forEach(function (d) {
      var o = Cards.overview(now, d.deck);
      var box = document.createElement('div');
      box.className = 'deck';
      var h = document.createElement('p');
      h.className = 'deck-title';
      h.textContent = d.title;
      var st = document.createElement('p');
      st.textContent = o.total + ' open cards: ' + o.review + ' learned, ' + o.learning + ' learning, ' +
        o.fresh + ' not started. Due tomorrow: ' + o.dueTomorrow + '.' +
        (o.locked ? ' ' + o.locked + ' more open in later lessons.' : '');
      box.appendChild(h);
      if (d.about) { var ab = document.createElement('p'); ab.className = 'hint'; ab.textContent = d.about; box.appendChild(ab); }
      box.appendChild(st);
      list.appendChild(box);
    });
    var s = Library.study();
    var les = Library.lessons().filter(function (l) { return l.id === s.lesson; })[0];
    $('h-lesson').textContent = Library.deckList().length ?
      'Current lesson: ' + s.lesson + (les && les.title ? ' ' + les.title : '') + ' (change in Settings).' : '';

    // Held-back cards
    var nh = Library.deckList().reduce(function (n, d) { return n + Library.held(d).length; }, 0);
    $('h-held-row').hidden = !nh;
    $('h-held').textContent = 'Held-back cards (' + nh + '): look again';
    $('h-decks').textContent = '📚 Your decks' + (nh ? ' (' + nh + ' held back)' : '');
  }

  // ---------- Today ----------
  function renderHome() {
    var now = Date.now();
    var q = Cards.buildQueue(now);
    var c = Cards.counts(q);
    var dueLearning = q.learning.filter(function (x) { return Cards.stateOf(x.id).due <= now + 20 * 60 * 1000; }).length;
    $('h-reviews').textContent = c.reviews;
    $('h-learning').textContent = c.learning;
    $('h-new').textContent = c.fresh;
    var any = c.reviews + c.fresh + dueLearning > 0;
    $('start').disabled = !any;
    // When today's cards are done, offer more new cards instead of a greyed-out button alone.
    var left = Cards.availableNew(now);
    var waiting = Cards.notStarted() - left;   // other sides of words seen today
    $('more').hidden = any || left === 0;
    $('more').textContent = 'Study more: ' + Math.min(5, left) + ' new ' + (Math.min(5, left) === 1 ? 'card' : 'cards');
    var t = Cards.today(now);
    var msg = [];
    if (t.reviews) msg.push('Reviewed today: ' + t.reviews + ' (' + Math.round(100 * t.correct / t.reviews) + '% right).');
    if (!any) {
      if (c.learning) {
        var first = Math.min.apply(null, q.learning.map(function (x) { return Cards.stateOf(x.id).due; }));
        msg.push('All done for now. Cards you are learning come back in ' + FSRS.describeDelay(first - now) + '.');
      } else msg.push('All done for today. Come back tomorrow.');
      if (left > 0) msg.push('Want more? ' + left + (left === 1 ? ' new card is' : ' new cards are') + ' open in your lessons.');
      else if (waiting > 0) msg.push(waiting + ' more ' + (waiting === 1 ? 'card' : 'cards') +
        ' for words you met today ' + (waiting === 1 ? 'is' : 'are') + ' ready tomorrow (each word is tested a different way each day). ' +
        'For new words now, move your lesson forward in Settings.');
      else if (!c.learning) msg.push('Every open card has been started. Move your lesson forward in Settings to open more.');
    }
    $('h-status').textContent = msg.join(' ');
    var nn = Cards.nextNew();
    var upTo = Library.study().lesson;
    $('h-where').textContent = nn && nn.lesson ? 'New cards now from: Tako Lako ' + nn.lesson + ' (' + nn.left +
      (nn.left === 1 ? ' card' : ' cards') + ' left in that lesson).' +
      (upTo && String(upTo) !== String(nn.lesson) ? ' Earlier lessons finish first; lessons are open up to ' + upTo + '.' : '') : '';

    Lesson.renderHome();
    renderDecks();

    // Claude and the teacher list
    var ready = Claude.ready();
    $('h-claude').hidden = !ready;
    $('h-claude-hint').textContent = ready ? 'Claude buttons also appear under each card after you answer.' :
      !Claude.hasKey() ? 'Add your Claude key in Settings to use the tutor buttons.' : 'Claude buttons need an internet connection.';
    // Practice and progress (Phase 4)
    var np = Progress.problemCount();
    $('h-problems').textContent = '⚠︎ Problem words' + (np ? ' (' + np + ')' : '');
    Progress.renderPractice();

    var nq = Tutor.openCount();
    $('h-questions').textContent = '❓ Questions for my teacher' + (nq ? ' (' + nq + ')' : '');


    // Approvals
    var pend = Library.pendingDecks();
    $('approve-card').hidden = !pend.length;
    if (pend.length) {
      var pn = Library.pending(pend[0]);
      var n = pn.length, nf = Library.flagged(pend[0], pn).length, nc = Library.changed(pend[0]).length;
      var bits = [];
      if (n) bits.push(n + (n === 1 ? ' new card' : ' new cards'));
      if (nc) bits.push(nc + (nc === 1 ? ' changed card' : ' changed cards'));
      var look = nf + nc;
      $('approve-text').textContent = pend[0].title + ': ' + bits.join(' and ') + '. ' +
        (!look ? 'Nothing was flagged: one tap approves them.' : look >= n + nc ? 'Look through ' + (look === 1 ? 'it' : 'them') + ' first.' :
          look + (look === 1 ? ' needs' : ' need') + ' a look first; the rest are approved with one tap.') +
        (pend.length > 1 ? ' (' + (pend.length - 1) + ' more deck after this.)' : '');
    }

    // Sync line
    var ss = Library.status();
    if (!Sync.configured()) $('h-sync').textContent = 'Not connected to tutor-data: add your token in Settings to get your class decks.';
    else if (!ss.at) $('h-sync').textContent = 'Not synced yet.';
    else $('h-sync').textContent = (ss.ok ? '' : 'Last sync failed: ') + ss.text + ' (' + ago(ss.at) + ')';
    $('h-sync').className = 'hint' + (ss.at && !ss.ok ? ' fail' : '');
    var days = Library.tokenDaysLeft();
    if (days !== null && days <= 14) $('h-sync').textContent += ' Your GitHub token runs out in ' + Math.max(0, days) + ' days: make a new one and paste it in Settings.';
  }

  function ago(t) {
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'just now';
    return FSRS.describeDelay(Date.now() - t) + ' ago';
  }

  $('more').addEventListener('click', function () {
    Cards.addExtra(5, Date.now());
    renderHome();
  });
  $('sync-now').addEventListener('click', function () { syncNow(); });

  // ---------- Approve (spec 5.2) ----------
  // mode 'pending': new cards waiting for an OK. mode 'held': cards held back earlier,
  // shown unticked so any of them can be approved now.
  var apDeck = null, apMode = 'pending', apRest = [], apChanged = [];
  var KIND = { recognition: 'Croatian → meaning', production: 'English → Croatian', listening: 'Listening',
    verb: 'Verb form', fillin: 'Fill the gap', soundpair: 'Sound pair', picture: 'Picture' };
  function heldDecks() { return Library.deckList().filter(function (d) { return Library.held(d).length > 0; }); }
  function openApprove(mode) {
    apMode = mode || 'pending';
    var decks = apMode === 'held' ? heldDecks() : Library.pendingDecks();
    if (!decks.length) { go('home'); return; }
    apDeck = decks[0];
    var cards;
    if (apMode === 'held') {
      var h = Library.held(apDeck);
      cards = apDeck.cards.filter(function (c) { return h.indexOf(c.id) >= 0; });
    } else {
      // Only the cards that need a look are listed (spec 5.2, rev 4.14): new cards Claude flagged,
      // and approved cards whose text changed. The other new cards are approved with them,
      // and can be opened below if wanted.
      var pend = Library.pending(apDeck);
      var flag = Library.flagged(apDeck, pend);
      var chg = Library.changed(apDeck);
      cards = flag.concat(chg);
      apRest = pend.filter(function (c) { return flag.indexOf(c) < 0; });
      apChanged = chg.map(function (c) { return c.id; });
    }
    $('ap-title').textContent = (apMode === 'held' ? 'Held back: ' : '') + apDeck.title;
    $('ap-about').textContent = (apDeck.about || '') + ' Version ' + apDeck.version + '.';
    $('ap-intro').textContent = apMode === 'held' ?
      'These cards were held back, so they are not studied. Tick any you want to study after all, then approve. Tap Edit to correct a card first.' :
      'Only the cards that need a look are listed: ones Claude flagged as unsure and ones that changed since you approved them. Untick any you want to hold back, or tap Edit to correct one. Everything else is approved with them. Spot a mistake later while studying? Tap This looks wrong.';
    var un = $('ap-unsure');
    while (un.firstChild) un.removeChild(un.firstChild);
    (apDeck.unsure || []).forEach(function (u) {
      var li = document.createElement('li');
      li.textContent = u;
      un.appendChild(li);
    });
    $('ap-unsure-box').hidden = apMode === 'held' || !(apDeck.unsure || []).length;
    var list = $('ap-list');
    while (list.firstChild) list.removeChild(list.firstChild);
    cards.forEach(function (c) { list.appendChild(apRow(c, apMode !== 'held', apChanged.indexOf(c.id) >= 0)); });
    if (apMode === 'held') apRest = [];
    if (!cards.length) {
      var none = document.createElement('p');
      none.className = 'card hint';
      none.textContent = 'Nothing in this deck was flagged or changed.';
      list.appendChild(none);
    }
    var rl = $('ap-rest-list');
    while (rl.firstChild) rl.removeChild(rl.firstChild);
    $('ap-rest').hidden = !apRest.length;
    $('ap-rest').open = false;
    $('ap-rest-sum').textContent = 'The other ' + apRest.length + ' new ' + (apRest.length === 1 ? 'card' : 'cards') + ' (approved too; open to look through)';
    countTicks();
    go('approve');
  }

  function cardMain(c) {
    var front = c.type === 'listening' ? '🎧 (spoken only)' : c.front + (c.hint ? ' (' + c.hint + ')' : '');
    if (c.type === 'picture') front = (c.pic || c.front) + ' (picture)';
    return (c.pic && c.type !== 'picture' ? c.pic + '  ' : '') + front + '  →  ' + (c.type === 'fillin' && c.example ? c.example : c.back);
  }
  function span(cls, text) { var x = document.createElement('span'); x.className = cls; x.textContent = text; return x; }

  // Fill the "other new cards" list only when it is opened (a deck can have a thousand cards).
  $('ap-rest').addEventListener('toggle', function () {
    var rl = $('ap-rest-list');
    if (!$('ap-rest').open || rl.firstChild) return;
    apRest.forEach(function (c) { rl.appendChild(apRow(c, true)); });
    countTicks();
  });

  function apRow(c, ticked, isChanged) {
    var wrap = document.createElement('div');
    wrap.className = 'ap-wrap';
    var row = document.createElement('label');
    row.className = 'ap-card';
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = ticked;
    cb.dataset.id = c.id;
    cb.addEventListener('change', countTicks);
    var body = document.createElement('span');
    body.className = 'ap-body';
    if (isChanged) body.appendChild(span('ap-flag', 'Changed in this deck version'));
    else if (c.check) body.appendChild(span('ap-flag', 'Check: ' + c.check));
    body.appendChild(span('ap-kind', (KIND[c.type] || c.type) + (c.lesson ? ' · lesson ' + c.lesson : '') + (c.csob ? ' · CSOB week ' + c.csob : '') + (c._edited ? ' · edited by you' : '')));
    body.appendChild(span('ap-main', cardMain(c)));
    if (c.alt && c.alt.length) body.appendChild(span('ap-note', 'Also accepted: ' + c.alt.join(', ')));
    if (c.note) body.appendChild(span('ap-note', c.note));
    if (c.source) body.appendChild(span('ap-src', 'Source: ' + c.source));
    row.appendChild(cb);
    row.appendChild(body);
    var tools = document.createElement('span');
    tools.className = 'ap-tools';
    var say = c.speak || (c.type === 'recognition' ? c.front : c.back);
    if (say) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'speak small-speak';
      b.textContent = '🔊';
      b.setAttribute('aria-label', 'Hear it');
      b.addEventListener('click', function (ev) { ev.preventDefault(); Speak.say(say, { rate: Cards.settings().rate }); });
      tools.appendChild(b);
    }
    var eb = document.createElement('button');
    eb.type = 'button';
    eb.className = 'small-speak';
    eb.textContent = 'Edit';
    eb.addEventListener('click', function (ev) { ev.preventDefault(); toggleEdit(wrap, c); });
    tools.appendChild(eb);
    row.appendChild(tools);
    wrap.appendChild(row);
    return wrap;
  }

  // Edit a card (spec 5.2): the change is saved as an event, follows the learner to every
  // device, and is listed for the next deck review on the Mac. The deck file is not changed.
  function toggleEdit(wrap, c) {
    var old = wrap.querySelector('.ap-edit');
    if (old) { wrap.removeChild(old); return; }
    var f = document.createElement('div');
    f.className = 'ap-edit';
    var fields = [
      ['front', c.type === 'picture' ? 'Picture (emoji)' : 'Front (what the card shows)', c.type === 'picture' ? (c.pic || c.front) : c.front],
      ['back', 'Answer', c.back],
      ['alt', 'Also accepted (separate with commas)', (c.alt || []).join(', ')],
      ['note', 'Note', c.note || '']
    ];
    var inputs = {};
    fields.forEach(function (x) {
      var l = document.createElement('label');
      l.textContent = x[1];
      var i = document.createElement('input');
      i.value = x[2] || '';
      i.setAttribute('autocomplete', 'off');
      i.setAttribute('autocorrect', 'off');
      i.setAttribute('autocapitalize', 'off');
      i.spellcheck = false;
      if (x[0] !== 'note') i.setAttribute('lang', 'hr');
      inputs[x[0]] = i;
      l.appendChild(i);
      f.appendChild(l);
    });
    var msg = document.createElement('p');
    msg.className = 'hint';
    var save = document.createElement('button');
    save.type = 'button';
    save.className = 'primary';
    save.textContent = 'Save the change';
    save.addEventListener('click', function () {
      var ch = {};
      var front = inputs.front.value.trim(), back = inputs.back.value.trim();
      if (!front || !back) { msg.textContent = 'The front and the answer cannot be empty.'; return; }
      var alt = inputs.alt.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      if (c.type === 'picture') { if (front !== (c.pic || c.front)) { ch.pic = front; } }
      else if (front !== c.front) ch.front = front;
      if (back !== c.back) ch.back = back;
      if (alt.join('|') !== (c.alt || []).join('|')) ch.alt = alt;
      if (inputs.note.value.trim() !== (c.note || '')) ch.note = inputs.note.value.trim();
      if (!Object.keys(ch).length) { msg.textContent = 'Nothing changed.'; return; }
      // Linked cards (the other sides of the same word) keep their own text; edit them too if needed.
      if (ch.pic) { ch.front = ch.pic; }
      Library.editCard(apDeck.deck, c.id, ch);
      loadDecks();
      syncNow({ uploadOnly: true });
      var fresh = Library.deckList().filter(function (d) { return d.deck === apDeck.deck; })[0];
      var nc = fresh && fresh.cards.filter(function (x) { return x.id === c.id; })[0];
      var ticked = wrap.querySelector('input[type=checkbox]').checked;
      var nw = apRow(nc || c, ticked);
      wrap.parentNode.replaceChild(nw, wrap);
      var done = document.createElement('p');
      done.className = 'hint pass';
      done.textContent = 'Saved. The other sides of this word keep their own text: edit them too if they need the same change.';
      nw.appendChild(done);
      countTicks();
    });
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', function () { wrap.removeChild(f); });
    var r = document.createElement('div');
    r.className = 'row';
    r.appendChild(save);
    r.appendChild(cancel);
    f.appendChild(r);
    f.appendChild(msg);
    wrap.appendChild(f);
  }

  function ticks() { return Array.prototype.slice.call(document.querySelectorAll('#ap-list input[type=checkbox], #ap-rest-list input[type=checkbox]')); }
  // Cards of the "other new cards" list that were never drawn count as ticked.
  function unseenRest() {
    var drawn = {};
    ticks().forEach(function (x) { drawn[x.dataset.id] = true; });
    return apRest.filter(function (c) { return !drawn[c.id]; });
  }
  function countTicks() {
    var all = ticks(), on = all.filter(function (x) { return x.checked; }).length;
    var extra = unseenRest().length;
    var total = all.length + extra, okN = on + extra;
    $('ap-count').textContent = okN + ' of ' + total + ' cards will be approved. Unticked cards ' + (apMode === 'held' ? 'stay held back.' : 'are held back.');
    $('ap-go').textContent = apMode === 'held' ? 'Approve the ticked cards' : 'Approve ' + okN + (okN === 1 ? ' card' : ' cards');
  }
  $('ap-all').addEventListener('click', function () { ticks().forEach(function (x) { x.checked = true; }); countTicks(); });
  $('ap-none').addEventListener('click', function () { ticks().forEach(function (x) { x.checked = false; }); countTicks(); });
  $('approve-open').addEventListener('click', function () { Speak.croatianVoices(); openApprove('pending'); });
  $('h-held').addEventListener('click', function () { Speak.croatianVoices(); openApprove('held'); });
  $('ap-go').addEventListener('click', function () {
    if (!apDeck) return;
    var ok = [], held = [];
    ticks().forEach(function (x) { (x.checked ? ok : held).push(x.dataset.id); });
    if (apMode !== 'held') unseenRest().forEach(function (c) { ok.push(c.id); });
    if (apMode === 'held' && !ok.length) { go('home'); return; }
    Library.approve(apDeck.deck, apDeck.version, ok, apMode === 'held' ? [] : held);
    loadDecks();
    syncNow({ uploadOnly: true });
    var more = apMode === 'held' ? heldDecks().filter(function (d) { return d.deck !== apDeck.deck; }) : Library.pendingDecks();
    if (more.length && apMode !== 'held') openApprove('pending'); else go('home');
  });

  $('start').addEventListener('click', function () {
    // Find the Croatian voice now, while we have a tap (iPhone and iPad need one before speaking).
    Speak.croatianVoices();
    go('review');
    Review.start(sessionDone);
  });

  // Today's lesson and the second look (lesson.js, a trial beside the original review).
  function startLesson(make) {
    Speak.croatianVoices();
    var q = make();
    go('review');
    Review.start(sessionDone, q);
  }
  $('lesson-start').addEventListener('click', function () { startLesson(Lesson.start); });
  $('look-start').addEventListener('click', function () { startLesson(Lesson.startLook); });

  // Extra practice from a filter or the Problem words list (progress.js, spec 3.4 and 4.5).
  Progress.init({
    practice: function (q) {
      Speak.croatianVoices();
      go('review');
      Review.start(sessionDone, q);
    }
  });
  $('h-progress').addEventListener('click', function () { go('progress'); });
  $('h-decks').addEventListener('click', function () { go('decks'); });
  $('h-problems').addEventListener('click', function () { go('problems'); });
  $('h-print').addEventListener('click', function () { go('print'); });
  $('p-go-problems').addEventListener('click', function () { go('problems'); });

  function sessionDone(s, nextAt) {
    var mins = Math.max(1, Math.round((Date.now() - s.started) / 60000));
    $('done-title').textContent = s.count ? (s.practice ? 'Practice done' : 'Well done!') : 'Session ended';
    var text = s.count ? s.count + (s.count === 1 ? ' card' : ' cards') + ' in about ' + mins + ' min, ' +
      Math.round(100 * s.correct / s.count) + '% right.' : 'No cards reviewed.';
    if (nextAt) text += ' Cards you are learning come back in ' + FSRS.describeDelay(nextAt - Date.now()) + '.';
    renderLessonDone(s);
    if (s.lesson === 'look') { $('done-text').textContent = text + ' Nothing was saved, so your schedule is unchanged.'; go('done'); return; }
    if (s.dry) { $('done-text').textContent = text + ' Practice only: nothing was saved and your schedule is unchanged.'; go('done'); return; }
    $('done-text').textContent = text + (Sync.configured() ? ' Your progress is saved and is being synced.' : ' Your progress is saved on this device.');
    go('done');
    syncNow({ uploadOnly: true });
  }
  // After a lesson: the new words, and what to look at again.
  function renderLessonDone(s) {
    var box = $('done-lesson');
    while (box.firstChild) box.removeChild(box.firstChild);
    if (!s.lesson || !s.count) return;
    $('done-title').textContent = s.lesson === 'look' ? 'Second look done' : 'Lesson done. Bravo!';
    Lesson.summary().forEach(function (x) {
      var h = document.createElement('p');
      h.className = 'label';
      h.textContent = x[0];
      box.appendChild(h);
      if (!x[1].length) return;
      var p = document.createElement('p');
      p.className = 'done-words';
      p.setAttribute('lang', 'hr');
      p.textContent = x[1].join(' · ');
      box.appendChild(p);
    });
  }
  $('done-home').addEventListener('click', function () { go('home'); syncNow(); });

  // ---------- Claude buttons and the teacher list ----------
  $('h-prof').addEventListener('click', function () { Tutor.professor(null); });
  $('h-lookup').addEventListener('click', function () { Tutor.lookup(); });
  $('r-prof').addEventListener('click', function () { Tutor.professor(null); });
  $('r-lookup').addEventListener('click', function () { Tutor.lookup(); });
  $('h-questions').addEventListener('click', function () { go('questions'); });
  Tutor.setOnChange(function () {
    if (!$('home').hidden) renderHome();
    if (!$('settings').hidden) renderSpend();
    // Upload questions, flags and usage soon, but not in the middle of a review.
    if ($('review').hidden) syncNow({ uploadOnly: true });
  });
  Tutor.setOnCardsChange(function () { loadDecks(); });
  $('open-settings').addEventListener('click', function () { go('settings'); });

  // ---------- Settings ----------
  function renderSettings() {
    var s = Cards.settings();
    $('s-new').value = s.newPerDay;
    $('s-rate').value = s.rate;
    $('s-rate-val').textContent = '(' + Number(s.rate).toFixed(1) + '×)';
    $('s-auto').checked = !!s.autoplay;
    $('s-sample').checked = !!s.sample;
    $('s-aloud').checked = !!s.aloud;
    $('s-lesson-on').checked = s.lesson !== false;
    $('s-typo').checked = s.typo !== false;
    $('s-travel').checked = Library.travelOn();
    $('s-aloud').disabled = !Listen.available();
    $('s-aloud-msg').textContent = Listen.available() ? '' : 'This browser has no speech recognition, so speaking is not available here.';
    $('s-aloud-msg').className = 'status' + (Listen.available() ? '' : ' warn');

    // Where I am
    var st = Library.study();
    var sel = $('s-lesson');
    while (sel.firstChild) sel.removeChild(sel.firstChild);
    var ls = Library.lessons();
    if (!ls.some(function (l) { return l.id === st.lesson; })) ls.unshift({ id: st.lesson, title: '' });
    ls.forEach(function (l) {
      var o = document.createElement('option');
      o.value = l.id;
      o.textContent = l.id + (l.title ? ' ' + l.title : '');
      sel.appendChild(o);
    });
    sel.value = st.lesson;

    // tutor-data
    var cfg = Sync.config();
    $('s-gh-owner').value = Store.get('github.owner', '');
    $('s-gh-repo').value = Store.get('github.repo', 'tutor-data');
    $('s-gh-token').value = cfg.token;
    $('s-device').textContent = 'This device saves its files as “' + Library.deviceId() + '”.';
    renderSyncStatus();
    $('s-reset-msg').textContent = '';
    resetArmed = false;
    $('s-reset').textContent = 'Start the sample deck again';

    Speak.croatianVoices().then(function (v) {
      var el = $('s-voice');
      if (!Speak.available()) { el.textContent = 'This browser cannot speak.'; el.className = 'status fail'; }
      else if (!v.length) { el.textContent = 'No Croatian voice found. See the README: download a Croatian voice in the device settings.'; el.className = 'status fail'; }
      else { el.textContent = 'Croatian voice: ' + v[0].name; el.className = 'status pass'; }
    });

    $('s-claude-key').value = Claude.key();
    $('s-claude-msg').textContent = Claude.hasKey() ? 'A key is saved on this device.' : 'No key on this device yet.';
    $('s-claude-msg').className = 'status' + (Claude.hasKey() ? '' : ' warn');
    claudeDelArmed = false;
    $('s-claude-del').textContent = 'Remove the key';
    renderSpend();

    $('s-mode').textContent = installed ? 'Running as the installed app.' : 'Running in a Safari tab. Install it for the best offline use.';
    var sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
    $('s-offline').textContent = sw ? 'Offline copy: ready.' : 'Offline copy: not ready yet. Open the app once more while online.';
    $('s-offline').className = 'status ' + (sw ? 'pass' : 'warn');
    $('s-space').textContent = Store.inDatabase() ?
      'Space: decks and answers use ' + mb(Store.usedBig()) + ' in the roomy storage. The small storage holds ' + mb(Store.used()) + ' of about 5 MB.' :
      'Space: everything is in the small storage, ' + mb(Store.used()) + ' of about 5 MB. The app tries to move it each time it opens.';
    $('s-space').className = 'status ' + (Store.inDatabase() ? 'pass' : 'warn');
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(function (p) {
        $('s-storage').textContent = p ? 'Saved data: kept (Safari will not clear it).' : 'Saved data: normal (installing the app keeps it safest).';
      });
    }
  }

  function mb(bytes) { return (bytes / 1048576).toFixed(1) + ' MB'; }
  function renderSyncStatus() {
    var ss = Library.status();
    var el = $('s-sync-msg');
    if (!Sync.configured()) { el.textContent = 'Not connected yet.'; el.className = 'status warn'; }
    else if (!ss.at) { el.textContent = 'Not synced yet.'; el.className = 'status'; }
    else { el.textContent = ss.text + ' (' + ago(ss.at) + ')'; el.className = 'status ' + (ss.ok ? 'pass' : 'fail'); }
    var days = Library.tokenDaysLeft();
    var ex = $('s-token-exp');
    if (days === null) { ex.textContent = ''; }
    else { ex.textContent = 'The token runs out in ' + Math.max(0, days) + ' days.' + (days <= 14 ? ' Make a new one soon (tutor-data only, Contents: Read and write).' : ''); ex.className = 'status ' + (days <= 14 ? 'warn' : ''); }
  }
  function saveGitHub() {
    Store.set('github.owner', $('s-gh-owner').value.replace(/\s/g, ''));
    Store.set('github.repo', $('s-gh-repo').value.replace(/\s/g, '') || 'tutor-data');
    // A GitHub token only has letters, digits and _, so drop anything else a paste may bring along.
    Store.set('github.token', $('s-gh-token').value.replace(/[^A-Za-z0-9_]/g, ''));
  }
  ['s-gh-owner', 's-gh-repo', 's-gh-token'].forEach(function (id) { $(id).addEventListener('change', saveGitHub); });
  $('s-sync').addEventListener('click', function () {
    saveGitHub();
    $('s-sync-msg').textContent = 'Syncing…';
    $('s-sync-msg').className = 'status';
    syncNow().then(function () { renderSettings(); });
  });
  function renderSpend() {
    var box = $('s-spend');
    while (box.firstChild) box.removeChild(box.firstChild);
    Tutor.spendText().forEach(function (line) {
      var p = document.createElement('p');
      p.className = line.charAt(0) === '·' ? 'hint small' : 'status';
      p.textContent = line;
      box.appendChild(p);
    });
  }
  function saveClaudeKey() {
    // A key only has letters, digits, - and _, so drop anything else a paste may bring along.
    Store.set('claude.key', $('s-claude-key').value.replace(/[^A-Za-z0-9_\-]/g, ''));
  }
  $('s-claude-key').addEventListener('change', saveClaudeKey);
  $('s-claude-test').addEventListener('click', function () {
    saveClaudeKey();
    var msg = $('s-claude-msg');
    if (!Claude.hasKey()) { msg.textContent = 'Paste the key first.'; msg.className = 'status warn'; return; }
    msg.textContent = 'Testing…';
    msg.className = 'status';
    Claude.run('test', ['You are a test. Reply with one short Croatian greeting only.'], 'Reply with: Bok!').then(function (r) {
      msg.textContent = r.ok ? 'The key works. Claude says: ' + r.text : r.error;
      msg.className = 'status ' + (r.ok ? 'pass' : 'fail');
    });
  });
  var claudeDelArmed = false;
  $('s-claude-del').addEventListener('click', function () {
    if (!claudeDelArmed) { claudeDelArmed = true; $('s-claude-del').textContent = 'Tap again to remove'; return; }
    Store.remove('claude.key');
    renderSettings();
  });

  $('s-lesson').addEventListener('change', function () {
    Library.setStudy($('s-lesson').value, Library.study().csob || 0);
    syncNow({ uploadOnly: true });
  });
  $('s-sample').addEventListener('change', function () {
    Cards.saveSetting('sample', $('s-sample').checked);
    loadDecks();
  });

  $('s-new').addEventListener('change', function () {
    var n = Math.round(Number($('s-new').value));
    if (!(n >= 0)) n = 10;
    n = Math.min(100, n);
    $('s-new').value = n;
    Cards.saveSetting('newPerDay', n);
  });
  $('s-rate').addEventListener('input', function () {
    var r = Number($('s-rate').value);
    $('s-rate-val').textContent = '(' + r.toFixed(1) + '×)';
    Cards.saveSetting('rate', r);
  });
  $('s-travel').addEventListener('change', function () { Library.setTravel($('s-travel').checked); });
  $('s-typo').addEventListener('change', function () { Cards.saveSetting('typo', $('s-typo').checked); });
  $('s-lesson-on').addEventListener('change', function () { Cards.saveSetting('lesson', $('s-lesson-on').checked); });
  $('s-aloud').addEventListener('change', function () { Cards.saveSetting('aloud', $('s-aloud').checked); });
  $('s-auto').addEventListener('change', function () { Cards.saveSetting('autoplay', $('s-auto').checked); });
  $('s-voice-test').addEventListener('click', function () {
    Speak.say('Dobar dan, kako ste?', { rate: Cards.settings().rate });
  });

  // Two taps to reset, so it can't happen by accident.
  var resetArmed = false;
  $('s-reset').addEventListener('click', function () {
    if (!resetArmed) {
      resetArmed = true;
      $('s-reset').textContent = 'Tap again to confirm';
      $('s-reset-msg').textContent = 'This clears your progress on the sample cards on this device.';
      return;
    }
    Cards.resetDeck('sample');
    resetArmed = false;
    $('s-reset').textContent = 'Start the sample deck again';
    $('s-reset-msg').textContent = 'Done. All sample cards are new again.';
  });

  // ---------- offline ----------
  function onlineBadge() {
    $('offline').hidden = navigator.onLine;
    $('rev-tools').hidden = !Claude.ready();
    if (!$('home').hidden) renderHome();
  }
  window.addEventListener('online', function () { onlineBadge(); syncNow(); });
  window.addEventListener('offline', onlineBadge);
  onlineBadge();

  Store.askPersistent();

  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).then(function (reg) {
      reg.update().catch(function () { /* offline */ });
    }).catch(function () { /* not available, e.g. a private window */ });
    // A new version took over: offer a reload (but never interrupt a review).
    // Only when the version on the server really differs from the one running (0.4.7):
    // a page can already be running the new files when the takeover happens.
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      var had = hadController;
      hadController = true;
      if (!had) return;
      serverVersion().then(function (v) {
        if (v && v !== APP_VERSION) $('update').hidden = false;
      });
    });
  }
  // The version number in js/version.js on the server, skipping every cache. '' if offline.
  function serverVersion() {
    return fetch('js/version.js?check=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      return r.ok ? r.text() : '';
    }).then(function (t) {
      var m = /APP_VERSION\s*=\s*'([^']+)'/.exec(t || '');
      return m ? m[1] : '';
    }).catch(function () { return ''; });
  }
  // Reload: make sure the newest offline copy is in place, then open the page afresh.
  $('update-go').addEventListener('click', function () {
    var btn = $('update-go');
    btn.disabled = true;
    btn.textContent = 'Updating…';
    var fresh = function () { location.replace(location.pathname + '?v=' + Date.now()); };
    var reg = 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : Promise.resolve(null);
    Promise.race([
      reg.then(function (r) { return r ? r.update() : null; }).catch(function () {}),
      new Promise(function (ok) { setTimeout(ok, 4000); })
    ]).then(fresh, fresh);
    // If the page is still here after 8 seconds, say what to do instead.
    setTimeout(function () {
      btn.disabled = false;
      btn.textContent = 'Reload';
      $('update').querySelector('span').textContent = 'Could not reload. Close the app (or the Safari tab) and open it again.';
    }, 8000);
  });

  go('home');
  syncNow();
  // During a long review, send answers every five minutes (spec 6.1).
  setInterval(function () { if (!$('review').hidden) syncNow({ uploadOnly: true }); }, 5 * 60 * 1000);
}, function () { /* the message is already on screen */ });
