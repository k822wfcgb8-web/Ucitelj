// marking.js: marks typed answers in code (spec 4.3). Never uses Claude.
// Diacritics are strict: c is not č, and dj is not đ.
// Upper/lower case, extra spaces and punctuation do not count.
var Marking = (function () {
  'use strict';

  var PLAIN = { 'č': 'c', 'ć': 'c', 'š': 's', 'ž': 'z', 'đ': 'd' };

  // Lower case, tidy spaces, drop punctuation. Keeps letters (with their marks), digits, spaces, hyphens.
  function normalize(text) {
    var s = String(text || '').normalize('NFC').toLocaleLowerCase('hr');
    s = s.replace(/[’‘`´]/g, "'");
    s = s.replace(/[^\p{L}\p{N}\s-]/gu, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }

  // Same, with the marks taken off (and "dj" read as d), to spot diacritic-only slips.
  function plain(text) {
    return normalize(text).replace(/dj/g, 'd').replace(/[čćšžđ]/g, function (ch) { return PLAIN[ch]; });
  }

  // Edit operations turning `typed` into `target`: match, sub, extra (typed only), missing (target only).
  function diff(typed, target) {
    var a = Array.from(typed), b = Array.from(target);
    var n = a.length, m = b.length, i, j;
    var d = [];
    for (i = 0; i <= n; i++) { d.push(new Array(m + 1)); d[i][0] = i; }
    for (j = 0; j <= m; j++) d[0][j] = j;
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      }
    }
    var ops = [];
    i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
        ops.push({ op: a[i - 1] === b[j - 1] ? 'match' : 'sub', typed: a[i - 1], want: b[j - 1] });
        i--; j--;
      } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
        ops.push({ op: 'extra', typed: a[i - 1] });
        i--;
      } else {
        ops.push({ op: 'missing', want: b[j - 1] });
        j--;
      }
    }
    ops.reverse();
    return { ops: ops, distance: d[n][m] };
  }

  // Mark one typed answer against the card's answer and its accepted alternatives.
  // Returns { correct, nearMiss, diacriticsOnly, typed, target, ops, matched }.
  function mark(typed, answers) {
    var t = normalize(typed);
    var list = (answers || []).filter(function (x) { return x; });
    var best = null;
    list.forEach(function (ans) {
      var target = normalize(ans);
      var dd = diff(t, target);
      if (!best || dd.distance < best.distance) best = { target: target, original: ans, ops: dd.ops, distance: dd.distance };
    });
    if (!best) return { correct: false, nearMiss: false, diacriticsOnly: false, typed: t, target: '', ops: [], matched: '' };
    var correct = t.length > 0 && best.distance === 0;
    var diacriticsOnly = !correct && t.length > 0 && plain(t) === plain(best.target);
    var allowed = best.target.length <= 6 ? 1 : 2;
    var nearMiss = !correct && t.length > 0 && (diacriticsOnly || best.distance <= allowed);
    return {
      correct: correct, nearMiss: nearMiss, diacriticsOnly: diacriticsOnly,
      typed: t, target: best.target, ops: best.ops, matched: best.original
    };
  }

  function isDiacritic(ch) { return /[čćšžđ]/.test(ch || ''); }

  return { normalize: normalize, plain: plain, diff: diff, mark: mark, isDiacritic: isDiacritic };
})();
if (typeof module !== 'undefined') module.exports = Marking;
