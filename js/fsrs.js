// fsrs.js: the FSRS spaced-repetition scheduler (FSRS-5, default parameters),
// written in plain JavaScript from the published algorithm.
// It decides when each card comes back so it returns just before it would be forgotten.
//
// A card's memory state:
//   state      'new' | 'learning' | 'review' | 'relearning'
//   due        time (ms) the card is next due
//   stability  days until the chance of remembering falls to 90%
//   difficulty 1 (easy) .. 10 (hard)
//   step       which short learning step the card is on
//   reps, lapses, last (ms of the last review)
var FSRS = (function () {
  'use strict';

  // FSRS-5 default weights. Personal weights can be fitted later (spec Section 8, Ongoing).
  var W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
    1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
  var DECAY = -0.5;
  var FACTOR = 19 / 81;
  var RETENTION = 0.9;          // aim: remember 90% of cards when they come due
  var MAX_DAYS = 36500;
  var MIN = 60 * 1000;
  var DAY = 24 * 60 * 60 * 1000;
  var LEARN_STEPS = [1 * MIN, 10 * MIN];   // new cards: again in 1 min, then 10 min
  var RELEARN_STEPS = [10 * MIN];          // forgotten cards: again in 10 min

  var AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4;

  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }

  function retrievability(elapsedDays, s) {
    return Math.pow(1 + FACTOR * elapsedDays / s, DECAY);
  }

  // ret: the chance of remembering to aim for (default 90%). A higher aim brings the card back sooner.
  function intervalDays(s, ret) {
    var d = s / FACTOR * (Math.pow(ret || RETENTION, 1 / DECAY) - 1);
    return clamp(Math.round(d), 1, MAX_DAYS);
  }

  function initDifficulty(g) {
    return clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);
  }

  function initStability(g) {
    return Math.max(W[g - 1], 0.01);
  }

  function nextDifficulty(d, g) {
    var delta = -W[6] * (g - 3);
    var d1 = d + delta * (10 - d) / 9;
    var d2 = W[7] * initDifficulty(EASY) + (1 - W[7]) * d1;
    return clamp(d2, 1, 10);
  }

  function recallStability(d, s, r, g) {
    var hard = g === HARD ? W[15] : 1;
    var easy = g === EASY ? W[16] : 1;
    return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) *
      (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
  }

  function forgetStability(d, s, r) {
    var sf = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
    return Math.min(sf, s / Math.exp(W[17] * W[18]));
  }

  function shortTermStability(s, g) {
    return s * Math.exp(W[17] * (g - 3 + W[18]));
  }

  function newCard() {
    return { state: 'new', due: 0, stability: 0, difficulty: 0, step: 0, reps: 0, lapses: 0, last: 0 };
  }

  function copy(c) {
    var o = {};
    for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) o[k] = c[k];
    return o;
  }

  // Work out the new state for one rating. Does not change the card passed in.
  // ret (optional): this card's aim, e.g. 0.95 for early-lesson cards (Cards.aimFor).
  function rate(card, g, now, ret) {
    var c = copy(card || newCard());
    var elapsed = c.last ? Math.max(0, (now - c.last) / DAY) : 0;
    var sameDay = elapsed < 1;
    var r = c.stability ? retrievability(elapsed, c.stability) : 0;
    var steps = c.state === 'relearning' ? RELEARN_STEPS : LEARN_STEPS;

    if (c.state === 'new') {
      c.difficulty = initDifficulty(g);
      c.stability = initStability(g);
      c.lapses = 0;
      steps = LEARN_STEPS;
      if (g === EASY) { graduate(c, now, null, ret); }
      else {
        c.state = 'learning';
        c.step = g === GOOD ? 1 : 0;
        c.due = now + stepDelay(steps, c.step, g);
      }
    } else if (c.state === 'learning' || c.state === 'relearning') {
      var sBefore = c.stability, dBefore = c.difficulty;
      c.difficulty = nextDifficulty(c.difficulty, g);
      c.stability = Math.max(0.01, sameDay ? shortTermStability(c.stability, g)
        : (g === AGAIN ? forgetStability(c.difficulty, c.stability, r) : recallStability(c.difficulty, c.stability, r, g)));
      if (g === AGAIN) { c.step = 0; c.due = now + steps[0]; }
      else if (g === HARD) { c.due = now + stepDelay(steps, c.step, g); }
      else if (g === GOOD) {
        if (c.step + 1 < steps.length) { c.step += 1; c.due = now + steps[c.step]; }
        else graduate(c, now, null, ret);
      } else {
        // Easy always waits at least a day longer than Good would.
        var sGood = sameDay ? shortTermStability(sBefore, GOOD) : recallStability(nextDifficulty(dBefore, GOOD), sBefore, r, GOOD);
        graduate(c, now, Math.max(intervalDays(c.stability, ret), intervalDays(sGood, ret) + 1), ret);
      }
    } else { // review
      var dOld = c.difficulty, sOld = c.stability;
      c.difficulty = nextDifficulty(dOld, g);
      if (g === AGAIN) {
        c.lapses += 1;
        c.stability = Math.max(0.01, sameDay ? shortTermStability(sOld, g) : forgetStability(dOld, sOld, r));
        c.state = 'relearning';
        c.step = 0;
        c.due = now + RELEARN_STEPS[0];
      } else {
        // Keep Hard < Good < Easy in days.
        var sH = sameDay ? shortTermStability(sOld, HARD) : recallStability(dOld, sOld, r, HARD);
        var sG = sameDay ? shortTermStability(sOld, GOOD) : recallStability(dOld, sOld, r, GOOD);
        var sE = sameDay ? shortTermStability(sOld, EASY) : recallStability(dOld, sOld, r, EASY);
        var iH = intervalDays(sH, ret), iG = intervalDays(sG, ret), iE = intervalDays(sE, ret);
        iH = Math.min(iH, iG);
        iG = Math.max(iG, iH + 1);
        iE = Math.max(iE, iG + 1);
        c.stability = Math.max(0.01, g === HARD ? sH : g === GOOD ? sG : sE);
        graduate(c, now, g === HARD ? iH : g === GOOD ? iG : iE, ret);
      }
    }
    c.reps += 1;
    c.last = now;
    return c;
  }

  function stepDelay(steps, step, g) {
    if (g === HARD) {
      // Hard repeats the step, a little longer on the first one.
      if (step === 0 && steps.length > 1) return Math.ceil((steps[0] + steps[1]) / 2 / MIN) * MIN;
      return steps[step] || steps[steps.length - 1];
    }
    return steps[step] || steps[steps.length - 1];
  }

  function graduate(c, now, days, ret) {
    c.state = 'review';
    c.step = 0;
    c.due = now + (days || intervalDays(c.stability, ret)) * DAY;
  }

  // What each rating would do, for the labels on the buttons.
  function preview(card, now, ret) {
    var out = {};
    [AGAIN, HARD, GOOD, EASY].forEach(function (g) { out[g] = rate(card, g, now, ret); });
    return out;
  }

  // "1 min", "10 min", "3 days", "2 months"
  function describeDelay(ms) {
    var m = Math.round(ms / MIN);
    if (m < 60) return Math.max(1, m) + ' min';
    var h = Math.round(m / 60);
    if (h < 24) return h + (h === 1 ? ' hour' : ' hours');
    var d = Math.round(ms / DAY);
    if (d < 31) return d + (d === 1 ? ' day' : ' days');
    var mo = Math.round(d / 30.4);
    if (mo < 12) return mo + (mo === 1 ? ' month' : ' months');
    var y = Math.round(d / 365 * 10) / 10;
    return y + (y === 1 ? ' year' : ' years');
  }

  return {
    AGAIN: AGAIN, HARD: HARD, GOOD: GOOD, EASY: EASY, DAY: DAY, MIN: MIN,
    newCard: newCard, rate: rate, preview: preview, describeDelay: describeDelay,
    retrievability: retrievability
  };
})();
if (typeof module !== 'undefined') module.exports = FSRS;
