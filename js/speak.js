// speak.js: the only file that uses Safari's text-to-speech.
// Everything else calls Speak.say(), so a later speech lab can reuse it.
var Speak = (function () {
  var LANG = 'hr-HR';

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
        resolve(speechSynthesis.getVoices().filter(isCroatian));
      }
      if (speechSynthesis.getVoices().length) { finish(); return; }
      speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
      setTimeout(finish, 2500);
    });
  }

  function say(text, opts) {
    opts = opts || {};
    return croatianVoices().then(function (voices) {
      return new Promise(function (resolve) {
        if (!available()) { resolve(false); return; }
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        u.lang = LANG;
        if (voices.length) u.voice = voices[0];
        u.rate = opts.rate || 1;
        u.onend = function () { resolve(true); };
        u.onerror = function () { resolve(false); };
        speechSynthesis.speak(u);
      });
    });
  }

  return { available: available, croatianVoices: croatianVoices, say: say, LANG: LANG };
})();
