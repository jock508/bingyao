/* 冰钥 · 本地密码库（PWA，无网络传输） */
(() => {
  'use strict';

  const DB_NAME = 'bingyao-db';
  const DB_VERSION = 1;
  const STORE = 'items';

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
      cover: '', createdAt: Date.now(), updatedAt: Date.now()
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
    const list = state.items.slice();
    if (!q) return list;
    return list.filter((it) =>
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
      <div class="card-stamp stamp-left">查看</div>
      <div class="card-stamp stamp-right">查看</div>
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
    const list = currentList();
    const ordered = [];
    for (const id of state.order) {
      const it = list.find((x) => x.id === id);
      if (it) ordered.push(it);
    }
    // 搜索时可能 order 里没有新出现的条目
    for (const it of list) if (!ordered.includes(it)) ordered.push(it);

    const show = ordered.slice(0, 3);
    for (let i = show.length - 1; i >= 0; i--) {
      els.deck.appendChild(buildCard(show[i], i));
    }
    const top = els.deck.querySelector('.card.top');
    if (top) attachDrag(top);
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

  /* ---------------- deck gestures ---------------- */
  function attachDrag(card) {
    let start = null;
    let timer = null;
    let moved = false;

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest('button')) return;
      start = { x: e.clientX, y: e.clientY, t: Date.now() };
      moved = false;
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
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        moved = true;
        if (timer) { clearTimeout(timer); timer = null; }
      }
      if (!moved) return;
      const rot = dx / 18;
      card.style.transform = `translate(${dx}px,${dy}px) rotate(${rot}deg)`;
      const stampL = card.querySelector('.stamp-left');
      const stampR = card.querySelector('.stamp-right');
      const k = Math.min(Math.abs(dx) / 120, 1);
      if (dx > 0) { stampL.style.opacity = k; stampR.style.opacity = 0; }
      else { stampR.style.opacity = k; stampL.style.opacity = 0; }
      e.preventDefault();
    };

    const onUp = (e) => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const el = card;
      start = null;

      if (!moved || (Math.abs(dx) < 8 && Math.abs(dy) < 8)) {
        el.style.transition = '';
        el.style.transform = '';
        openDetail(card.dataset.id);
        return;
      }

      if (Math.abs(dx) > 105) {
        const dir = dx > 0 ? 1 : -1;
        el.style.transition = 'transform .32s ease-out, opacity .32s ease-out';
        el.style.transform = `translate(${dir * (window.innerWidth + 200)}px, ${dy + 40}px) rotate(${dir * 26}deg)`;
        el.style.opacity = '0';
        setTimeout(() => {
          const id = state.order.shift();
          state.order.push(id);
          drawDeckCards();
        }, 300);
      } else {
        el.style.transition = '';
        el.style.transform = '';
        el.querySelectorAll('.card-stamp').forEach((s) => (s.style.opacity = 0));
      }
    };

    card.addEventListener('pointerdown', onDown);
    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerup', onUp);
    card.addEventListener('pointercancel', () => {
      if (timer) clearTimeout(timer);
      start = null;
      card.style.transition = '';
      card.style.transform = '';
    });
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
      openSheet(els.settings);
    });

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
      const card = e.target.closest('.gcard');
      if (card) openDetail(card.dataset.id);
    });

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
        for (const d of DEMO) await dbPut({ ...emptyItem(), ...d });
      }
    }
    state.items = await dbAll();
    dbg('items=' + state.items.length);
    state.items.sort((a, b) =>
      (b.updatedAt || 0) - (a.updatedAt || 0) ||
      (b.createdAt || 0) - (a.createdAt || 0) ||
      String(a.name || '').localeCompare(String(b.name || '')));
    state.order = state.items.map((i) => i.id);
    renderDeck();
    dbg('deckKids=' + els.deck.children.length + ' deckH=' + els.deck.clientHeight + ' emptyHidden=' + els.empty.classList.contains('hidden'));
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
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
