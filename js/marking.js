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

  // Letter-level edit operations turning `typed` into `target`:
  // match, sub, extra (typed only), missing (target only).
  // When costs tie, the walk back prefers a match, then an extra/missing letter, then a swap,
  // so letters line up the way a reader would line them up.
  function charDiff(typed, target) {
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
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && d[i][j] === d[i - 1][j - 1]) {
        ops.push({ op: 'match', typed: a[i - 1], want: b[j - 1] });
        i--; j--;
      } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
        ops.push({ op: 'extra', typed: a[i - 1] });
        i--;
      } else if (j > 0 && d[i][j] === d[i][j - 1] + 1) {
        ops.push({ op: 'missing', want: b[j - 1] });
        j--;
      } else {
        ops.push({ op: 'sub', typed: a[i - 1], want: b[j - 1] });
        i--; j--;
      }
    }
    ops.reverse();
    return { ops: ops, distance: d[n][m] };
  }

  // Lines up whole words first (a word can be extra, missing, or paired with a similar word),
  // then marks letters only inside each paired word. Without this, one extra or missing word
  // pushed every letter after it out of line.
  function diff(typed, target) {
    var full = charDiff(typed, target);
    var A = typed ? typed.split(' ') : [], B = target ? target.split(' ') : [];
    var n = A.length, m = B.length, i, j;
    if (n < 2 && m < 2) return full;
    var pair = [], d = [];
    for (i = 0; i < n; i++) {
      pair.push([]);
      for (j = 0; j < m; j++) {
        var r = charDiff(A[i], B[j]);
        var longest = Math.max(Array.from(A[i]).length, Array.from(B[j]).length);
        // Pair two words only when at least half their letters agree.
        pair[i].push(r.distance * 2 <= longest ? r : null);
      }
    }
    function len(w) { return Array.from(w).length + 1; }
    for (i = 0; i <= n; i++) { d.push(new Array(m + 1)); }
    d[0][0] = 0;
    for (i = 1; i <= n; i++) d[i][0] = d[i - 1][0] + len(A[i - 1]);
    for (j = 1; j <= m; j++) d[0][j] = d[0][j - 1] + len(B[j - 1]);
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var best = Math.min(d[i - 1][j] + len(A[i - 1]), d[i][j - 1] + len(B[j - 1]));
        var p = pair[i - 1][j - 1];
        if (p) best = Math.min(best, d[i - 1][j - 1] + p.distance);
        d[i][j] = best;
      }
    }
    var steps = [];
    i = n; j = m;
    while (i > 0 || j > 0) {
      var pp = i > 0 && j > 0 ? pair[i - 1][j - 1] : null;
      if (pp && d[i][j] === d[i - 1][j - 1] + pp.distance) { steps.push({ t: A[i - 1], w: B[j - 1], ops: pp.ops }); i--; j--; }
      else if (i > 0 && d[i][j] === d[i - 1][j] + len(A[i - 1])) { steps.push({ t: A[i - 1] }); i--; }
      else { steps.push({ w: B[j - 1] }); j--; }
    }
    steps.reverse();
    var ops = [], hasT = false, hasW = false;
    steps.forEach(function (s) {
      var sepT = s.t !== undefined && hasT, sepW = s.w !== undefined && hasW;
      if (sepT && sepW) ops.push({ op: 'match', typed: ' ', want: ' ' });
      else if (sepT) ops.push({ op: 'extra', typed: ' ' });
      else if (sepW) ops.push({ op: 'missing', want: ' ' });
      if (s.ops) ops.push.apply(ops, s.ops);
      else if (s.t !== undefined) Array.from(s.t).forEach(function (ch) { ops.push({ op: 'extra', typed: ch }); });
      else Array.from(s.w).forEach(function (ch) { ops.push({ op: 'missing', want: ch }); });
      if (s.t !== undefined) hasT = true;
      if (s.w !== undefined) hasW = true;
    });
    // The distance (used for "correct" and "nearly right") stays the plain letter count.
    return { ops: ops, distance: full.distance };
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

  return { normalize: normalize, plain: plain, diff: diff, charDiff: charDiff, mark: mark, isDiacritic: isDiacritic };
})();
if (typeof module !== 'undefined') module.exports = Marking;
