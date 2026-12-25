// progress.js: the Progress page (spec 4.8), Problem words (4.5), practice by filter (3.4)
// and the print view of a deck's word list (7.6). Everything here is worked out from the
// review log and card states, which sync, so every device shows the same numbers.
// All card and deck text is shown with textContent.
var Progress = (function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function el(tag, cls, text) {
    var x = document.createElement(tag);
    if (cls) x.className = cls;
    if (text !== undefined) x.textContent = text;
    return x;
  }
  function btn(label, fn, cls) {
    var b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  // ---------- the course ----------
  // The 111 Tako Lako lessons in order (unit.module.lesson), counting review and test lessons
  // (spec 1). Lesson numbers only, taken from the book's table of contents.
  var TL_LESSONS = ('1.1.1 1.1.2 1.1.3 1.1.4 1.1.5 1.1.6 1.2.1 1.2.2 1.2.3 1.3.1 1.3.2 1.4.1 1.4.2 ' +
    '2.1.1 2.1.2 2.1.3 2.2.1 2.2.2 2.3.1 2.3.2 2.3.3 2.3.4 2.3.5 2.4.1 2.4.2 ' +
    '3.1.1 3.1.2 3.1.3 3.1.4 3.1.5 3.1.6 3.1.7 3.1.8 3.2.1 3.2.2 3.3.1 3.3.2 ' +
    '4.1.1 4.1.2 4.1.3 4.1.4 4.1.5 4.2.1 4.2.2 4.2.3 4.3.1 4.3.2 ' +
    '5.1.1 5.1.2 5.2.1 5.2.2 5.2.3 5.2.4 5.2.5 5.3.1 5.3.2 ' +
    '6.1.1 6.1.2 6.2.1 6.2.2 6.3.1 6.3.2 6.4.1 6.4.2 6.5.1 6.5.2 ' +
    '7.1.1 7.1.2 7.1.3 7.1.4 7.2.1 7.2.2 7.3.1 7.3.2 7.4.1 7.4.2 ' +
    '8.1.1 8.1.2 8.1.3 8.2.1 8.2.2 8.3.1 8.3.2 8.3.3 8.4.1 8.4.2 ' +
    '9.1.1 9.1.2 9.1.3 9.1.4 9.2.1 9.2.2 9.2.3 9.2.4 9.3.1 9.3.2 9.3.3 9.4.1 9.4.2 ' +
    '10.1.1 10.1.2 10.1.3 10.1.4 10.1.5 10.2.1 10.2.2 10.3.1 10.3.2 10.3.3 10.4.1 10.4.2').split(' ');
  var TOTAL = TL_LESSONS.length;          // 111
  var GOAL_PER_WEEK = 2;                  // spec 1: about 2 lessons a week
  var LEECH = 4;                          // spec 4.5: forgotten 4 times or more = a problem word
  var CLEAR_STREAK = 3;                   // spec 4.5: right 3 times in a row since the last miss = off the list
  var CLEAR_DAYS = 21;                    // spec 4.5: or next review 21 days or more away = off the list
  var WEEK = 7 * FSRS.DAY;
  var MAX_CARD_MS = 2 * 60 * 1000;        // a card left on screen longer than this counts as 2 minutes

  // Position of a lesson in the course (0 = 1.1.1). Lessons not in the list fall between neighbours.
  function idx(lesson) {
    var i = TL_LESSONS.indexOf(String(lesson || ''));
    if (i >= 0) return i;
    for (var k = 0; k < TOTAL; k++) if (Library.compareLessons(TL_LESSONS[k], lesson) > 0) return k;
    return TOTAL;
  }

  function realLog() {
    return Store.get('reviews', []).filter(function (r) { return r.deck !== 'sample'; });
  }

  // Lessons done: every lesson before the one new cards are coming from now (the same lesson the
  // Today screen names). If every open card has been started, lessons up to the current one count.
  function lessonsDone() {
    var nn = Cards.nextNew();
    var cur = Library.study().lesson;
    if (nn && nn.lesson) return Math.min(idx(nn.lesson), idx(cur) + 1);
    return Math.min(TOTAL, idx(cur) + 1);
  }

  // When each lesson was first reached: the first answer on any card of that lesson.
  // Returns points [{ t, n }] where n = lessons reached so far, for the chart.
  function reachedPoints(log) {
    var first = {};
    log.forEach(function (r) {
      var c = Cards.card(r.card);
      if (!c || !c.lesson || c._deck === 'mine') return;
      var i = idx(c.lesson);
      if (first[i] === undefined || r.t < first[i]) first[i] = r.t;
    });
    var pts = Object.keys(first).map(function (i) { return { t: first[i], n: Number(i) + 1 }; });
    pts.sort(function (a, b) { return a.t - b.t; });
    var best = 0;
    return pts.filter(function (p) { if (p.n > best) { best = p.n; return true; } return false; });
  }

  function fmtDate(t) {
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // ---------- numbers ----------
  function stats(now) {
    var log = realLog().slice().sort(function (a, b) { return a.t - b.t; });
    var s = { log: log, start: log.length ? log[0].t : 0, done: lessonsDone(), current: Library.study().lesson };

    // Retention (spec 1: aim for 85% of review cards right over 30 days).
    var since = now - 30 * FSRS.DAY;
    var rev = 0, revOk = 0, all = 0, allOk = 0;
    log.forEach(function (r) {
      if (r.t < since) return;
      all += 1; if (r.rating > 1) allOk += 1;
      if (r.from === 'review') { rev += 1; if (r.rating > 1) revOk += 1; }
    });
    s.retention = { rev: rev, revOk: revOk, all: all, allOk: allOk };

    // Due in the next 7 days, day by day.
    var st = Cards.states();
    var end = Cards.endOfDay(now);
    s.due = [0, 0, 0, 0, 0, 0, 0];
    Cards.studyCards().forEach(function (c) {
      var x = st[c.id];
      if (!x || x.state === 'new') return;
      var d = x.due < end ? 0 : Math.floor((x.due - end) / FSRS.DAY) + 1;
      if (d < 7) s.due[d] += 1;
    });

    // Time and days studied, by study day (a day runs from 4 am).
    var days = {};
    log.forEach(function (r) {
      var k = Cards.dayKey(r.t);
      days[k] = (days[k] || 0) + Math.min(r.ms || 0, MAX_CARD_MS);
    });
    s.days = days;
    s.weeks = [];
    for (var w = 0; w < 4; w++) {
      var mins = 0, n = 0;
      for (var d2 = 0; d2 < 7; d2++) {
        var k2 = Cards.dayKey(now - (w * 7 + d2) * FSRS.DAY);
        if (days[k2]) { n += 1; mins += days[k2]; }
      }
      s.weeks.push({ mins: Math.round(mins / 60000), days: n });
    }
    return s;
  }

  // Cards in each group: learned (in review), learning, not started (open), later (lesson not reached).
  function groups() {
    var st = Cards.states();
    var open = {};
    Cards.studyCards().forEach(function (c) { open[c.id] = true; });
    var out = {}, order = [];
    function g(key, label) {
      if (!out[key]) { out[key] = { label: label, learned: 0, learning: 0, fresh: 0, later: 0 }; order.push(key); }
      return out[key];
    }
    Cards.allCards().forEach(function (c) {
      var grp;
      if (c._deck === 'verbs') grp = g('verbs', 'Verbs');
      else if (c._deck === 'csob') grp = g('csob', 'Class (CSOB)');
      else if (c._deck === 'mine') grp = g('mine', 'My cards');
      else if (c._deck === 'sample') grp = g('sample', 'Sample deck');
      else {
        var u = c.lesson ? String(c.lesson).split('.')[0] : '?';
        grp = g('u' + u, 'Unit ' + u);
      }
      var x = st[c.id];
      if (!open[c.id]) grp.later += 1;
      else if (!x || x.state === 'new') grp.fresh += 1;
      else if (x.state === 'review') grp.learned += 1;
      else grp.learning += 1;
    });
    var rank = function (k) { return k.charAt(0) === 'u' ? 0 : k === 'verbs' ? 1 : k === 'csob' ? 2 : k === 'mine' ? 3 : 4; };
    order.sort(function (a, b) {
      return (rank(a) - rank(b)) || ((parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0));
    });
    return order.map(function (k) { out[k].key = k; return out[k]; });
  }

  // Problem words: open cards forgotten LEECH times or more after being learned (FSRS lapses).
  // The review log tells "I don't remember" from "I don't know" and plain wrong answers (rev 4.9).
  function misses() {
    var m = {};
    realLog().forEach(function (r) {
      if (r.rating !== 1) return;
      var x = m[r.card] || (m[r.card] = { forgot: 0, unknown: 0, wrong: 0, total: 0 });
      x.total += 1;
      if (r.miss === 'forgot') x.forgot += 1;
      else if (r.miss === 'unknown') x.unknown += 1;
      else x.wrong += 1;
    });
    return m;
  }
  // Right answers in a row since the card's last miss (Again), from the review log.
  function streaks() {
    var out = {};
    realLog().slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (r) {
      out[r.card] = r.rating === 1 ? 0 : (out[r.card] || 0) + 1;
    });
    return out;
  }
  // A card leaves Problem words and Getting close once it is right 3 times in a row since its
  // last miss, or its next review is 21 days or more away. A new miss brings it back.
  function recovered(x, run) {
    if ((run || 0) >= CLEAR_STREAK) return true;
    return x.state === 'review' && x.last > 0 && (x.due - x.last) >= CLEAR_DAYS * FSRS.DAY;
  }
  // Back and forth (1.7.0): the card was going well and then slipped. A slip is a miss after a run of
  // right answers spread over several days (same-day repeats count as one day). One slip after 3 days
  // or more is enough, or two slips after 2 days or more. It ends like Problem words: right 3 times
  // in a row since the last miss, or next review 21 days or more away. This answer is not in the log
  // until it is rated, so correct brings it in (leave it out for practice that is not saved).
  // Returns '' or 'slipped' (this answer is the miss) or 'shaky'.
  var SLIP_ONE = 3, SLIP_TWICE = 2;
  function backAndForth(c, correct) {
    var log = realLog().filter(function (r) { return r.card === c.id; }).sort(function (a, b) { return a.t - b.t; })
      .map(function (r) { return { t: r.t, ok: r.rating > 1 }; });
    if (correct !== undefined) log.push({ t: Date.now(), ok: !!correct });
    var run = 0, days = {}, big = 0, small = 0;
    log.forEach(function (r) {
      if (r.ok) { run += 1; days[Cards.dayKey(r.t)] = true; return; }
      var n = Object.keys(days).length;
      if (n >= SLIP_ONE) big += 1;
      if (n >= SLIP_TWICE) small += 1;
      run = 0; days = {};
    });
    if (!big && small < 2) return '';
    if (correct === false) return 'slipped';
    return recovered(Cards.stateOf(c.id), run) ? '' : 'shaky';
  }
  function isProblem(x, run) { return !!x && x.lapses >= LEECH && !recovered(x, run); }
  function problemCards() {
    var st = Cards.states(), sk = streaks();
    return Cards.studyCards().filter(function (c) { return isProblem(st[c.id], sk[c.id]); })
      .sort(function (a, b) { return st[b.id].lapses - st[a.id].lapses; });
  }
  // Getting close: forgotten twice or three times, or missed 4 times or more in all,
  // and not yet recovered (same test as Problem words).
  function watchCards() {
    var st = Cards.states(), m = misses(), sk = streaks();
    return Cards.studyCards().filter(function (c) {
      var x = st[c.id];
      if (!x || x.lapses >= LEECH || recovered(x, sk[c.id])) return false;
      return x.lapses >= 2 || (m[c.id] && m[c.id].total >= 4);
    }).sort(function (a, b) { return ((m[b.id] || {}).total || 0) - ((m[a.id] || {}).total || 0); });
  }
  function problemCount() { return problemCards().length; }

  // ---------- Progress page ----------
  var hooks = { go: null, practice: null };
  function init(h) { hooks = h; }

  function render() {
    var now = Date.now();
    var s = stats(now);

    // Course and the on-track line
    var cur = Library.lessons().filter(function (l) { return l.id === s.current; })[0];
    $('p-course').textContent = 'Current lesson: ' + s.current + (cur && cur.title ? ' ' + cur.title : '') +
      '. Lessons done: ' + s.done + ' of ' + TOTAL + '.';
    var track = $('p-track');
    clear($('p-chart'));
    if (!s.start) {
      track.textContent = 'The on-track line starts with your first answer on a class card.';
    } else {
      var goalEnd = s.start + (TOTAL / GOAL_PER_WEEK) * WEEK;
      var weeks = (now - s.start) / WEEK;
      var goalNow = Math.min(TOTAL, Math.floor(weeks * GOAL_PER_WEEK));
      var diff = s.done - goalNow;
      var lines = ['Goal: ' + GOAL_PER_WEEK + ' lessons a week from your first answer (' + fmtDate(s.start) + '), finishing around ' + fmtDate(goalEnd) + '.',
        'By today the goal is ' + goalNow + (goalNow === 1 ? ' lesson' : ' lessons') + '; you have done ' + s.done + ': ' +
        (diff > 0 ? diff + (diff === 1 ? ' lesson' : ' lessons') + ' ahead.' : diff < 0 ? -diff + (diff === -1 ? ' lesson' : ' lessons') + ' behind.' : 'right on track.')];
      if (weeks >= 2 && s.done > 0) {
        var finish = now + ((TOTAL - s.done) / (s.done / weeks)) * WEEK;
        lines.push('At your pace so far you would finish around ' + fmtDate(finish) + '.');
      } else lines.push('An expected finish date shows after two weeks of study.');
      track.textContent = lines.join('\n');
      $('p-chart').appendChild(chart(s, now, goalEnd));
    }

    // Retention
    var r = s.retention;
    var rp = r.rev ? Math.round(100 * r.revOk / r.rev) : null;
    $('p-ret').textContent = (rp === null ? 'No review cards answered in the last 30 days yet (cards still being learned do not count).' :
      'Review cards right in the last 30 days: ' + rp + '% (' + r.revOk + ' of ' + r.rev + '). Goal: 85% or more.') +
      (r.all ? '\nAll answers, including cards still being learned: ' + Math.round(100 * r.allOk / r.all) + '% of ' + r.all + '.' : '');
    $('p-ret').className = 'status' + (rp === null ? '' : rp >= 85 ? ' pass' : ' warn');
    var names = ['Today', 'Tomorrow'];
    var dd = s.due.map(function (n, i) {
      var label = names[i] || new Date(now + i * FSRS.DAY).toLocaleDateString(undefined, { weekday: 'short' });
      return label + ' ' + n;
    });
    $('p-due').textContent = 'Due in the next 7 days: ' + s.due.reduce(function (a, b) { return a + b; }, 0) + ' (' + dd.join(' · ') + ').';

    // Cards per unit and deck
    var tb = $('p-cards');
    clear(tb);
    groups().forEach(function (g) {
      var tr = el('tr');
      tr.appendChild(el('th', '', g.label));
      [g.learned, g.learning, g.fresh, g.later].forEach(function (n) { tr.appendChild(el('td', '', String(n))); });
      tb.appendChild(tr);
    });

    // Problem words
    var np = problemCount(), nw = watchCards().length;
    $('p-problems').textContent = np ? np + (np === 1 ? ' problem word' : ' problem words') + ' (forgotten ' + LEECH + ' times or more).' :
      'No problem words yet (a card becomes one when it has been forgotten ' + LEECH + ' times after being learned).';
    if (nw) $('p-problems').textContent += ' ' + nw + (nw === 1 ? ' card is' : ' cards are') + ' getting close.';

    // Time and days studied. No day-in-a-row streak (1.5.0): a missed day should not wipe anything out.
    var wk = s.weeks.map(function (w, i) {
      return (i === 0 ? 'Last 7 days' : i === 1 ? 'The week before' : i + ' weeks before') + ': ' + w.mins + ' min on ' + w.days + (w.days === 1 ? ' day' : ' days');
    });
    $('p-time').textContent = 'Days studied this week: ' + s.weeks[0].days + ' of the last 7.\n' + wk.join('\n');

    // Claude spending
    var sp = $('p-spend');
    clear(sp);
    Tutor.spendText().forEach(function (line) { sp.appendChild(el('p', line.charAt(0) === '·' ? 'hint small' : 'status', line)); });
  }

  // The on-track chart: the goal line from 0 to 111 lessons, and the lessons reached so far.
  // Inline SVG drawn with attributes only (the Content Security Policy allows no inline styles).
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var x = document.createElementNS(NS, tag);
    for (var k in attrs) x.setAttribute(k, attrs[k]);
    if (text !== undefined) x.textContent = text;
    return x;
  }
  function chart(s, now, goalEnd) {
    var W = 600, H = 220, L = 36, R = 12, T = 12, B = 30;
    var t0 = s.start, t1 = Math.max(goalEnd, now);
    function X(t) { return L + (W - L - R) * (t - t0) / (t1 - t0); }
    function Y(n) { return T + (H - T - B) * (1 - n / TOTAL); }
    var g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': 'Lessons done compared with the goal' });
    [0, 25, 50, 75, 100, TOTAL].forEach(function (n) {
      g.appendChild(svg('line', { x1: L, x2: W - R, y1: Y(n), y2: Y(n), class: 'grid' }));
      g.appendChild(svg('text', { x: L - 6, y: Y(n) + 4, class: 'axis', 'text-anchor': 'end' }, String(n)));
    });
    g.appendChild(svg('text', { x: L, y: H - 8, class: 'axis' }, fmtDate(t0)));
    g.appendChild(svg('text', { x: W - R, y: H - 8, class: 'axis', 'text-anchor': 'end' }, fmtDate(t1)));
    g.appendChild(svg('line', { x1: X(t0), y1: Y(0), x2: X(goalEnd), y2: Y(TOTAL), class: 'goal' }));
    g.appendChild(svg('line', { x1: X(now), x2: X(now), y1: T, y2: H - B, class: 'today' }));
    // Lessons reached, as steps, ending at today's lessons done.
    var pts = reachedPoints(s.log);
    var d = 'M' + X(t0) + ' ' + Y(0), last = 0;
    pts.forEach(function (p) { var n = Math.max(0, p.n - 1); d += ' L' + X(p.t) + ' ' + Y(last) + ' L' + X(p.t) + ' ' + Y(n); last = n; });
    d += ' L' + X(now) + ' ' + Y(last) + ' L' + X(now) + ' ' + Y(s.done);
    g.appendChild(svg('path', { d: d, class: 'mine' }));
    g.appendChild(svg('circle', { cx: X(now), cy: Y(s.done), r: 4, class: 'mine-dot' }));
    return g;
  }

  // ---------- Problem words screen ----------
  function renderProblems() {
    var list = problemCards(), watch = watchCards(), m = misses(), st = Cards.states(), sk = streaks();
    var box = $('pw-list');
    clear(box);
    $('pw-intro').textContent = list.length ?
      list.length + (list.length === 1 ? ' card has' : ' cards have') + ' been forgotten ' + LEECH + ' times or more after being learned.' :
      'No problem words yet. A card becomes one when it has been forgotten ' + LEECH + ' times after being learned.';
    $('pw-intro').textContent += ' A card leaves this page once you get it right ' + CLEAR_STREAK +
      ' times in a row, or its next review is ' + CLEAR_DAYS + ' days or more away.';
    $('pw-practice').disabled = !list.length;
    $('pw-help').hidden = !Claude.ready() || !list.length;
    list.forEach(function (c) { box.appendChild(pwRow(c, st[c.id], m[c.id], sk[c.id])); });
    var wb = $('pw-watch');
    clear(wb);
    $('pw-watch-box').hidden = !watch.length;
    $('pw-watch-sum').textContent = 'Getting close (' + watch.length + ')';
    watch.forEach(function (c) { wb.appendChild(pwRow(c, st[c.id], m[c.id], sk[c.id])); });
    $('pw-msg').textContent = '';
  }
  function pwRow(c, x, miss, run) {
    var row = el('div', 'pw-row');
    var body = el('div', 'pw-body');
    body.appendChild(el('p', 'pw-word', Tutor.cardWord(c)));
    var bits = [];
    if (c.lesson) bits.push('lesson ' + c.lesson);
    bits.push('forgotten ' + (x ? x.lapses : 0) + '× after learning');
    if (miss) {
      var why = [];
      if (miss.forgot) why.push('“I don’t remember” ' + miss.forgot + '×');
      if (miss.unknown) why.push('“I don’t know” ' + miss.unknown + '×');
      if (miss.wrong) why.push('wrong ' + miss.wrong + '×');
      if (why.length) bits.push(why.join(', '));
    }
    if (run) bits.push('right ' + run + '× in a row now (' + CLEAR_STREAK + ' clears it)');
    body.appendChild(el('p', 'hint small', bits.join(' · ')));
    row.appendChild(body);
    var tools = el('div', 'pw-tools');
    var say = c.speak || (c.type === 'recognition' ? c.front : c.back);
    if (say) tools.appendChild(btn('🔊', function () { Speak.say(say, { rate: Cards.settings().rate }); }, 'small-speak'));
    tools.appendChild(btn('❓ Ask my teacher', function (ev) {
      Tutor.askTeacherAbout(c);
      ev.target.disabled = true;
      ev.target.textContent = '✓ Added';
    }, 'quiet'));
    row.appendChild(tools);
    return row;
  }
  $('pw-practice').addEventListener('click', function () { startPractice('problems'); });
  $('pw-help').addEventListener('click', function () { Tutor.problemHelp(problemCards()); });

  // ---------- practice by filter (spec 3.4) ----------
  function matcher(f) {
    var st = Cards.states(), sk = streaks();
    if (f === 'problems') return function (c) { return isProblem(st[c.id], sk[c.id]); };
    if (f === 'verbs') return function (c) { return c._deck === 'verbs'; };
    if (f === 'csob') return function (c) { return c._deck === 'csob'; };
    if (f === 'mine') return function (c) { return c._deck === 'mine'; };
    if (f.indexOf('unit:') === 0) {
      var u = f.slice(5);
      return function (c) { return /^tl-/.test(c._deck) && String(c.lesson || '').split('.')[0] === u; };
    }
    return function () { return true; };
  }
  function filterOptions() {
    var st = Cards.states();
    var started = Cards.studyCards().filter(function (c) { var x = st[c.id]; return x && x.state !== 'new'; });
    var units = {};
    started.forEach(function (c) { if (/^tl-/.test(c._deck) && c.lesson) units[String(c.lesson).split('.')[0]] = true; });
    var opts = [['problems', 'Problem words only']];
    Object.keys(units).sort(function (a, b) { return a - b; }).forEach(function (u) { opts.push(['unit:' + u, 'Unit ' + u]); });
    opts.push(['verbs', 'Verbs only'], ['csob', 'Class (CSOB) cards only'], ['mine', 'My cards only']);
    return opts.map(function (o) {
      var m = matcher(o[0]);
      var n = started.filter(function (c) { return m(c, st[c.id]); }).length;
      return { value: o[0], label: o[1] + ' (' + n + ')', n: n };
    });
  }
  function renderPractice() {
    var sel = $('pr-filter');
    var was = sel.value;
    clear(sel);
    filterOptions().forEach(function (o) {
      var op = el('option', '', o.label);
      op.value = o.value;
      op.disabled = !o.n;
      sel.appendChild(op);
    });
    var first = Array.prototype.filter.call(sel.options, function (o) { return !o.disabled; })[0];
    if (was && Array.prototype.some.call(sel.options, function (o) { return o.value === was && !o.disabled; })) sel.value = was;
    else if (first) sel.value = first.value;
    $('pr-go').disabled = !first;
    $('pr-msg').textContent = first ? '' : 'Practice opens once you have started some cards.';
  }
  function startPractice(f) {
    var q = Cards.practiceQueue(matcher(f), Date.now(), 20);
    if (!q.reviews.length) {
      var m = $('pr-msg');
      m.textContent = 'No started cards match that yet.';
      return;
    }
    if (hooks.practice) hooks.practice(q);
  }
  $('pr-go').addEventListener('click', function () { startPractice($('pr-filter').value); });
  $('pr-today').addEventListener('click', function () {
    var q = Cards.todayQueue(Date.now());
    if (!q.reviews.length) { $('pr-msg').textContent = 'No reviewed cards yet today. Do your review first, then come back.'; return; }
    if (hooks.practice) hooks.practice(q);
  });

  // ---------- print view (spec 7.6) ----------
  function renderPrintChoices() {
    var sel = $('pv-deck');
    var was = sel.value;
    clear(sel);
    var all = el('option', '', 'All decks');
    all.value = '';
    sel.appendChild(all);
    Cards.poolDecks().forEach(function (d) {
      var o = el('option', '', d.title);
      o.value = d.deck;
      sel.appendChild(o);
    });
    if (was) sel.value = was;
    renderPrint();
  }
  // One row per word or phrase: the meaning cards hold the Croatian and the English.
  function renderPrint() {
    var deck = $('pv-deck').value, onlyOpen = $('pv-open').checked, notes = $('pv-notes').checked;
    var cards = (onlyOpen ? Cards.studyCards() : Cards.allCards()).filter(function (c) {
      return c.type === 'recognition' && c._deck !== 'sample' && (!deck || c._deck === deck);
    });
    var seen = {};
    cards = cards.filter(function (c) {
      var k = c.front.toLowerCase();
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    }).sort(function (a, b) { return Library.compareLessons(a.lesson || '0', b.lesson || '0') || (a.order - b.order); });
    var title = deck ? (Cards.poolDecks().filter(function (d) { return d.deck === deck; })[0] || {}).title : 'All decks';
    $('pv-title').textContent = 'Word list: ' + (title || deck) + (onlyOpen ? ' (lessons reached, up to ' + Library.study().lesson + ')' : '');
    $('pv-count').textContent = cards.length + (cards.length === 1 ? ' word or phrase' : ' words and phrases') + ' · printed ' + fmtDate(Date.now());
    var tb = $('pv-rows');
    clear(tb);
    var lastLesson = null;
    cards.forEach(function (c) {
      if (c.lesson !== lastLesson) {
        var h = el('tr', 'pv-lesson');
        var th = el('th', '', c.lesson ? 'Lesson ' + c.lesson : 'No lesson');
        th.colSpan = 3;
        h.appendChild(th);
        tb.appendChild(h);
        lastLesson = c.lesson;
      }
      var tr = el('tr');
      var hr = el('td', 'pv-hr', c.front);
      hr.setAttribute('lang', 'hr');
      var en = el('td', 'pv-en', c.back);
      if (notes && c.note) en.appendChild(el('span', 'pv-note', c.note));
      // A speaker on each row (0.4.4). The "Speak slowly" switch above the list decides the speed,
      // so one button per row is enough. The speakers are not printed.
      var sp = el('td', 'pv-say no-print');
      var say = c.speak || c.front;
      sp.appendChild(btn('🔊', function () {
        var rate = Cards.settings().rate;
        if ($('pv-slow').checked) Speak.slow(say, rate); else Speak.say(say, { rate: rate });
      }, 'small-speak'));
      sp.firstChild.setAttribute('aria-label', 'Hear it');
      tr.appendChild(sp);
      tr.appendChild(hr);
      tr.appendChild(en);
      tb.appendChild(tr);
    });
  }
  ['pv-deck', 'pv-open', 'pv-notes'].forEach(function (id) { $(id).addEventListener('change', renderPrint); });
  $('pv-print').addEventListener('click', function () { window.print(); });
  // On/off switch, remembered on this device.
  $('pv-slow').checked = !!Cards.settings().listSlow;
  $('pv-slow').addEventListener('change', function () { Speak.croatianVoices(); Cards.saveSetting('listSlow', $('pv-slow').checked); });

  return {
    init: init, render: render, renderProblems: renderProblems, renderPractice: renderPractice,
    renderPrintChoices: renderPrintChoices, problemCount: problemCount, backAndForth: backAndForth, TOTAL: TOTAL
  };
})();
