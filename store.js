// 記録と写真をこのブラウザの IndexedDB に保存する。外部には送信しない。
// index.html からは window.claude.use('db' | 'assets') として使う。
{
  const wrap = q => new Promise((ok, ng) => { q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
  const done = t => new Promise((ok, ng) => { t.oncomplete = ok; t.onerror = t.onabort = () => ng(t.error); });
  const docs = new Map(), urls = new Map(), watchers = new Set();
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('gajumaru') : null;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const notify = () => watchers.forEach(f => f());

  const opened = (() => {
    const q = indexedDB.open('gajumaru', 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('docs'); q.result.createObjectStore('photos'); };
    return wrap(q);
  })();

  async function load() {
    const t = (await opened).transaction(['docs', 'photos']), d = t.objectStore('docs'), p = t.objectStore('photos');
    const [dk, dv, pk, pv] = await Promise.all([d.getAllKeys(), d.getAll(), p.getAllKeys(), p.getAll()].map(wrap));
    docs.clear();
    dk.forEach((k, i) => docs.set(k, dv[i]));
    pk.forEach((k, i) => { if (!urls.has(k)) urls.set(k, URL.createObjectURL(pv[i])); });
  }
  const ready = load();

  async function write(path, value) {
    await ready;
    const t = (await opened).transaction('docs', 'readwrite');
    if (value === undefined) t.objectStore('docs').delete(path); else t.objectStore('docs').put(value, path);
    await done(t);
    if (value === undefined) docs.delete(path); else docs.set(path, value);
    notify();
    channel?.postMessage(1);
  }
  async function putPhoto(id, blob) {
    const t = (await opened).transaction('photos', 'readwrite');
    t.objectStore('photos').put(blob, id);
    await done(t);
    if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob));
  }
  if (channel) channel.onmessage = async () => { await load(); notify(); };

  const snap = path => ({ exists: docs.has(path), data: () => docs.get(path) });
  const watch = (f, fail) => { ready.then(() => { watchers.add(f); f(); }, fail); return () => watchers.delete(f); };
  const db = {
    doc: path => ({
      get: async () => { await ready; return snap(path); },
      set: v => write(path, v),
      delete: () => write(path),
      onSnapshot: (f, fail) => watch(() => f(snap(path)), fail),
    }),
    collection: name => ({
      onSnapshot: (f, fail) => watch(() => f({
        docs: [...docs].filter(([k]) => k.startsWith(name + '/')).map(([k, v]) => ({ id: k.slice(name.length + 1), data: () => v })),
      }), fail),
    }),
  };
  const assets = {
    upload: async blob => {
      navigator.storage?.persist?.().catch(() => {});
      const id = newId();
      await putPhoto(id, blob);
      return { id };
    },
  };

  const toText = blob => new Promise((ok, ng) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => ng(r.error);
    r.readAsDataURL(blob);
  });
  function toBlob(text) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(text);
    if (!m) throw Error('写真のデータを読めませんでした。');
    return new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] });
  }

  window.claude = { use: async name => ({ db, assets })[name] ?? null };
  window.photoURL = id => urls.get(id) ?? '';
  window.backup = {
    async create() {
      await ready;
      const used = new Set([...docs.values()].map(d => d.photo).filter(Boolean)), photos = {};
      const store = (await opened).transaction('photos').objectStore('photos');
      const blobs = await Promise.all([...used].map(id => wrap(store.get(id)).then(b => [id, b])));
      for (const [id, b] of blobs) if (b) photos[id] = await toText(b);
      return JSON.stringify({ app: 'ai-plant-diary', version: 1, docs: Object.fromEntries(docs), photos });
    },
    // 今ある記録は残し、同じ記録だけをバックアップの内容で置き換える
    async restore(text) {
      let b;
      try { b = JSON.parse(text); } catch { throw Error('バックアップのファイルではないようです。'); }
      if (b?.app !== 'ai-plant-diary' || typeof b.docs !== 'object') throw Error('バックアップのファイルではないようです。');
      await ready;
      const photos = Object.entries(b.photos ?? {}).map(([id, t]) => [id, toBlob(t)]);
      for (const [id, blob] of photos) await putPhoto(id, blob);
      let n = 0;
      for (const [path, v] of Object.entries(b.docs)) {
        if (!/^(logs|temps|plant)\/[\w-]+$/.test(path) || !v || typeof v !== 'object') continue;
        if (path.startsWith('temps/')) {
          const days = { ...docs.get(path)?.days };
          for (const d in v.days) if (!days[d] || v.days[d].n >= days[d].n) days[d] = v.days[d];
          await write(path, { days });
        } else {
          await write(path, v);
          if (path.startsWith('logs/')) n++;
        }
      }
      return n;
    },
  };
}
