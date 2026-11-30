// checks.js: the Phase 0 test page. Each section checks one thing the app will rely on.
(function () {
  'use strict';

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function show(el, text, cls) {
    el.textContent = text;
    el.classList.remove('pass', 'fail', 'warn');
    if (cls) el.classList.add(cls);
  }
  function now() { return new Date().toISOString(); }
  function stamp() { return now().replace(/[:.]/g, '-'); }

  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  var MODE = installed ? 'installed' : 'tab';

  // Results are kept per mode (Safari tab / installed app).
  function allResults() { return Store.get('phase0.results', {}); }
  function results() { return allResults()[MODE] || {}; }
  function saveResult(name, value) {
    var all = allResults();
    all[MODE] = all[MODE] || {};
    all[MODE][name] = value;
    Store.set('phase0.results', all);
    renderSummary();
  }

  function deviceName() { return Store.get('deviceName', ''); }

  // ---------- header ----------
  $('version').textContent = 'Version ' + APP_VERSION;
  $('mode').textContent = installed ? 'installed app' : 'Safari tab';

  // ---------- 1. device ----------
  var deviceSel = $('device-name');
  deviceSel.value = deviceName();
  deviceSel.addEventListener('change', function () {
    Store.set('deviceName', deviceSel.value);
    renderSummary();
  });

  // ---------- 2. voice ----------
  var voiceStatus = $('voice-status');
  Speak.croatianVoices().then(function (voices) {
    if (!Speak.available()) {
      show(voiceStatus, 'This browser has no text-to-speech.', 'fail');
    } else if (!voices.length) {
      show(voiceStatus, 'No Croatian voice found. Download one: Settings → Accessibility → Spoken Content → Voices → Croatian (on the Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices).', 'warn');
    } else {
      show(voiceStatus, 'Croatian voice found: ' + voices.map(function (v) { return v.name; }).join(', '), 'pass');
    }
    saveResult('voicesFound', voices.map(function (v) { return v.name + ' (' + v.lang + ')'; }));
  });
  $('voice-play').addEventListener('click', function () { Speak.say('Dobar dan, kako ste?'); });
  $('voice-slow').addEventListener('click', function () { Speak.say('Dobar dan, kako ste?', { rate: 0.7 }); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-voice]'), function (btn) {
    btn.addEventListener('click', function () {
      var pass = btn.getAttribute('data-voice') === 'pass';
      saveResult('voice', { pass: pass, at: now() });
      renderVoice();
    });
  });
  function renderVoice() {
    var r = results().voice;
    if (!r) { show($('voice-result'), ''); return; }
    show($('voice-result'), r.pass ? 'Voice: PASS' : 'Voice: FAIL', r.pass ? 'pass' : 'fail');
  }
  renderVoice();

  // ---------- 3. speech recognition ----------
  // Everyday standard Croatian, chosen to include č ć š ž đ, lj, nj and ijekavian forms.
  // Written for this test; not taken from any class material.
  var WORDS = [
    'Dobar dan', 'Dobro jutro', 'Laku noć', 'Hvala lijepa', 'Kako ste?',
    'Molim', 'Čovjek', 'Kuća', 'Žena', 'Šuma',
    'Đak', 'Ljubav', 'Njegov', 'Mlijeko', 'Vrijeme',
    'Govorim hrvatski', 'Ne razumijem', 'Gdje je kolodvor?', 'Ja sam učenik', 'Volim čitati knjige'
  ];
  var PASS_LINE = 15; // "most heard correctly": 15 of 20 or more

  function normalize(s) {
    return s.toLowerCase().replace(/[.,!?¿¡;:"'„“”‘’()-]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function loose(s) {
    return normalize(s).replace(/dj/g, 'd').replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z').replace(/đ/g, 'd');
  }
  function mark(word, heardList) {
    var strict = heardList.some(function (h) { return normalize(h) === normalize(word); });
    var ok = strict || heardList.some(function (h) { return loose(h) === loose(word); });
    return { ok: ok, strict: strict };
  }

  var listenStatus = $('listen-status');
  if (!Listen.available()) {
    show(listenStatus, 'Speech recognition is not available here. ' +
      (installed ? 'It may only work in the Safari tab; that is one of the things this test finds out.' : 'Check Siri & Dictation is switched on.'), 'fail');
  } else {
    show(listenStatus, 'Speech recognition is available. Say each word or phrase when you press “Say it now”. Safari may ask for the microphone the first time.', 'pass');
  }

  function listenState() { return results().listen || { items: [] }; }
  function currentIndex() {
    var items = listenState().items;
    return items.length;
  }

  function renderListen() {
    var st = listenState();
    var i = currentIndex();
    var list = $('words');
    list.textContent = '';
    WORDS.forEach(function (w, n) {
      var li = document.createElement('li');
      var ws = document.createElement('span');
      ws.className = 'w';
      ws.textContent = w;
      li.appendChild(ws);
      var item = st.items[n];
      if (item) {
        var hs = document.createElement('span');
        hs.className = 'h';
        var heard = item.skipped ? 'skipped' : (item.heard.length ? 'heard “' + item.heard[0] + '”' : 'nothing heard');
        hs.textContent = '  ' + (item.ok ? '✓ ' : '✗ ') + heard;
        li.appendChild(hs);
        li.className = item.ok ? 'pass' : 'fail';
      }
      list.appendChild(li);
    });

    var done = i >= WORDS.length;
    $('say-n').textContent = done ? 'All 20 done' : (i + 1) + ' of ' + WORDS.length;
    $('say-word').textContent = done ? '—' : WORDS[i];
    $('say-go').disabled = done || !Listen.available();
    $('say-hear').disabled = done;
    $('say-skip').disabled = done;

    var heardOk = st.items.filter(function (x) { return x.ok; }).length;
    var strictOk = st.items.filter(function (x) { return x.strict; }).length;
    if (!st.items.length) { show($('listen-score'), ''); return; }
    var line = heardOk + ' of ' + st.items.length + ' heard correctly' +
      ' (' + strictOk + ' with every č ć š ž đ right).';
    if (done) {
      var pass = heardOk >= PASS_LINE;
      show($('listen-score'), line + '\nSpeech recognition: ' + (pass ? 'PASS' : 'FAIL') +
        ' (pass line ' + PASS_LINE + ' of 20)', pass ? 'pass' : 'fail');
    } else {
      show($('listen-score'), line);
    }
  }

  function record(item) {
    var st = listenState();
    st.items.push(item);
    st.updated = now();
    if (st.items.length >= WORDS.length) {
      st.correct = st.items.filter(function (x) { return x.ok; }).length;
      st.pass = st.correct >= PASS_LINE;
    }
    saveResult('listen', st);
    renderListen();
  }

  $('say-hear').addEventListener('click', function () {
    var i = currentIndex();
    if (i < WORDS.length) Speak.say(WORDS[i]);
  });
  $('say-go').addEventListener('click', function () {
    var i = currentIndex();
    if (i >= WORDS.length) return;
    var btn = $('say-go');
    btn.disabled = true;
    show($('say-heard'), 'Listening… say “' + WORDS[i] + '”', 'warn');
    // Live log of what the microphone does, so problems can be seen as they happen.
    var LABELS = { start: 'mic on', audio: 'audio in', sound: 'sound', speech: 'speech', retry: 'retrying',
      words: null, error: null, end: null };
    var log = [];
    var logEl = $('mic-log');
    logEl.textContent = '';
    function onEvent(name, detail) {
      var t = ((Date.now() - t0) / 1000).toFixed(1) + 's ';
      if (name === 'words') { logEl.textContent = log.join(' · ') + (log.length ? ' · ' : '') + '“' + detail + '”'; return; }
      var label = LABELS[name] || (name === 'error' ? 'error: ' + detail : name === 'end' ? 'ended (' + detail + ')' : name);
      log.push(t + label);
      logEl.textContent = log.join(' · ');
    }
    var t0 = Date.now();
    Listen.once({ lang: 'hr-HR', onEvent: onEvent }).then(function (r) {
      btn.disabled = false;
      if (r.error && r.error !== 'no-speech') {
        // A setup problem, not a wrong word: don't count it, just explain.
        show($('say-heard'), Listen.explain(r.error), 'fail');
        var st = listenState();
        st.errors = (st.errors || []).concat([{ word: WORDS[i], error: r.error, log: log.join(' · '), at: now() }]).slice(-10);
        saveResult('listen', st);
        return;
      }
      var m = mark(WORDS[i], r.texts);
      show($('say-heard'), r.texts.length ? 'Heard: “' + r.texts.join('” or “') + '”' : 'Nothing heard.', m.ok ? 'pass' : 'fail');
      record({ word: WORDS[i], heard: r.texts, ok: m.ok, strict: m.strict, how: 'spoken', log: log.join(' · ') });
    });
  });
  $('say-skip').addEventListener('click', function () {
    var i = currentIndex();
    if (i >= WORDS.length) return;
    record({ word: WORDS[i], heard: [], ok: false, strict: false, skipped: true });
    show($('say-heard'), '');
  });
  var resets = 0;
  $('listen-reset').addEventListener('click', function () {
    Listen.reset();
    resets++;
    $('say-go').disabled = currentIndex() >= WORDS.length || !Listen.available();
    var msg = $('reset-msg');
    show(msg, '✓ Microphone reset at ' + new Date().toLocaleTimeString() + ' (reset ' + resets + ' this visit). Tap “Say it now” to try the word again.', 'pass');
    msg.classList.remove('flash'); void msg.offsetWidth; msg.classList.add('flash');
    var btn = $('listen-reset');
    btn.textContent = '✓ Reset done';
    setTimeout(function () { btn.textContent = '↺ Reset microphone'; }, 2000);
    $('mic-log').textContent = '';
    show($('say-heard'), '');
  });

  // Sound meter
  $('meter-go').addEventListener('click', function () {
    var btn = $('meter-go');
    var fill = $('meter-fill'), peakEl = $('meter-peak'), out = $('meter-result');
    btn.disabled = true;
    $('say-go').disabled = true;
    show(out, 'Listening for 5 seconds… say something.', 'warn');
    Listen.meter(function (level, peak) {
      fill.style.width = Math.round(level * 100) + '%';
      peakEl.style.left = 'calc(' + Math.round(peak * 100) + '% - 3px)';
    }, 5000).then(function (r) {
      btn.disabled = false;
      $('say-go').disabled = currentIndex() >= WORDS.length || !Listen.available();
      if (!r.ok) { show(out, 'Sound meter: ' + Listen.explain(r.error), 'fail'); saveResult('meter', { ok: false, error: r.error, at: now() }); return; }
      var pct = Math.round(r.peak * 100);
      var good = pct >= 40;
      show(out, 'Loudest sound: ' + pct + '%. ' + (good ? 'Sound is getting in.' : pct > 5 ? 'Sound is getting in, but quietly. Speak up or move closer.' : 'Almost no sound got in. Check the microphone permission and that nothing covers the microphone.'),
        good ? 'pass' : pct > 5 ? 'warn' : 'fail');
      saveResult('meter', { ok: true, peak: pct, at: now() });
    });
  });
  $('listen-restart').addEventListener('click', function () {
    saveResult('listen', { items: [] });
    show($('say-heard'), '');
    renderListen();
  });
  renderListen();

  // ---------- 4. saved data ----------
  (function () {
    var first = Store.get('phase0.firstOpened', null);
    if (!first) { first = now(); Store.set('phase0.firstOpened', first); }
    var opens = Store.get('phase0.opens', 0) + 1;
    Store.set('phase0.opens', opens);

    Promise.all([
      Store.dbGet('phase0.opens').catch(function () { return null; }),
      Store.askPersistent()
    ]).then(function (vals) {
      var dbOpens = (vals[0] || 0) + 1;
      var persisted = vals[1];
      return Store.dbSet('phase0.opens', dbOpens).then(function () { return [dbOpens, persisted]; },
        function () { return [null, persisted]; });
    }).then(function (vals) {
      var dbOpens = vals[0];
      var persisted = vals[1];
      var lines = [
        'Opened ' + opens + ' time' + (opens === 1 ? '' : 's') + ' in this ' + (installed ? 'installed app' : 'Safari tab') + ' since ' + new Date(first).toLocaleString() + '.',
        'Second store (IndexedDB) count: ' + (dbOpens === null ? 'not available' : dbOpens) + '.',
        'Safari agreed to keep the data permanently: ' + (persisted === true ? 'yes' : persisted === false ? 'no (normal in a tab; the installed app keeps its data anyway)' : 'could not ask') + '.'
      ];
      var ok = opens > 1 && dbOpens !== null && dbOpens > 1;
      show($('storage-status'), lines.join('\n'), ok ? 'pass' : null);
      saveResult('storage', { opens: opens, dbOpens: dbOpens, persisted: persisted, firstOpened: first, pass: ok });
    });
  })();

  // ---------- 5. tutor-data ----------
  var ghOwner = $('gh-owner'), ghRepo = $('gh-repo'), ghToken = $('gh-token');
  ghOwner.value = Store.get('github.owner', '');
  ghRepo.value = Store.get('github.repo', 'tutor-data');
  ghToken.value = Store.get('github.token', '');
  ghOwner.addEventListener('change', function () { Store.set('github.owner', ghOwner.value.trim()); });
  ghRepo.addEventListener('change', function () { Store.set('github.repo', ghRepo.value.trim()); });
  ghToken.addEventListener('change', function () { Store.set('github.token', ghConfig().token); });

  function ghConfig() {
    // A GitHub token only has letters, digits and _, so drop anything else a paste may bring along
    // (spaces, line breaks, invisible characters).
    return {
      owner: ghOwner.value.replace(/\s/g, ''),
      repo: ghRepo.value.replace(/\s/g, '') || 'tutor-data',
      token: ghToken.value.replace(/[^A-Za-z0-9_]/g, '')
    };
  }

  // Describe the pasted token without showing it: its start and its length.
  function describeToken(token) {
    var start = token.slice(0, 11);
    var looksRight = start === 'github' + '_pat_' && token.length > 80;
    return 'The token pasted here starts with \u201c' + start + '\u201d and is ' + token.length + ' characters long. ' +
      (looksRight ? 'It has the right shape, but GitHub does not recognise it: it may be an old or replaced token, or one character may differ. Copy it again from the place that works, or regenerate it.' :
        'A fine-grained token starts with github' + '_pat_ and is about 90 characters long, so part of it is missing or extra text came along.');
  }

  $('gh-test').addEventListener('click', function () {
    var cfg = ghConfig();
    var out = $('gh-result');
    if (!cfg.owner || !cfg.token) { show(out, 'Fill in the account name and the token first.', 'warn'); return; }
    Store.set('github.owner', cfg.owner); Store.set('github.repo', cfg.repo); Store.set('github.token', cfg.token);
    var path = 'phase0/check-' + (deviceName() || 'device') + '-' + MODE + '-' + stamp() + '.json';
    var payload = JSON.stringify({ check: 'Provjera: č ć š ž đ', device: deviceName(), mode: MODE, at: now() }, null, 2);
    show(out, 'Writing ' + path + ' …', 'warn');
    Sync.writeFile(cfg, path, payload, 'Phase 0 check from ' + (deviceName() || 'a device')).then(function (w) {
      if (!w.ok) {
        show(out, 'Write failed. ' + Sync.explain(w.status, w.message) +
          (w.status === 401 ? '\n' + describeToken(cfg.token) : ''), 'fail');
        saveResult('github', { pass: false, step: 'write', status: w.status, at: now() });
        return null;
      }
      show(out, 'Written. Reading it back…', 'warn');
      return Sync.readFile(cfg, path).then(function (r) {
        var same = r.ok && r.text === payload;
        var lines = [
          same ? 'tutor-data: PASS. Wrote and read back ' + path + ' with č ć š ž đ intact.' :
            (r.ok ? 'Read back, but the text was different.' : 'Read failed. ' + Sync.explain(r.status, r.message))
        ];
        var exp = r.tokenExpires || w.tokenExpires;
        lines.push(exp ? 'Token expires: ' + exp : 'Token expiry date: not visible from the browser (the app will ask you for it later).');
        show(out, lines.join('\n'), same ? 'pass' : 'fail');
        saveResult('github', { pass: same, tokenExpiryVisible: !!exp, at: now() });
      });
    }).catch(function () {
      show(out, Sync.explain(0), 'fail');
      saveResult('github', { pass: false, step: 'network', at: now() });
    });
  });

  // ---------- 6. Claude + Content Security Policy ----------
  var claudeKey = $('claude-key');
  claudeKey.value = Store.get('claude.key', '');
  claudeKey.addEventListener('change', function () { Store.set('claude.key', claudeKey.value.trim()); });

  $('claude-test').addEventListener('click', function () {
    var key = claudeKey.value.replace(/\s/g, '');
    var out = $('claude-result');
    var reply = $('claude-reply');
    reply.textContent = '';
    if (!key) { show(out, 'Paste the Claude API key first.', 'warn'); return; }
    Store.set('claude.key', key);
    show(out, 'Asking Claude…', 'warn');
    Claude.ask(key, 'haiku',
      'You are a friendly tutor of standard Croatian (ijekavian) for a beginner. Use correct diacritics. Reply in plain text, no formatting.',
      'Write one short, friendly Croatian greeting for a beginner learner. On the next line, give the English translation.',
      { maxTokens: 1024, effort: 'low' }
    ).then(function (r) {
      if (!r.ok) {
        show(out, 'Claude: FAIL. ' + r.error, 'fail');
        saveResult('claude', { pass: false, status: r.status, at: now() });
        return;
      }
      // Claude's words are shown with textContent only, never as HTML.
      reply.textContent = r.text;
      var u = r.usage || {};
      show(out, 'Claude: PASS (' + r.model + ', ' + (u.input_tokens || 0) + ' tokens in, ' + (u.output_tokens || 0) +
        ' out, about $' + r.costUsd.toFixed(5) + ').', 'pass');
      saveResult('claude', { pass: true, model: r.model, inputTokens: u.input_tokens, outputTokens: u.output_tokens, at: now() });
    });
  });

  // The safety lock: the page may only talk to Anthropic and GitHub.
  // Try to reach another site; the Content Security Policy should stop it.
  $('csp-test').addEventListener('click', function () {
    var out = $('csp-result');
    var violated = false;
    function onViolation(e) { if (/example\.com/.test(e.blockedURI || '')) violated = true; }
    document.addEventListener('securitypolicyviolation', onViolation);
    show(out, 'Trying to reach a site that is not allowed…', 'warn');
    fetch('https://example.com/', { mode: 'no-cors', cache: 'no-store' }).then(function () {
      document.removeEventListener('securitypolicyviolation', onViolation);
      show(out, 'Safety lock: FAIL. The page could reach a site it should not.', 'fail');
      saveResult('csp', { pass: false, at: now() });
    }, function () {
      setTimeout(function () {
        document.removeEventListener('securitypolicyviolation', onViolation);
        var pass = violated;
        show(out, pass ? 'Safety lock: PASS. Other sites are blocked; only Anthropic and GitHub are allowed.' :
          'The other site could not be reached, but the safety lock did not report it. Check the internet connection and try again.',
          pass ? 'pass' : 'warn');
        saveResult('csp', { pass: pass, at: now() });
      }, 300);
    });
  });

  // ---------- 7. summary ----------
  function passWord(r) { return !r ? 'not run' : (r.pass ? 'PASS' : 'FAIL'); }
  function summaryText() {
    var all = allResults();
    var lines = ['Učitelj ' + APP_VERSION + ' Phase 0 results', 'Device: ' + (deviceName() || '(not chosen)'),
      'Browser: ' + navigator.userAgent, ''];
    ['tab', 'installed'].forEach(function (m) {
      var r = all[m] || {};
      lines.push(m === 'tab' ? '— Safari tab —' : '— Installed app —');
      lines.push('Croatian voice: ' + passWord(r.voice) + (r.voicesFound ? ' [' + (r.voicesFound.join(', ') || 'none found') + ']' : ''));
      var l = r.listen;
      if (l && l.items && l.items.length) {
        var c = l.items.filter(function (x) { return x.ok; }).length;
        lines.push('Speech recognition: ' + (l.items.length >= WORDS.length ? passWord(l) : 'unfinished') + ' (' + c + ' of ' + l.items.length + ')');
        (l.errors || []).forEach(function (x) { lines.push('   setup problem at ' + x.word + ': ' + x.error + (x.log ? ' [' + x.log + ']' : '')); });
        l.items.forEach(function (x) {
          if (!x.ok) lines.push('   missed: ' + x.word + ' → ' + (x.skipped ? 'skipped' : (x.heard[0] || 'nothing')) + (x.log ? ' [' + x.log + ']' : ''));
        });
      } else {
        lines.push('Speech recognition: not run');
      }
      if (r.meter) lines.push('Sound meter: ' + (r.meter.ok ? 'loudest ' + r.meter.peak + '%' : 'failed (' + r.meter.error + ')'));
      lines.push('Saved data: ' + (r.storage ? (r.storage.pass ? 'PASS' : 'reopen to check') + ' (opens ' + r.storage.opens + ')' : 'not run'));
      lines.push('tutor-data read/write: ' + passWord(r.github));
      lines.push('Claude call: ' + passWord(r.claude));
      lines.push('Safety lock (CSP): ' + passWord(r.csp));
      lines.push('');
    });
    return lines.join('\n');
  }
  function renderSummary() { $('summary').textContent = summaryText(); }
  renderSummary();

  $('copy-results').addEventListener('click', function () {
    var text = summaryText();
    var msg = $('results-msg');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { show(msg, 'Copied. Paste it into the chat with Claude.', 'pass'); },
        function () { show(msg, 'Could not copy. Select the text above and copy it by hand.', 'warn'); });
    } else {
      show(msg, 'Select the text above and copy it by hand.', 'warn');
    }
  });

  $('save-results').addEventListener('click', function () {
    var cfg = ghConfig();
    var msg = $('results-msg');
    if (!cfg.owner || !cfg.token) { show(msg, 'Fill in section 5 first.', 'warn'); return; }
    var path = 'phase0/results-' + (deviceName() || 'device') + '-' + stamp() + '.json';
    var body = JSON.stringify({ version: APP_VERSION, device: deviceName(), userAgent: navigator.userAgent, savedFrom: MODE, results: allResults() }, null, 2);
    Sync.writeFile(cfg, path, body, 'Phase 0 results from ' + (deviceName() || 'a device')).then(function (w) {
      show(msg, w.ok ? 'Saved to tutor-data as ' + path : 'Not saved. ' + Sync.explain(w.status, w.message), w.ok ? 'pass' : 'fail');
    }, function () { show(msg, Sync.explain(0), 'fail'); });
  });

  $('forget-keys').addEventListener('click', function () {
    Store.remove('github.token');
    Store.remove('claude.key');
    ghToken.value = '';
    claudeKey.value = '';
    show($('results-msg'), 'The Claude key and GitHub token were removed from this device.', 'pass');
  });
})();
