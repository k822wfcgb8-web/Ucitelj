// tutor.js: Claude in the app (spec 4.6), Questions for my teacher (4.7), notes, flags,
// My cards and the spend meter (5.3).
// Every Claude call starts from a button the learner presses. Replies are shown with textContent.
// Everything this file keeps (questions, notes, flags, my cards, accepted answers, Claude usage)
// is saved as events through library.js, so it follows the learner to every device.
var Tutor = (function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function show(el, on) { el.hidden = !on; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  // ---------- saved lists ----------
  function list(name) { return Store.get('tutor.' + name, []); }
  function saveList(name, v) { Store.set('tutor.' + name, v); }
  function addOnce(name, item) {
    var l = list(name);
    if (l.some(function (x) { return x.id === item.id; })) return false;
    l.push(item);
    l.sort(function (a, b) { return a.t - b.t; });
    saveList(name, l);
    return true;
  }

  // Events from this device are applied at once; the same events from other devices arrive by sync.
  var apply = {
    usage: function (e) { addOnce('usage', { id: e.id, t: e.t, dev: e.dev, task: e.task, tier: e.tier, cost: Number(e.cost) || 0 }); },
    question: function (e) {
      addOnce('questions', { id: e.id, t: e.t, kind: e.qkind || 'question', text: String(e.text || ''), detail: String(e.detail || ''),
        card: e.card || '', deck: e.deck || '', done: false });
    },
    'question-done': function (e) {
      var l = list('questions');
      l.forEach(function (q) { if (q.id === e.id) q.done = e.done !== false; });
      saveList('questions', l);
    },
    // Delete removes a question for good, on every device (a test, a mistake, something no longer needed).
    'question-del': function (e) { saveList('questions', list('questions').filter(function (q) { return q.id !== e.id; })); },
    note: function (e) { addOnce('notes', { id: e.id, t: e.t, card: e.card || '', title: String(e.title || ''), text: String(e.text || '') }); },
    mycard: function (e) {
      addOnce('mycards', { id: e.id, t: e.t, hr: String(e.hr || ''), en: String(e.en || ''), note: String(e.note || ''), lesson: String(e.lesson || '') });
    },
    'mycard-del': function (e) { saveList('mycards', list('mycards').filter(function (c) { return c.id !== e.id; })); },
    alt: function (e) {
      var a = Store.get('tutor.alts', {});
      var l = a[e.card] || [];
      if (e.answer && l.indexOf(e.answer) < 0) l.push(String(e.answer));
      a[e.card] = l;
      Store.set('tutor.alts', a);
    }
  };
  Object.keys(apply).forEach(function (k) { Library.onEvent(k, apply[k]); });
  function record(e) {
    Library.addEvent(e);
    apply[e.kind](e);
    if (onChange) onChange();
  }
  var onChange = null;

  // ---------- what the learner already knows ----------
  function lessonText() {
    var s = Library.study();
    var l = Library.lessons().filter(function (x) { return x.id === s.lesson; })[0];
    return 'Tako Lako lesson ' + s.lesson + (l && l.title ? ' (' + l.title + ')' : '');
  }
  // The Croatian of every open card the learner has started (spec 4.6: stay inside what was learned).
  function learnedWords() {
    var seen = {}, out = [];
    Cards.studyCards().forEach(function (c) {
      var st = Cards.stateOf(c.id);
      if (st.state === 'new') return;
      var hr = c.type === 'recognition' || c.type === 'listening' ? c.front : c.type === 'fillin' ? (c.example || c.back) : c.back;
      hr = String(hr || '').trim();
      if (hr && !seen[hr.toLowerCase()]) { seen[hr.toLowerCase()] = true; out.push(hr); }
    });
    return out.slice(-700);
  }

  var RULES = [
    'You are a patient Croatian tutor inside a flashcard app used by one adult beginner (an English speaker) who follows the Tako Lako course and a weekly class.',
    'Teach in English and use Croatian grammar terms (nominativ, genitiv, akuzativ, lokativ, and so on).',
    'All Croatian must be correct standard Croatian: ijekavian forms, Croatian vocabulary (not Serbian or Bosnian), and correct diacritics č ć š ž đ.',
    'Stay inside what the learner has already learned. If you must use a new word, give its meaning in brackets.',
    'When you name a grammatical form or case (for example feminine plural, akuzativ, lokativ), also state the ending rule with an arrow and show the change on the word, for example: cipele is feminine plural, so čija → čije (feminine plural: -a → -e). Verb endings the same way: igrati → igraš (ti: -aš).',
    'Be brief and friendly. Write plain text only: no Markdown, no asterisks, no headings, no tables. Short paragraphs, or a short list with a dash at the start of each line.',
    'If you are not completely sure about a point of Croatian, start your reply with a line beginning "UNSURE:" that says what you are unsure of, then answer as best you can. The learner will check it with their teacher.'
  ].join('\n');

  function systemBlocks() {
    var w = learnedWords();
    return [RULES,
      'Where the learner is: ' + lessonText() + '.\n' +
      (w.length ? 'Croatian words and phrases the learner has studied so far:\n' + w.join('; ') : 'The learner has not studied any cards yet.')];
  }

  var KIND = { recognition: 'meaning card (Croatian shown, learner picks the English)', production: 'production card (English shown, learner types the Croatian)',
    listening: 'listening card (Croatian spoken, learner types it)', verb: 'verb form card', fillin: 'fill-the-gap card',
    soundpair: 'sound pair card', picture: 'picture card (emoji shown, learner types the Croatian)' };
  function describeCard(c) {
    if (!c) return '';
    var lines = ['Card type: ' + (KIND[c.type] || c.type)];
    if (c.type === 'picture') lines.push('Picture: ' + (c.pic || c.front) + (c.hint ? ' (hint: ' + c.hint + ')' : ''));
    else if (c.type !== 'listening') lines.push('Front: ' + c.front + (c.hint ? ' (' + c.hint + ')' : ''));
    lines.push('Answer: ' + (c.type === 'fillin' && c.example ? c.back + ' (full sentence: ' + c.example + ')' : c.back));
    if (c.alt && c.alt.length) lines.push('Also accepted: ' + c.alt.join(', '));
    if (c.note) lines.push('Card note: ' + c.note);
    if (c.lesson) lines.push('Tako Lako lesson: ' + c.lesson);
    if (c.source) lines.push('Source: ' + c.source);
    return lines.join('\n');
  }
  // The Croatian word or phrase a card is about.
  function cardWord(c) {
    if (!c) return '';
    if (c.type === 'recognition') return c.front + ' (' + c.back + ')';
    if (c.type === 'production' || c.type === 'picture') return c.back + ' (' + (c.type === 'picture' ? c.hint || c.pic : c.front) + ')';
    if (c.type === 'verb') return c.back + ' (' + c.front + ')';
    return c.back;
  }

  // ---------- the panel ----------
  var P = null;   // what the panel is doing now
  function els() {
    return { box: $('tutor'), title: $('t-title'), about: $('t-about'), ask: $('t-ask'), input: $('t-input'), keys: $('t-keys'),
      harder: $('t-harder-row'), go: $('t-go'), status: $('t-status'), reply: $('t-reply'), unsure: $('t-unsure'),
      cost: $('t-cost'), acts: $('t-acts'), add: $('t-add'), addHr: $('t-add-hr'), addEn: $('t-add-en'), extra: $('t-extra') };
  }
  var reusedAt = 0;   // when an open panel was last started again (Another sentence)
  function isOpen() { return !$('tutor').hidden; }

  function open(cfg) {
    var e = els();
    P = cfg;
    P.busy = false;
    reusedAt = isOpen() ? Date.now() : 0;
    e.title.textContent = cfg.title;
    e.about.textContent = cfg.about || '';
    show(e.about, !!cfg.about);
    e.input.value = '';
    e.input.placeholder = cfg.placeholder || '';
    e.input.setAttribute('lang', cfg.croatianInput ? 'hr' : 'en');
    e.box.querySelector('.sheet').insertBefore(e.ask, e.status);   // a conversation moves it below the answers
    show(e.ask, !!cfg.input);
    show(e.keys, !!cfg.croatianInput);
    show(e.harder, !!cfg.harder);
    $('t-harder').checked = false;
    e.go.textContent = cfg.goLabel || 'Ask Claude';
    e.go.disabled = false;   // 1.3.2: it stays off if the last panel was closed before Claude replied
    e.status.textContent = '';
    e.status.className = 'status';
    e.reply.textContent = '';
    show(e.unsure, false);
    e.cost.textContent = '';
    clear(e.acts);
    clear(e.extra);
    show(e.add, false);
    show(e.box, true);
    document.body.classList.add('sheet-open');
    if (cfg.input) setTimeout(function () { try { e.input.focus(); } catch (x) { /* ignore */ } }, 50);
    if (cfg.auto) cfg.auto();
  }
  function close() {
    show($('tutor'), false);
    document.body.classList.remove('sheet-open');
    P = null;
    if (onChange) onChange();
  }
  $('t-close').addEventListener('click', close);
  // 0.4.13: a second Close at the bottom, so a long answer does not need scrolling back up.
  // 1.5.0: Another sentence makes the panel shorter, so the second click of a double click could land here.
  $('t-close2').addEventListener('click', function () { if (Date.now() - reusedAt > 500) close(); });
  // A click outside closes a panel that is only for reading. 1.5.0: a panel with a writing box stays
  // open, so a stray click (or selecting text past the edge of the box) never loses what was written.
  $('tutor').addEventListener('click', function (ev) { if (ev.target === $('tutor') && P && !P.input) close(); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && isOpen()) close(); });

  $('t-go').addEventListener('click', function () { if (P && P.onGo && !P.busy) P.onGo($('t-input').value.trim()); });
  $('t-input').addEventListener('keydown', function (ev) {
    // Enter sends; Shift+Enter makes a new line.
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); $('t-go').click(); }
  });
  Array.prototype.forEach.call(document.querySelectorAll('#t-keys .key'), function (b) {
    b.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      var inp = $('t-input');
      inp.focus();
      // Type it the way the keyboard would, so the iPad keyboard stays in step (see review.js).
      try { if (document.execCommand('insertText', false, b.dataset.ch)) return; } catch (x) { /* fall back */ }
      var s = inp.selectionStart === null ? inp.value.length : inp.selectionStart;
      var en = inp.selectionEnd === null ? inp.value.length : inp.selectionEnd;
      inp.value = inp.value.slice(0, s) + b.dataset.ch + inp.value.slice(en);
      inp.setSelectionRange(s + 1, s + 1);
      inp.focus();
    });
  });

  function button(label, fn, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener('click', fn);
    return b;
  }

  // Tidy what Claude wrote for plain-text display (it is still shown with textContent).
  function tidy(text) {
    return String(text || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*\*\s+/gm, '- ').trim();
  }

  // A face for a checked sentence (1.6.0): Claude ends its reply with a MARK line, which is taken off
  // and shown as a face and a few words. No MARK line, or an unsure Claude: no face.
  var MARK_ASK = ' End your reply with exactly one last line, one of: MARK: RIGHT (nothing to correct), MARK: NEARLY (one or two small slips), ' +
    'MARK: PARTLY (several mistakes, but much of it is right) or MARK: WRONG (mostly wrong, or it means something else).';
  var MARKS = {
    RIGHT: ['right', 'Correct', 'pass'], NEARLY: ['near', 'Nearly right', ''],
    PARTLY: ['half', 'Partly right', ''], WRONG: ['off', 'Not right yet', 'fail']
  };
  function showMark(word) {
    var k = MARKS[word];
    $('t-status').className = 'verdict ' + k[2];
    Marking.showResult($('t-status'), k[0], k[1]);
  }

  // Ask Claude for one task and show the answer. Resolves with the result (text without any UNSURE line).
  function call(task, userText, opts) {
    opts = opts || {};
    var e = els();
    var mine = P;
    P.busy = true;
    e.go.disabled = true;
    e.status.textContent = 'Asking Claude…';
    e.status.className = 'status';
    e.reply.textContent = opts.waiting || '';
    show(e.unsure, false);
    e.cost.textContent = '';
    clear(e.acts);
    return Claude.run(task, systemBlocks(), userText).then(function (r) {
      if (r.costUsd) record({ kind: 'usage', id: uid(), task: task, tier: r.tier, cost: Math.round(r.costUsd * 1e6) / 1e6 });
      // The panel was closed or reused meanwhile: report it as not done, so no caller reads a reply that was never shown.
      if (P !== mine) return { ok: false, closed: true, error: 'The panel was closed.', tier: r.tier, costUsd: r.costUsd };
      P.busy = false;
      e.go.disabled = false;
      if (!r.ok) { e.status.textContent = r.error; e.status.className = 'status fail'; if (opts.onFail) opts.onFail(); return r; }
      e.status.textContent = '';
      var text = tidy(r.text);   // tidy() turns a missing text into ''
      var unsure = '';
      var m = /^\s*UNSURE:\s*(.*)\n?/i.exec(text);
      if (m) { unsure = m[1].trim(); text = text.slice(m[0].length).trim(); }
      var mk = opts.marked ? /^[ \t]*MARK:[ \t]*(RIGHT|NEARLY|PARTLY|WRONG)\b.*$/im.exec(text) : null;
      if (mk) {
        text = text.replace(mk[0], '').trim();
        r.mark = mk[1].toUpperCase();
        // Nearly right: the answer is held back once, so the learner can look again first (1.8.0).
        r.held = !!opts.hold && !unsure && r.mark === 'NEARLY';
        if (!unsure && !r.held) showMark(r.mark);
      }
      r.shown = text;
      r.unsure = unsure;
      if (!opts.noShow && !r.held) e.reply.textContent = text;
      e.cost.textContent = Claude.MODELS[r.tier].name + ' · about ' + money(r.costUsd, true);
      if (unsure) {
        e.unsure.textContent = 'Unsure — ask your teacher: ' + unsure + ' (Added to Questions for my teacher.)';
        show(e.unsure, true);
        record({ kind: 'question', qkind: 'unsure', id: uid(), text: (opts.question || P.title) + ' (Claude was unsure: ' + unsure + ')',
          detail: text, card: P.card ? P.card.id : '', deck: P.card ? P.card._deck : '' });
      }
      if (!opts.noActs && !r.held) replyActions(opts.question || P.title, text);
      return r;
    });
  }

  // Under every Claude reply: This looks wrong, Questions for my teacher, and (Ask the professor) Save to notes.
  function replyActions(question, text) {
    var e = els();
    var c = P.card;
    e.acts.appendChild(button('⚑ This looks wrong', function (ev) {
      record({ kind: 'question', qkind: 'flag', id: uid(), text: 'Claude’s answer may be wrong: ' + question, detail: text,
        card: c ? c.id : '', deck: c ? c._deck : '' });
      done(ev.target, 'Flagged for review and added to your questions');
    }));
    e.acts.appendChild(button('❓ Add to my questions', function (ev) {
      record({ kind: 'question', qkind: 'question', id: uid(), text: question, detail: text, card: c ? c.id : '', deck: c ? c._deck : '' });
      done(ev.target, 'Added to Questions for my teacher');
    }));
    if (P.notes) {
      e.acts.appendChild(button('📝 Save to notes', function (ev) {
        record({ kind: 'note', id: uid(), card: c ? c.id : '', title: question, text: text });
        done(ev.target, 'Saved to your notes' + (c ? ' (linked to this card)' : ''));
      }));
    }
  }
  function done(b, label) { b.disabled = true; b.textContent = '✓ ' + label; }

  // ---------- the buttons ----------
  // miss: 'unknown' ("I don't know": teach it from scratch) or 'forgot' ("I don't remember": a memory hook).
  function explain(c, given, miss) {
    var where = 'Say which Tako Lako lesson it is taught in' + (c.source ? ' and mention the source line on the card' : '') + '. ';
    var ask, q;
    if (miss === 'unknown') {
      q = 'Teach me this';
      ask = 'The learner pressed "I don\'t know": treat it as new to them. Teach it briefly from scratch: what it means, how it is used, ' +
        'and any rule, case or ending involved, with one short example sentence and its English. ' + where +
        'Finish with one short tip for remembering it.';
    } else if (miss === 'forgot') {
      q = 'Help me remember this';
      ask = 'The learner pressed "I don\'t remember": they have learned this before but it slipped away. Remind them briefly what it is, ' +
        'then give one vivid memory hook (a sound-alike, a picture or a link to a word they know) to make it stick. ' + where;
    } else {
      q = 'Why was my answer wrong?';
      ask = 'The learner answered: ' + (given ? '"' + given + '"' : '(nothing)') +
        '\n\nExplain briefly why the correct answer is right and what went wrong: the rule, case or ending involved, if any. ' + where +
        'Finish with one short tip for remembering it.';
    }
    open({ title: miss === 'unknown' ? 'Teach me this' : 'Explain', about: Cards.lessonLabel(c), card: c, auto: function () {
      call('explain', describeCard(c) + '\n\n' + ask, { question: q + ' (' + cardWord(c) + ')' });
    } });
  }

  // Was I right? Claude says YES / NO; if YES the answer is accepted from now on (spec 4.3).
  function wasRight(c, given, onYes) {
    open({ title: 'Was I right?', about: 'You typed: ' + given, card: c, auto: function () {
      call('wasright', describeCard(c) + '\n\nThe learner typed: "' + given + '"\n\n' +
        'Is the learner\'s answer also a correct standard Croatian answer for this card, with the same meaning? ' +
        'Diacritics count: a missing or wrong č ć š ž đ makes it wrong. Start your reply with exactly YES or NO on its own line, then explain why in one to three sentences.',
        { noShow: true, question: 'Is "' + given + '" also right for ' + cardWord(c) + '?' }).then(function (r) {
        if (!r.ok) return;
        var text = r.shown || '';
        var yes = /^\s*YES\b/i.test(text) && !r.unsure;
        var body = text.replace(/^\s*(YES|NO)\b[.!:]?\s*/i, '');
        $('t-reply').textContent = (yes ? '✓ Claude says yes. ' : /^\s*YES\b/i.test(text) ? 'Claude thinks so, but is not sure. ' : '✗ Claude says no. ') + body;
        if (yes) {
          record({ kind: 'alt', id: uid(), card: c.id, deck: c._deck, answer: given });
          record({ kind: 'question', qkind: 'alt', id: uid(), text: '"' + given + '" for ' + cardWord(c), detail: body, card: c.id, deck: c._deck });
          $('t-status').textContent = 'From now on this answer counts as right for this card, on all your devices. It is listed for the next deck review. You can now rate the card Hard or Good.';
          $('t-status').className = 'status pass';
          if (onYes) onYes();
        }
      });
    } });
  }

  // Marking a written sentence, with the proofreading nudge (1.8.0). When Claude finds it nearly right,
  // its answer is kept back once and the learner is asked to look again. A changed sentence is sent to
  // Claude again; the same sentence, or Show me, brings up the answer already here, at no extra cost.
  // cfg: { task, goLabel, prompt(typed), question(typed), before(), waiting (text above the box), again(), shown(), failed() }
  function sentenceMarker(cfg) {
    var held = null, looked = false;
    function present(typed, text) {
      $('t-reply').textContent = 'You wrote: ' + typed + '\n\n' + text;
      $('t-go').textContent = cfg.goLabel;
      held = null;
      looked = false;
      if (cfg.shown) cfg.shown();
    }
    function reveal() {
      var h = held;
      if (!h) return;
      clear($('t-extra'));
      showMark(h.mark);
      present(h.typed, h.text);
      replyActions(cfg.question(h.typed), h.text);
    }
    return function (typed) {
      if (!typed) return;
      if (held && held.typed === typed) { reveal(); return; }
      held = null;
      clear($('t-extra'));
      if (cfg.before) cfg.before();
      call(cfg.task, cfg.prompt(typed), { marked: true, hold: Cards.settings().typo && !looked, question: cfg.question(typed) }).then(function (r) {
        if (r.closed) return;
        if (!r.ok) { if (cfg.failed) cfg.failed(); return; }
        if (!r.held) { present(typed, r.shown); return; }
        looked = true;
        held = { typed: typed, text: r.shown, mark: r.mark };
        $('t-reply').textContent = cfg.waiting ? cfg.waiting() : '';
        $('t-status').textContent = 'Look again before I mark this. It is nearly right, but something small is off. Read it slowly, fix it, then press Check again.';
        $('t-status').className = 'status warn';
        $('t-go').textContent = 'Check again';
        show($('t-ask'), true);
        $('t-extra').appendChild(button('Show me', reveal));
        if (cfg.again) cfg.again();
        $('t-input').focus();
      });
    };
  }

  // New sentence: Claude writes an English sentence with the word; the learner translates; Claude marks it.
  // Another sentence is there before and after marking (1.5.0). used: the sentences already given for this card.
  function newSentence(c, used) {
    var task = null;
    used = used || [];
    function another() {
      $('t-extra').appendChild(button('Another sentence', function () { newSentence(c, used); }));
    }
    open({ title: 'New sentence', about: 'With: ' + cardWord(c), card: c, input: true, croatianInput: true,
      placeholder: 'Type it in Croatian', goLabel: 'Check my translation', auto: function () {
        show($('t-ask'), false);
        call('sentence', describeCard(c) + '\n\nWrite ONE short new sentence (at most 8 words) that uses ' + cardWord(c) +
          ' and otherwise only words from the learner\'s list. ' +
          (used.length ? 'Make it clearly different from these, which the learner has just had: "' + used.slice(-5).join('" "') + '". ' : '') +
          'Reply in exactly two lines:\nEN: the sentence in English\nHR: the same sentence in correct Croatian',
          { noShow: true, noActs: true }).then(function (r) {
          if (!r.ok) return;
          var en = /EN:\s*(.+)/i.exec(r.shown), hr = /HR:\s*(.+)/i.exec(r.shown);
          task = { en: en ? en[1].trim() : r.shown, hr: hr ? hr[1].trim() : '' };
          $('t-reply').textContent = sentence();
          used.push(task.en);
          another();
          show($('t-ask'), true);
          $('t-input').focus();
        });
      }, onGo: function (typed) { if (task) marker(typed); } });
    function sentence() { return 'Write this in Croatian:\n\n' + task.en; }
    var marker = sentenceMarker({
      task: 'marktrans', goLabel: 'Check my translation', waiting: sentence, again: another, shown: function () { show($('t-ask'), false); another(); },
      before: function () { show($('t-ask'), false); },
      failed: function () { $('t-reply').textContent = sentence(); show($('t-ask'), true); another(); },
      question: function (typed) { return 'Translate "' + task.en + '" (I wrote: ' + typed + ')'; },
      prompt: function (typed) {
        return 'The learner was asked to translate this English sentence into Croatian: "' + task.en + '"\n' +
          (task.hr ? 'A model answer is: "' + task.hr + '" (other correct versions are possible).\n' : '') +
          'The learner wrote: "' + typed + '"\n\nSay first whether it is correct standard Croatian with the same meaning. ' +
          'Diacritics count: point out any missing or wrong č ć š ž đ. Explain each mistake briefly and give the corrected sentence.' + MARK_ASK;
      }
    });
  }

  function checkSentence(c) {
    open({ title: 'Check my sentence', about: 'Write your own sentence with: ' + cardWord(c), card: c, input: true, croatianInput: true,
      placeholder: 'Your sentence in Croatian', goLabel: 'Check it', onGo: sentenceMarker({
        task: 'check', goLabel: 'Check it',
        question: function (typed) { return 'Is this right: "' + typed + '"?'; },
        prompt: function (typed) {
          return describeCard(c) + '\n\nThe learner wrote their own sentence using ' + cardWord(c) + ': "' + typed + '"\n\n' +
          'Correct it gently. First say whether it is right. If not, give the corrected sentence, then explain each change briefly. ' +
          'Diacritics count. Then say in English what the sentence means.' + MARK_ASK;
        }
      }) });
  }

  // Ask the professor is a conversation (1.2.0): after each answer the learner can ask a follow-up,
  // and Claude sees the earlier questions and answers. Nothing is saved unless the learner
  // presses Save to notes (or another button under the answer). New question starts again.
  var MAX_TURNS = 10;
  function professor(c) {
    var talk = [];   // { q, a } for each question answered so far
    function transcript(extraQ) {
      var parts = talk.map(function (t, i) { return (i ? 'Follow-up: ' : 'You asked: ') + t.q + '\n\n' + t.a; });
      if (extraQ) parts.push((talk.length ? 'Follow-up: ' : 'You asked: ') + extraQ);
      return parts.join('\n\n———\n\n');
    }
    function messages(q) {
      var m = [];
      talk.forEach(function (t, i) {
        m.push({ role: 'user', content: i ? 'Follow-up question: ' + t.q : (c ? describeCard(c) + '\n\n' : '') + 'The learner asks: ' + t.q });
        m.push({ role: 'assistant', content: t.a });
      });
      m.push({ role: 'user', content: talk.length ? 'Follow-up question: ' + q : (c ? describeCard(c) + '\n\n' : '') + 'The learner asks: ' + q });
      return m;
    }
    function conversationMode() {
      var e = els();
      // The question box goes under the answers, so a follow-up needs no scrolling back up.
      e.box.querySelector('.sheet').insertBefore(e.ask, e.add);
      e.input.value = '';
      e.input.placeholder = 'Ask a follow-up question';
      e.go.textContent = 'Ask a follow-up';
      clear(e.extra);
      e.extra.appendChild(button('🆕 New question', function () { professor(c); }));
      if (talk.length >= MAX_TURNS) {
        show(e.ask, false);
        e.status.textContent = 'That is ' + MAX_TURNS + ' questions in this conversation. Press New question to start again: a long conversation costs more each time.';
        e.status.className = 'status';
      }
    }
    open({ title: 'Ask the professor', about: c ? 'About the card: ' + cardWord(c) : 'Ask anything about Croatian grammar, a word or a handout.',
      card: c || null, input: true, harder: true, notes: true, placeholder: 'Your question', goLabel: 'Ask', onGo: function (q) {
        if (!q) return;
        var hard = $('t-harder').checked;
        var first = talk.length ? talk[0].q : q;
        show($('t-ask'), false);
        call(hard ? 'harder' : 'professor', talk.length ? messages(q) : messages(q)[0].content, { question: first, noActs: true, waiting: transcript(q),
          onFail: function () {
            $('t-reply').textContent = transcript();
            if (talk.length) replyActions(talk[0].q + (talk.length > 1 ? ' (and ' + (talk.length - 1) + (talk.length === 2 ? ' follow-up)' : ' follow-ups)') : ''), transcript());
            show($('t-ask'), true);
            $('t-input').value = q;   // the question is kept, so Ask again just works
          } }).then(function (r) {
          if (!r.ok || r.shown === undefined) return;   // failed, or the panel was closed meanwhile
          talk.push({ q: q, a: r.shown });
          var all = transcript();
          $('t-reply').textContent = all;
          var label = first + (talk.length > 1 ? ' (and ' + (talk.length - 1) + (talk.length === 2 ? ' follow-up)' : ' follow-ups)') : '');
          replyActions(label, all);
          show($('t-ask'), true);
          conversationMode();
        });
      } });
  }

  function lookup() {
    open({ title: 'Quick lookup', about: 'English or Croatian, a word or a short phrase.', input: true, placeholder: 'e.g. kitchen, or kuhinja',
      goLabel: 'Look up', onGo: function (q) {
        if (!q) return;
        show($('t-add'), false);
        call('lookup', 'Look up: "' + q + '"\n\nIt may be English or Croatian. Give: the Croatian (for a noun its gender, m, f or n; for a verb its aspect and the ja form), ' +
          'the English meaning, and one short example sentence in Croatian with its English translation. A few lines only. ' +
          'End with exactly one last line in this form:\nCARD: <Croatian dictionary form> | <short English meaning>',
          { noShow: true, question: 'Lookup: ' + q }).then(function (r) {
          if (!r.ok) return;
          var m = /^\s*CARD:\s*(.+?)\s*\|\s*(.+?)\s*$/im.exec(r.shown);
          $('t-reply').textContent = r.shown.replace(/^\s*CARD:.*$/im, '').trim();
          $('t-add-hr').value = m ? m[1] : '';
          $('t-add-en').value = m ? m[2] : (/[čćšžđ]/i.test(q) ? '' : q);
          $('t-add-msg').textContent = '';
          $('t-add-go').disabled = false;
          hearRow();
          show($('t-add'), true);
        });
      } });
  }
  $('t-add-go').addEventListener('click', function () {
    var hr = $('t-add-hr').value.trim(), en = $('t-add-en').value.trim();
    if (!hr || !en) { $('t-add-msg').textContent = 'Fill in both the Croatian and the English.'; return; }
    record({ kind: 'mycard', id: uid(), hr: hr, en: en, lesson: Library.study().lesson, note: 'From Claude, not reviewed' });
    $('t-add-go').disabled = true;
    $('t-add-msg').textContent = '✓ Added to My cards: two new cards (both ways), marked “from Claude, not reviewed”.';
    if (onCardsChange) onCardsChange();
  });
  var onCardsChange = null;

  // Hear the Croatian word in the lookup (whatever is in the box, so a corrected word is spoken too).
  function hearRow() { show($('t-hear-row'), !!$('t-add-hr').value.trim() && Speak.available()); }
  function hear(slow) {
    var w = $('t-add-hr').value.trim();
    if (!w) return;
    var rate = Cards.settings().rate;
    if (slow) Speak.slow(w, rate); else Speak.say(w, { rate: rate });
  }
  $('t-add-hr').addEventListener('input', hearRow);
  $('t-hear').addEventListener('click', function () { hear(false); });
  $('t-slower').addEventListener('click', function () { hear(true); });

  // A card's own buttons that need no Claude: This looks wrong, Add to my questions, My notes.
  function flagCard(c, b) {
    record({ kind: 'question', qkind: 'flag', id: uid(), text: 'This card may be wrong: ' + cardWord(c) + (c.lesson ? ' (lesson ' + c.lesson + ')' : ''),
      detail: describeCard(c), card: c.id, deck: c._deck });
    done(b, 'Flagged for the next deck review');
  }
  function askTeacher(c, b) {
    record({ kind: 'question', qkind: 'question', id: uid(), text: 'Card: ' + cardWord(c) + (c.lesson ? ' (lesson ' + c.lesson + ')' : ''),
      detail: describeCard(c), card: c.id, deck: c._deck });
    done(b, 'Added to Questions for my teacher');
  }
  function notesFor(id) { return list('notes').filter(function (n) { return n.card === id; }); }
  function showNotes(c) {
    open({ title: 'My notes', about: cardWord(c), card: c });
    $('t-reply').textContent = notesFor(c.id).map(function (n) { return n.title + '\n' + n.text; }).join('\n\n———\n\n');
  }

  // The row of buttons under an answered card (review.js calls this).
  // info: { correct, how, given }, api: { accept() } lets Was I right? allow a better rating;
  // api.dry: practice that is not saved.
  function afterAnswer(c, info, api) {
    var row = $('claude-row');
    clear(row);
    var ready = Claude.ready(), hint = '';
    if (ready) {
      // After "I don't know" the first button teaches the word (rev 4.9).
      if (info.miss === 'unknown' && c.type !== 'soundpair') row.appendChild(button('💡 Teach me this', function () { explain(c, '', 'unknown'); }, 'primary'));
      else if (!info.correct && c.type !== 'soundpair') row.appendChild(button('💡 Explain', function () { explain(c, info.given, info.miss); }));
      if (!info.correct && info.how === 'typed' && info.given) row.appendChild(button('🤔 Was I right?', function () { wasRight(c, info.given, api.accept); }));
      if (c.type !== 'soundpair') {
        // Highlighted when the card keeps going back and forth (1.7.0, the rule is in progress.js).
        var shaky = Progress.backAndForth(c, api.dry ? undefined : !!info.correct);
        row.appendChild(button('✍️ New sentence', function () { newSentence(c); }, shaky ? 'nudge' : ''));
        if (shaky) hint = shaky === 'slipped' ? 'You had this one, then it slipped. A new sentence can help it stick.' :
          'This one goes back and forth. A new sentence can help it stick.';
        row.appendChild(button('📝 Check my sentence', function () { checkSentence(c); }));
      }
      row.appendChild(button('🎓 Ask about this', function () { professor(c); }));
    }
    var n = notesFor(c.id).length;
    if (n) row.appendChild(button('📒 My notes (' + n + ')', function () { showNotes(c); }));
    row.appendChild(button('❓ Ask my teacher', function (ev) { askTeacher(c, ev.target); }, 'quiet'));
    row.appendChild(button('⚑ This looks wrong', function (ev) { flagCard(c, ev.target); }, 'quiet'));
    if (hint) {
      var p = document.createElement('p');
      p.className = 'nudge-why';
      p.textContent = hint;
      row.insertBefore(p, row.firstChild);
    }
    show(row, true);
  }

  // Help with problem words (spec 4.5, 4.6): a short story or memory hooks for the words the
  // learner keeps missing, at the learner's level.
  function problemHelp(cards) {
    var words = cards.slice(0, 15).map(cardWord);
    open({ title: 'Help with problem words', about: words.length + (words.length === 1 ? ' word: ' : ' words: ') + words.join(', '), auto: function () {
      call('problems', 'These are the learner\'s problem words: cards they keep forgetting.\n- ' + words.join('\n- ') + '\n\n' +
        'Help the learner remember them. First write a short, simple story in Croatian (5 to 8 sentences) that uses every one of these words, ' +
        'using otherwise only words the learner has studied, with an English translation after it. Then give one short memory hook ' +
        '(a sound-alike, an image or a link to English) for each word, one line each.',
        { question: 'Help with problem words: ' + words.join(', ') });
    } });
  }
  // Add a card to Questions for my teacher without a button to tick (the Problem words list).
  function askTeacherAbout(c) {
    record({ kind: 'question', qkind: 'question', id: uid(), text: 'Problem word: ' + cardWord(c) + (c.lesson ? ' (lesson ' + c.lesson + ')' : ''),
      detail: describeCard(c), card: c.id, deck: c._deck });
  }

  // Answers Claude accepted for a card (used when marking).
  function altsFor(id) { return (Store.get('tutor.alts', {})[id] || []).slice(); }

  // My cards as a deck: each looked-up word becomes two linked cards (spec 3.4, 4.6).
  function myDeck() {
    var cards = [];
    list('mycards').forEach(function (m) {
      var pair = 'mine-' + m.id;
      var base = { lesson: m.lesson || '', note: 'From Claude, not reviewed yet.', source: 'My cards (Quick lookup)', pair: pair, speak: m.hr };
      cards.push(Object.assign({ id: pair + '-r', type: 'recognition', front: m.hr, back: m.en }, base));
      cards.push(Object.assign({ id: pair + '-p', type: 'production', front: m.en, back: m.hr }, base));
    });
    return { deck: 'mine', title: 'My cards', about: 'Words you added from Quick lookup. From Claude, not reviewed yet.', cards: cards };
  }

  // ---------- spend meter ----------
  function money(v, fine) {
    if (fine && v < 0.01) return (v * 100).toFixed(2) + '¢';
    return '$' + v.toFixed(2);
  }
  function spend() {
    var now = new Date(), m = now.getFullYear() * 12 + now.getMonth();
    var dev = Library.deviceId();
    var s = { month: 0, total: 0, mine: 0, presses: 0, monthPresses: 0, byTask: {} };
    list('usage').forEach(function (u) {
      var d = new Date(u.t);
      s.total += u.cost;
      s.presses += 1;
      if (d.getFullYear() * 12 + d.getMonth() === m) {
        s.month += u.cost;
        s.monthPresses += 1;
        if (u.dev === dev) s.mine += u.cost;
        var lbl = (Claude.TASKS[u.task] || { label: u.task }).label;
        var b = s.byTask[lbl] || (s.byTask[lbl] = { n: 0, cost: 0 });
        b.n += 1; b.cost += u.cost;
      }
    });
    return s;
  }
  function spendText() {
    var s = spend();
    if (!s.presses) return ['No Claude buttons pressed yet.'];
    var out = ['This month: ' + money(s.month) + ' from ' + s.monthPresses + (s.monthPresses === 1 ? ' press' : ' presses') + ' (all devices). This device: ' + money(s.mine) + '.',
      'To date: ' + money(s.total) + ' from ' + s.presses + (s.presses === 1 ? ' press.' : ' presses.')];
    Object.keys(s.byTask).sort().forEach(function (k) {
      var b = s.byTask[k];
      out.push('· ' + k + ': ' + b.n + ' × about ' + money(b.cost / b.n, true) + ' = ' + money(b.cost, true));
    });
    return out;
  }

  // ---------- Questions for my teacher ----------
  var LABEL = { question: 'Question', unsure: 'Claude was unsure', flag: 'Flagged', alt: 'Answer accepted by Claude' };
  function openQuestions() { renderQuestions(); }
  function renderQuestions() {
    var box = $('q-list'), doneBox = $('q-done');
    clear(box); clear(doneBox);
    var qs = list('questions');
    var open_ = qs.filter(function (q) { return !q.done; }), closed = qs.filter(function (q) { return q.done; });
    if (!open_.length) { var p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Nothing waiting. Add a question below, or from any card or Claude answer.'; box.appendChild(p); }
    open_.slice().reverse().forEach(function (q) { box.appendChild(qItem(q)); });
    closed.slice().reverse().forEach(function (q) { doneBox.appendChild(qItem(q)); });
    $('q-done-box').hidden = !closed.length;
    $('q-done-sum').textContent = 'Answered or dealt with (' + closed.length + ')';
    // Notes
    var nb = $('q-notes');
    clear(nb);
    var notes = list('notes');
    $('q-notes-box').hidden = !notes.length;
    notes.slice().reverse().forEach(function (n) {
      var d = document.createElement('details');
      d.className = 'q-item';
      var s = document.createElement('summary');
      var c = n.card ? Cards.card(n.card) : null;
      s.textContent = n.title + (c ? '  (card: ' + cardWord(c) + ')' : '');
      var t = document.createElement('p');
      t.className = 'q-detail';
      t.textContent = n.text;
      d.appendChild(s); d.appendChild(t);
      nb.appendChild(d);
    });
    // My cards
    var mb = $('q-mine');
    clear(mb);
    var mine = list('mycards');
    $('q-mine-box').hidden = !mine.length;
    mine.forEach(function (m) {
      var row = document.createElement('div');
      row.className = 'q-mine';
      var t = document.createElement('span');
      t.textContent = m.hr + ' = ' + m.en;
      t.setAttribute('lang', 'hr');
      var armed = false;
      var del = button('Remove', function () {
        if (!armed) { armed = true; del.textContent = 'Tap again to remove'; return; }
        record({ kind: 'mycard-del', id: m.id });
        if (onCardsChange) onCardsChange();
        renderQuestions();
      }, 'quiet');
      row.appendChild(t); row.appendChild(del);
      mb.appendChild(row);
    });
  }
  function qItem(q) {
    var d = document.createElement('details');
    d.className = 'q-item' + (q.done ? ' q-closed' : '');
    var s = document.createElement('summary');
    var k = document.createElement('span');
    k.className = 'q-kind q-' + q.kind;
    k.textContent = LABEL[q.kind] || 'Question';
    var t = document.createElement('span');
    t.textContent = ' ' + q.text;
    s.appendChild(k); s.appendChild(t);
    d.appendChild(s);
    if (q.detail) { var p = document.createElement('p'); p.className = 'q-detail'; p.textContent = q.detail; d.appendChild(p); }
    var when = document.createElement('p');
    when.className = 'hint small';
    when.textContent = new Date(q.t).toLocaleDateString() + ((q.kind === 'flag' || q.kind === 'alt') ? ' · also listed for the next deck review on the Mac' : '');
    d.appendChild(when);
    var row = document.createElement('div');
    row.className = 'row';
    row.appendChild(button(q.done ? 'Put back on the list' : '✓ Answered', function () {
      record({ kind: 'question-done', id: q.id, done: !q.done });
      renderQuestions();
    }));
    // Two taps to delete, so it can't happen by accident.
    var armed = false;
    var del = button('🗑 Delete', function () {
      if (!armed) { armed = true; del.textContent = 'Tap again to delete'; del.className = 'bad'; return; }
      record({ kind: 'question-del', id: q.id });
      renderQuestions();
    }, 'quiet');
    row.appendChild(del);
    d.appendChild(row);
    return d;
  }
  $('q-add-go').addEventListener('click', function () {
    var v = $('q-add').value.trim();
    if (!v) return;
    record({ kind: 'question', qkind: 'question', id: uid(), text: v, detail: '' });
    $('q-add').value = '';
    renderQuestions();
  });
  $('q-copy').addEventListener('click', function () {
    var lines = list('questions').filter(function (q) { return !q.done; }).map(function (q, i) {
      return (i + 1) + '. ' + q.text + (q.detail && q.kind !== 'question' ? '\n   ' + q.detail.split('\n')[0] : '');
    });
    var text = 'Questions for my teacher\n\n' + (lines.join('\n') || '(none)');
    var msg = $('q-copy-msg');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { msg.textContent = 'Copied. Paste it into Notes, a message or an email.'; },
        function () { msg.textContent = 'Could not copy on this device.'; });
    } else msg.textContent = 'Could not copy on this device.';
  });
  function openCount() { return list('questions').filter(function (q) { return !q.done; }).length; }

  return {
    afterAnswer: afterAnswer, altsFor: altsFor, problemHelp: problemHelp, askTeacherAbout: askTeacherAbout, cardWord: cardWord, myDeck: myDeck, professor: professor, lookup: lookup,
    isOpen: isOpen, close: close, spendText: spendText, openQuestions: openQuestions, openCount: openCount,
    setOnChange: function (fn) { onChange = fn; }, setOnCardsChange: function (fn) { onCardsChange = fn; }
  };
})();
