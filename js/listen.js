// listen.js: the only file that uses Safari's speech recognition (Apple dictation).
// Never Chrome's or any Google-backed recognition. Everything else calls Listen.once().
var Listen = (function () {
  var LANG = 'hr-HR';
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function available() {
    return typeof Rec === 'function';
  }

  // Listen for one phrase. Resolves with { texts: [...], error: null | 'code' }.
  //
  // iPhone Safari tends to end a non-continuous session almost at once, so we listen
  // continuously and stop ourselves: shortly after the learner stops speaking, or at the
  // time limit. If the session dies straight away with nothing heard (common on the very
  // first try after opening), we quietly start it once more.
  function once(opts) {
    opts = opts || {};
    var silenceMs = opts.silenceMs || 1300;
    var timeoutMs = opts.timeoutMs || 8000;
    // Croatian playback and the microphone share the audio on iPhone: stop playback first.
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    return attempt(opts, silenceMs, timeoutMs).then(function (r) {
      if (!r.texts.length && r.quickEnd && (r.error === 'no-speech' || r.error === 'aborted')) {
        return attempt(opts, silenceMs, timeoutMs);
      }
      return r;
    });
  }

  function attempt(opts, silenceMs, timeoutMs) {
    return new Promise(function (resolve) {
      if (!available()) { resolve({ texts: [], error: 'not-available' }); return; }
      var rec;
      try { rec = new Rec(); } catch (e) { resolve({ texts: [], error: 'not-available' }); return; }
      var finals = [];      // alternatives of finished results
      var interim = '';     // words heard so far that are not marked final yet
      var error = null;
      var finished = false;
      var startedAt = Date.now();
      var silenceTimer = null;
      rec.lang = opts.lang || LANG;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = opts.maxAlternatives || 3;

      function stopSoon() {
        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(function () {
          try { rec.stop(); } catch (e) { finish(); }
          setTimeout(finish, 1500);
        }, silenceMs);
      }
      function finish() {
        if (finished) return;
        finished = true;
        clearTimeout(limitTimer);
        clearTimeout(silenceTimer);
        var texts = finals.slice();
        if (!texts.length && interim) texts.push(interim);
        resolve({
          texts: texts,
          error: texts.length ? null : (error || 'no-speech'),
          quickEnd: Date.now() - startedAt < 2000
        });
      }
      rec.onresult = function (event) {
        var finalText = '', alts = [], tmp = '';
        for (var i = 0; i < event.results.length; i++) {
          var result = event.results[i];
          if (result.isFinal) {
            finalText += (finalText ? ' ' : '') + (result[0].transcript || '').trim();
            for (var j = 0; j < result.length; j++) {
              var t = (result[j].transcript || '').trim();
              if (t) alts.push(t);
            }
          } else {
            tmp += (result[0].transcript || '');
          }
        }
        // One final result: keep its alternatives. Several: join the best guesses.
        var finalCount = 0;
        for (var k = 0; k < event.results.length; k++) if (event.results[k].isFinal) finalCount++;
        finals = finalCount > 1 ? [finalText] : alts.filter(function (t, n) { return alts.indexOf(t) === n; });
        interim = (finalText + ' ' + tmp).trim();
        stopSoon();
      };
      rec.onerror = function (event) { error = event.error || 'error'; };
      rec.onend = finish;
      var limitTimer = setTimeout(function () {
        try { rec.stop(); } catch (e) { /* ignore */ }
        setTimeout(finish, 1500);
      }, timeoutMs);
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
