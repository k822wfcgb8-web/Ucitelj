// sync.js: talks to the private tutor-data repo through the GitHub API.
// The token is typed in on each device and kept only in this device's storage.
var Sync = (function () {
  var API = 'https://api.github.com';

  function encodePath(path) {
    return path.split('/').map(encodeURIComponent).join('/');
  }

  // Text <-> base64 that keeps č ć š ž đ intact.
  function toBase64(text) {
    var bytes = new TextEncoder().encode(text);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function fromBase64(b64) {
    var bin = atob(b64.replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function request(cfg, method, path, body) {
    return fetch(API + path, {
      method: method,
      cache: 'no-store',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + cfg.token,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        return {
          ok: res.ok,
          status: res.status,
          data: data,
          tokenExpires: res.headers.get('github-authentication-token-expiration')
        };
      });
    });
  }

  function repoPath(cfg, filePath) {
    return '/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) +
      '/contents/' + encodePath(filePath);
  }

  // Read a text file. Resolves with { ok, status, text, sha }.
  function readFile(cfg, filePath) {
    return request(cfg, 'GET', repoPath(cfg, filePath)).then(function (r) {
      if (!r.ok || !r.data || typeof r.data.content !== 'string') {
        return { ok: false, status: r.status, message: r.data && r.data.message };
      }
      return { ok: true, status: r.status, text: fromBase64(r.data.content), sha: r.data.sha, tokenExpires: r.tokenExpires };
    });
  }

  // Write a new file (devices only ever add new files, so there are no clashes).
  function writeFile(cfg, filePath, text, message) {
    return request(cfg, 'PUT', repoPath(cfg, filePath), {
      message: message,
      content: toBase64(text)
    }).then(function (r) {
      return { ok: r.ok, status: r.status, message: r.data && r.data.message, tokenExpires: r.tokenExpires };
    });
  }

  // List a folder. Resolves with { ok, status, items: [{ name, path, type }] }.
  // A folder that does not exist yet comes back as ok with no items.
  function listDir(cfg, dirPath) {
    return request(cfg, 'GET', repoPath(cfg, dirPath)).then(function (r) {
      if (r.status === 404) return { ok: true, status: 404, items: [] };
      if (!r.ok || !Array.isArray(r.data)) return { ok: false, status: r.status, message: r.data && r.data.message, items: [] };
      return {
        ok: true, status: r.status, tokenExpires: r.tokenExpires,
        items: r.data.map(function (x) { return { name: x.name, path: x.path, type: x.type }; })
      };
    });
  }

  // The settings saved on this device (shared with the device checks page).
  function config() {
    return {
      owner: String(Store.get('github.owner', '')).replace(/\s/g, ''),
      repo: String(Store.get('github.repo', 'tutor-data')).replace(/\s/g, '') || 'tutor-data',
      token: String(Store.get('github.token', '')).replace(/[^A-Za-z0-9_]/g, '')
    };
  }
  function configured() { var c = config(); return !!(c.owner && c.token); }

  function explain(status, message) {
    if (status === 401) return 'GitHub did not accept the token (401). Check it was pasted in full and has not expired.';
    if (status === 403) return 'The token is not allowed to do this (403). It needs Contents: Read and write on tutor-data.';
    if (status === 404) return 'GitHub could not find the repo (404). Check the account name, the repo name, and that the token covers tutor-data.';
    if (status === 422) return 'GitHub refused the file (422): ' + (message || 'unknown reason');
    if (!status) return 'Could not reach GitHub. Check the internet connection.';
    return 'GitHub answered ' + status + (message ? ': ' + message : '');
  }

  return {
    readFile: readFile, writeFile: writeFile, listDir: listDir,
    config: config, configured: configured, explain: explain
  };
})();
