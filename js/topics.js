// topics.js: which subject a card belongs to (colours, numbers, jobs…), and mixing cards by subject,
// so that words of one kind do not come in a bunch.
// The subject is worked out from the English side of a card, so new decks need no extra work.
// A card that fits no subject has the subject ''.
var Topics = (function () {
  'use strict';

  // Everyday English words only. The first list that holds the word wins.
  var LISTS = {
    number: 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand|a hundred|one hundred',
    colour: 'yellow red blue green white black orange purple violet brown grey gray pink colour color',
    job: 'job occupation profession student pupil professor teacher doctor physician engineer lawyer actor actress singer journalist reporter cook chef economist writer author artist painter politician astronomer chemist general bishop athlete sportsman sportswoman footballer policeman policewoman architect secretary postman postwoman waiter waitress driver nurse director musician scientist guide|police officer|football player|soccer player|tennis player|mail carrier|letter carrier|post office worker|novelist',
    nationality: 'american croat croatian serb serbian bosnian slovene slovenian montenegrin italian german french english spanish russian brazilian canadian spaniard frenchman englishman nationality foreigner language',
    country: 'country croatia serbia montenegro slovenia america germany canada europe asia africa australia antarctica continent japan brazil portugal italy spain france russia greece turkey norway iceland mexico morocco egypt chile ireland argentina china|bosnia and herzegovina|south america|north america|great britain|united kingdom|united states|usa|the usa|the us',
    subject: 'biology chemistry mathematics maths math physics medicine economics linguistics sociology psychology informatics architecture history literature law journalism computing design art nature fashion theatre theater opera|computer science|political science|political sciences|mechanical engineering|civil engineering|fine art|study programme',
    family: 'family brother sister father mother dad mum mom parents grandmother grandma grandfather grandpa son daughter child children husband wife uncle aunt cousin friend',
    day: 'monday tuesday wednesday thursday friday saturday sunday week month weekend january february march april may june july august september october november december spring summer autumn winter noon midnight today tomorrow yesterday tonight afternoon evening morning',
    often: 'often sometimes usually always never rarely constantly already early|every day|every saturday',
    person: 'handsome beautiful pretty tall short young old kind cheerful happy sad calm lazy brave shy boring serious responsible honest arrogant smart clever interesting funny entertaining diligent hard-working strict nice likeable dear tired stupid active communicative outgoing thin slim strong creative sociable talkative quiet patient impatient generous selfish curious jealous hungry',
    kind: 'good bad big small new modern ugly easy difficult hard fun old-fashioned free rich relaxed popular well-known famous gorgeous neat colourful main excellent foreign broad wide attractive tasty pleasant cold warm sweet important',
    thing: 'thing bag laptop computer phone pen pencil book textbook notebook planner calendar key keys hat bottle lamp mirror poster clock watch picture table desk chair television tv wallet printer vase window bin basket pillow cushion blanket ball photograph photo passport backpack|mobile phone|cell phone|ballpoint pen|waste bin',
    place: 'castle monument stadium bridge garden university promenade river cathedral church mountain mosque palace library gallery cinema restaurant hospital harbour harbor waterfall beach park museum square centre center airport island sea lake forest market street shop store bar club fortress walls desert volcano vineyard gym pool school city town village bakery bank hill cafe café|botanical garden|zoo|ice rink|shopping centre|shopping center|national park|train station|railway station|bus station|city centre|night club|student cafeteria|swimming pool',
    sport: 'football soccer basketball volleyball handball tennis rugby badminton baseball chess golf judo boxing swimming hockey gymnastics cycling skating skiing running sport|water polo|ice skating',
    instrument: 'instrument piano guitar tamburica drums trumpet accordion saxophone violin flute clarinet cello mandolin gusle frula',
    show: 'comedy drama thriller horror ballet radio jazz metal film movie concert band song novel music|horror film|science fiction|documentary|romantic film|historical film|cartoon|rock music|pop music|classical music|folk music|short story',
    food: 'food drink coffee tea milk apple bread cheese honey juice water wine beer meat fish fruit vegetables cake pie torte whisky whiskey vodka champagne dessert pizza soup sandwich breakfast lunch dinner supper sugar salt egg eggs|ice cream',
    clothes: 'clothes clothing footwear jeans shorts trousers pants coat jacket shirt sweater jumper suit skirt boots sneakers trainers shoes sandals slippers scarf gloves glasses sunglasses socks cap dress t-shirt|flip-flops|swimsuit|swimming costume',
    greeting: 'hello hi hey bye goodbye welcome|good morning|good evening|good afternoon|good night|good day|see you',
    whose: 'my your his her our their its mine yours hers ours theirs',
    asking: 'who what which where when why how whose'
  };
  // Words with a second meaning that would mislead inside a sentence ("one juice", "orange juice").
  var UNSURE = { one: true, orange: true, general: true, guide: true, cook: true };
  // Subjects that stand out inside a whole sentence too ("The flag is red and white").
  var LOUD = { number: true, colour: true, job: true };

  var of = {};            // English word → subject
  Object.keys(LISTS).forEach(function (t) {
    var parts = LISTS[t].split('|');
    parts[0].split(' ').concat(parts.slice(1)).forEach(function (w) { if (!of[w]) of[w] = t; });
  });

  function clean(t) {
    return String(t || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[!?.…"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function fromEnglish(text) {
    var parts = clean(text).split(/\s*[,;/]\s*/), i, w;
    for (i = 0; i < parts.length; i++) {
      w = parts[i].replace(/^(a|an|the) /, '');
      if (of[parts[i]] || of[w]) return of[parts[i]] || of[w];
    }
    if (/^\d+$/.test(clean(text))) return 'number';
    var all = clean(text).split(/[^a-z-]+/).filter(Boolean);
    for (i = 0; i < all.length; i++) {
      w = of[all[i]] ? all[i] : all[i].replace(/s$/, '');
      if (LOUD[of[w]] && !UNSURE[w]) return of[w];
    }
    return /^to [a-z]+/.test(clean(text)) ? 'doing' : '';
  }

  // Work out the subject of every card once, when the decks are loaded (cards.js).
  // Both sides of a word and its picture card share one subject; the forms of a verb go together.
  function label(cards) {
    var pair = {};
    cards.forEach(function (c) {
      if (c.type === 'recognition') { if (c.pair) pair[c.pair] = fromEnglish(c.back); }
    });
    cards.forEach(function (c) {
      if (c.type === 'fillin' && /^type all/.test(c.hint || '')) c._topic = '';   // verb endings, not the number six
      else if (c.verb) c._topic = 'verb ' + c.verb;
      else if (c.pair && pair[c.pair] !== undefined) c._topic = pair[c.pair];
      else c._topic = fromEnglish(c.type === 'recognition' ? c.back : c.type === 'production' ? c.front : (c.type === 'fillin' && c.hint) || c.note);
    });
  }
  function topic(c) { return (c && c._topic) || ''; }

  function groups(list, get) {
    var g = {};
    list.forEach(function (x) { var t = topic(get(x)); (g[t] = g[t] || []).push(x); });
    return g;
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // A shuffle that keeps cards of one subject apart. Plain chance puts two or three colours in a row
  // quite often; here each subject is spread over the whole list, from a random starting point.
  // get: how to reach the card when the list holds something else.
  function mix(list, get) {
    get = get || function (x) { return x; };
    var g = groups(shuffle(list.slice()), get), out = [];
    Object.keys(g).forEach(function (t) {
      var n = g[t].length, from = Math.random();
      g[t].forEach(function (x, i) {
        out.push({ x: x, at: t ? (i + from * 0.8 + Math.random() * 0.2) / n : Math.random() });
      });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    out = out.map(function (o) { return o.x; });
    // Two of a kind still side by side: swap one with the nearest card where neither place then clashes.
    function clash(i) {
      var t = i >= 0 && i < out.length ? topic(get(out[i])) : '';
      return !!t && ((i > 0 && topic(get(out[i - 1])) === t) || (i + 1 < out.length && topic(get(out[i + 1])) === t));
    }
    function swap(i, j) { var x = out[i]; out[i] = out[j]; out[j] = x; }
    for (var i = 1; i < out.length; i++) {
      if (!topic(get(out[i])) || topic(get(out[i])) !== topic(get(out[i - 1]))) continue;
      for (var d = 1; d < out.length; d++) {
        var done = [i + d, i - d].some(function (j) {
          if (j < 0 || j >= out.length) return false;
          swap(i, j);
          if (!clash(i) && !clash(j)) return true;
          swap(i, j);
          return false;
        });
        if (done) break;
      }
    }
    return out;
  }

  // For new cards: take the subjects in turn, keeping the deck's own order inside each subject.
  // No chance in it, so every device offers the same new cards.
  function inTurn(list) {
    var g = groups(list, function (x) { return x; }), at = [];
    Object.keys(g).forEach(function (t) {
      g[t].forEach(function (c, i) { at.push({ c: c, at: (i + 0.5) / g[t].length }); });
    });
    at.sort(function (a, b) { return (a.at - b.at) || (a.c.order - b.c.order); });
    return at.map(function (x) { return x.c; });
  }

  return { label: label, topic: topic, mix: mix, inTurn: inTurn };
})();
