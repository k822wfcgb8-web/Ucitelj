// store.js: everything Učitelj saves on the device.
// The site is shared with other apps, so every key starts with "ucitelj.".
var Store = (function () {
  var PREFIX = 'ucitelj.';
  var DB_NAME = 'ucitelj';
  var DB_STORE = 'kv';

  // ---------- big things live in the roomier storage (1.4.1) ----------
  // Safari gives a site only about 5 MB of quick storage (localStorage). The decks and the answers
  // outgrow that, so the keys below are kept in the browser's database (IndexedDB) instead.
  // They are read into memory once at the start (ready), so the rest of the app still asks for
  // them with get and set as before. Every change is written to the database straight away;
  // keys changed together are written together, so they always match each other.
  var BIG = ['decks', 'reviews', 'cardstate', 'approvals', 'sync.seen', 'events.pending'];
  var REVS = 'big.revs';       // how many times each key was written, to notice another tab's changes
  var big = false;             // true once the big keys are in the database
  var mem = {};                // key -> saved text
  var revs = {};
  var dirty = {}, writing = null, failures = 0;
  var db = null;
  var channel = null;
  var hooks = { outside: null, rebuild: null };

  function isBig(key) { return big && BIG.indexOf(key) >= 0; }
  function parse(s, fallback) { try { return s === undefined || s === null ? fallback : JSON.parse(s); } catch (e) { return fallback; } }

  function get(key, fallback) {
    if (isBig(key)) return parse(mem[key], fallback);
    try {
      var raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function set(key, value) {
    if (isBig(key)) {
      mem[key] = JSON.stringify(value);
      dirty[key] = true;
      flush();
      return true;
    }
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      // Usually the device's storage for this site is full (0.4.5: say so instead of failing quietly).
      problem('Could not save "' + key + '" on this device' + (e && e.name ? ' (' + e.name + ')' : '') +
        '. Storage may be full. Saved now: about ' + Math.round(used() / 1024) + ' KB.');
      return false;
    }
  }

  // Roughly how much Učitelj keeps in this browser's storage, in bytes (2 per character).
  function used() {
    var n = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(PREFIX) === 0) n += (k.length + (localStorage.getItem(k) || '').length) * 2;
      }
    } catch (e) { /* ignore */ }
    return n;
  }

  // The same for the database.
  function usedBig() { return Object.keys(mem).reduce(function (n, k) { return n + mem[k].length * 2; }, 0); }

  // Joining two copies of the same key. Answers and waiting events: keep everything from both.
  // Files already read: keep only those both copies know, so a file is read again rather than missed.
  function join(key, a, b) {
    var x = parse(a, []), y = parse(b, []), have = {}, out;
    function id(r) { return key === 'reviews' ? r.card + '|' + r.t : JSON.stringify(r); }
    x.forEach(function (r) { have[id(r)] = r; });
    if (key === 'sync.seen') out = y.filter(function (r) { return have[id(r)]; });
    else {
      out = x.slice();
      y.forEach(function (r) {
        var h = have[id(r)];
        if (!h) { have[id(r)] = r; out.push(r); }
        else if (r.up === true) h.up = true;
      });
      out.sort(function (p, q) { return (p.t || 0) - (q.t || 0); });
    }
    return JSON.stringify(out);
  }
  var JOINED = ['reviews', 'events.pending', 'sync.seen'];

  // Write every changed key in one go. If another tab wrote since this one last looked,
  // its answers are joined in, never overwritten.
  function flush() {
    if (writing) return writing;
    writing = Promise.resolve().then(writeAll).then(function (joined) {
      failures = 0;
      writing = null;
      if (joined && hooks.rebuild) hooks.rebuild();
      if (Object.keys(dirty).length) return flush();
    }, function (e) {
      writing = null;
      db = null;             // Safari can drop the connection in the background: open a new one
      failures += 1;
      if (failures === 4) problem('Could not save to this device\'s database (' + ((e && (e.name || e.message)) || 'unknown') +
        '). Your last answers are kept aside. Close the app and open it again.');
      return wait(Math.min(30000, 500 * failures)).then(flush);
    });
    return writing;
  }
  function writeAll() {
    return connection().then(function (d) {
      var keys = Object.keys(dirty);
      if (!keys.length) return false;
      dirty = {};
      var aside = unsaved().map(answerId), joined = false, next = {};
      return new Promise(function (resolve, reject) {
        var tx = d.transaction(DB_STORE, 'readwrite'), st = tx.objectStore(DB_STORE);
        var r = st.get(REVS);
        r.onsuccess = function () {
          var now = r.result || {};
          for (var k in now) next[k] = now[k];
          keys.forEach(function (key) {
            next[key] = (now[key] || 0) + 1;
            if ((now[key] || 0) !== (revs[key] || 0) && JOINED.indexOf(key) >= 0) {
              var g = st.get('big.' + key);
              g.onsuccess = function () {
                mem[key] = join(key, mem[key], g.result);
                if (key === 'reviews') joined = true;
                st.put(mem[key], 'big.' + key);
              };
            } else st.put(mem[key], 'big.' + key);
          });
          st.put(next, REVS);
        };
        tx.oncomplete = function () { resolve(); };
        tx.onerror = tx.onabort = function () { reject(tx.error || new Error('The save was stopped')); };
      }).then(function () {
        keys.forEach(function (key) { revs[key] = next[key]; });
        if (keys.indexOf('reviews') >= 0 && aside.length) {
          set('answers.unsaved', unsaved().filter(function (a) { return aside.indexOf(answerId(a)) < 0; }));
        }
        if (channel) channel.postMessage('changed');
        return joined;
      }, function (e) {
        keys.forEach(function (key) { dirty[key] = true; });
        throw e;
      });
    });
  }

  // Each answer is also put aside in quick storage until the database has it, so closing the app
  // at that very moment loses nothing.
  function answerId(a) { return a.card + '|' + a.t; }
  function unsaved() { return get('answers.unsaved', []); }
  function putAside(answer) { if (big) set('answers.unsaved', unsaved().concat([answer])); }

  // Another tab (or the app returning to the front): pick up what changed elsewhere.
  function lookAgain() {
    if (!big) return Promise.resolve();
    return connection().then(function (d) { return readAll(d, revs); }).then(function (got) {
      var news = false;
      for (var k in got.values) {
        if (dirty[k] || (got.revs[k] || 0) <= (revs[k] || 0)) continue;
        mem[k] = got.values[k];
        revs[k] = got.revs[k];
        news = true;
      }
      if (news && hooks.outside) hooks.outside();
    }).catch(function () { db = null; });
  }

  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function connection() {
    if (db) return Promise.resolve(db);
    return Promise.race([openDb(), wait(4000).then(function () { throw new Error('The database did not open'); })]).then(function (d) {
      db = d;
      d.onclose = function () { if (db === d) db = null; };
      d.onversionchange = function () { d.close(); if (db === d) db = null; };
      return d;
    });
  }
  // Read the big keys. With known (write counts), only the ones that changed since.
  function readAll(d, known) {
    return new Promise(function (resolve, reject) {
      var out = { revs: {}, values: {} };
      var tx = d.transaction(DB_STORE, 'readonly'), st = tx.objectStore(DB_STORE);
      var r = st.get(REVS);
      r.onsuccess = function () {
        out.revs = r.result || {};
        BIG.forEach(function (k) {
          if (known && (out.revs[k] || 0) === (known[k] || 0)) return;
          var g = st.get('big.' + k);
          g.onsuccess = function () { if (typeof g.result === 'string') out.values[k] = g.result; };
        });
      };
      tx.oncomplete = function () { resolve(out); };
      tx.onerror = tx.onabort = function () { reject(tx.error || new Error('Could not read the database')); };
    });
  }

  // Load the big keys before the app starts. The first time, they are moved over from quick storage:
  // copied, read back and compared, and only then removed from there.
  // Resolves with { rebuild: true } when the card schedule should be worked out again from the answers.
  // Rejects only when the data is in the database but the database will not open: starting without it
  // would look like an empty app.
  function ready() {
    function attempt(n) {
      return connection().then(function (d) { return readAll(d); }).catch(function (e) {
        db = null;
        if (n >= 3) throw e;
        return wait(400 * n).then(function () { return attempt(n + 1); });
      });
    }
    return attempt(1).then(function (got) {
      mem = got.values;
      revs = got.revs;
      var had = Object.keys(mem).length > 0, old = {};
      BIG.forEach(function (k) { var s = localStorage.getItem(PREFIX + k); if (s !== null) old[k] = s; });
      var move = Object.keys(old), result = { rebuild: false };
      if (!move.length) { big = true; return result; }
      var before = {};
      for (var k in mem) before[k] = mem[k];
      move.forEach(function (key) {
        // Both places have it only if an older version of the app ran in between.
        mem[key] = had && mem[key] !== undefined && JOINED.indexOf(key) >= 0 ? join(key, mem[key], old[key]) : old[key];
        dirty[key] = true;
      });
      result.rebuild = had;
      return writeAll().then(function () { return readAll(db); }).then(function (check) {
        move.forEach(function (key) { if (check.values[key] !== mem[key]) throw new Error('The copy did not match'); });
        // If quick storage is completely full even this little note does not fit. Then make room first,
        // beginning with what can be worked out or downloaded again. All of it is safely copied by now.
        var room = ['cardstate', 'decks'].concat(move);
        for (;;) {
          try { localStorage.setItem(PREFIX + 'big', '1'); break; } catch (e) {
            if (!room.length) throw e;
            localStorage.removeItem(PREFIX + room.shift());
          }
        }
        big = true;
        move.forEach(function (key) { localStorage.removeItem(PREFIX + key); });
        return result;
      });
    }).then(function (result) {
      // Answers put aside that the database never got.
      var aside = unsaved();
      if (aside.length) {
        var log = get('reviews', []), have = {};
        log.forEach(function (r) { have[answerId(r)] = true; });
        var lost = aside.filter(function (a) { return !have[answerId(a)]; });
        if (lost.length) { set('reviews', log.concat(lost)); result.rebuild = true; }
        else set('answers.unsaved', []);
      }
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('ucitelj.store');
        channel.onmessage = lookAgain;
      }
      document.addEventListener('visibilitychange', function () { if (!document.hidden) lookAgain(); });
      return result;
    }, function (e) {
      if (localStorage.getItem(PREFIX + 'big') === null) {
        // Nothing was moved: carry on in quick storage and try again next time.
        big = false; mem = {}; dirty = {};
        return { rebuild: false };
      }
      problem('Your saved cards and answers could not be opened (' + ((e && (e.name || e.message)) || 'unknown') +
        '). They are still on this device. Close the app fully and open it again.');
      throw e;
    });
  }

  // ---------- problems shown on screen (0.4.5) ----------
  // There is no developer console on an iPhone, so errors are shown in a banner the learner
  // can copy and send. Shown with textContent.
  var problems = [];
  function problem(text) {
    if (problems.indexOf(text) >= 0) return;
    problems.push(text);
    showProblems();
  }
  function showProblems() {
    var box = document.getElementById('problem');
    if (!box || !problems.length) return;
    document.getElementById('problem-text').textContent = 'Something went wrong (version ' +
      (typeof APP_VERSION === 'string' ? APP_VERSION : '?') + '):\n' + problems.join('\n');
    box.hidden = false;
  }
  window.addEventListener('error', function (ev) {
    var where = ev.filename ? String(ev.filename).split('/').pop() + ':' + ev.lineno : '';
    problem((ev.message || 'Error') + (where ? ' (' + where + ')' : ''));
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason;
    problem('Unfinished task: ' + ((r && (r.message || r.name)) || String(r)) + (r && r.stack ? ' ' + String(r.stack).split('\n')[0] : ''));
  });
  document.addEventListener('DOMContentLoaded', function () {
    showProblems();
    var copy = document.getElementById('problem-copy');
    if (copy) copy.addEventListener('click', function () {
      var t = document.getElementById('problem-text').textContent + '\nStorage used: about ' + Math.round(used() / 1024) + ' KB.';
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { copy.textContent = 'Copied'; }, function () { copy.textContent = 'Could not copy'; });
    });
  });

  function remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB is not available')); return; }
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(DB_STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function dbGet(key) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var r = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key);
        r.onsuccess = function () { resolve(r.result); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function dbSet(key, value) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(value, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  // Ask Safari to keep our data even when the device is short of space.
  function askPersistent() {
    if (!navigator.storage || !navigator.storage.persist) return Promise.resolve(null);
    return navigator.storage.persist().catch(function () { return null; });
  }

  return { ready: ready, putAside: putAside, usedBig: usedBig, inDatabase: function () { return big; }, hooks: hooks, settled: function () { return writing || Promise.resolve(); },
    get: get, set: set, remove: remove, used: used, problem: problem, dbGet: dbGet, dbSet: dbSet, askPersistent: askPersistent };
})();
