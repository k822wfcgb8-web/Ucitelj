// claude.js: calls Claude straight from the browser.
// The key is typed in on each device and kept only in this device's storage.
var Claude = (function () {
  var API = 'https://api.anthropic.com/v1/messages';
  var API_VERSION = '2026-10-21';

  // The one model table (spec 5.3). Update the IDs here when new models come out.
  var MODELS = {
    haiku:  { id: 'claude-haiku-5-5',  inPerM: 0.10, outPerM: 0.50 },
    sonnet: { id: 'claude-sonnet-5-5', inPerM: 2.00, outPerM: 10.00 },
    opus:   { id: 'claude-opus-5-5',   inPerM: 4.00, outPerM: 20.00 }
  };

  // Ask one question. Resolves with { ok, text, usage, costUsd, error }.
  function ask(key, tier, system, userText, opts) {
    opts = opts || {};
    var model = MODELS[tier];
    return fetch(API, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': API_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: model.id,
        max_tokens: opts.maxTokens || 1024,
        output_config: { effort: opts.effort || 'low' },
        system: system,
        messages: [{ role: 'user', content: userText }]
      })
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data) {
          var msg = data && data.error && data.error.message;
          return { ok: false, status: res.status, error: explain(res.status, msg) };
        }
        if (data.stop_reason === 'refusal') {
          return { ok: false, status: res.status, error: 'Claude declined to answer this one.' };
        }
        var text = (data.content || [])
          .filter(function (b) { return b.type === 'text'; })
          .map(function (b) { return b.text; })
          .join('\n').trim();
        var u = data.usage || {};
        var cost = ((u.input_tokens || 0) * model.inPerM + (u.output_tokens || 0) * model.outPerM) / 1e6;
        return { ok: true, status: res.status, text: text, usage: u, model: data.model, costUsd: cost };
      });
    }, function () {
      return { ok: false, status: 0, error: explain(0) };
    });
  }

  function explain(status, message) {
    if (status === 401) return 'Anthropic did not accept the key (401). Check it was pasted in full.';
    if (status === 403) return 'This key is not allowed to do that (403).';
    if (status === 429) return 'Too many requests or the spend limit was reached (429).';
    if (status === 400) return 'Anthropic refused the request (400): ' + (message || '');
    if (!status) return 'Could not reach Anthropic. Check the internet connection.';
    return 'Anthropic answered ' + status + (message ? ': ' + message : '');
  }

  return { ask: ask, MODELS: MODELS };
})();
