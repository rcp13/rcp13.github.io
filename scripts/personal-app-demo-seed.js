/* ================= Demo content (showcase build only) =================
   Everything below is made up. It is written into this browser's own storage the first time
   the demo opens, with dates counted back from today so the journal always looks current.
   Opening the page with ?reset clears the demo and writes the sample content again. */
async function demoSeed() {
  const STORE_NAMES = ['entries', 'tasks', 'photos', 'tags', 'notes', 'folders'];
  let reset = false;
  try { reset = new URLSearchParams(location.search).has('reset'); } catch (e) { /* ignore */ }
  if (!reset && lsGet('pa.demo') === '1') return;

  const db = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 4000);
    try {
      const req = indexedDB.open('personal-app-demo', 3);
      req.onupgradeneeded = () => {
        const d = req.result;
        STORE_NAMES.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => { clearTimeout(timer); resolve(req.result); };
      req.onerror = () => { clearTimeout(timer); resolve(null); };
    } catch (e) { clearTimeout(timer); resolve(null); }
  });
  if (!db) return;

  const DAY = 86400000;
  const now = Date.now();
  const at = (daysAgo, h, m) => { const d = new Date(now - daysAgo * DAY); d.setHours(h, m, 0, 0); return d.getTime(); };
  const key = (offset) => dayKey(new Date(now + offset * DAY));

  const tags = [
    { id: 'demo-tag-home', name: 'Home', color: 'green' },
    { id: 'demo-tag-reading', name: 'Reading', color: 'violet' },
    { id: 'demo-tag-outside', name: 'Outside', color: 'teal' },
    { id: 'demo-tag-errands', name: 'Errands', color: 'orange' },
    { id: 'demo-tag-ideas', name: 'Ideas', color: 'blue' },
  ].map((t) => ({ ...t, createdAt: at(12, 9, 0), updatedAt: at(12, 9, 0) }));

  const folders = [
    { id: 'demo-folder-kitchen', name: 'Kitchen', color: 'amber' },
    { id: 'demo-folder-lists', name: 'Lists', color: 'blue' },
  ].map((f) => ({ ...f, createdAt: at(12, 9, 5), updatedAt: at(12, 9, 5) }));

  const entry = (id, daysAgo, h, m, mood, title, body, tagIds) => {
    const date = at(daysAgo, h, m);
    return { id: `demo-entry-${id}`, date, mood, title, body, photos: [], tags: tagIds, createdAt: date, updatedAt: date };
  };
  const entries = [
    entry(1, 0, 8, 10, 'good', 'Slow start, good coffee',
      'Up before the alarm for once. Made the good coffee and sat by the window until the street got busy. Nothing planned until noon, which is the best kind of morning.', ['demo-tag-home']),
    entry(2, 1, 21, 30, 'great', 'The bookshelf is finally up',
      'Three evenings, one stripped screw and a borrowed level, and it is on the wall and straight. Filled the top two shelves and stood there looking at it for longer than I would admit.', ['demo-tag-home']),
    entry(3, 2, 18, 45, 'okay', 'Long day, short walk',
      'Back-to-back meetings and a lunch eaten standing up. Walked around the block twice after dinner and it helped more than I expected.', ['demo-tag-outside']),
    entry(4, 4, 11, 20, 'good', 'Saturday market',
      'Tomatoes, a loaf still warm, and far too many peaches. The cheese stall was out of the one I wanted, so I tried a different one and now I have a new favourite.', ['demo-tag-errands', 'demo-tag-outside']),
    entry(5, 6, 20, 5, 'low', 'Rained out',
      'The hike got cancelled an hour before we were meant to leave. Stayed in, reorganized the hall cupboard, and felt a bit flat about it.', ['demo-tag-home']),
    entry(6, 7, 22, 15, 'good', 'Halfway through the novel',
      'Read for two hours without picking up my phone. The middle section drags a little, but the last chapter tonight made up for it.', ['demo-tag-reading']),
    entry(7, 9, 7, 40, 'great', 'First frost',
      'The whole park was silver this morning. Took the long way to the bus stop just to hear the grass crunch.', ['demo-tag-outside']),
  ];

  const task = (id, title, o = {}) => {
    const created = at(o.age == null ? 3 : o.age, 9, 30);
    const doneAt = o.done ? at(o.doneAgo || 0, 17, 0) : null;
    return {
      id: `demo-task-${id}`, title, notes: o.notes || '', due: o.due == null ? null : key(o.due), time: o.due == null ? null : o.time || null,
      done: !!o.done, doneAt, tags: o.tags || [], photos: [], createdAt: created, updatedAt: doneAt || created,
    };
  };
  const tasks = [
    task(1, 'Return the library books', { due: 0, time: '17:00', tags: ['demo-tag-errands'], notes: 'Two novels and the bread book. The branch closes at six.' }),
    task(2, 'Water the plants', { due: 0, tags: ['demo-tag-home'] }),
    task(3, 'Book the dentist', { due: 1, time: '09:00', tags: ['demo-tag-errands'] }),
    task(4, 'Pick up the picture frame', { due: 2, tags: ['demo-tag-errands'] }),
    task(5, 'Reply to the landlord about the tap', { due: -1, tags: ['demo-tag-home'] }),
    task(6, 'Look up train times for the weekend', { tags: ['demo-tag-outside'] }),
    task(7, 'Sketch the balcony planter idea', { tags: ['demo-tag-ideas'] }),
    task(8, 'Put up the bookshelf', { due: -1, done: true, doneAgo: 1, tags: ['demo-tag-home'] }),
    task(9, 'Renew the transit pass', { due: -3, done: true, doneAgo: 3, tags: ['demo-tag-errands'] }),
  ];

  const note = (id, daysAgo, html, o = {}) => {
    const t = at(daysAgo, 19, 10);
    return { id: `demo-note-${id}`, folderId: o.folder || null, html, pinned: !!o.pinned, tags: o.tags || [], photos: [], createdAt: t, updatedAt: t, deletedAt: null };
  };
  const notes = [
    note(1, 0, '<div>Weekend trip</div><div class="h">Pack</div><div class="cb done">Rain jacket</div><div class="cb done">Charger</div><div class="cb">Book for the train</div><div class="cb">Snacks</div><div class="h">Before leaving</div><div class="cb">Empty the fridge</div><div class="cb">Ask the neighbour to take in the post</div>',
      { pinned: true, folder: 'demo-folder-lists', tags: ['demo-tag-outside'] }),
    note(2, 3, '<div>Sourdough timings</div><div>What worked last time, so I stop guessing.</div><div class="h">The day before</div><div class="li">Feed the starter at 9 in the morning</div><div class="li">Mix the dough at 2, fold every half hour until 5</div><div class="li">Shape at 8, then into the fridge overnight</div><div class="h">Bake day</div><div class="li">Oven and pot as hot as they go for 45 minutes</div><div class="li">Lid on for 20 minutes, lid off for <b>22</b></div><div><i>Leave it alone for an hour before cutting. Really.</i></div>',
      { folder: 'demo-folder-kitchen', tags: ['demo-tag-home'] }),
    note(3, 5, '<div>Books to read next</div><div class="li">The one about the lighthouse keepers</div><div class="li">That essay collection from the shop window</div><div class="li">Something short for the train</div>',
      { folder: 'demo-folder-lists', tags: ['demo-tag-reading'] }),
    note(4, 8, '<div>Balcony planter</div><div>A long narrow box along the railing, deep enough for herbs. Cedar if it is not too dear, pine and a liner if it is.</div><div class="li">Measure the railing</div><div class="li">Check which side gets the afternoon sun</div><div class="li">Basil, thyme, mint in its own pot</div>',
      { tags: ['demo-tag-ideas', 'demo-tag-home'] }),
  ];

  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction([...STORE_NAMES, 'meta'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
      if (reset) [...STORE_NAMES, 'meta'].forEach((s) => tx.objectStore(s).clear());
      const put = (store, rows) => rows.forEach((r) => tx.objectStore(store).put(r));
      put('tags', tags);
      put('folders', folders);
      put('entries', entries);
      put('tasks', tasks);
      put('notes', notes);
    });
    lsSet('pa.demo', '1');
    if (reset) {
      lsSet('pa.tab', null);
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    }
  } catch (e) { console.error(e); }
  try { db.close(); } catch (e) { /* ignore */ }
}
