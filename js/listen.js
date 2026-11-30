// listen.js: the only file that uses Safari's speech recognition (Apple dictation).
// Never Chrome's or any Google-backed recognition. Everything else calls Listen.once().
var Listen = (function () {
  var LANG = 'hr-HR';
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function available() {
    return typeof Rec === 'function';
  }

  // Listen for one phrase. Resolves with { texts: [...], error: null | 'code' }.
  function once(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      if (!available()) { resolve({ texts: [], error: 'not-available' }); return; }
      var rec;
      try { rec = new Rec(); } catch (e) { resolve({ texts: [], error: 'not-available' }); return; }
      var texts = [];
      var error = null;
      var finished = false;
      rec.lang = opts.lang || LANG;
      rec.continuous = false;
      rec.interimResults = false;
      rec.maxAlternatives = opts.maxAlternatives || 3;

      function finish() {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve({ texts: texts, error: texts.length ? null : (error || 'no-speech') });
      }
      rec.onresult = function (event) {
        for (var i = 0; i < event.results.length; i++) {
          var result = event.results[i];
          for (var j = 0; j < result.length; j++) {
            var t = (result[j].transcript || '').trim();
            if (t && texts.indexOf(t) === -1) texts.push(t);
          }
        }
      };
      rec.onerror = function (event) { error = event.error || 'error'; };
      rec.onend = finish;
      var timer = setTimeout(function () {
        try { rec.stop(); } catch (e) { /* ignore */ }
        setTimeout(finish, 1500);
      }, opts.timeoutMs || 8000);
      try { rec.start(); } catch (e) { error = 'start-failed'; finish(); }
    });
  }

  // Plain-language help for each error Safari can report.
  function explain(code) {
    var help = {
      'not-available': 'This browser has no speech recognition here.',
      'not-allowed': 'Microphone or speech recognition permission was refused. Check Settings → Safari (or Screen Time limits) and allow the microphone.',
      'service-not-allowed': 'Speech recognition is switched off. Turn on Siri & Dictation (Settings → Siri, and Keyboard → Enable Dictation).',
      'language-not-supported': 'Croatian is not available for dictation on this device.',
      'no-speech': 'Nothing was heard. Try again a little louder or closer.',
      'audio-capture': 'No microphone was found.',
      'network': 'Dictation needs the internet and could not reach Apple.',
      'aborted': 'Listening was stopped.',
      'start-failed': 'Listening could not start. Wait a second and try again.'
    };
    return help[code] || ('Speech recognition error: ' + code);
  }

  return { available: available, once: once, explain: explain, LANG: LANG };
})();
