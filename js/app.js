// app.js: starts the app, switches screens, runs Today and Settings,
// and sets up the offline copy (service worker).
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;

  $('version').textContent = 'Version ' + APP_VERSION;

  // ---------- screens ----------
  var SCREENS = ['home', 'review', 'done', 'settings', 'approve'];
  function go(name) {
    SCREENS.forEach(function (s) { $(s).hidden = s !== name; });
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
    if (name === 'settings') renderSettings();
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
    Cards.loadDecks(Library.deckList().concat([SAMPLE_DECK]), {
      inPool: function (c) { return c._deck === 'sample' ? sample : Library.isApproved(c); },
      unlocked: function (c) { return c._deck === 'sample' ? true : Library.unlocked(c); },
      device: Library.deviceId()
    });
  }
  loadDecks();

  // Sync in the background; refresh the home screen if anything changed.
  function syncNow(opts) {
    if (!$('review').hidden && !(opts && opts.uploadOnly)) return Promise.resolve(null); // never mid-review
    $('h-sync').textContent = Sync.configured() ? 'Syncing…' : $('h-sync').textContent;
    return Library.sync(opts).then(function (r) {
      if (r.changed) loadDecks();
      if (!$('home').hidden) renderHome();
      if (!$('settings').hidden) renderSyncStatus();
      return r;
    });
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
      else if (waiting > 0) msg.push('The ' + waiting + ' new ' + (waiting === 1 ? 'card' : 'cards') + ' left in your lessons ' +
        (waiting === 1 ? 'is the other side of a word' : 'are the other sides of words') + ' you saw today, so ' +
        (waiting === 1 ? 'it comes' : 'they come') + ' tomorrow. For new words now, move your lesson forward in Settings.');
      else if (!c.learning) msg.push('Every open card has been started. Move your lesson forward in Settings to open more.');
    }
    $('h-status').textContent = msg.join(' ');
    var nn = Cards.nextNew();
    $('h-where').textContent = nn && nn.lesson ? 'New cards now from: Tako Lako ' + nn.lesson + ' (' + nn.left +
      (nn.left === 1 ? ' card' : ' cards') + ' left in that lesson).' : '';

    // Decks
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
      'Current lesson: ' + s.lesson + (les && les.title ? ' ' + les.title : '') + (s.csob ? ' · CSOB week ' + s.csob : '') + ' (change in Settings).' : '';

    // Approvals
    var pend = Library.pendingDecks();
    $('approve-card').hidden = !pend.length;
    if (pend.length) {
      var n = Library.pending(pend[0]).length;
      $('approve-text').textContent = pend[0].title + ': ' + n + (n === 1 ? ' card needs' : ' cards need') +
        ' your OK before you can study ' + (n === 1 ? 'it.' : 'them.') + (pend.length > 1 ? ' (' + (pend.length - 1) + ' more deck after this.)' : '');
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

  // ---------- Approve ----------
  var apDeck = null;
  function openApprove() {
    var pend = Library.pendingDecks();
    if (!pend.length) { go('home'); return; }
    apDeck = pend[0];
    var cards = Library.pending(apDeck);
    $('ap-title').textContent = apDeck.title;
    $('ap-about').textContent = (apDeck.about || '') + ' Version ' + apDeck.version + '.';
    var un = $('ap-unsure');
    while (un.firstChild) un.removeChild(un.firstChild);
    (apDeck.unsure || []).forEach(function (u) {
      var li = document.createElement('li');
      li.textContent = u;
      un.appendChild(li);
    });
    $('ap-unsure-box').hidden = !(apDeck.unsure || []).length;
    var list = $('ap-list');
    while (list.firstChild) list.removeChild(list.firstChild);
    var KIND = { recognition: 'Croatian → meaning', production: 'English → Croatian', listening: 'Listening',
      verb: 'Verb form', fillin: 'Fill the gap', soundpair: 'Sound pair' };
    cards.forEach(function (c) {
      var row = document.createElement('label');
      row.className = 'ap-card';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.dataset.id = c.id;
      cb.addEventListener('change', countTicks);
      var body = document.createElement('span');
      body.className = 'ap-body';
      var k = document.createElement('span');
      k.className = 'ap-kind';
      k.textContent = (KIND[c.type] || c.type) + (c.lesson ? ' · lesson ' + c.lesson : '') + (c.csob ? ' · CSOB week ' + c.csob : '');
      var main = document.createElement('span');
      main.className = 'ap-main';
      var front = c.type === 'listening' ? '🎧 (spoken only)' : c.front + (c.hint ? ' (' + c.hint + ')' : '');
      if (c.type === 'picture') front = (c.pic || c.front) + ' (picture)';
      main.textContent = (c.pic && c.type !== 'picture' ? c.pic + '  ' : '') + front + '  →  ' + (c.type === 'fillin' && c.example ? c.example : c.back);
      body.appendChild(k);
      body.appendChild(main);
      if (c.alt && c.alt.length) { var al = document.createElement('span'); al.className = 'ap-note'; al.textContent = 'Also accepted: ' + c.alt.join(', '); body.appendChild(al); }
      if (c.note) { var no = document.createElement('span'); no.className = 'ap-note'; no.textContent = c.note; body.appendChild(no); }
      if (c.source) { var so = document.createElement('span'); so.className = 'ap-src'; so.textContent = 'Source: ' + c.source; body.appendChild(so); }
      var say = c.speak || (c.type === 'recognition' ? c.front : c.back);
      if (say) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'speak small-speak';
        b.textContent = '🔊';
        b.setAttribute('aria-label', 'Hear it');
        b.addEventListener('click', function (ev) { ev.preventDefault(); Speak.say(say, { rate: Cards.settings().rate }); });
        row.appendChild(cb); row.appendChild(body); row.appendChild(b);
      } else { row.appendChild(cb); row.appendChild(body); }
      list.appendChild(row);
    });
    countTicks();
    go('approve');
  }
  function ticks() { return Array.prototype.slice.call(document.querySelectorAll('#ap-list input[type=checkbox]')); }
  function countTicks() {
    var all = ticks(), on = all.filter(function (x) { return x.checked; }).length;
    $('ap-count').textContent = on + ' of ' + all.length + ' cards ticked. Unticked cards are held back.';
  }
  $('ap-all').addEventListener('click', function () { ticks().forEach(function (x) { x.checked = true; }); countTicks(); });
  $('ap-none').addEventListener('click', function () { ticks().forEach(function (x) { x.checked = false; }); countTicks(); });
  $('approve-open').addEventListener('click', function () { Speak.croatianVoices(); openApprove(); });
  $('ap-go').addEventListener('click', function () {
    if (!apDeck) return;
    var ok = [], held = [];
    ticks().forEach(function (x) { (x.checked ? ok : held).push(x.dataset.id); });
    Library.approve(apDeck.deck, apDeck.version, ok, held);
    loadDecks();
    syncNow({ uploadOnly: true });
    if (Library.pendingDecks().length) openApprove(); else go('home');
  });

  $('start').addEventListener('click', function () {
    // Find the Croatian voice now, while we have a tap (iPhone and iPad need one before speaking).
    Speak.croatianVoices();
    go('review');
    Review.start(sessionDone);
  });

  function sessionDone(s, nextAt) {
    var mins = Math.max(1, Math.round((Date.now() - s.started) / 60000));
    $('done-title').textContent = s.count ? 'Well done!' : 'Session ended';
    var text = s.count ? s.count + (s.count === 1 ? ' card' : ' cards') + ' in about ' + mins + ' min, ' +
      Math.round(100 * s.correct / s.count) + '% right.' : 'No cards reviewed.';
    if (nextAt) text += ' Cards you are learning come back in ' + FSRS.describeDelay(nextAt - Date.now()) + '.';
    $('done-text').textContent = text + (Sync.configured() ? ' Your progress is saved and is being synced.' : ' Your progress is saved on this device.');
    go('done');
    syncNow({ uploadOnly: true });
  }
  $('done-home').addEventListener('click', function () { go('home'); syncNow(); });
  $('open-settings').addEventListener('click', function () { go('settings'); });

  // ---------- Settings ----------
  function renderSettings() {
    var s = Cards.settings();
    $('s-new').value = s.newPerDay;
    $('s-rate').value = s.rate;
    $('s-rate-val').textContent = '(' + Number(s.rate).toFixed(1) + '×)';
    $('s-auto').checked = !!s.autoplay;
    $('s-sample').checked = !!s.sample;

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
    $('s-csob').value = st.csob || 0;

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

    $('s-mode').textContent = installed ? 'Running as the installed app.' : 'Running in a Safari tab. Install it for the best offline use.';
    var sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
    $('s-offline').textContent = sw ? 'Offline copy: ready.' : 'Offline copy: not ready yet. Open the app once more while online.';
    $('s-offline').className = 'status ' + (sw ? 'pass' : 'warn');
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(function (p) {
        $('s-storage').textContent = p ? 'Saved data: kept (Safari will not clear it).' : 'Saved data: normal (installing the app keeps it safest).';
      });
    }
  }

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
  $('s-lesson').addEventListener('change', function () {
    Library.setStudy($('s-lesson').value, Library.study().csob || 0);
    syncNow({ uploadOnly: true });
  });
  $('s-csob').addEventListener('change', function () {
    var n = Math.max(0, Math.min(60, Math.round(Number($('s-csob').value)) || 0));
    $('s-csob').value = n;
    Library.setStudy(Library.study().lesson, n);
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
  function onlineBadge() { $('offline').hidden = navigator.onLine; }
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
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController) $('update').hidden = false;
      hadController = true;
    });
  }
  $('update-go').addEventListener('click', function () { location.reload(); });

  go('home');
  syncNow();
  // During a long review, send answers every five minutes (spec 6.1).
  setInterval(function () { if (!$('review').hidden) syncNow({ uploadOnly: true }); }, 5 * 60 * 1000);
})();
