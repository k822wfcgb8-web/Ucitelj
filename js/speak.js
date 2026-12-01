// speak.js: the only file that uses Safari's text-to-speech.
// Everything else calls Speak.say(), so a later speech lab can reuse it.
var Speak = (function () {
  var LANG = 'hr-HR';
  var voice = null;      // the Croatian voice, once found

  function available() {
    return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  function isCroatian(v) {
    return /^hr([-_]|$)/i.test(v.lang || '');
  }

  // Voices load a moment after the page opens in Safari, so wait for them.
  function croatianVoices() {
    return new Promise(function (resolve) {
      if (!available()) { resolve([]); return; }
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        var list = speechSynthesis.getVoices().filter(isCroatian);
        if (list.length && !voice) voice = list[0];
        resolve(list);
      }
      if (speechSynthesis.getVoices().length) { finish(); return; }
      speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
      setTimeout(finish, 2500);
    });
  }

  function speakNow(text, opts, resolve) {
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = LANG;
    if (voice) u.voice = voice;
    u.rate = opts.rate || 1;
    u.onend = function () { resolve(true); };
    u.onerror = function () { resolve(false); };
    speechSynthesis.speak(u);
  }

  // Speak Croatian text. When the voice is already known this starts at once,
  // which keeps iPhone and iPad happy (they only allow speech straight after a tap).
  function say(text, opts) {
    opts = opts || {};
    if (!available() || !text) return Promise.resolve(false);
    if (voice) return new Promise(function (resolve) { speakNow(text, opts, resolve); });
    return croatianVoices().then(function () {
      return new Promise(function (resolve) { speakNow(text, opts, resolve); });
    });
  }

  function stop() {
    if (available()) speechSynthesis.cancel();
  }

  function voiceName() { return voice ? voice.name + ' (' + voice.lang + ')' : ''; }

  return { available: available, croatianVoices: croatianVoices, say: say, stop: stop, voiceName: voiceName, LANG: LANG };
})();
