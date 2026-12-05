// store.js: everything Učitelj saves on the device.
// The site is shared with other apps, so every key starts with "ucitelj.".
var Store = (function () {
  var PREFIX = 'ucitelj.';
  var DB_NAME = 'ucitelj';
  var DB_STORE = 'kv';

  function get(key, fallback) {
    try {
      var raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function set(key, value) {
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

  return { get: get, set: set, remove: remove, used: used, problem: problem, dbGet: dbGet, dbSet: dbSet, askPersistent: askPersistent };
})();
