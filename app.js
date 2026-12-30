(function () {
  'use strict';

  const STORAGE_KEY = 'mind_upgrade_data_v2';
  const SYNC_CFG_KEY = 'mind_upgrade_github_sync_v1';
  const THEME_KEY = 'mind_upgrade_theme_v1';

  const DEFAULT_SYNC_CFG = {
    owner: 'kienntlsn',
    repo: 'mind-upgrade-data',
    branch: 'main',
    path: 'progress.json',
    token: ''
  };

  const CHECK_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

  function pad2(n) { return String(n).padStart(2, '0'); }

  function formatDateKey(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseDateKey(key) {
    const p = key.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function shiftDateKey(key, delta) {
    const d = parseDateKey(key);
    d.setDate(d.getDate() + delta);
    return formatDateKey(d);
  }

  function shortDayName(key) {
    const names = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return names[parseDateKey(key).getDay()];
  }

  function friendlyDateLabel(key) {
    const today = formatDateKey(new Date());
    if (key === today) return 'Hôm nay';
    if (key === shiftDateKey(today, -1)) return 'Hôm qua';
    const d = parseDateKey(key);
    return shortDayName(key) + ', ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function decodeBase64Utf8(b64) {
    const clean = (b64 || '').replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // Keep backward compatibility with v2 schema while supporting simplified 4-tap toggles
  function defaultDayEntry() {
    return {
      bodyDone: false,
      focusDone: false,
      deepDone: false,
      problemSolvingDone: false,
      deepWorkMins: 0,
      feynmanNote: '',
      updatedAt: 0
    };
  }

  function getDayTaps(raw) {
    const e = raw || {};
    const body = typeof e.bodyDone === 'boolean'
      ? e.bodyDone
      : ((e.sleepHours || 0) >= 7 || (e.cardioMins || 0) >= 20);
    const focus = typeof e.focusDone === 'boolean'
      ? e.focusDone
      : (!!e.noMorningPhone || !!e.noShortVideos);
    const deep = typeof e.deepDone === 'boolean'
      ? e.deepDone
      : ((e.deepWorkMins || 0) >= 15 || !!e.activeRecall);
    const solve = !!e.problemSolvingDone;
    const count = (body ? 1 : 0) + (focus ? 1 : 0) + (deep ? 1 : 0) + (solve ? 1 : 0);
    return { body, focus, deep, solve, count, deepMins: e.deepWorkMins || 0, note: e.feynmanNote || '' };
  }

  function createInitialData() {
    const todayKey = formatDateKey(new Date());
    return {
      version: 2,
      updatedAt: Date.now(),
      checkins: {},
      cases: [
        {
          id: 'case-starter-coffee',
          title: 'Bài tập 1: Quán cà phê hụt lợi nhuận 30%',
          level: 1,
          status: 'in_progress',
          date: todayKey,
          summary: 'Chủ quán muốn chạy quảng cáo Facebook và giảm giá 20% ngay. Lỗi tư duy ở đâu và cần kiểm tra những nhánh nào trước?',
          blindspot: '',
          updatedAt: 1
        }
      ],
      deletedCaseIds: []
    };
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== 'object') return createInitialData();
    return {
      version: 2,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
      checkins: raw.checkins && typeof raw.checkins === 'object' ? raw.checkins : {},
      cases: Array.isArray(raw.cases) ? raw.cases : [],
      deletedCaseIds: Array.isArray(raw.deletedCaseIds) ? raw.deletedCaseIds : []
    };
  }

  function loadLocalData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeData(JSON.parse(raw)) : createInitialData();
    } catch (e) {
      return createInitialData();
    }
  }

  function loadSyncConfig() {
    try {
      const raw = localStorage.getItem(SYNC_CFG_KEY);
      return raw ? Object.assign({}, DEFAULT_SYNC_CFG, JSON.parse(raw)) : Object.assign({}, DEFAULT_SYNC_CFG);
    } catch (e) {
      return Object.assign({}, DEFAULT_SYNC_CFG);
    }
  }

  function saveSyncConfig() {
    try { localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(syncCfg)); } catch (e) {}
  }

  let state = loadLocalData();
  let syncCfg = loadSyncConfig();
  let remoteSha = null;
  let syncTimer = null;
  let isSyncing = false;
  let hasPendingPush = false;
  let lastPullAt = 0;

  let activeTab = 'today';
  let selectedDate = formatDateKey(new Date());
  let show28Days = false;

  // Focus Timer (defaults to approachable 25m)
  let timerMins = 25;
  let timerTotalSecs = 25 * 60;
  let timerRemainingSecs = 25 * 60;
  let timerRunning = false;
  let timerEndAt = null;
  let timerInterval = null;

  // Theme
  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    document.getElementById('icon-sun').classList.toggle('hidden', !isDark);
    document.getElementById('icon-moon').classList.toggle('hidden', isDark);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  }

  // GitHub Auto-Sync
  function isSyncEnabled() {
    return !!(syncCfg.owner && syncCfg.repo && syncCfg.token);
  }

  function setSyncUI(mode, label) {
    document.getElementById('sync-dot').className = 'sync-dot' + (mode ? ' ' + mode : '');
    document.getElementById('sync-label').textContent = label;
    document.getElementById('gh-sync-now-btn').classList.toggle('hidden', !isSyncEnabled());
    document.getElementById('gh-disconnect-btn').classList.toggle('hidden', !isSyncEnabled());
  }

  function showFeedback(msg, isErr) {
    const el = document.getElementById('sync-feedback');
    el.textContent = msg;
    el.style.color = isErr ? 'var(--error)' : 'var(--success)';
    el.classList.remove('hidden');
  }

  function mergeDatasets(localData, remoteData) {
    const mergedCheckins = {};
    const dates = new Set([...Object.keys(remoteData.checkins || {}), ...Object.keys(localData.checkins || {})]);
    for (const d of dates) {
      const l = localData.checkins[d], r = remoteData.checkins[d];
      mergedCheckins[d] = (l && r) ? ((l.updatedAt || 0) >= (r.updatedAt || 0) ? l : r) : (l || r);
    }
    const deleted = new Set([...(remoteData.deletedCaseIds || []), ...(localData.deletedCaseIds || [])]);
    const map = new Map();
    for (const c of (remoteData.cases || [])) if (!deleted.has(c.id)) map.set(c.id, c);
    for (const c of (localData.cases || [])) {
      if (deleted.has(c.id)) continue;
      const ex = map.get(c.id);
      if (!ex || (c.updatedAt || 0) >= (ex.updatedAt || 0)) map.set(c.id, c);
    }
    return {
      version: 2,
      updatedAt: Math.max(localData.updatedAt || 0, remoteData.updatedAt || 0, Date.now()),
      checkins: mergedCheckins,
      cases: Array.from(map.values()),
      deletedCaseIds: Array.from(deleted).slice(-100)
    };
  }

  function ghUrl() {
    return 'https://api.github.com/repos/' + encodeURIComponent(syncCfg.owner.trim()) + '/' +
      encodeURIComponent(syncCfg.repo.trim()) + '/contents/' + encodeURIComponent(syncCfg.path || 'progress.json');
  }

  function ghHeaders() {
    return {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + syncCfg.token.trim(),
      'X-GitHub-Api-Version': '2022-11-28'
    };
  }

  async function pullFromGitHub(silent) {
    if (!isSyncEnabled()) return;
    if (!navigator.onLine) {
      setSyncUI('error', 'Ngoại tuyến');
      return;
    }
    setSyncUI('syncing', 'Đang tải...');
    try {
      const res = await fetch(ghUrl() + '?ref=' + encodeURIComponent(syncCfg.branch || 'main') + '&_=' + Date.now(), {
        headers: ghHeaders(),
        cache: 'no-store'
      });
      if (res.status === 404) {
        remoteSha = null;
        await pushToGitHub('Khởi tạo tiến độ');
        return;
      }
      if (res.status === 401 || res.status === 403) {
        setSyncUI('error', 'Lỗi Token');
        if (!silent) showFeedback('Token không hợp lệ hoặc thiếu quyền Contents (Read and write).', true);
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);

      const json = await res.json();
      remoteSha = json.sha;
      const remoteData = normalizeData(JSON.parse(decodeBase64Utf8(json.content)));
      const remoteStr = JSON.stringify(remoteData);
      state = mergeDatasets(state, remoteData);
      saveLocalOnly();
      lastPullAt = Date.now();
      renderAll();

      if (JSON.stringify(state) !== remoteStr) {
        await pushToGitHub('Đồng bộ tiến độ');
        return;
      }
      setSyncUI('synced', 'Đã lưu');
      if (!silent) showFeedback('Đã kết nối và đồng bộ thành công!', false);
    } catch (err) {
      setSyncUI('error', 'Lỗi mạng');
      if (!silent) showFeedback('Không thể kết nối GitHub: ' + err.message, true);
    }
  }

  async function pushToGitHub(msg, allowRetry) {
    if (!isSyncEnabled()) return;
    if (!navigator.onLine) {
      hasPendingPush = true;
      setSyncUI('error', 'Chờ mạng');
      return;
    }
    if (isSyncing) {
      hasPendingPush = true;
      return;
    }
    isSyncing = true;
    hasPendingPush = false;
    setSyncUI('syncing', 'Đang lưu...');
    try {
      if (remoteSha === null) {
        const probe = await fetch(ghUrl() + '?ref=' + encodeURIComponent(syncCfg.branch || 'main') + '&_=' + Date.now(), {
          headers: ghHeaders(),
          cache: 'no-store'
        });
        if (probe.ok) {
          const pj = await probe.json();
          remoteSha = pj.sha;
          try {
            state = mergeDatasets(state, normalizeData(JSON.parse(decodeBase64Utf8(pj.content))));
            saveLocalOnly();
          } catch (e) {}
        }
      }
      const body = {
        message: (msg || 'Cập nhật') + ' (' + formatDateKey(new Date()) + ')',
        content: encodeBase64Utf8(JSON.stringify(state, null, 2) + '\n'),
        branch: syncCfg.branch || 'main'
      };
      if (remoteSha) body.sha = remoteSha;

      const res = await fetch(ghUrl(), {
        method: 'PUT',
        headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders()),
        body: JSON.stringify(body)
      });
      if (res.status === 409 && allowRetry !== false) {
        isSyncing = false;
        remoteSha = null;
        await pullFromGitHub(true);
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const out = await res.json();
      remoteSha = out.content && out.content.sha ? out.content.sha : remoteSha;
      setSyncUI('synced', 'Đã lưu');
      isSyncing = false;
      if (hasPendingPush) schedulePush();
    } catch (err) {
      isSyncing = false;
      hasPendingPush = true;
      setSyncUI('error', 'Lưu tạm máy');
    }
  }

  function schedulePush() {
    if (!isSyncEnabled()) return;
    setSyncUI('syncing', 'Đang lưu...');
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      pushToGitHub('Tự động lưu');
    }, 1200);
  }

  function saveLocalOnly() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function persistState() {
    state.updatedAt = Date.now();
    saveLocalOnly();
    const hint = document.getElementById('save-hint');
    if (hint) {
      const now = new Date();
      hint.textContent = 'Đã lưu ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    }
    schedulePush();
  }

  function ensureDay(key) {
    if (!state.checkins[key]) state.checkins[key] = defaultDayEntry();
    return state.checkins[key];
  }

  function computeStreak() {
    const today = formatDateKey(new Date());
    let cur = 0;
    let d = today;
    if (getDayTaps(state.checkins[today]).count < 3) {
      d = shiftDateKey(today, -1);
    }
    while (getDayTaps(state.checkins[d]).count >= 3) {
      cur++;
      d = shiftDateKey(d, -1);
    }
    return cur;
  }

  // Render Today
  function setTapCard(id, isDone) {
    const el = document.getElementById(id);
    el.classList.toggle('done', isDone);
    el.querySelector('.tap-circle').innerHTML = isDone ? CHECK_SVG : '';
  }

  function renderToday() {
    const streak = computeStreak();
    document.getElementById('streak-chip').textContent = streak + ' ngày';
    document.getElementById('date-label').textContent = friendlyDateLabel(selectedDate);

    const t = getDayTaps(state.checkins[selectedDate]);
    document.getElementById('today-count-label').textContent = t.count + ' / 4 xong';
    setTapCard('tap-body', t.body);
    setTapCard('tap-focus', t.focus);
    setTapCard('tap-deep', t.deep);
    setTapCard('tap-solve', t.solve);

    const deepHint = document.getElementById('tap-deep-hint');
    deepHint.textContent = t.deepMins > 0
      ? 'Đã tập trung ' + t.deepMins + ' phút hôm nay · nhớ chủ động / ghi 1 câu'
      : 'Hoàn thành 1 phiên tập trung + tự gợi nhớ / viết 1 câu bài học';

    const noteEl = document.getElementById('daily-note');
    if (document.activeElement !== noteEl) {
      noteEl.value = t.note;
    }

    renderWeekStrip();
    if (show28Days) renderGrid28();
  }

  function renderWeekStrip() {
    const today = formatDateKey(new Date());
    const strip = document.getElementById('week-strip');
    const html = [];
    for (let i = 6; i >= 0; i--) {
      const k = shiftDateKey(today, -i);
      const t = getDayTaps(state.checkins[k]);
      const ringCls = t.count >= 3 ? 'strong' : (t.count > 0 ? 'partial' : '');
      const selCls = k === selectedDate ? 'selected' : '';
      html.push(`
        <button type="button" data-day="${k}" class="day-dot-btn ${selCls}">
          <span class="day-dot-name">${shortDayName(k)}</span>
          <span class="day-dot-ring tabular-nums ${ringCls}">${t.count >= 3 ? CHECK_SVG : t.count}</span>
        </button>
      `);
    }
    strip.innerHTML = html.join('');
    strip.querySelectorAll('.day-dot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDate = btn.getAttribute('data-day');
        renderToday();
      });
    });
  }

  function renderGrid28() {
    const today = formatDateKey(new Date());
    const grid = document.getElementById('grid-28');
    const html = [];
    for (let i = 27; i >= 0; i--) {
      const k = shiftDateKey(today, -i);
      const c = getDayTaps(state.checkins[k]).count;
      let bg = 'var(--surface-subtle)', op = '1', fg = 'var(--fg-muted)';
      if (c >= 4) { bg = 'var(--success)'; op = '1'; fg = '#ffffff'; }
      else if (c >= 3) { bg = 'var(--success)'; op = '0.72'; fg = '#ffffff'; }
      else if (c > 0) { bg = 'var(--success)'; op = '0.26'; fg = 'var(--fg)'; }
      const border = k === selectedDate ? 'border: 2px solid var(--primary);' : '';
      html.push(`
        <button type="button" data-day="${k}" class="cell-28 tabular-nums" style="color: ${fg}; ${border}" title="${friendlyDateLabel(k)}: ${c}/4">
          <span class="cell-28-bg" style="background: ${bg}; opacity: ${op};"></span>
          <span class="cell-28-num">${k.slice(8, 10)}</span>
        </button>
      `);
    }
    grid.innerHTML = html.join('');
    grid.querySelectorAll('.cell-28').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDate = btn.getAttribute('data-day');
        renderToday();
      });
    });
  }

  // Focus Timer
  function playChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.7);
    } catch (e) {}
  }

  function renderTimerUI() {
    const active = timerRunning || timerRemainingSecs < timerTotalSecs;
    document.getElementById('timer-idle-view').classList.toggle('hidden', active);
    document.getElementById('timer-active-view').classList.toggle('hidden', !active);
    document.getElementById('timer-start-btn').textContent = 'Bắt đầu ' + timerMins + ' phút tập trung';

    document.querySelectorAll('.dur-pill').forEach((b) => {
      b.classList.toggle('active', parseInt(b.getAttribute('data-mins'), 10) === timerMins);
    });

    if (active) {
      const m = Math.floor(timerRemainingSecs / 60);
      const s = timerRemainingSecs % 60;
      document.getElementById('timer-display').textContent = pad2(m) + ':' + pad2(s);
      const pct = timerTotalSecs > 0 ? ((timerTotalSecs - timerRemainingSecs) / timerTotalSecs) * 100 : 0;
      document.getElementById('timer-progress').style.width = pct.toFixed(1) + '%';
      document.getElementById('timer-pause-btn').textContent = timerRunning ? 'Tạm dừng' : 'Tiếp tục';
      document.getElementById('timer-status-text').textContent = timerRunning
        ? 'Tắt thông báo, chỉ làm đúng 1 việc duy nhất.'
        : 'Đang tạm dừng — bấm Tiếp tục hoặc Xong phiên.';
    }
  }

  function finishFocusSession(addMins) {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = null;
    timerRunning = false;
    timerEndAt = null;
    timerRemainingSecs = timerTotalSecs;

    const mins = Math.max(1, addMins);
    const day = ensureDay(selectedDate);
    day.deepWorkMins = (day.deepWorkMins || 0) + mins;
    day.deepDone = true;
    day.updatedAt = Date.now();
    persistState();
    renderTimerUI();
    renderToday();
  }

  function tickTimer() {
    if (!timerRunning || !timerEndAt) return;
    const left = Math.max(0, Math.round((timerEndAt - Date.now()) / 1000));
    timerRemainingSecs = left;
    renderTimerUI();
    if (left === 0) {
      playChime();
      finishFocusSession(timerMins);
    }
  }

  function bindTimer() {
    document.querySelectorAll('.dur-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (timerInterval) clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        timerEndAt = null;
        timerMins = parseInt(btn.getAttribute('data-mins'), 10) || 25;
        timerTotalSecs = timerMins * 60;
        timerRemainingSecs = timerTotalSecs;
        renderTimerUI();
      });
    });

    document.getElementById('timer-start-btn').addEventListener('click', () => {
      timerRunning = true;
      timerEndAt = Date.now() + timerRemainingSecs * 1000;
      renderTimerUI();
      timerInterval = setInterval(tickTimer, 500);
    });

    document.getElementById('timer-pause-btn').addEventListener('click', () => {
      if (timerRunning) {
        tickTimer();
        clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        timerEndAt = null;
        renderTimerUI();
      } else {
        timerRunning = true;
        timerEndAt = Date.now() + timerRemainingSecs * 1000;
        renderTimerUI();
        timerInterval = setInterval(tickTimer, 500);
      }
    });

    document.getElementById('timer-done-btn').addEventListener('click', () => {
      if (timerRunning) tickTimer();
      const elapsed = Math.max(1, Math.round((timerTotalSecs - timerRemainingSecs) / 60));
      finishFocusSession(elapsed);
    });
  }

  // Tab 2: Problem Solving (Simple)
  function renderSolving() {
    const doneCount = state.cases.filter((c) => c.status === 'done').length;
    document.getElementById('cases-count-sub').textContent = doneCount + ' bài đã hoàn thành';

    const list = document.getElementById('cases-list');
    if (state.cases.length === 0) {
      list.innerHTML = '<div class="case-item" style="text-align: center; color: var(--fg-muted); font-size: 13px;">Chưa có bài tập nào. Bấm <strong>+ Thêm bài</strong> để bắt đầu.</div>';
      return;
    }

    const sorted = state.cases.slice().sort((a, b) => {
      if (a.status !== b.status) return a.status === 'in_progress' ? -1 : 1;
      return (b.date || '').localeCompare(a.date || '');
    });

    list.innerHTML = sorted.map((c) => {
      const isDone = c.status === 'done';
      return `
        <article class="case-item">
          <div class="case-item-head">
            <div class="row-wrap" style="gap: 6px;">
              <span class="badge ${isDone ? 'badge-done' : 'badge-warn'}">${isDone ? 'Xong' : 'Đang luyện'}</span>
              <span style="font-size: 12px; color: var(--fg-muted);">Cấp ${c.level || 1}</span>
            </div>
            <div class="row-wrap" style="gap: 2px;">
              <button type="button" data-action="edit" data-id="${escapeHtml(c.id)}" class="btn btn-ghost btn-sm">Sửa</button>
              <button type="button" data-action="delete" data-id="${escapeHtml(c.id)}" class="btn btn-ghost btn-sm" style="color: var(--error);">Xóa</button>
            </div>
          </div>
          <h3 class="case-item-title">${escapeHtml(c.title)}</h3>
          ${c.summary ? `<p class="case-item-text">${escapeHtml(c.summary)}</p>` : ''}
          ${c.blindspot ? `<p class="case-item-text" style="color: var(--fg);"><strong>Bài học:</strong> ${escapeHtml(c.blindspot)}</p>` : ''}
        </article>
      `;
    }).join('');
  }

  function openCaseForm(item) {
    const f = document.getElementById('case-form');
    f.classList.remove('hidden');
    document.getElementById('case-edit-id').value = item ? item.id : '';
    document.getElementById('case-title').value = item ? item.title : '';
    document.getElementById('case-level').value = item ? String(item.level || 1) : '1';
    document.getElementById('case-status').value = item ? item.status : 'in_progress';
    document.getElementById('case-summary').value = item ? (item.summary || '') : '';
    document.getElementById('case-blindspot').value = item ? (item.blindspot || '') : '';
    document.getElementById('case-title').focus();
  }

  function closeCaseForm() {
    document.getElementById('case-form').classList.add('hidden');
    document.getElementById('case-edit-id').value = '';
  }

  function bindSolving() {
    document.getElementById('toggle-case-form-btn').addEventListener('click', () => {
      const f = document.getElementById('case-form');
      if (f.classList.contains('hidden')) openCaseForm(null);
      else closeCaseForm();
    });
    document.getElementById('cancel-case-btn').addEventListener('click', closeCaseForm);

    document.getElementById('case-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const title = document.getElementById('case-title').value.trim();
      if (!title) return;
      const editId = document.getElementById('case-edit-id').value;
      const todayKey = formatDateKey(new Date());
      const item = {
        id: editId || ('case-' + Date.now()),
        title,
        level: parseInt(document.getElementById('case-level').value, 10) || 1,
        status: document.getElementById('case-status').value,
        date: todayKey,
        summary: document.getElementById('case-summary').value.trim(),
        blindspot: document.getElementById('case-blindspot').value.trim(),
        updatedAt: Date.now()
      };
      if (editId) {
        const idx = state.cases.findIndex((c) => c.id === editId);
        if (idx >= 0) state.cases[idx] = Object.assign({}, state.cases[idx], item);
      } else {
        state.cases.unshift(item);
      }
      if (item.status === 'done') {
        const d = ensureDay(todayKey);
        d.problemSolvingDone = true;
        d.updatedAt = Date.now();
      }
      persistState();
      closeCaseForm();
      renderAll();
    });

    document.getElementById('cases-list').addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      const target = state.cases.find((c) => c.id === id);
      if (!target) return;
      if (action === 'edit') {
        openCaseForm(target);
      } else if (action === 'delete') {
        state.cases = state.cases.filter((c) => c.id !== id);
        if (!state.deletedCaseIds.includes(id)) state.deletedCaseIds.push(id);
        persistState();
        renderSolving();
      }
    });
  }

  // Bind Today Taps & Controls
  function bindToday() {
    const toggle = (key) => {
      const d = ensureDay(selectedDate);
      const cur = getDayTaps(d);
      if (key === 'body') d.bodyDone = !cur.body;
      if (key === 'focus') d.focusDone = !cur.focus;
      if (key === 'deep') d.deepDone = !cur.deep;
      if (key === 'solve') d.problemSolvingDone = !cur.solve;
      d.updatedAt = Date.now();
      persistState();
      renderToday();
    };

    document.getElementById('tap-body').addEventListener('click', () => toggle('body'));
    document.getElementById('tap-focus').addEventListener('click', () => toggle('focus'));
    document.getElementById('tap-deep').addEventListener('click', () => toggle('deep'));
    document.getElementById('tap-solve').addEventListener('click', () => toggle('solve'));

    document.getElementById('daily-note').addEventListener('input', (ev) => {
      const d = ensureDay(selectedDate);
      d.feynmanNote = ev.target.value;
      d.updatedAt = Date.now();
      persistState();
    });

    document.getElementById('prev-day-btn').addEventListener('click', () => {
      selectedDate = shiftDateKey(selectedDate, -1);
      renderToday();
    });

    document.getElementById('next-day-btn').addEventListener('click', () => {
      selectedDate = shiftDateKey(selectedDate, 1);
      renderToday();
    });

    document.getElementById('toggle-28-btn').addEventListener('click', () => {
      show28Days = !show28Days;
      document.getElementById('grid-28-wrap').classList.toggle('hidden', !show28Days);
      document.getElementById('toggle-28-btn').textContent = show28Days ? 'Thu gọn' : 'Xem 28 ngày';
      if (show28Days) renderGrid28();
    });
  }

  // Sync Modal
  function bindModal() {
    const modal = document.getElementById('sync-modal');
    const open = () => {
      document.getElementById('gh-owner').value = syncCfg.owner || 'kienntlsn';
      document.getElementById('gh-repo').value = syncCfg.repo || 'mind-upgrade-data';
      document.getElementById('gh-token').value = syncCfg.token || '';
      document.getElementById('reset-confirm').classList.add('hidden');
      document.getElementById('sync-feedback').classList.add('hidden');
      setSyncUI(isSyncEnabled() ? 'synced' : '', isSyncEnabled() ? 'Đã lưu' : 'Tự lưu');
      modal.classList.remove('hidden');
    };
    const close = () => modal.classList.add('hidden');

    document.getElementById('sync-btn').addEventListener('click', open);
    document.getElementById('close-modal-btn').addEventListener('click', close);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });

    document.getElementById('gh-connect-btn').addEventListener('click', async () => {
      const owner = document.getElementById('gh-owner').value.trim();
      const repo = document.getElementById('gh-repo').value.trim();
      const token = document.getElementById('gh-token').value.trim();
      if (!owner || !repo || !token) {
        showFeedback('Vui lòng dán GitHub Token trước khi kết nối.', true);
        return;
      }
      syncCfg.owner = owner;
      syncCfg.repo = repo;
      syncCfg.token = token;
      remoteSha = null;
      saveSyncConfig();
      await pullFromGitHub(false);
    });

    document.getElementById('gh-sync-now-btn').addEventListener('click', () => pullFromGitHub(false));

    document.getElementById('gh-disconnect-btn').addEventListener('click', () => {
      syncCfg.token = '';
      remoteSha = null;
      saveSyncConfig();
      document.getElementById('gh-token').value = '';
      setSyncUI('', 'Tự lưu');
      showFeedback('Đã ngắt kết nối và xóa token khỏi máy này.', false);
    });

    document.getElementById('export-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tu-duy-backup-' + formatDateKey(new Date()) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showFeedback('Đã tải file sao lưu JSON.', false);
    });

    document.getElementById('reset-btn').addEventListener('click', () => {
      document.getElementById('reset-confirm').classList.remove('hidden');
    });
    document.getElementById('reset-cancel-btn').addEventListener('click', () => {
      document.getElementById('reset-confirm').classList.add('hidden');
    });
    document.getElementById('reset-ok-btn').addEventListener('click', () => {
      state = createInitialData();
      persistState();
      document.getElementById('reset-confirm').classList.add('hidden');
      renderAll();
      showFeedback('Đã đặt lại dữ liệu về ban đầu.', false);
    });
  }

  function renderAll() {
    renderToday();
    renderSolving();
  }

  function switchTab(name) {
    activeTab = name;
    document.querySelectorAll('.seg-tab').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === name));
    document.getElementById('panel-today').classList.toggle('hidden', name !== 'today');
    document.getElementById('panel-solving').classList.toggle('hidden', name !== 'solving');
    renderAll();
  }

  // Lifecycle
  window.addEventListener('online', () => {
    if (isSyncEnabled()) {
      if (hasPendingPush) pushToGitHub('Đồng bộ khi có mạng');
      else pullFromGitHub(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (timerRunning) tickTimer();
      if (isSyncEnabled() && !isSyncing && Date.now() - lastPullAt > 30000) pullFromGitHub(true);
    }
  });

  // Boot
  initTheme();
  document.getElementById('theme-btn').addEventListener('click', () => {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
  document.querySelectorAll('.seg-tab').forEach((b) => {
    b.addEventListener('click', () => switchTab(b.getAttribute('data-tab')));
  });

  bindToday();
  bindTimer();
  bindSolving();
  bindModal();
  renderTimerUI();
  switchTab('today');

  if (isSyncEnabled()) {
    pullFromGitHub(true);
  } else {
    setSyncUI('', 'Tự lưu');
  }
})();
