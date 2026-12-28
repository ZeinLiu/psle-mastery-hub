/* PSLE Mastery Hub — Google Drive storage adapter.
   Gives the hub the same small API it used on claude.ai (claude.use('db'|'user'|'assets')),
   but every document is a private JSON file in the owner's Google Drive folder
   "PSLE Mastery Hub data". Nothing is stored in this repository.

   File naming: a document at path "a/b/c/d" is the file "a~b~c~d.json".
   Read-only bundles written by Claude: "bundle~<collection>.json" = {"docs":[{id,...},...]}.
   Uploaded photos/PDFs live in the "uploads" sub-folder. */
(function () {
  const CFG = window.HUB_CONFIG || {};
  const API = 'https://www.googleapis.com/drive/v3';
  const UP = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER = CFG.folderName || 'PSLE Mastery Hub data';
  const SCOPE = 'https://www.googleapis.com/auth/drive';
  let token = null, tokenExp = 0, tokenClient = null, pendingToken = [];
  let folderId = null, uploadsId = null, email = null;
  let index = {};            // name -> {id, modifiedTime}
  const cache = {};          // name -> {mt, data}
  const listeners = [];      // {col, next}
  let ready = null;

  // ---------- sign-in UI ----------
  function gate(html) {
    let g = document.getElementById('gate');
    if (!g) {
      g = document.createElement('div'); g.id = 'gate';
      const app = document.getElementById('app'); app.parentNode.insertBefore(g, app);
    }
    g.innerHTML = html; g.style.display = html ? '' : 'none';
    document.getElementById('app').style.display = html ? 'none' : '';
    return g;
  }
  const card = (inner) => `<div class="rank pop" style="margin-top:18px;text-align:left">${inner}</div>`;

  function waitForGis() {
    return new Promise((res) => {
      const t = setInterval(() => { if (window.google && google.accounts && google.accounts.oauth2) { clearInterval(t); res(); } }, 50);
    });
  }
  function requestToken(prompt) {
    return new Promise((res, rej) => {
      pendingToken.push({ res, rej });
      try { tokenClient.requestAccessToken({ prompt }); } catch (e) { rej(e); }
    });
  }
  async function signIn() {
    if (!CFG.clientId) {
      gate(card(`<div class="big" style="font-size:30px">Almost ready</div><p class="note">This site needs its Google sign-in to be set up (the Client ID in <code>config.js</code>).</p>`));
      return new Promise(() => {});
    }
    await waitForGis();
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CFG.clientId, scope: SCOPE,
      callback: (r) => {
        const p = pendingToken.splice(0);
        if (r && r.access_token) { token = r.access_token; tokenExp = Date.now() + (r.expires_in || 3600) * 1000 - 60000; p.forEach(x => x.res(token)); }
        else p.forEach(x => x.rej(new Error(r && r.error || 'sign-in failed')));
      },
      error_callback: (e) => { pendingToken.splice(0).forEach(x => x.rej(new Error(e && e.type || 'popup closed'))); },
    });
    return new Promise((resolve) => {
      const show = (msg) => {
        gate(card(`<div class="sub" style="margin:0">PSLE Mastery Hub</div><div class="big" style="font-size:34px">Sign in to start</div>
          <p class="note">Use the Google account that keeps the hub's data. Your cards, progress and marked work stay private in that Google Drive.</p>
          <button class="btn" id="gsign">Sign in with Google</button>${msg ? `<p class="err">${msg}</p>` : ''}`));
        document.getElementById('gsign').onclick = async () => {
          try { await requestToken(''); resolve(); } catch (e) { show('Sign-in did not finish. Try again.'); }
        };
      };
      show('');
    });
  }
  async function ensureToken() {
    if (token && Date.now() < tokenExp) return token;
    // Token expired: ask the person to tap (browsers block pop-ups without a tap).
    return new Promise((resolve) => {
      let bar = document.getElementById('reauth');
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'reauth';
        bar.style.cssText = 'position:sticky;top:0;z-index:9;margin:8px 0';
        document.querySelector('.wrap').prepend(bar);
      }
      bar.innerHTML = `<button class="btn" id="reauthb">Session ended — tap to continue</button>`;
      document.getElementById('reauthb').onclick = async () => {
        try { await requestToken(''); bar.remove(); resolve(token); } catch (e) { }
      };
    });
  }

  // ---------- Drive REST ----------
  async function api(url, opt = {}, retry = true) {
    const t = await ensureToken();
    const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + t } });
    if (r.status === 401 && retry) { tokenExp = 0; return api(url, opt, false); }
    if (!r.ok) { const e = new Error('Drive error ' + r.status); e.code = r.status === 404 ? 'not_found' : 'unavailable'; throw e; }
    return r;
  }
  const q = (s) => encodeURIComponent(s);
  async function findFolder(name, parent) {
    const qs = `name='${name.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false` + (parent ? ` and '${parent}' in parents` : '');
    const r = await (await api(`${API}/files?q=${q(qs)}&fields=files(id,name)&pageSize=10&supportsAllDrives=true&includeItemsFromAllDrives=true`)).json();
    return r.files && r.files[0] ? r.files[0].id : null;
  }
  async function makeFolder(name, parent) {
    const r = await (await api(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }) })).json();
    return r.id;
  }
  async function refreshIndex() {
    const next = {}; let pt = '';
    do {
      const r = await (await api(`${API}/files?q=${q(`'${folderId}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'`)}&fields=nextPageToken,files(id,name,modifiedTime)&pageSize=1000${pt ? '&pageToken=' + q(pt) : ''}`)).json();
      (r.files || []).forEach(f => { if (!next[f.name] || f.modifiedTime > next[f.name].mt) next[f.name] = { id: f.id, mt: f.modifiedTime }; }); // newest copy wins while the claude.ai hub swaps a file
      pt = r.nextPageToken || '';
    } while (pt);
    const changed = new Set(Object.keys(next).filter(n => !index[n] || index[n].mt !== next[n].mt).concat(Object.keys(index).filter(n => !next[n])));
    index = next;
    return changed;
  }
  async function readFile(name) {
    const f = index[name]; if (!f) return undefined;
    if (cache[name] && cache[name].mt === f.mt) return cache[name].data;
    const r = await api(`${API}/files/${f.id}?alt=media`);
    let data; try { data = JSON.parse(await r.text()); } catch (e) { data = null; }
    cache[name] = { mt: f.mt, data }; return data;
  }
  async function writeFile(name, obj) {
    const body = JSON.stringify(obj);
    const f = index[name];
    if (f) {
      const r = await (await api(`${UP}/files/${f.id}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body })).json();
      index[name] = { id: r.id, mt: r.modifiedTime };
    } else {
      const meta = { name, parents: [folderId], mimeType: 'application/json' };
      const fd = new FormData();
      fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
      fd.append('file', new Blob([body], { type: 'application/json' }));
      const r = await (await api(`${UP}/files?uploadType=multipart&fields=id,modifiedTime`, { method: 'POST', body: fd })).json();
      index[name] = { id: r.id, mt: r.modifiedTime };
    }
    cache[name] = { mt: index[name].mt, data: JSON.parse(body) };
  }
  async function removeFile(name) {
    const f = index[name]; if (!f) return;
    await api(`${API}/files/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
    delete index[name]; delete cache[name];
  }

  // ---------- path helpers ----------
  const fileOf = (path) => path.split('/').join('~') + '.json';
  const segs = (p) => p.split('/').filter(Boolean);
  function snapDoc(id, data) { return { id, exists: data !== undefined && data !== null, data: () => data === null ? undefined : data, metadata: { fromCache: false, hasPendingWrites: false } }; }
  async function readCollection(col) {
    const pre = col.split('/').join('~') + '~', depth = segs(col).length + 1;
    const docs = new Map();
    const b = await readFile('bundle~' + col.split('/').join('~') + '.json');
    if (b && Array.isArray(b.docs)) b.docs.forEach(d => { if (d && d.id != null) docs.set(String(d.id), d); });
    const names = Object.keys(index).filter(n => n.startsWith(pre) && n.endsWith('.json') && n.slice(0, -5).split('~').length === depth);
    const vals = await pool(names, 6, (n) => readFile(n));
    names.forEach((n, i) => { if (vals[i] != null) docs.set(n.slice(pre.length, -5), vals[i]); });
    const arr = [...docs.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, d]) => snapDoc(id, d));
    return { docs: arr, size: arr.length, empty: !arr.length, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: () => [] };
  }
  async function pool(items, n, fn) {
    const out = new Array(items.length); let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
    return out;
  }
  function notify(path) {
    const col = segs(path).slice(0, -1).join('/');
    listeners.filter(l => l.col === col).forEach(l => readCollection(col).then(l.next).catch(() => {}));
  }

  function docRef(path) {
    const id = segs(path).slice(-1)[0];
    return {
      id, path,
      async get() { await ready; const name = fileOf(path); let d = await readFile(name);
        if (d === undefined) { const col = segs(path).slice(0, -1).join('/'); const b = await readFile('bundle~' + col.split('/').join('~') + '.json'); if (b && Array.isArray(b.docs)) d = b.docs.find(x => x && String(x.id) === id); }
        return snapDoc(id, d); },
      async set(data) { await ready; await writeFile(fileOf(path), data); notify(path); },
      async update(data) { await ready; const cur = (await this.get()).data(); if (!cur) { const e = new Error('missing'); e.code = 'invalid_argument'; throw e; } await writeFile(fileOf(path), { ...cur, ...data }); notify(path); },
      async delete() { await ready; await removeFile(fileOf(path)); notify(path); },
      onSnapshot(next, err) { let live = true; const run = () => this.get().then(s => live && next(s)).catch(e => err && err(e)); run(); return () => { live = false; }; },
      collection(sub) { return colRef(path + '/' + sub); },
    };
  }
  function colRef(path) {
    return {
      path,
      doc(id) { return docRef(path + '/' + (id || ('d' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)))); },
      async add(data) { const r = this.doc(); await r.set(data); return r; },
      async get() { await ready; return readCollection(path); },
      onSnapshot(next, err) { const l = { col: path, next }; listeners.push(l); this.get().then(next).catch(e => err && err(e));
        return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; },
      where() { return this; }, orderBy() { return this; }, limit() { return this; },
    };
  }
  const db = { doc: docRef, collection: colRef };

  // poll for changes made elsewhere (Claude's reviews, another device) every 60 s while visible
  setInterval(async () => {
    if (!folderId || document.hidden || !token || Date.now() > tokenExp) return;
    try {
      const ch = await refreshIndex(); if (!ch.size) return;
      const cols = new Set(listeners.map(l => l.col));
      cols.forEach(col => { const pre = col.split('/').join('~');
        if ([...ch].some(n => n.startsWith(pre + '~') || n === 'bundle~' + pre + '.json')) listeners.filter(l => l.col === col).forEach(l => readCollection(col).then(l.next).catch(() => {})); });
    } catch (e) { }
  }, 60000);

  // ---------- assets (photos / PDFs) ----------
  const assets = {
    async upload(blob) {
      await ready;
      const type = blob.type || 'application/octet-stream';
      if (!/^image\/|^application\/pdf$/.test(type)) { const e = new Error('Only photos and PDF files can be sent.'); e.code = 'unsupported_type'; throw e; }
      const ext = type === 'application/pdf' ? 'pdf' : (type.split('/')[1] || 'jpg');
      const meta = { name: 'page-' + Date.now() + '.' + ext, parents: [uploadsId], mimeType: type };
      const fd = new FormData();
      fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
      fd.append('file', blob);
      const r = await (await api(`${UP}/files?uploadType=multipart&fields=id`, { method: 'POST', body: fd })).json();
      return { id: r.id };
    },
    async delete(id) { await api(`${API}/files/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }); },
  };

  // Load private images: <img data-drive="FILEID"> gets a blob URL once signed in.
  const seen = new WeakSet();
  async function hydrate(img) {
    if (seen.has(img)) return; seen.add(img);
    try { const r = await api(`${API}/files/${img.dataset.drive}?alt=media`); img.src = URL.createObjectURL(await r.blob()); } catch (e) { img.alt = 'Could not load'; }
  }
  new MutationObserver(() => { if (token) document.querySelectorAll('img[data-drive]').forEach(hydrate); })
    .observe(document.documentElement, { childList: true, subtree: true });

  // ---------- import (one-time move from the claude.ai hub) ----------
  async function importBundle(obj) {
    let n = 0;
    if (obj && obj.collections) {
      for (const [col, docs] of Object.entries(obj.collections)) {
        if (!Array.isArray(docs) || !docs.length) continue;
        const bundleCols = ['catalog', 'packs', 'decks'];
        if (bundleCols.includes(col)) { await writeFile('bundle~' + col + '.json', { docs, imported: obj.exported || '' }); n += docs.length; }
        else for (const d of docs) { if (d && d.id != null) { await writeFile(fileOf(col + '/' + d.id), d); n++; } }
      }
    }
    if (obj && obj.mine) for (const [docId, d] of Object.entries(obj.mine)) { await writeFile(fileOf('data/users/' + uid() + '/' + docId), d); n++; }
    return n;
  }
  function uid() { if (CFG.uid) return String(CFG.uid); let h = 0; const s = String(email || 'me').toLowerCase(); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return 'g' + h.toString(36); }
  window.hubImport = async (text) => { await ready; const n = await importBundle(JSON.parse(text)); await refreshIndex(); return n; };
  window.hubInfo = () => ({ email, folderId, files: Object.keys(index).length, uid: uid() });
  window.hubSignOut = () => { try { google.accounts.oauth2.revoke(token, () => {}); } catch (e) { } token = null; location.reload(); };

  // ---------- boot ----------
  ready = (async () => {
    await signIn();
    gate(card(`<div class="sub" style="margin:0">Opening your hub…</div>`));
    try {
      const me = await (await api(`${API}/about?fields=user(emailAddress)`)).json();
      email = me.user && me.user.emailAddress;
      folderId = await findFolder(FOLDER);
      if (!folderId) { gate(card(`<div class="big" style="font-size:30px">No hub data here</div><p class="note">This Google account can't see the folder <b>${FOLDER}</b>. Sign in with the parent's account, or ask the parent to share that folder with ${email ? email.replace(/[<>&]/g, '') : 'you'}.</p><button class="btn alt" onclick="hubSignOut()">Use another account</button>`)); return new Promise(() => {}); }
      uploadsId = (await findFolder('uploads', folderId)) || (await makeFolder('uploads', folderId));
      await refreshIndex();
      gate('');
    } catch (e) {
      gate(card(`<div class="big" style="font-size:30px">Could not open Drive</div><p class="err">${String(e.message || e).replace(/[<>&]/g, '')}</p><button class="btn" onclick="location.reload()">Try again</button>`));
      return new Promise(() => {});
    }
  })();

  window.claude = {
    use: async (name) => {
      if (name === 'db') { await ready; return db; }
      if (name === 'user') { await ready; return { id: async () => uid(), isOwner: async () => true, canEdit: async () => true, can: async () => true }; }
      if (name === 'assets') { await ready; return assets; }
      return null; // 'sample' (Claude questions) is not available on the public site
    },
  };
})();
