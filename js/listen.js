// listen.js: the only file that uses Safari's speech recognition (Apple dictation).
// Never Chrome's or any Google-backed recognition. Everything else calls Listen.once().
var Listen = (function () {
  var LANG = 'hr-HR';
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function available() {
    return typeof Rec === 'function';
  }

  // The one recogniser that may be running. Only one at a time: on iPhone a second one,
  // or an old one that was never shut down, keeps hold of the microphone and later
  // sessions end at once.
  var current = null;

  // Shut a recogniser down completely: detach its handlers so a stuck engine cannot
  // call back later, then abort it so it lets go of the microphone.
  function kill(rec) {
    if (!rec) return;
    rec.onstart = rec.onresult = rec.onerror = rec.onend = rec.onnomatch = null;
    rec.onaudiostart = rec.onsoundstart = rec.onspeechstart = null;
    try { rec.abort(); } catch (e) { /* ignore */ }
    if (current === rec) current = null;
  }

  // Full reset, for the "Reset microphone" button.
  function reset() {
    kill(current);
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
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
    reset();
    return attempt(opts, silenceMs, timeoutMs).then(function (r) {
      if (!r.texts.length && r.quickEnd && (r.error === 'no-speech' || r.error === 'aborted' || r.error === 'start-failed')) {
        emit(opts, 'retry');
        return pause(400).then(function () { return attempt(opts, silenceMs, timeoutMs); });
      }
      return r;
    });
  }

  // Tell the page what the microphone is doing (for the live log). Never throws.
  function emit(opts, name, detail) {
    if (typeof opts.onEvent !== 'function') return;
    try { opts.onEvent(name, detail); } catch (e) { /* ignore */ }
  }

  function pause(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  function attempt(opts, silenceMs, timeoutMs) {
    return new Promise(function (resolve) {
      if (!available()) { resolve({ texts: [], error: 'not-available' }); return; }
      var rec;
      try { rec = new Rec(); } catch (e) { resolve({ texts: [], error: 'not-available' }); return; }
      current = rec;
      var finals = [];      // alternatives of finished results
      var interim = '';     // words heard so far that are not marked final yet
      var error = null;
      var started = false;
      var finished = false;
      var startedAt = Date.now();
      var silenceTimer = null;
      var timers = [];
      rec.lang = opts.lang || LANG;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = opts.maxAlternatives || 3;

      function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
      function stopNow() {
        try { rec.stop(); } catch (e) { finish(); return; }
        later(finish, 1200);   // if Safari never reports the end, finish anyway
      }
      function finish() {
        if (finished) return;
        finished = true;
        timers.forEach(clearTimeout);
        clearTimeout(silenceTimer);
        kill(rec);             // always let go of the microphone
        emit(opts, 'end', error || (finals.length || interim ? 'ok' : 'nothing'));
        var texts = finals.slice();
        if (!texts.length && interim) texts.push(interim);
        resolve({
          texts: texts,
          error: texts.length ? null : (error || (started ? 'no-speech' : 'start-failed')),
          quickEnd: Date.now() - startedAt < 2000
        });
      }
      rec.onstart = function () { started = true; emit(opts, 'start'); };
      rec.onaudiostart = function () { emit(opts, 'audio'); };
      rec.onsoundstart = function () { emit(opts, 'sound'); };
      rec.onspeechstart = function () { emit(opts, 'speech'); };
      rec.onresult = function (event) {
        var finalText = '', alts = [], tmp = '', finalCount = 0;
        for (var i = 0; i < event.results.length; i++) {
          var result = event.results[i];
          if (result.isFinal) {
            finalCount++;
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
        finals = finalCount > 1 ? [finalText] : alts.filter(function (t, n) { return alts.indexOf(t) === n; });
        interim = (finalText + ' ' + tmp).trim();
        emit(opts, 'words', interim);
        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(stopNow, silenceMs);
      };
      rec.onerror = function (event) { error = event.error || 'error'; emit(opts, 'error', error); };
      rec.onend = finish;
      // Watchdogs: the microphone must start within 4 s, and listening ends at the time limit.
      later(function () { if (!started) { error = error || 'start-failed'; finish(); } }, 4000);
      later(stopNow, timeoutMs);
      try { rec.start(); } catch (e) { error = 'start-failed'; finish(); }
    });
  }

  // Sound-level meter: opens the microphone on its own for a few seconds and reports
  // the loudness (0 to 1) many times a second. It never runs while recognition listens,
  // because on iPhone two users of the microphone can block each other.
  var meterStop = null;
  function meter(onLevel, ms) {
    reset();
    if (meterStop) meterStop();
    return new Promise(function (resolve) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !AC) {
        resolve({ ok: false, error: 'meter-failed' }); return;
      }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var ctx = new AC();
        var src = ctx.createMediaStreamSource(stream);
        var analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        var buf = new Float32Array(analyser.fftSize);
        var peak = 0, frame = null, done = false;
        function tick() {
          analyser.getFloatTimeDomainData(buf);
          var sum = 0;
          for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
          var rms = Math.sqrt(sum / buf.length);
          var db = 20 * Math.log10(rms || 1e-8);           // about -100 (silence) to 0 (very loud)
          var level = Math.max(0, Math.min(1, (db + 70) / 60)); // -70 dB = empty, -10 dB = full
          if (level > peak) peak = level;
          try { onLevel(level, peak); } catch (e) { /* ignore */ }
          frame = requestAnimationFrame(tick);
        }
        function stop() {
          if (done) return;
          done = true;
          meterStop = null;
          cancelAnimationFrame(frame);
          stream.getTracks().forEach(function (t) { t.stop(); });
          try { ctx.close(); } catch (e) { /* ignore */ }
          try { onLevel(0, peak); } catch (e) { /* ignore */ }
          resolve({ ok: true, peak: peak });
        }
        meterStop = stop;
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        tick();
        setTimeout(stop, ms || 5000);
      }, function (err) {
        resolve({ ok: false, error: (err && err.name === 'NotAllowedError') ? 'not-allowed' : 'meter-failed' });
      });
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
      'meter-failed': 'The sound meter could not open the microphone.',
      'start-failed': 'The microphone did not start. Tap \u201cReset microphone\u201d and try again.'
    };
    return help[code] || ('Speech recognition error: ' + code);
  }

  return { available: available, once: once, reset: reset, meter: meter, explain: explain, LANG: LANG };
})();
