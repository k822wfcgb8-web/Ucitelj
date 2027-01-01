// verbs.js: the present tense of every verb in the decks, as one small table (2.2.0).
// Shown when a verb is met for the first time and, folded, under the answer of every verb card.
// It adds no cards. When a new deck brings a new verb, add it here.
window.Verbs = (function () {
  'use strict';

  var PERSONS = ['ja', 'ti', 'on', 'mi', 'vi', 'oni'];
  var ENDINGS = {
    am: ['am', 'aš', 'a', 'amo', 'ate', 'aju'],
    im: ['im', 'iš', 'i', 'imo', 'ite', 'e'],
    em: ['em', 'eš', 'e', 'emo', 'ete', 'u']
  };

  // Regular verbs: the infinitive and the ja form; the ending of the ja form gives the type.
  var AM = 'crtati čekati čitati dati džogirati fotografirati gledati igrati imati izgledati koštati kuglati kuhati ' +
    'meditirati morati nemati odmarati organizirati otvarati pitati pjevati planirati plivati prezentirati pričati ' +
    'pripremati probati razgledavati razgovarati razmišljati ručati skijati slikati slušati spavati studirati surfati ' +
    'svirati šetati šopingirati trebati trenirati upoznati večerati vježbati volontirati zatvarati znati';
  var IM = 'dolaziti:dolazim družiti:družim glumiti:glumim govoriti:govorim izlaziti:izlazim kupiti:kupim misliti:mislim ' +
    'naručiti:naručim nositi:nosim opustiti:opustim planinariti:planinarim ponoviti:ponovim posjetiti:posjetim pratiti:pratim ' +
    'preporučiti:preporučim raditi:radim trčati:trčim truditi:trudim učiti:učim vidjeti:vidim voljeti:volim ' +
    'željeti:želim živjeti:živim';
  var EM = 'doručkovati:doručkujem ići:idem jesti:jedem naći:nađem ostati:ostanem pisati:pišem piti:pijem ' +
    'plesati:plešem putovati:putujem razumjeti:razumijem slagati:slažem zvati:zovem';
  var ONI = { piti: 'piju', razumjeti: 'razumiju' };      // -ju instead of -u

  // Always with se, or sometimes with se.
  var SE = { družiti: 'se', opustiti: 'se', slagati: 'se', truditi: 'se', upoznati: 'se', zvati: 'se', odmarati: '(se)', otvarati: '(se)', zatvarati: '(se)' };

  // Verbs for one finished action: their present is not used for what is happening now.
  var NOW = {
    dati: 'dajem (davati)', kupiti: 'kupujem (kupovati)', naći: 'nalazim (nalaziti)', naručiti: 'naručujem (naručivati)',
    opustiti: 'opuštam se (opuštati se)', ostati: 'ostajem (ostajati)', posjetiti: 'posjećujem (posjećivati)',
    ponoviti: 'ponavljam (ponavljati)', preporučiti: 'preporučujem (preporučivati)', upoznati: 'upoznajem se (upoznavati se)'
  };

  var all = {};
  function add(inf, ja, type) {
    var stem = ja.slice(0, -2), se = SE[inf] ? ' ' + SE[inf] : '';
    var forms = ENDINGS[type].map(function (e) { return stem + e; });
    if (ONI[inf]) forms[5] = ONI[inf];
    all[inf] = {
      inf: inf + se, type: '-' + type + ' verb', rule: inf + se + ' → ja ' + ja + se,
      note: NOW[inf] ? 'One finished action. For what is happening now, use ' + NOW[inf] + '.' : '',
      sets: [PERSONS.map(function (p, i) { return [p, forms[i] + se]; })]
    };
  }
  AM.split(' ').forEach(function (v) { add(v, v.slice(0, -2) + 'm', 'am'); });
  IM.split(' ').forEach(function (x) { var p = x.split(':'); add(p[0], p[1], 'im'); });
  EM.split(' ').forEach(function (x) { var p = x.split(':'); add(p[0], p[1], 'em'); });

  // Irregular verbs, written out. The first set is the usual one; the others belong to their own cards.
  function set(text) { return text.split(' ').map(function (f, i) { return [PERSONS[i], f]; }); }
  all.biti = {
    inf: 'biti', type: 'Irregular verb', rule: 'biti → ja sam', note: 'Not an -am, -im or -em verb.',
    sets: [set('sam si je smo ste su'), set('nisam nisi nije nismo niste nisu'),
      set('jesam jesi jest jesmo jeste jesu'), set('bih bi bi bismo biste bi')]
  };
  all.htjeti = {
    inf: 'htjeti', type: 'Irregular verb', rule: 'htjeti → ja hoću', note: 'Like an -em verb except ja hoću and oni hoće.',
    sets: [set('hoću hoćeš hoće hoćemo hoćete hoće'), set('neću nećeš neće nećemo nećete neće')]
  };
  all['moći'] = {
    inf: 'moći', type: 'Irregular verb', rule: 'moći → ja mogu', note: 'Like an -em verb except ja mogu and oni mogu.',
    sets: [set('mogu možeš može možemo možete mogu')]
  };
  all.imati.sets.push(all.nemati.sets[0]);
  // The "backwards" verb: the person is in the dative and the verb stays the same.
  all['sviđati'] = {
    inf: 'sviđati se', type: '-am verb, used backwards', rule: 'sviđati se → sviđa mi se', note: 'The thing you like is the subject. More than one thing: sviđaju mi se.',
    sets: [[['ja', 'sviđa mi se'], ['ti', 'sviđa ti se'], ['on', 'sviđa mu se'], ['ona', 'sviđa joj se'],
      ['mi', 'sviđa nam se'], ['vi', 'sviđa vam se'], ['oni', 'sviđa im se']]]
  };

  // Every form and the verb it belongs to, for fill-the-gap cards (nema is filed under nemati).
  var byForm = {};
  Object.keys(all).forEach(function (k) {
    all[k].sets.forEach(function (s) { s.forEach(function (r) { byForm[r[1]] = byForm[r[1]] || all[k]; }); });
  });
  all.nemati.sets[0].forEach(function (r) { byForm[r[1]] = all.nemati; });

  // Which verb a card is about: the deck says so, or its Croatian side is an infinitive,
  // alone or at the start of a short phrase (igrati karte), or the gap is one of the forms.
  function of(c) {
    if (!c || c.type === 'listening' || c.type === 'soundpair') return null;
    var gap = c.type === 'fillin' && !c.verb && byForm[String(c.back).toLowerCase()];
    if (gap) return gap;
    var hr = c.verb || (c.type === 'recognition' ? c.front : c.type === 'fillin' && /^\S+( se)?:/.test(c.front) ? c.front.split(':')[0] : c.back);
    var w = String(hr || '').split(/\s+/);
    if (w.length > 3) return null;
    return Object.prototype.hasOwnProperty.call(all, w[0]) ? all[w[0]] : null;
  }

  function el(tag, cls, text, hr) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (hr) e.setAttribute('lang', 'hr');
    return e;
  }
  // The table for a card, with the form the card asks for marked; null when it is not a verb card.
  function table(c) {
    var v = of(c);
    if (!v) return null;
    var person = String(c.front).split('+')[0].trim();
    if (person === 'ona' && v.inf !== 'sviđati se') person = 'on';
    var gap = c.type === 'fillin' ? String(c.back).toLowerCase() : '';
    function now(r) {
      if (gap) return r[1] === gap;
      return c.type === 'verb' && r[1] === c.back && (r[0] === person || v.inf === 'sviđati se');
    }
    var rows = v.sets.filter(function (s) { return s.some(now); })[0] || v.sets[0];
    if (gap && rows.filter(now).length > 1) gap = '?';       // one form for two persons: mark neither
    var box = el('div', 'verb-box');
    box.appendChild(el('p', 'verb-type', v.type));
    box.appendChild(el('p', 'meet-inf', v.rule, true));
    var t = el('table', 'meet-verb');
    rows.forEach(function (r) {
      var tr = el('tr', now(r) ? 'now' : '');
      tr.appendChild(el('td', '', r[0], true));
      tr.appendChild(el('td', '', r[1], true));
      t.appendChild(tr);
    });
    box.appendChild(t);
    if (v.note) box.appendChild(el('p', 'hint small center', v.note));
    return box;
  }

  return { of: of, table: table, all: all };
})();
