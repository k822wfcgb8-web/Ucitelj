// review.js: the review screen. Shows one card at a time, marks typed answers,
// and saves the rating. All card text is shown with textContent.
var Review = (function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function show(el, on) { el.hidden = !on; }

  var queue = null;
  var current = null;     // the card on screen
  var spoken = '';        // the Croatian to play for this card right now
  var started = 0;        // when this card appeared
  var result = null;      // { how, given, correct }
  var again = {};         // dry run: cards already sent round once more after a miss
  var looked = false;     // this card has had its "Look again" nudge (one each time it is shown)
  var suggested = 0;      // the rating picked for the learner
  var lastId = null;
  var onFinish = null;
  var session = { count: 0, correct: 0 };
  var dry = false;        // this answer is practice only and is not saved

  var KIND = {
    recognition: 'What does it mean?',
    production: 'Say it in Croatian',
    listening: 'Listen and type the Croatian you hear',
    verb: 'Write the Croatian verb form',
    fillin: 'Fill the gap in Croatian',
    soundpair: 'Sound pair',
    picture: 'What is this in Croatian?'
  };

  // ---------- audio ----------
  function play(slow) {
    if (!spoken) return;
    var rate = Cards.settings().rate;
    if (slow) Speak.slow(spoken, rate); else Speak.say(spoken, { rate: rate });
  }
  ['hear', 'hear2'].forEach(function (id) { $(id).addEventListener('click', function () { play(false); }); });
  ['slower', 'slower2'].forEach(function (id) { $(id).addEventListener('click', function () { play(true); }); });

  // ---------- helper keys: insert č ć š ž đ without closing the keyboard ----------
  // On iPad and iPhone, changing the box's text directly leaves the on-screen keyboard
  // thinking the word is still the old one, so the next letters can go wrong until the
  // keyboard is closed. insertText types the letter the way the keyboard would, so the
  // keyboard stays in step. Older browsers without it fall back to changing the text.
  function insert(ch) {
    var inp = $('typed');
    inp.focus();
    try { if (document.execCommand('insertText', false, ch)) return; } catch (e) { /* fall back */ }
    var s = inp.selectionStart === null ? inp.value.length : inp.selectionStart;
    var e = inp.selectionEnd === null ? inp.value.length : inp.selectionEnd;
    inp.value = inp.value.slice(0, s) + ch + inp.value.slice(e);
    inp.setSelectionRange(s + ch.length, s + ch.length);
    inp.focus();
  }
  Array.prototype.forEach.call(document.querySelectorAll('#keys .key'), function (b) {
    b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); insert(b.dataset.ch); });
    b.addEventListener('click', function (ev) { if (ev.detail === 0) insert(b.dataset.ch); }); // keyboard use
  });

  // ---------- start / stop ----------
  // q: a ready-made queue: a lesson (lesson.js) or a practice session (progress.js).
  function start(done, q) {
    onFinish = done;
    queue = q;
    session = { count: 0, correct: 0, started: Date.now(), practice: !!queue.practice, dry: !!queue.dry, lesson: queue.coach ? queue.coach.kind() : '' };
    show($('counts'), !queue.coach);
    show($('lesson-part'), !!queue.coach);
    lessonStep(null);
    again = {};
    lastId = null;
    nextCard();
  }

  function finish(nextAt) {
    Speak.stop();
    if (Tutor.isOpen()) Tutor.close();
    current = null;
    if (onFinish) onFinish(session, nextAt);
  }

  $('end').addEventListener('click', function () { finish(null); });

  function updateCounts() {
    if (queue.coach) {
      var p = queue.coach.progress();
      $('lp-name').textContent = p.part;
      $('lp-hr').textContent = p.hr;
      $('lp-left').textContent = p.left ? p.left + ' to go' : '';
      return;
    }
    var c = Cards.counts(queue);
    $('r-new').textContent = c.fresh;
    $('r-learning').textContent = c.learning;
    $('r-reviews').textContent = c.reviews;
  }

  // ---------- show a card ----------
  function nextCard() {
    // A lesson (lesson.js) decides for itself what comes next, and can put a teaching step in between.
    var n = queue.coach ? queue.coach.next(lastId) : Cards.next(queue, Date.now(), lastId);
    updateCounts();
    if (n.done) { finish(n.nextAt); return; }
    lessonStep(n.step || null);
    if (n.step) return;
    dry = !!(queue.dry || n.dry);
    current = n.card;
    result = null;
    looked = false;
    started = Date.now();
    render(current);
  }

  // Show a lesson's teaching step in place of the card, or (null) the card again.
  function lessonStep(step) {
    var box = $('lesson-step');
    show(box, !!step);
    show($('card'), !step);
    while (box.firstChild) box.removeChild(box.firstChild);
    if (!step) return;
    current = null;
    result = null;
    show($('rates'), false);
    $('rate-hint').textContent = '';
    window.scrollTo(0, 0);
    var used = false;
    step(box, function () { if (used) return; used = true; Speak.stop(); nextCard(); });
  }

  function render(c) {
    show($('result'), false);
    show($('rates'), false);
    show($('diff'), false);
    show($('type-box'), false);
    show($('pick-box'), false);
    show($('claude-row'), false);
    $('rate-hint').textContent = '';
    $('kind').textContent = KIND[c.type] || '';
    $('from-lesson').textContent = Cards.lessonLabel(c);
    // Picture (emoji, spec 4.2 rev 4.6): shown with the English prompt and on picture cards;
    // on recognition cards only after answering, so it does not give the meaning away.
    $('pic').textContent = (c.type === 'production' || c.type === 'picture') ? (c.pic || '') : '';
    $('prompt').removeAttribute('lang');
    $('prompt-hint').textContent = '';
    $('note').textContent = '';
    $('coach-note').textContent = '';
    show($('also'), false);
    $('answer').textContent = '';
    spoken = c.speak || '';

    var showSpeaker = true;
    var autoplay = Cards.settings().autoplay;

    if (c.type === 'recognition') {
      // Pick the meaning from four (spec 4.2): the right one and three others from the deck.
      $('prompt').textContent = c.front;
      $('prompt').setAttribute('lang', 'hr');
      $('prompt-hint').textContent = 'Pick the meaning.';
      c._right = c.back;
      choices(shuffle([c.back].concat(distractors(c, 3))), false, true);
    } else if (c.type === 'listening') {
      $('prompt').textContent = '🎧';
      $('prompt-hint').textContent = 'Type what you hear. Play it as often as you like.';
      autoplay = true;
      openTyping();
    } else if (c.type === 'soundpair') {
      var opts = (c.options || []).slice();
      spoken = opts[Math.floor(Math.random() * opts.length)] || '';
      c._heard = spoken;
      $('prompt').textContent = '🎧';
      $('prompt-hint').textContent = 'Which one did you hear?';
      c._right = spoken;
      choices(opts, true, false);
      autoplay = true;
    } else {
      // production, verb, fillin: nothing Croatian is played until the answer is shown
      showSpeaker = false;
      autoplay = false;
      if (c.type === 'production') $('prompt').textContent = c.front;
      else if (c.type === 'picture') {
        $('prompt').textContent = '';
        $('pic').textContent = c.pic || c.front;
        $('prompt-hint').textContent = c.hint ? 'Hint: ' + c.hint + '. Type the Croatian word.' : 'Type the Croatian word.';
      } else if (c.type === 'verb') {
        $('prompt').textContent = c.front;
        $('prompt').setAttribute('lang', 'hr');
        $('prompt-hint').textContent = c.note || '';
      } else {
        $('prompt').textContent = c.front;
        $('prompt').setAttribute('lang', 'hr');
        $('prompt-hint').textContent = c.hint ? '(' + c.hint + ')' : '';
      }
      openTyping();
    }
    show($('hear'), showSpeaker);
    show($('slower'), showSpeaker);
    if (autoplay) play(false);
  }

  function openTyping() {
    var inp = $('typed');
    inp.value = '';
    inp.disabled = false;
    show($('typo-ask'), false);
    show(inp, true);
    show($('type-box'), true);
    show($('check'), true);
    show($('giveup'), true);
    // "I don't remember" only makes sense for a card you have seen before.
    show($('forgot'), !isNew(current));
    show($('keys'), true);
    show($('key-hint'), true);
    // Say it aloud (spec 4.10): only when switched on for this device and the card may be spoken.
    var canSay = Cards.settings().aloud && Listen.available() && speakable(current);
    show($('say'), canSay);
    $('say').disabled = false;
    $('say').textContent = '🎤 Say it';
    $('say-live').textContent = '';
    show($('say-live'), false);
    // A card you may also speak gets the cursor too, but only with a keyboard and mouse or trackpad:
    // on a touch screen the on-screen keyboard would come up and cover the card.
    if (!canSay || desk()) inp.focus();
  }
  function desk() { return !!(window.matchMedia && window.matchMedia('(any-pointer: fine)').matches); }

  // The open answer box on screen now, if there is one: a typed card, or "Put it right" in a lesson.
  function answerBox() {
    if (!$('lesson-step').hidden) return $('lesson-step').querySelector('.step-input');
    return current && !result && !$('card').hidden && !$('type-box').hidden && !$('typed').disabled ? $('typed') : null;
  }

  // Which cards may be answered by speaking: the deck says so (aloud), and verb forms
  // (spec 4.2 lists them). Cards from My cards and the sample deck have no flag: their
  // English-to-Croatian and picture cards may be spoken.
  function speakable(c) {
    if (c.aloud === true || c.type === 'verb') return true;
    return c.aloud === undefined && (c.type === 'production' || c.type === 'picture');
  }

  function isNew(c) { return Cards.stateOf(c.id).state === 'new'; }

  // ---------- answering ----------
  // Once answered, hide the typing helpers and the top speaker buttons (the result has its own).
  function tidy() {
    show($('keys'), false);
    show($('key-hint'), false);
    show($('hear'), false);
    show($('slower'), false);
  }

  // ---------- choices (meaning cards and sound pairs) ----------
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // Wrong choices (spec 4.2). First the look-alike wrong answers written for the card
  // in the deck (field "wrong": the same sentence with a word, person or detail changed).
  // Then meanings of other cards, the most alike first: sharing the most words with the
  // right meaning (or the Croatian), close in length, phrases with phrases.
  var SMALL = { a: 1, an: 1, the: 1, is: 1, are: 1, am: 1, i: 1, to: 1, of: 1, and: 1, in: 1, it: 1, 'man': 1, woman: 1, informal: 1, formal: 1 };
  function words(t) {
    var out = {};
    String(t || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}\p{N}']+/u).forEach(function (w) {
      if (w && !SMALL[w]) out[w] = 1;
    });
    return out;
  }
  function overlap(a, b) {
    var n = 0, k;
    for (k in a) if (b[k]) n++;
    return n;
  }
  function distractors(c, n) {
    var seen = {};
    seen[c.back.toLowerCase()] = true;
    var out = [];
    shuffle((c.wrong || []).slice()).forEach(function (w) {
      var k = String(w).toLowerCase();
      if (out.length < n && w && !seen[k]) { seen[k] = true; out.push(w); }
    });
    if (out.length >= n) return out;
    var isPhrase = /\s/.test(c.front);
    var wb = words(c.back), wf = words(c.front), len = c.back.length;
    var pool = Cards.allCards().filter(function (x) { return x.type === 'recognition' && x.id !== c.id; });
    // Never offer a meaning that is part of the right one (or the other way round):
    // "Hello" next to "Good afternoon / Hello" would also be right.
    var inside = function (a, b) { for (var k in a) if (!b[k]) return false; return true; };
    pool = pool.filter(function (x) {
      var wx = words(x.back);
      return !inside(wx, wb) && !inside(wb, wx);
    });
    if (!isPhrase) {
      // Single words: any other word's meaning, as before.
      shuffle(pool).sort(function (p, q) { return (/\s/.test(p.front) ? 1 : 0) - (/\s/.test(q.front) ? 1 : 0); });
      pool.forEach(function (x) {
        var k = x.back.toLowerCase();
        if (out.length < n && !seen[k]) { seen[k] = true; out.push(x.back); }
      });
      return out;
    }
    var scored = pool.map(function (x) {
      var score = overlap(wb, words(x.back)) * 3 + overlap(wf, words(x.front)) * 2;
      if (/\s/.test(x.front) === isPhrase) score += 2;
      score -= Math.min(2, Math.abs(x.back.length - len) / 15);
      return { x: x, score: score + Math.random() * 0.9 };
    });
    scored.sort(function (p, q) { return q.score - p.score; });
    scored.forEach(function (p) {
      var k = p.x.back.toLowerCase();
      if (out.length < n && !seen[k]) { seen[k] = true; out.push(p.x.back); }
    });
    return out;
  }

  function choices(opts, croatian, dontKnow) {
    var box = $('pick-box');
    while (box.firstChild) box.removeChild(box.firstChild);
    box.classList.toggle('stack', !croatian);
    opts.forEach(function (o, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick' + (croatian ? '' : ' meaning');
      if (croatian) b.setAttribute('lang', 'hr');
      b.textContent = o;
      b.dataset.value = o;
      b.dataset.n = String(i + 1);
      b.addEventListener('click', function () { picked(o); });
      box.appendChild(b);
    });
    if (dontKnow) {
      // Two finer "no" answers (rev 4.9). Both count as Again; the log keeps which one.
      if (!isNew(current)) box.appendChild(dunno("I don't remember", 'forgot'));
      box.appendChild(dunno("I don't know", 'unknown'));
    }
    show(box, true);
  }

  function dunno(label, miss) {
    var d = document.createElement('button');
    d.type = 'button';
    d.className = 'pick dunno';
    d.textContent = label;
    d.dataset.value = '';
    d.dataset.miss = miss;
    d.addEventListener('click', function () { picked('', miss); });
    return d;
  }

  $('check').addEventListener('click', checkTyped);
  $('say').addEventListener('click', sayIt);
  $('forgot').addEventListener('click', function () { giveUp('forgot'); });
  $('unknown').addEventListener('click', function () { giveUp('unknown'); });
  $('typed').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); checkTyped(); }
  });

  function checkTyped() {
    if (!current || result) return;
    var inp = $('typed');
    // The card's answers, plus any answer Claude accepted with "Was I right?" (spec 4.3).
    var answers = [current.back].concat(current.alt || [], Tutor.altsFor(current.id));
    var m = Marking.mark(inp.value, answers);
    // The proofreading nudge (0.4.10, reworded in 1.8.0): one more try when the answer is nearly right.
    // It says that something is off, never where.
    if (!m.correct && Cards.settings().typo && !looked) {
      var kind = Marking.typoKind(inp.value, answers);
      if (kind) {
        looked = true;
        $('typo-ask').textContent = kind === 'keyboard'
          ? 'Look again before I mark this. It looks like a keyboard mix-up (y / z, or č ć š ž đ on the Croatian keyboard). Then press Check.'
          : 'Look again before I mark this. Something small is off. Read it slowly, then press Check.';
        show($('typo-ask'), true);
        inp.focus();
        return;
      }
    }
    show($('typo-ask'), false);
    result = { how: 'typed', given: inp.value, correct: m.correct };
    if (looked) result.looked = true;
    tidy();
    inp.disabled = true;
    show($('check'), false);
    show($('giveup'), false);

    var v = $('verdict');
    v.className = 'verdict ' + (m.correct ? 'pass' : 'fail');
    Marking.showResult(v, m.typed ? Marking.closeness(m) : 'half',
      m.correct ? '✓ Correct' : !m.typed ? '✗ No answer' :
      m.diacriticsOnly ? '✗ Almost: check the marked letters (č ć š ž đ count)' :
      m.nearMiss ? '✗ Close, but not quite' : '✗ Not quite');

    // 0.4.12: the letter-by-letter lines compare with the nearest right answer, which may be one of
    // the card's other right answers; then the label says so, so it never seems to clash with the main answer.
    if (!m.correct && m.typed) drawDiff(m.ops, m.matched && m.matched !== current.back ? 'Nearest right answer' : 'Answer');
    showTypedAnswer();

    if (m.correct) showRates(FSRS.GOOD, [2, 3, 4], '');
    else if (m.nearMiss) showRates(FSRS.AGAIN, [1, 2, 3], 'Wrong counts as Again. On a near miss you may choose Hard or Good.');
    else showRates(FSRS.AGAIN, [1], '');
    claudeButtons();
  }

  // ---------- Say it aloud (spec 4.10) ----------
  // Safari turns speech into text (Apple dictation, listen.js); the text is marked in code like a
  // typed answer, except that diacritics are not strict: dictation picks the nearest real word and
  // cannot reliably tell č from ć. Pronunciation is never judged.
  var listening = false;
  function sayIt() {
    if (!current || result || listening) return;
    var c = current;
    listening = true;
    Speak.stop();
    var btn = $('say'), live = $('say-live');
    btn.disabled = true;
    btn.textContent = '🎤 Listening… say it now';
    live.textContent = '';
    show(live, true);
    Listen.once({ onEvent: function (name, detail) {
      if (current !== c) return;
      if (name === 'words' && detail) live.textContent = 'Hearing: ' + detail;
      if (name === 'retry') live.textContent = 'Starting the microphone again…';
    } }).then(function (r) {
      listening = false;
      if (current !== c || result) return;
      btn.disabled = false;
      btn.textContent = '🎤 Say it again';
      if (!r.texts.length) {
        live.textContent = Listen.explain(r.error || 'no-speech') + ' You can also type the answer.';
        if (desk()) $('typed').focus();
        return;
      }
      markSpoken(r.texts);
    });
  }

  function markSpoken(texts) {
    var answers = [current.back].concat(current.alt || [], Tutor.altsFor(current.id));
    var plainAnswers = answers.filter(Boolean).map(Marking.plain);
    var cand = texts.map(function (t) { return { text: t, m: Marking.mark(Marking.plain(t), plainAnswers) }; });
    var best = cand.filter(function (x) { return x.m.correct; })[0] ||
      cand.slice().sort(function (a, b) { return dist(a.m) - dist(b.m); })[0];
    var m = best.m;
    result = { how: 'spoken', given: best.text, heard: texts.slice(), correct: m.correct };
    tidy();
    var inp = $('typed');
    inp.disabled = true;
    show(inp, false);       // nothing was typed: the box would only look empty
    show($('check'), false);
    show($('giveup'), false);
    show($('say'), false);
    $('say-live').textContent = 'You said: ' + best.text + (texts.length > 1 && !m.correct ? '  (also heard: ' + texts.filter(function (x) { return x !== best.text; }).join(' / ') + ')' : '');
    var v = $('verdict');
    v.className = 'verdict ' + (m.correct ? 'pass' : 'fail');
    Marking.showResult(v, Marking.closeness(m), m.correct ? '✓ Correct (spoken)' : m.nearMiss ? '✗ Close, but not quite' : '✗ Not quite');
    showTypedAnswer();
    if (m.correct) showRates(FSRS.GOOD, [2, 3, 4], 'Spoken answers are marked by the words heard, not the accent.');
    else if (m.nearMiss) showRates(FSRS.AGAIN, [1, 2, 3], 'Dictation can mishear. If you said it right, you may choose Hard or Good.');
    else showRates(FSRS.AGAIN, [1], 'Wrong counts as Again. If dictation misheard you, type the answer next time.');
    claudeButtons();
  }
  function dist(m) { return m.ops.filter(function (o) { return o.op !== 'match'; }).length; }

  // "I don't remember" (seen it before, it's gone) or "I don't know" (never really learned it).
  // Both are Again for the scheduler; the review log keeps which one for the Progress page (spec 4.2, rev 4.9).
  function giveUp(miss) {
    if (!current || result) return;
    var inp = $('typed');
    result = { how: 'typed', given: '', correct: false, miss: miss };
    tidy();
    inp.disabled = true;
    show($('check'), false);
    show($('giveup'), false);
    var v = $('verdict');
    v.className = 'verdict fail';
    Marking.showResult(v, 'half', miss === 'forgot' ? 'It slipped away. Here it is:' : 'New to you? Here it is:');
    showTypedAnswer();
    showRates(FSRS.AGAIN, [1], miss === 'forgot' ? 'It comes back soon.' : 'It comes back soon. Explain can teach it to you.');
    claudeButtons();
  }

  function showTypedAnswer() {
    $('answer').textContent = current.type === 'fillin' ? (current.example || current.back) : current.back;
    $('answer').setAttribute('lang', 'hr');
    $('note').textContent = current.type === 'verb' ? '' : (current.note || '');
    showAlsoRight();
    verbForms();
    if (queue.coach) $('coach-note').textContent = queue.coach.comment(current, result);
    spoken = current.speak || current.back;
    show($('hear2'), true); show($('slower2'), true);
    show($('result'), true);
    if (Cards.settings().autoplay) play(false);
  }

  // 0.4.12: the card's other right answers, under the main one ("Also right: pisac, spisatelj"),
  // including any Claude accepted with "Was I right?". Not on verb cards, whose extras are only
  // the same form with the person in front.
  function showAlsoRight() {
    var el = $('also');
    var main = Marking.plain(current.back || '').toLowerCase();
    var seen = {}, list = [];
    if (current.type !== 'verb') {
      (current.alt || []).concat(Tutor.altsFor(current.id)).forEach(function (a) {
        var k = Marking.plain(a || '').toLowerCase();
        if (!a || k === main || seen[k]) return;
        seen[k] = true; list.push(a);
      });
    }
    el.textContent = list.length ? 'Also right: ' + list.join(', ') : '';
    show(el, list.length > 0);
  }

  // The verb table under the answer of a verb card (verbs.js). Folded, so the rating buttons stay
  // in view; open when the answer was wrong.
  function verbForms() {
    var d = $('verb-forms'), t = Verbs.table(current);
    show(d, !!t);
    if (!t) return;
    d.querySelector('summary').textContent = 'All forms of ' + Verbs.of(current).inf;
    d.lastElementChild.replaceChildren(t);
    d.open = !result.correct;
  }

  // The Claude and teacher buttons under the answer (tutor.js).
  function claudeButtons() {
    var c = current;
    Tutor.afterAnswer(c, result, {
      dry: dry,
      // "Was I right?" said yes: count the answer as right and allow Hard, Good or Easy.
      accept: function () {
        if (current !== c || !result) return;
        result.correct = true;
        result.claude = 'accepted';
        Marking.showResult($('verdict'), 'right', '✓ Accepted: Claude says your answer is also right');
        $('verdict').className = 'verdict pass';
        showRates(FSRS.GOOD, [2, 3, 4], '');
        claudeButtons();   // Explain and Was I right? are no longer needed
      }
    });
  }

  function picked(o, miss) {
    if (!current || result) return;
    var ok = o === current._right;
    result = { how: 'tapped', given: o, correct: ok };
    if (miss) result.miss = miss;
    tidy();
    Array.prototype.forEach.call($('pick-box').children, function (b) {
      b.disabled = true;
      if (b.dataset.value === current._right) b.classList.add('right');
      else if (o && b.dataset.value === o) b.classList.add('wrong');
    });
    var v = $('verdict');
    v.className = 'verdict ' + (ok ? 'pass' : 'fail');
    if (current.type === 'soundpair') {
      Marking.showResult(v, ok ? 'right' : 'off', ok ? '✓ Correct' : '✗ It was the other one');
      $('answer').textContent = 'You heard: ' + current._right;
      $('answer').setAttribute('lang', 'hr');
    } else {
      Marking.showResult(v, ok ? 'right' : o ? 'off' : 'half', ok ? '✓ Correct' : (o ? '✗ Not that one' : miss === 'forgot' ? 'It slipped away. Here it is:' : 'Here it is'));
      if (current.pic) $('pic').textContent = current.pic;
      $('answer').textContent = current.front + ' = ' + current.back;
      $('answer').removeAttribute('lang');
      spoken = current.speak || current.front;
    }
    $('note').textContent = current.note || '';
    verbForms();
    show($('result'), true);
    if (ok) showRates(FSRS.GOOD, [2, 3, 4], '');
    else showRates(FSRS.AGAIN, [1], '');
    claudeButtons();
  }

  // Letter by letter: what was typed (mistakes marked) and the answer (missed letters marked).
  function drawDiff(ops, label) {
    var t = $('diff-typed'), w = $('diff-want');
    $('diff-want-lbl').textContent = label || 'Answer';
    while (t.firstChild) t.removeChild(t.firstChild);
    while (w.firstChild) w.removeChild(w.firstChild);
    ops.forEach(function (o) {
      if (o.op === 'match') { add(t, o.typed, 'ok'); add(w, o.want, ''); }
      else if (o.op === 'sub') {
        var dia = Marking.isDiacritic(o.want) || Marking.isDiacritic(o.typed);
        add(t, o.typed, dia ? 'bad dia' : 'bad');
        add(w, o.want, dia ? 'want dia' : 'want');
      }
      else if (o.op === 'extra') add(t, o.typed, 'extra');
      else add(w, o.want, Marking.isDiacritic(o.want) ? 'want dia' : 'want');
    });
    show($('diff'), true);
  }
  function add(parent, ch, cls) {
    var s = document.createElement('span');
    s.textContent = ch === ' ' ? ' ' : ch;
    if (cls) s.className = cls;
    parent.appendChild(s);
  }

  // ---------- rating ----------
  var rateButtons = Array.prototype.slice.call(document.querySelectorAll('#rates .rate'));
  var RATE = ['', 'Again', 'Hard', 'Good', 'Easy'];
  function showRates(pick, allowed, hint) {
    suggested = pick;
    var st = Cards.stateOf(current.id);
    var pv = FSRS.preview(st, Date.now(), Cards.aimFor(current, st));
    if (queue.coach && dry) allowed = [pick];     // practice inside a lesson: nothing to choose
    rateButtons.forEach(function (b) {
      var g = Number(b.dataset.g);
      b.hidden = allowed.indexOf(g) < 0;
      b.classList.toggle('picked', g === pick);
      b.querySelector('b').textContent = queue.coach && dry ? 'Next' : RATE[g];
      b.querySelector('small').textContent = dry ? '' : FSRS.describeDelay(pv[g].due - Date.now());
    });
    $('rate-hint').textContent = queue.coach && dry
      ? (queue.coach.kind() === 'look' ? 'Part of your second look' : 'Part of today’s lesson') + ': a quick repeat. It does not change when this word comes back.'
      : queue.dry
      ? 'Practice only: nothing is saved and your schedule does not change.' + (pick === FSRS.AGAIN ? ' A miss comes round once more at the end.' : '')
      : hint || '';
    show($('rates'), true);
    try { $('rates').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* older Safari */ }
    var p = rateButtons[pick - 1];
    if (p && !p.hidden) p.focus();
  }
  rateButtons.forEach(function (b) {
    b.addEventListener('click', function () { rate(Number(b.dataset.g)); });
  });

  function rate(g) {
    if (!current || !result) return;
    var info = result;
    info.ms = Date.now() - started;
    if (queue.coach) {
      var c = current, after = null;
      if (!dry) { info.mode = 'lesson'; after = Cards.answer(queue, c, g, info, Date.now()); }
      queue.coach.rated(c, g, info, after, dry);
    } else if (queue.dry) {
      // Today's cards again (0.4.11): nothing is saved. A missed card comes round once more.
      var id = current.id;
      queue.reviews = queue.reviews.filter(function (x) { return x.id !== id; });
      if (g === FSRS.AGAIN && !again[id]) { again[id] = true; queue.reviews.push(current); }
    } else {
      Cards.answer(queue, current, g, info, Date.now());
    }
    session.count += 1;
    if (g > FSRS.AGAIN) session.correct += 1;
    lastId = current.id;
    nextCard();
  }

  // Start typing and the letters go into the answer box, even when the cursor is somewhere else
  // (after pressing Hear it, for example). Moving the cursor on keydown is enough: the letter itself lands in the box.
  document.addEventListener('keydown', function (ev) {
    if ($('review').hidden || Tutor.isOpen() || ev.metaKey || ev.ctrlKey || ev.isComposing) return;
    if (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    if (ev.key !== 'Dead' && !/^\p{L}$/u.test(ev.key)) return;
    var box = answerBox();
    if (box) box.focus();
  });

  // Mac keyboard: space shows the answer, 1–4 rate, Enter takes the suggested rating.
  document.addEventListener('keydown', function (ev) {
    if (!current || $('review').hidden || Tutor.isOpen()) return;
    // Typing in another box (the Claude panel) never rates the card.
    if (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) && ev.target.id !== 'typed') return;
    if (ev.target && ev.target.id === 'typed' && !result) return;
    if (!result && (current.type === 'recognition' || current.type === 'soundpair') && /^[1-4]$/.test(ev.key)) {
      var pick = $('pick-box').querySelector('[data-n="' + ev.key + '"]');
      if (pick) { ev.preventDefault(); pick.click(); }
      return;
    }
    if (!result) return;
    if (/^[1-4]$/.test(ev.key)) {
      var b = rateButtons[Number(ev.key) - 1];
      if (b && !b.hidden) { ev.preventDefault(); rate(Number(ev.key)); }
    } else if (ev.key === 'Enter' && ev.target === document.body) {
      ev.preventDefault(); rate(suggested);
    }
  });

  return { start: start, finish: finish };
})();
