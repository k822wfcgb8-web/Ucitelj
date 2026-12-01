// app.js: starts the app, switches screens, runs Today and Settings,
// and sets up the offline copy (service worker).
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;

  $('version').textContent = 'Version ' + APP_VERSION;

  // ---------- screens ----------
  var SCREENS = ['home', 'review', 'done', 'settings'];
  function go(name) {
    SCREENS.forEach(function (s) { $(s).hidden = s !== name; });
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
    if (name === 'settings') renderSettings();
  }
  Array.prototype.forEach.call(document.querySelectorAll('.back'), function (b) {
    b.addEventListener('click', function () { go('home'); });
  });

  // ---------- deck ----------
  Cards.loadDeck(SAMPLE_DECK);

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
    var t = Cards.today(now);
    var msg = [];
    if (t.reviews) msg.push('Reviewed today: ' + t.reviews + ' (' + Math.round(100 * t.correct / t.reviews) + '% right).');
    if (!any) {
      if (c.learning) {
        var first = Math.min.apply(null, q.learning.map(function (x) { return Cards.stateOf(x.id).due; }));
        msg.push('All done for now. Cards you are learning come back in ' + FSRS.describeDelay(first - now) + '.');
      } else msg.push('All done for today. Come back tomorrow.');
    }
    $('h-status').textContent = msg.join(' ');

    var d = Cards.deck();
    var o = Cards.overview(now);
    $('deck-title').textContent = d.title;
    $('deck-about').textContent = d.about || '';
    $('deck-stats').textContent = o.total + ' cards: ' + o.review + ' learned, ' + o.learning + ' learning, ' +
      o.fresh + ' not started. Due tomorrow: ' + o.dueTomorrow + '.';
  }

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
    $('done-text').textContent = text + ' Your progress is saved on this device.';
    go('done');
  }
  $('done-home').addEventListener('click', function () { go('home'); });
  $('open-settings').addEventListener('click', function () { go('settings'); });

  // ---------- Settings ----------
  function renderSettings() {
    var s = Cards.settings();
    $('s-new').value = s.newPerDay;
    $('s-rate').value = s.rate;
    $('s-rate-val').textContent = '(' + Number(s.rate).toFixed(1) + '×)';
    $('s-auto').checked = !!s.autoplay;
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
    Cards.resetDeck();
    resetArmed = false;
    $('s-reset').textContent = 'Start the sample deck again';
    $('s-reset-msg').textContent = 'Done. All sample cards are new again.';
  });

  // ---------- offline ----------
  function onlineBadge() { $('offline').hidden = navigator.onLine; }
  window.addEventListener('online', onlineBadge);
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
})();
