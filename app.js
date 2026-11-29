/* 冰钥 · 本地密码库（PWA，无网络传输） */
(() => {
  'use strict';

  const DB_NAME = 'bingyao-db';
  const DB_VERSION = 1;
  const STORE = 'items';
  const APP_VERSION = 'v1.1';

  const EMOJIS = ['🔐','🔑','🌐','📧','💬','🏦','💳','🛒','🎮','🎬','🎵','📱','💻','☁️','🏠','🚗','✈️','📚','🎓','💼','🏥','🛡️','⚙️','🧾','🎁','🍔','☕️','🏋️','🎨','📷','🔧','🧩'];

  const DEMO = [
    { name: 'Google', username: 'jock@gmail.com', account: 'jock@gmail.com', password: 'Gm#7pQ2!xL9v', url: 'https://accounts.google.com', icon: '🌐', notes: '主邮箱，已开两步验证' },
    { name: '招商银行', username: 'jock508', account: '6225 8801 2345 6789', password: 'Cmb@2026#88', url: 'https://www.cmbchina.com', icon: '🏦', notes: '' },
    { name: 'GitHub', username: 'jock508', account: 'AA62118898@gmail.com', password: 'gh_9Xk2!mQ7', url: 'https://github.com', icon: '💻', notes: '' },
    { name: '微信', username: 'jock_508', account: '138****8888', password: 'wx!Pass2026', url: '', icon: '💬', notes: '' },
    { name: 'Netflix', username: 'jock', account: 'jock@gmail.com', password: 'Nf!x2026z', url: 'https://netflix.com', icon: '🎬', notes: '家庭组' }
  ];

  const state = {
    items: [],
    order: [],
    view: 'deck',
    query: '',
    editingId: null,
    draft: null,
    detailId: null,
    pwTimer: null
  };

  const $ = (sel) => document.querySelector(sel);

  // 调试：?debug=1 时把错误显示在页面上
  function showErr(msg) {
    if (!location.search.includes('debug')) return;
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:8px;right:8px;top:120px;z-index:999;color:#a00;font:12px ui-monospace,monospace;background:#fff;padding:10px;border-radius:10px;white-space:pre-wrap';
    d.textContent = 'ERR: ' + msg;
    document.body.appendChild(d);
  }
  window.addEventListener('error', (e) => showErr(e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
  window.addEventListener('unhandledrejection', (e) => showErr(String(e.reason && e.reason.stack || e.reason)));

  function dbg(txt) {
    if (!location.search.includes('debug')) return;
    let d = document.getElementById('dbg');
    if (!d) {
      d = document.createElement('div');
      d.id = 'dbg';
      d.style.cssText = 'position:fixed;left:4px;bottom:70px;z-index:999;background:#000;color:#0f0;font:11px ui-monospace,monospace;padding:6px;border-radius:6px;white-space:pre-wrap;max-width:95vw';
      document.body.appendChild(d);
    }
    d.textContent += txt + '\n';
  }
  const els = {
    deck: $('#deck'),
    grid: $('#grid'),
    empty: $('#empty'),
    hint: $('#hint'),
    searchBar: $('#searchBar'),
    searchInput: $('#searchInput'),
    detail: $('#detail'),
    detailBody: $('#detailBody'),
    editor: $('#editor'),
    editorTitle: $('#editorTitle'),
    settings: $('#settings'),
    iconHelp: $('#iconHelp'),
    toast: $('#toast'),
    statCount: $('#statCount')
  };

  /* ---------------- storage ---------------- */
  let dbPromise = null;
  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function dbAll() {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(item) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbDelete(id) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbClear() {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /* ---------------- utils ---------------- */
  const uid = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.remove('show'), 1600);
  }

  async function copyText(text) {
    if (!text) { toast('没有内容可复制'); return; }
    try {
      await navigator.clipboard.writeText(text);
      toast('已复制');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      try { document.execCommand('copy'); toast('已复制'); }
      catch (_) { toast('复制失败，请长按选择'); }
      ta.remove();
    }
  }

  const GRADIENTS = [
    'linear-gradient(150deg,#A9D9EC,#57A6C6)',
    'linear-gradient(150deg,#BFE6F3,#6FB6D2)',
    'linear-gradient(150deg,#9FD3E8,#3B86A6)',
    'linear-gradient(150deg,#CBEAF5,#7EC0DA)',
    'linear-gradient(150deg,#8FCBE3,#4E9DBE)'
  ];
  function gradientFor(item) {
    let h = 0;
    const s = (item.name || '') + (item.id || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return GRADIENTS[h % GRADIENTS.length];
  }

  function maskPw(pw) {
    if (!pw) return '（无密码）';
    const n = Math.min(Math.max(pw.length, 6), 12);
    return '•'.repeat(n);
  }

  function emptyItem() {
    return {
      id: uid(), name: '', username: '', account: '', password: '',
      url: '', notes: '', iconType: 'emoji', icon: '🔐', iconImage: '',
      cover: '', createdAt: Date.now(), updatedAt: Date.now(),
      rank: (state.items.length ? Math.min(...state.items.map((i) => (typeof i.rank === 'number' ? i.rank : 0))) - 1 : 0)
    };
  }

  function byId(id) { return state.items.find((x) => x.id === id); }

  /* ---------------- image handling ---------------- */
  function fileToDataURL(file, maxSize, quality) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('no file'));
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('bad image'));
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------------- rendering ---------------- */
  function currentList() {
    const q = state.query.trim().toLowerCase();
    const byIdMap = new Map(state.items.map((i) => [i.id, i]));
    const ordered = [];
    for (const id of state.order) {
      const it = byIdMap.get(id);
      if (it) ordered.push(it);
    }
    for (const it of state.items) if (!state.order.includes(it.id)) ordered.push(it);
    if (!q) return ordered;
    return ordered.filter((it) =>
      (it.name || '').toLowerCase().includes(q) ||
      (it.username || '').toLowerCase().includes(q) ||
      (it.account || '').toLowerCase().includes(q) ||
      (it.url || '').toLowerCase().includes(q)
    );
  }

  function syncOrder() {
    const ids = new Set(state.items.map((i) => i.id));
    state.order = state.order.filter((id) => ids.has(id));
    for (const it of state.items) if (!state.order.includes(it.id)) state.order.push(it.id);
  }

  // 把 state.order 落成 rank 写回库（rank 越小越靠前）
  let orderSaving = Promise.resolve();
  function persistOrder() {
    orderSaving = orderSaving.then(async () => {
      const map = new Map(state.items.map((i) => [i.id, i]));
      state.order.forEach((id, i) => {
        const it = map.get(id);
        if (it && it.rank !== i) it.rank = i;
      });
      state.items.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
      for (const it of state.items) {
        try { await dbPut({ ...it }); } catch (e) {}
      }
    }).catch(() => {});
    return orderSaving;
  }

  function iconHTML(item, cls) {
    if (item.iconType === 'image' && item.iconImage) {
      return `<div class="${cls}"><img src="${item.iconImage}" alt=""></div>`;
    }
    return `<div class="${cls}">${esc(item.icon || '🔐')}</div>`;
  }

  function coverStyle(item) {
    if (item.cover) return `background-image:url('${item.cover}');background-size:cover;background-position:center`;
    return `background:${gradientFor(item)}`;
  }

  function buildCard(item, depth) {
    const card = document.createElement('div');
    card.className = 'card' + (depth === 0 ? ' top' : '');
    card.dataset.id = item.id;
    card.dataset.depth = String(depth);
    card.style.zIndex = String(20 - depth);
    card.style.transform = `translateY(${depth * 12}px) scale(${1 - depth * 0.045})`;
    card.style.opacity = depth > 2 ? '0' : '1';

    card.innerHTML = `
      <div class="card-media">
        <div class="card-img" style="${coverStyle(item)}">
          ${item.cover ? `<img src="${item.cover}" alt="">` : ''}
        </div>
        ${iconHTML(item, 'card-icon')}
      </div>
      <div class="card-stamp stamp-left">下一张 →</div>
      <div class="card-stamp stamp-right">← 下一张</div>
      <div class="card-stamp stamp-top">换一张</div>
      <div class="card-stamp stamp-bottom">换一张</div>
      <div class="card-body">
        <div class="card-name">${esc(item.name || '未命名')}</div>
        <div class="card-user">${esc(item.username || item.account || '')}</div>
        <div class="card-pw"><span class="pw-tag">密码</span><span class="dots">${maskPw(item.password)}</span></div>
        <div class="card-foot">
          <span>${item.url ? esc(shortUrl(item.url)) : ''}</span>
          <span class="swipe-tip">点按查看</span>
        </div>
      </div>`;
    return card;
  }

  function shortUrl(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); }
    catch (e) { return u.replace(/^https?:\/\//, '').split('/')[0]; }
  }

  function renderDeck() {
    els.deck.innerHTML = '';
    const list = currentList();
    if (!state.items.length) {
      els.deck.classList.add('hidden');
      els.grid.classList.add('hidden');
      els.empty.classList.remove('hidden');
      els.hint.classList.add('hidden');
      return;
    }
    if (!list.length) {
      els.deck.classList.add('hidden');
      els.grid.classList.add('hidden');
      els.empty.classList.remove('hidden');
      els.empty.querySelector('h2').textContent = '没有匹配的条目';
      els.empty.querySelector('p').textContent = '换个关键词试试';
      els.hint.classList.add('hidden');
      return;
    }
    els.empty.classList.add('hidden');
    if (state.view === 'deck') {
      els.deck.classList.remove('hidden');
      els.grid.classList.add('hidden');
      els.hint.classList.remove('hidden');
      drawDeckCards();
    } else {
      els.deck.classList.add('hidden');
      els.grid.classList.remove('hidden');
      els.hint.classList.add('hidden');
      renderGrid();
    }
  }

  function drawDeckCards() {
    els.deck.innerHTML = '';
    const ordered = currentList();

    const show = ordered.slice(0, 3);
    for (let i = show.length - 1; i >= 0; i--) {
      els.deck.appendChild(buildCard(show[i], i));
    }
    const top = els.deck.querySelector('.card.top');
    if (top) attachDrag(top);
    if (els.hint) {
      els.hint.textContent = `共 ${state.order.length} 张 · 上下左右滑动切换 · 点按查看`;
    }
  }

  function renderGrid() {
    const list = currentList();
    els.grid.innerHTML = list.map((it) => `
      <div class="gcard" data-id="${it.id}">
        <div class="gcard-cover" style="${coverStyle(it)}">${it.cover ? `<img src="${it.cover}" alt="">` : ''}</div>
        ${iconHTML(it, 'gcard-icon')}
        <div class="gcard-body">
          <div class="gcard-name">${esc(it.name || '未命名')}</div>
          <div class="gcard-user">${esc(it.username || it.account || '—')}</div>
        </div>
      </div>`).join('');
  }

  /* ---------------- grid: 长按拖拽排序 ---------------- */
  let gridDrag = null;
  let pressState = null;
  let suppressGridClickUntil = 0;

  // 手机走 touch（pointer 会被原生滚动 pointercancel 打断）；桌面鼠标走 pointer
  function onGridPressStart(card, x, y) {
    const timer = setTimeout(() => {
      if (pressState) pressState.timer = null;
      startGridDrag(card, x, y);
    }, 360);
    pressState = { card, x, y, timer };
  }

  function cancelPress() {
    if (pressState && pressState.timer) clearTimeout(pressState.timer);
    pressState = null;
  }

  function gridDragMove(x, y) {
    if (!gridDrag) return;
    const tx = x - gridDrag.offsetX - gridDrag.rect.left;
    const ty = y - gridDrag.offsetY - gridDrag.rect.top;
    gridDrag.card.style.transform = `translate(${tx}px,${ty}px) scale(1.05)`;
    movePlaceholder(insertionIndex(x, y));
  }

  function onGridTouchStart(e) {
    if (e.touches.length !== 1) return;
    if (state.query.trim()) return;
    const card = e.target.closest('.gcard');
    if (!card) return;
    const t = e.touches[0];
    onGridPressStart(card, t.clientX, t.clientY);
  }

  function onGridTouchMove(e) {
    if (gridDrag) {
      e.preventDefault();
      const t = e.touches[0];
      gridDragMove(t.clientX, t.clientY);
      return;
    }
    if (!pressState) return;
    const t = e.touches[0];
    if (Math.hypot(t.clientX - pressState.x, t.clientY - pressState.y) > 10) cancelPress();
  }

  function onGridTouchEnd() {
    cancelPress();
    if (gridDrag) endGridDrag();
  }

  function onGridMouseDown(e) {
    if (e.button !== 0) return;
    if (state.query.trim()) return;
    const card = e.target.closest('.gcard');
    if (!card) return;
    const sx = e.clientX;
    const sy = e.clientY;
    onGridPressStart(card, sx, sy);
    const mv = (ev) => {
      if (gridDrag) { ev.preventDefault(); gridDragMove(ev.clientX, ev.clientY); return; }
      if (pressState && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) cancelPress();
    };
    const up = () => {
      window.removeEventListener('mousemove', mv);
      window.removeEventListener('mouseup', up);
      cancelPress();
      if (gridDrag) endGridDrag();
    };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  }

  function startGridDrag(card, px, py) {
    const rect = card.getBoundingClientRect();
    const ph = document.createElement('div');
    ph.className = 'gcard-placeholder';
    ph.style.width = rect.width + 'px';
    ph.style.height = rect.height + 'px';
    els.grid.insertBefore(ph, card);

    const offsetX = px - rect.left;
    const offsetY = py - rect.top;
    card.classList.add('dragging');
    card.style.left = rect.left + 'px';
    card.style.top = rect.top + 'px';
    card.style.width = rect.width + 'px';
    card.style.height = rect.height + 'px';
    document.body.appendChild(card);
    document.body.classList.add('reordering');
    if (navigator.vibrate) navigator.vibrate(12);
    suppressGridClickUntil = Date.now() + 800;
    pressState = null;

    gridDrag = { card, ph, offsetX, offsetY, rect };
  }

  function insertionIndex(x, y) {
    const cards = Array.from(els.grid.querySelectorAll('.gcard')).filter((c) => c !== gridDrag.card);
    let idx = 0;
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      if (y > r.bottom) idx++;
      else if (y >= r.top && y <= r.bottom && x > r.left + r.width / 2) idx++;
    }
    return idx;
  }

  function movePlaceholder(idx) {
    const ph = gridDrag.ph;
    const cards = Array.from(els.grid.children).filter((el) => el !== ph && el !== gridDrag.card);
    const ref = cards[idx] || null;
    if (ref ? ph.nextElementSibling === ref : ph === els.grid.lastElementChild) return;

    const first = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
    if (ref) els.grid.insertBefore(ph, ref);
    else els.grid.appendChild(ph);

    cards.forEach((c) => {
      const a = first.get(c);
      const b = c.getBoundingClientRect();
      const ddx = a.left - b.left;
      const ddy = a.top - b.top;
      if (ddx || ddy) {
        c.style.transition = 'none';
        c.style.transform = `translate(${ddx}px,${ddy}px)`;
        requestAnimationFrame(() => {
          c.style.transition = 'transform .22s cubic-bezier(.3,.8,.3,1)';
          c.style.transform = '';
        });
      }
    });
  }

  function endGridDrag() {
    if (!gridDrag) return;
    const { card, ph } = gridDrag;
    const target = ph.getBoundingClientRect();
    const cur = card.getBoundingClientRect();
    card.style.transition = 'transform .2s ease';
    card.style.transform = `translate(${target.left - cur.left}px,${target.top - cur.top}px) scale(1)`;

    setTimeout(() => {
      card.classList.remove('dragging');
      card.style.cssText = '';
      ph.replaceWith(card);
      document.body.classList.remove('reordering');
      gridDrag = null;

      const ids = Array.from(els.grid.querySelectorAll('.gcard')).map((c) => c.dataset.id);
      const rest = state.order.filter((id) => !ids.includes(id));
      state.order = ids.concat(rest);
      persistOrder();
      renderDeck();
      toast('顺序已更新');
    }, 210);
  }

  /* ---------------- deck gestures ---------------- */
  const SWIPE_MIN = 86;
  const SLOW = new URLSearchParams(location.search).has('slow') ? 4 : 1;

  function attachDrag(card) {
    let start = null;
    let timer = null;
    let moved = false;
    let dx = 0;
    let dy = 0;
    let gone = false;

    const stamps = () => card.querySelectorAll('.card-stamp');

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (gone) return;
      start = { x: e.clientX, y: e.clientY };
      moved = false;
      dx = 0;
      dy = 0;
      card.style.transition = 'none';
      card.setPointerCapture && card.setPointerCapture(e.pointerId);
      timer = setTimeout(() => {
        timer = null;
        if (!moved) {
          navigator.vibrate && navigator.vibrate(8);
          openEditor(card.dataset.id);
          start = null;
          card.style.transform = '';
        }
      }, 520);
    };

    const onMove = (e) => {
      if (!start || gone) return;
      dx = e.clientX - start.x;
      dy = e.clientY - start.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        moved = true;
        if (timer) { clearTimeout(timer); timer = null; }
      }
      if (!moved) return;
      const rot = dx / 24;
      const shrink = Math.min(Math.hypot(dx, dy) / 4200, 0.035);
      card.style.transform = `translate(${dx}px,${dy}px) rotate(${rot}deg) scale(${1 - shrink})`;

      const horizontal = Math.abs(dx) >= Math.abs(dy);
      const k = Math.min(Math.hypot(dx, dy) / 130, 1);
      stamps().forEach((s) => {
        let on = 0;
        if (horizontal && s.classList.contains('stamp-left')) on = dx > 0 ? k : 0;
        else if (horizontal && s.classList.contains('stamp-right')) on = dx < 0 ? k : 0;
        else if (!horizontal && s.classList.contains('stamp-top')) on = dy < 0 ? k : 0;
        else if (!horizontal && s.classList.contains('stamp-bottom')) on = dy > 0 ? k : 0;
        if (on) s.style.transform = s.classList.contains('stamp-left') || s.classList.contains('stamp-right')
          ? `rotate(${s.classList.contains('stamp-left') ? -12 : 12}deg) scale(${0.85 + on * 0.15})`
          : `translateX(-50%) scale(${0.85 + on * 0.15})`;
        s.style.opacity = on;
      });
      e.preventDefault();
    };

    const settleBack = () => {
      card.style.transition = 'transform .34s cubic-bezier(.2,.9,.3,1)';
      card.style.transform = '';
      stamps().forEach((s) => (s.style.opacity = 0));
      setTimeout(() => { card.style.transition = ''; }, 360);
    };

    const onUp = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (!start || gone) return;
      start = null;
      const dist = Math.hypot(dx, dy);
      if (!moved || dist < 8) {
        card.style.transition = '';
        card.style.transform = '';
        openDetail(card.dataset.id);
        return;
      }
      if (dist >= SWIPE_MIN && state.order.length > 1) {
        gone = true;
        stamps().forEach((s) => {
          s.style.transition = 'opacity .12s linear';
          s.style.opacity = 0;
        });
        cycleTop(card, dx, dy);
      } else if (dist >= SWIPE_MIN) {
        settleBack();
        toast('只有这一张');
      } else {
        settleBack();
      }
    };

    card.addEventListener('pointerdown', onDown);
    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerup', onUp);
    card.addEventListener('pointercancel', () => {
      if (timer) clearTimeout(timer);
      start = null;
      settleBack();
    });
  }

  /* 把最上面那张「洗」到牌堆最后：它顺着手指动一下，再缩小沉进牌堆，后面的卡同时前进一位 */
  function cycleTop(card, dx, dy) {
    const cards = Array.from(els.deck.querySelectorAll('.card'));
    const clamp = (v) => Math.max(Math.min(v, 80), -80);
    const ax = clamp(dx * 0.5);
    const ay = clamp(dy * 0.5);

    card.style.zIndex = '40';
    card.style.transition = `transform ${0.16 * SLOW}s ease-out`;
    card.style.transform = `translate(${ax}px,${ay}px) rotate(${dx * 0.02}deg) scale(.95)`;

    cards.forEach((c) => {
      if (c === card) return;
      const d = Number(c.dataset.depth || 0);
      const nd = Math.max(d - 1, 0);
      c.style.transition = `transform ${0.44 * SLOW}s cubic-bezier(.25,.8,.3,1)`;
      c.style.transform = `translateY(${nd * 12}px) scale(${1 - nd * 0.045})`;
      c.style.zIndex = String(20 - nd);
    });

    setTimeout(() => {
      card.style.transition = `transform ${0.34 * SLOW}s cubic-bezier(.45,.05,.75,.35), opacity ${0.34 * SLOW}s ease-in`;
      card.style.transform = `translate(${ax * 0.55}px,${ay * 0.55 + 58}px) rotate(${dx * 0.012}deg) scale(.6)`;
      card.style.opacity = '0';
    }, 150 * SLOW);

    setTimeout(() => {
      const id = state.order.shift();
      if (id) state.order.push(id);
      persistOrder().catch(() => {});
      drawDeckCards();
    }, 500 * SLOW);
  }

  /* ---------------- detail ---------------- */
  function openDetail(id) {
    const it = byId(id);
    if (!it) return;
    state.detailId = id;
    let pwShown = false;
    const pwText = it.password || '';

    els.detailBody.innerHTML = `
      <div class="detail-hero">
        ${iconHTML(it, 'detail-icon')}
        <div class="detail-title">
          <h2>${esc(it.name || '未命名')}</h2>
          <p>${esc(it.url ? shortUrl(it.url) : (it.username || ''))}</p>
        </div>
      </div>

      ${rowHTML('用户名', it.username, 'text')}
      ${rowHTML('账号', it.account, 'text')}
      <div class="row">
        <span class="k">密码</span>
        <span class="v mono" id="pwValue">${esc(pwText ? maskPw(pwText) : '（无密码）')}</span>
        <button class="eye" id="btnEye" aria-label="显示密码">👁</button>
        <button class="copy" data-copy="${esc(pwText)}">复制</button>
      </div>
      ${it.url ? `<div class="row"><span class="k">网址</span><span class="v">${esc(it.url)}</span><button class="copy" data-copy="${esc(it.url)}">复制</button></div>` : ''}
      ${it.notes ? `<div class="row"><span class="k">备注</span><span class="v">${esc(it.notes)}</span></div>` : ''}

      <div class="detail-actions">
        <button class="btn-edit" id="btnEditDetail">编辑</button>
        <button class="btn-close-detail" data-close>关闭</button>
      </div>`;

    const eye = els.detailBody.querySelector('#btnEye');
    eye.addEventListener('click', () => {
      pwShown = !pwShown;
      const v = els.detailBody.querySelector('#pwValue');
      v.textContent = pwShown ? (pwText || '（无密码）') : maskPw(pwText);
      v.style.letterSpacing = pwShown ? '.02em' : '';
      eye.textContent = pwShown ? '🙈' : '👁';
      clearTimeout(state.pwTimer);
      if (pwShown) {
        state.pwTimer = setTimeout(() => {
          pwShown = false;
          v.textContent = maskPw(pwText);
          v.style.letterSpacing = '';
          eye.textContent = '👁';
        }, 20000);
      }
    });

    els.detailBody.querySelector('#btnEditDetail').addEventListener('click', () => {
      closeSheet(els.detail);
      openEditor(id);
    });

    openSheet(els.detail);
  }

  function rowHTML(k, v, kind) {
    if (!v) return '';
    return `<div class="row">
      <span class="k">${k}</span>
      <span class="v${kind === 'mono' ? ' mono' : ''}">${esc(v)}</span>
      <button class="copy" data-copy="${esc(v)}">复制</button>
    </div>`;
  }

  /* ---------------- editor ---------------- */
  function openEditor(id) {
    state.editingId = id || null;
    state.draft = id ? { ...byId(id) } : emptyItem();
    $('#editorTitle').textContent = id ? '编辑条目' : '新建条目';
    $('#fName').value = state.draft.name || '';
    $('#fUsername').value = state.draft.username || '';
    $('#fAccount').value = state.draft.account || '';
    $('#fPassword').value = state.draft.password || '';
    $('#fUrl').value = state.draft.url || '';
    $('#fNotes').value = state.draft.notes || '';
    renderCoverPreview();
    renderIconPreview();
    $('#btnDelete').classList.toggle('hidden', !id);
    $('#emojiPanel').classList.add('hidden');
    openSheet(els.editor);
  }

  function renderCoverPreview() {
    const box = $('#coverPreview');
    const d = state.draft;
    box.innerHTML = d.cover
      ? `<img src="${d.cover}" alt="">`
      : `<span class="cover-placeholder">点击选择封面图</span>`;
    box.style.background = d.cover ? '#000' : gradientFor(d);
    $('#btnRemoveCover').classList.toggle('hidden', !d.cover);
  }

  function renderIconPreview() {
    const box = $('#iconPreview');
    const d = state.draft;
    box.innerHTML = (d.iconType === 'image' && d.iconImage)
      ? `<img src="${d.iconImage}" alt="">`
      : esc(d.icon || '🔐');
  }

  function renderEmojiPanel() {
    const panel = $('#emojiPanel');
    if (!panel.classList.contains('hidden')) { panel.classList.add('hidden'); return; }
    panel.innerHTML = EMOJIS.map((e) => `<button type="button" data-emoji="${e}">${e}</button>`).join('');
    panel.classList.remove('hidden');
  }

  async function saveDraft() {
    const d = state.draft;
    d.name = $('#fName').value.trim();
    d.username = $('#fUsername').value.trim();
    d.account = $('#fAccount').value.trim();
    d.password = $('#fPassword').value;
    d.url = $('#fUrl').value.trim();
    d.notes = $('#fNotes').value.trim();
    if (!d.name && !d.username && !d.account && !d.password) { toast('至少填一项内容'); return; }
    if (!d.name) d.name = d.username || d.account || '未命名';
    d.updatedAt = Date.now();
    const idx0 = state.items.findIndex((x) => x.id === d.id);
    if (idx0 < 0 && (typeof d.rank !== 'number' || !isFinite(d.rank))) {
      d.rank = state.items.length ? Math.min(...state.items.map((i) => (typeof i.rank === 'number' ? i.rank : 0))) - 1 : 0;
    }

    await dbPut({ ...d });
    const idx = state.items.findIndex((x) => x.id === d.id);
    if (idx >= 0) state.items[idx] = { ...d };
    else state.items.unshift({ ...d });
    syncOrder();
    if (!state.order.includes(d.id)) state.order.unshift(d.id);
    else { state.order = state.order.filter((x) => x !== d.id); state.order.unshift(d.id); }
    closeSheet(els.editor);
    renderDeck();
    toast('已保存');
  }

  async function deleteItem(id) {
    if (!confirm('确定删除这个条目？删除后无法恢复。')) return;
    await dbDelete(id);
    state.items = state.items.filter((x) => x.id !== id);
    state.order = state.order.filter((x) => x !== id);
    closeSheet(els.editor);
    closeSheet(els.detail);
    renderDeck();
    toast('已删除');
  }

  /* ---------------- sheets ---------------- */
  function openSheet(el) {
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }
  function closeSheet(el) {
    el.classList.add('hidden');
    if (!document.querySelector('.sheet:not(.hidden)')) document.body.style.overflow = '';
  }

  /* ---------------- backup ---------------- */
  async function exportBackup() {
    const data = {
      app: 'bingyao',
      version: 1,
      exportedAt: new Date().toISOString(),
      items: state.items
    };
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const name = `bingyao-backup-${stamp}.json`;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });

    // iOS「添加到主屏幕」里 a[download] 不可靠，优先走系统分享（可存到「文件」或发给自己）
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '冰钥备份' });
        toast('备份已交给系统');
        return;
      }
    } catch (e) { /* 用户取消分享则继续走下载 */ }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('备份已导出');
  }

  async function importBackup(file) {
    const text = await file.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { toast('文件格式不对'); return; }
    const items = Array.isArray(data) ? data : (data.items || []);
    if (!Array.isArray(items) || !items.length) { toast('备份里没有条目'); return; }
    let added = 0, updated = 0;
    for (const raw of items) {
      if (!raw || typeof raw !== 'object') continue;
      const it = { ...emptyItem(), ...raw };
      if (!it.id) it.id = uid();
      it.updatedAt = it.updatedAt || Date.now();
      const idx = state.items.findIndex((x) => x.id === it.id);
      if (idx >= 0) { state.items[idx] = it; updated++; }
      else { state.items.push(it); added++; }
      await dbPut(it);
    }
    syncOrder();
    renderDeck();
    toast(`导入完成：新增 ${added}，更新 ${updated}`);
  }

  /* ---------------- 桌面图标 / 更新 ---------------- */
  const ICON_COUNT = 12;

  function currentIconChoice() {
    try { return localStorage.getItem('bingyao.icon') || '0'; } catch (e) { return '0'; }
  }

  function renderIconChoices() {
    const box = $('#iconChoices');
    if (!box) return;
    const sel = currentIconChoice();
    let html = `<button type="button" class="icon-opt${sel === '0' ? ' sel' : ''}" data-icon="0"><img src="icons/icon-180.png" alt="默认图标"></button>`;
    for (let i = 1; i <= ICON_COUNT; i++) {
      html += `<button type="button" class="icon-opt${sel === String(i) ? ' sel' : ''}" data-icon="${i}"><img src="icons/alt/alt-${i}.png" alt="图标 ${i}"></button>`;
    }
    box.innerHTML = html;
  }

  function chooseIcon(v) {
    try { localStorage.setItem('bingyao.icon', v); } catch (e) {}
    const link = document.getElementById('touchIcon');
    if (link) link.setAttribute('href', v === '0' ? 'icons/icon-180.png' : `icons/alt/alt-${v}.png`);
    renderIconChoices();
    toast('已选择，重新添加主屏幕图标后生效');
  }

  async function checkUpdate() {
    toast('正在检查更新…');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (e) {}
    setTimeout(() => location.reload(), 350);
  }

  /* ---------------- events ---------------- */
  function bindEvents() {
    $('#btnAdd').addEventListener('click', () => openEditor(null));
    $('#btnEmptyAdd').addEventListener('click', () => openEditor(null));

    $('#btnView').addEventListener('click', () => {
      state.view = state.view === 'deck' ? 'grid' : 'deck';
      renderDeck();
    });

    $('#btnSearch').addEventListener('click', () => {
      els.searchBar.classList.toggle('hidden');
      if (!els.searchBar.classList.contains('hidden')) {
        els.searchInput.focus();
      } else {
        els.searchInput.value = '';
        state.query = '';
        renderDeck();
      }
    });
    $('#btnSearchClose').addEventListener('click', () => {
      els.searchBar.classList.add('hidden');
      els.searchInput.value = '';
      state.query = '';
      renderDeck();
    });
    els.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderDeck();
    });

    $('#btnSettings').addEventListener('click', () => {
      els.statCount.textContent = String(state.items.length);
      renderIconChoices();
      $('#appVersion').textContent = '冰钥 ' + APP_VERSION;
      openSheet(els.settings);
    });

    $('#iconChoices').addEventListener('click', (e) => {
      const b = e.target.closest('[data-icon]');
      if (b) chooseIcon(b.dataset.icon);
    });
    $('#btnIconHelp').addEventListener('click', () => openSheet(els.iconHelp));
    $('#btnUpdate').addEventListener('click', checkUpdate);

    $('#btnExport').addEventListener('click', exportBackup);
    $('#btnImport').addEventListener('click', () => $('#importInput').click());
    $('#importInput').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) await importBackup(f);
    });

    $('#btnClear').addEventListener('click', async () => {
      if (!confirm('清空所有条目？此操作不可恢复，建议先导出备份。')) return;
      await dbClear();
      state.items = [];
      state.order = [];
      closeSheet(els.settings);
      renderDeck();
      toast('已清空');
    });

    $('#btnSave').addEventListener('click', saveDraft);
    $('#btnDelete').addEventListener('click', () => deleteItem(state.editingId));

    $('#coverPreview').addEventListener('click', () => $('#coverInput').click());
    $('#coverInput').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        state.draft.cover = await fileToDataURL(f, 1400, 0.82);
        renderCoverPreview();
      } catch (err) { toast('图片读取失败'); }
    });
    $('#btnRemoveCover').addEventListener('click', (e) => {
      e.stopPropagation();
      state.draft.cover = '';
      renderCoverPreview();
    });

    $('#btnPickIconImage').addEventListener('click', () => $('#iconFileInput').click());
    $('#iconFileInput').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        state.draft.iconImage = await fileToDataURL(f, 400, 0.85);
        state.draft.iconType = 'image';
        renderIconPreview();
      } catch (err) { toast('图片读取失败'); }
    });

    $('#btnPickEmoji').addEventListener('click', renderEmojiPanel);
    $('#emojiPanel').addEventListener('click', (e) => {
      const b = e.target.closest('[data-emoji]');
      if (!b) return;
      state.draft.icon = b.dataset.emoji;
      state.draft.iconType = 'emoji';
      renderIconPreview();
      $('#emojiPanel').classList.add('hidden');
    });

    $('#btnGenPw').addEventListener('click', () => {
      const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*';
      let s = '';
      const buf = new Uint32Array(16);
      (crypto.getRandomValues ? crypto : { getRandomValues: (a) => a.map(() => Math.floor(Math.random() * 4294967296)) }).getRandomValues(buf);
      for (let i = 0; i < 16; i++) s += chars[buf[i] % chars.length];
      $('#fPassword').value = s;
      toast('已生成随机密码');
    });

    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close]');
      if (closeBtn) {
        const sheet = closeBtn.closest('.sheet');
        if (sheet) closeSheet(sheet);
      }
      const copyBtn = e.target.closest('[data-copy]');
      if (copyBtn) copyText(copyBtn.dataset.copy);
    });

    els.grid.addEventListener('click', (e) => {
      if (Date.now() < suppressGridClickUntil) return;
      const card = e.target.closest('.gcard');
      if (card) openDetail(card.dataset.id);
    });
    // 拖拽时卡片会被移到 body，事件必须挂在 document 上才能一直收到
    document.addEventListener('touchstart', onGridTouchStart, { passive: true });
    document.addEventListener('touchmove', onGridTouchMove, { passive: false });
    document.addEventListener('touchend', onGridTouchEnd);
    document.addEventListener('touchcancel', onGridTouchEnd);
    document.addEventListener('mousedown', onGridMouseDown);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const open = document.querySelector('.sheet:not(.hidden)');
        if (open) closeSheet(open);
      }
    });
  }

  /* ---------------- init ---------------- */
  async function init() {
    dbg('w=' + innerWidth + ' h=' + innerHeight + ' dpr=' + devicePixelRatio);
    bindEvents();
    if (new URLSearchParams(location.search).has('demo')) {
      const existing = await dbAll();
      if (!existing.length) {
        let i = 0;
        for (const d of DEMO) await dbPut({ ...emptyItem(), ...d, rank: i++ });
      }
    }
    state.items = await dbAll();
    dbg('items=' + state.items.length);
    // 排序：有 rank 用 rank；老数据没有 rank 的按更新时间补一份（只在首次升级时写回）
    const missing = state.items.filter((i) => typeof i.rank !== 'number');
    if (missing.length) {
      state.items.sort((a, b) =>
        (b.updatedAt || 0) - (a.updatedAt || 0) ||
        (b.createdAt || 0) - (a.createdAt || 0) ||
        String(a.name || '').localeCompare(String(b.name || '')));
      state.items.forEach((it, i) => { it.rank = i; });
      for (const it of state.items) await dbPut({ ...it });
    } else {
      state.items.sort((a, b) => a.rank - b.rank);
    }
    state.order = state.items.map((i) => i.id);
    renderDeck();
    dbg('deckKids=' + els.deck.children.length + ' deckH=' + els.deck.clientHeight + ' emptyHidden=' + els.empty.classList.contains('hidden'));
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
    if ('serviceWorker' in navigator) {
      // 首次安装时 controller 为空；只有「老 SW 被新 SW 替换」才自动刷新，每个会话最多一次
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        let done = false;
        try { done = sessionStorage.getItem('bingyao.reloaded') === '1'; sessionStorage.setItem('bingyao.reloaded', '1'); } catch (e) {}
        if (!done) location.reload();
      });
      navigator.serviceWorker.register('sw.js').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
      // 从后台回到前台时顺便查一次更新（iOS 从主屏恢复时不会重新加载页面）
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          navigator.serviceWorker.getRegistration().then((reg) => reg && reg.update()).catch(() => {});
        }
      });
    }
  }

  init().catch((e) => {
    console.error(e);
    showErr('INIT ' + (e && (e.stack || e.message) || e));
    document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;left:0;top:90px;padding:20px;color:#b00;z-index:999">初始化失败：' + esc(e.message) + '</p>');
  });

  // 调试入口（不影响正常使用）
  window.__app = { state, els, openDetail, openEditor, renderDeck, openSheet, closeSheet };
})();
