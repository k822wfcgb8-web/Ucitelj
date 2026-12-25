// claude.js: calls Claude straight from the browser.
// The key is typed in on each device and kept only in this device's storage.
var Claude = (function () {
  var API = 'https://api.anthropic.com/v1/messages';
  var API_VERSION = '2026-10-21';

  // ---------- the one model table (spec 5.3) ----------
  // Update the IDs and prices here when new models come out. Prices are US dollars per
  // million tokens: input, output, cache write and cache read.
  var MODELS = {
    haiku:  { id: 'claude-haiku-5-5',  name: 'Haiku 5.5',  inPerM: 0.10, outPerM: 0.50,  writePerM: 0.125, readPerM: 0.01 },
    sonnet: { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6', inPerM: 2.00, outPerM: 10.00, writePerM: 2.50,  readPerM: 0.10 },
    opus:   { id: 'claude-opus-5-6',   name: 'Opus 5.6',   inPerM: 4.00, outPerM: 20.00, writePerM: 5.00,  readPerM: 0.20 }
  };

  // Which model each button uses, and how hard it thinks (effort: low, medium, high).
  var TASKS = {
    explain:   { tier: 'sonnet', effort: 'medium', maxTokens: 4000, label: 'Explain' },
    wasright:  { tier: 'haiku',  effort: 'medium', maxTokens: 2000, label: 'Was I right?' },
    sentence:  { tier: 'sonnet', effort: 'low',    maxTokens: 2000, label: 'New sentence' },
    marktrans: { tier: 'sonnet', effort: 'medium', maxTokens: 3000, label: 'New sentence (marking)' },
    check:     { tier: 'sonnet', effort: 'medium', maxTokens: 3000, label: 'Check my sentence' },
    professor: { tier: 'sonnet', effort: 'medium', maxTokens: 6000, label: 'Ask the professor' },
    harder:    { tier: 'opus',   effort: 'high',   maxTokens: 12000, label: 'Ask the professor (think harder)' },
    lookup:    { tier: 'haiku',  effort: 'low',    maxTokens: 1500, label: 'Quick lookup' },
    problems:  { tier: 'sonnet', effort: 'medium', maxTokens: 4000, label: 'Help with problem words' },
    test:      { tier: 'haiku',  effort: 'low',    maxTokens: 200,  label: 'Key test' }
  };

  function key() { return String(Store.get('claude.key', '')).replace(/[^A-Za-z0-9_\-]/g, ''); }
  function hasKey() { return key().length > 20; }
  // The buttons show only with a key and an internet connection (spec 4.6).
  function ready() { return hasKey() && navigator.onLine; }

  function cost(model, u) {
    u = u || {};
    return ((u.input_tokens || 0) * model.inPerM + (u.output_tokens || 0) * model.outPerM +
      (u.cache_creation_input_tokens || 0) * model.writePerM + (u.cache_read_input_tokens || 0) * model.readPerM) / 1e6;
  }

  function post(apiKey, body, beta) {
    var headers = {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': API_VERSION,
      'anthropic-dangerous-direct-browser-access': 'true'
    };
    if (beta) headers['anthropic-beta'] = beta;
    return fetch(API, { method: 'POST', headers: headers, body: JSON.stringify(body) }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) { return { res: res, data: data }; });
    });
  }

  function textOf(data) {
    return (data.content || [])
      .filter(function (b) { return b.type === 'text'; })
      .map(function (b) { return b.text; })
      .join('\n').trim();
  }

  // Ask one question. Resolves with { ok, text, usage, costUsd, error }.
  // Used by the device checks page; the app's buttons use run() below.
  function ask(apiKey, tier, system, userText, opts) {
    opts = opts || {};
    var model = MODELS[tier];
    return post(apiKey, {
      model: model.id,
      max_tokens: opts.maxTokens || 1024,
      output_config: { effort: opts.effort || 'low' },
      system: system,
      messages: [{ role: 'user', content: userText }]
    }).then(function (r) {
      var res = r.res, data = r.data;
      if (!res.ok || !data) {
        var msg = data && data.error && data.error.message;
        return { ok: false, status: res.status, error: explain(res.status, msg) };
      }
      if (data.stop_reason === 'refusal') return { ok: false, status: res.status, error: 'Claude declined to answer this one.' };
      return { ok: true, status: res.status, text: textOf(data), usage: data.usage || {}, model: data.model, costUsd: cost(model, data.usage) };
    }, function () {
      return { ok: false, status: 0, error: explain(0) };
    });
  }

  // Run one of the TASKS. system is a list of text blocks: the last block that should stay the
  // same between presses gets a cache mark, so repeated parts are cheaper (spec 5.3).
  // userText is one question, or (1.2.0) a whole conversation: a list of { role, content }
  // messages, user and assistant in turn, ending with the learner's newest question.
  // Resolves with { ok, text, costUsd, usage, tier, model, error }.
  function run(task, systemBlocks, userText) {
    var t = TASKS[task];
    var model = MODELS[t.tier];
    var apiKey = key();
    if (!apiKey) return Promise.resolve({ ok: false, error: 'No Claude key on this device yet. Add it in Settings.' });
    if (!navigator.onLine) return Promise.resolve({ ok: false, error: 'No internet connection: Claude buttons need one.' });
    var system = systemBlocks.map(function (s) { return { type: 'text', text: s }; });
    if (system.length) system[system.length - 1].cache_control = { type: 'ephemeral' };
    var body = {
      model: model.id,
      max_tokens: t.maxTokens,
      output_config: { effort: t.effort },
      system: system,
      messages: messagesFor(userText)
    };
    // Sonnet and Opus: if a safety check declines a harmless question, Anthropic retries it on
    // another model by itself. If this account does not offer that, ask again without it.
    var useFallback = t.tier !== 'haiku';
    var first = useFallback ? (function () {
      var b = JSON.parse(JSON.stringify(body));
      b.fallbacks = 'default';
      return post(apiKey, b, 'server-side-fallback-2026-07-01').then(function (r) {
        if (r.res.status === 400 && /fallback|beta/i.test(JSON.stringify(r.data || ''))) return post(apiKey, body);
        return r;
      });
    })() : post(apiKey, body);

    return first.then(function (r) {
      var res = r.res, data = r.data;
      if (!res.ok || !data) {
        var msg = data && data.error && data.error.message;
        return { ok: false, status: res.status, error: explain(res.status, msg) };
      }
      var used = MODELS[t.tier];
      // If the answer came from a fallback model, price it by the model that answered.
      for (var k in MODELS) if (data.model && String(data.model).indexOf(MODELS[k].id) === 0) used = MODELS[k];
      var c = cost(used, data.usage);
      if (data.stop_reason === 'refusal') return { ok: false, status: res.status, costUsd: c, usage: data.usage, tier: t.tier, error: 'Claude declined to answer this one. Try asking another way.' };
      var text = textOf(data);
      if (data.stop_reason === 'max_tokens') text += '\n\n(The answer was cut off because it got too long.)';
      return { ok: true, status: res.status, text: text, usage: data.usage || {}, model: data.model, tier: t.tier, costUsd: c };
    }, function () {
      return { ok: false, status: 0, error: explain(0) };
    });
  }

  // A conversation gets a cache mark on its newest message too, so the next follow-up
  // reads the earlier turns from the cache at a tenth of the price.
  function messagesFor(userText) {
    if (!Array.isArray(userText)) return [{ role: 'user', content: userText }];
    var m = userText.map(function (x) { return { role: x.role, content: [{ type: 'text', text: String(x.content) }] }; });
    if (m.length > 1) m[m.length - 1].content[0].cache_control = { type: 'ephemeral' };
    return m;
  }

  function explain(status, message) {
    if (status === 401) return 'Anthropic did not accept the key (401). Check it was pasted in full.';
    if (status === 403) return 'This key is not allowed to do that (403).';
    if (status === 429) return 'Too many requests, or the monthly spend limit was reached (429).';
    if (status === 400) return 'Anthropic refused the request (400): ' + (message || '');
    if (status === 529 || status === 503) return 'Claude is busy right now. Try again in a minute.';
    if (!status) return 'Could not reach Anthropic. Check the internet connection.';
    return 'Anthropic answered ' + status + (message ? ': ' + message : '');
  }

  return { ask: ask, run: run, MODELS: MODELS, TASKS: TASKS, key: key, hasKey: hasKey, ready: ready, cost: cost };
})();
