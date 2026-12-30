(function () {
  'use strict';

  const STORAGE_KEY = 'mind_upgrade_data_v2';
  const SYNC_CFG_KEY = 'mind_upgrade_github_sync_v1';
  const THEME_KEY = 'mind_upgrade_theme_v1';
  const BANNER_DISMISS_KEY = 'mind_upgrade_banner_dismissed_v1';

  const DEFAULT_SYNC_CFG = {
    owner: 'kienntlsn',
    repo: 'mind-upgrade-data',
    branch: 'main',
    path: 'progress.json',
    token: ''
  };

  const LEVELS = [
    { level: 1, title: 'Định nghĩa vấn đề', desc: 'Tách triệu chứng khỏi gốc rễ, chốt mục tiêu & ràng buộc.' },
    { level: 2, title: 'Chẻ nhỏ cấu trúc', desc: 'Tách bài toán lớn thành nhánh MECE không trùng, không sót.' },
    { level: 3, title: 'Truy tìm gốc rễ', desc: 'Đặt giả thuyết có thể kiểm chứng thay vì đoán cảm tính.' },
    { level: 4, title: 'Ra quyết định & Rủi ro', desc: 'Đảo ngược bài toán (Inversion), nhìn rõ cái giá phải trả.' },
    { level: 5, title: 'Thực chiến & Phản biện', desc: 'Giải tình huống nhiều biến số dưới áp lực chất vấn.' }
  ];

  const FRAMEWORKS = [
    {
      name: 'Problem Framing',
      q: 'Ta đang chữa triệu chứng hay giải đúng bài toán gốc?',
      steps: 'Xác định: (1) Trạng thái hiện tại vs mục tiêu đo lường được, (2) Ràng buộc thời gian/nguồn lực, (3) Bẫy nhảy thẳng vào giải pháp.'
    },
    {
      name: 'Issue Tree & MECE',
      q: 'Các nhánh đã Độc lập (không trùng) và Đầy đủ (không sót) chưa?',
      steps: 'Tách vấn đề từ đỉnh xuống gốc bằng công thức (VD: Lợi nhuận = Doanh thu − Chi phí) hoặc phân đoạn rõ ràng rồi kiểm tra từng nhánh.'
    },
    {
      name: '5 Whys (Gốc rễ)',
      q: 'Nguyên nhân sâu nhất đằng sau con số giảm là gì?',
      steps: 'Mỗi lần trả lời "Tại sao?", kiểm tra xem có bằng chứng/số liệu chứng minh không trước khi đào tiếp tầng kế tiếp.'
    },
    {
      name: 'Inversion (Đảo ngược)',
      q: 'Những điều gì chắc chắn khiến kế hoạch này thất bại thảm hại?',
      steps: 'Liệt kê 3–5 kịch bản thất bại chắc chắn nhất, loại bỏ hoặc dựng rào chắn cho chúng trước khi tối ưu cái hay.'
    }
  ];

  // Utilities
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

  function formatFriendlyDate(key) {
    const d = parseDateKey(key);
    const days = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const todayKey = formatDateKey(new Date());
    const suffix = key === todayKey ? ' (Hôm nay)' : (key === shiftDateKey(todayKey, -1) ? ' (Hôm qua)' : '');
    return days[d.getDay()] + ', ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + suffix;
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
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function defaultDayEntry() {
    return {
      sleepHours: 0,
      cardioMins: 0,
      nutrition: false,
      noMorningPhone: false,
      noShortVideos: false,
      deepWorkMins: 0,
      activeRecall: false,
      feynmanNote: '',
      problemSolvingDone: false,
      clarity: 5,
      updatedAt: 0
    };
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
          type: 'case_study',
          level: 1,
          status: 'in_progress',
          date: todayKey,
          rating: 0,
          frameworks: ['Problem Framing', 'Issue Tree / MECE'],
          summary: 'Chủ quán muốn chạy quảng cáo Facebook và giảm giá 20% ngay lập tức. Cần chỉ ra lỗi tư duy và dựng cây vấn đề MECE cho bài toán lợi nhuận giảm 30%.',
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
      if (!raw) return createInitialData();
      return normalizeData(JSON.parse(raw));
    } catch (e) {
      return createInitialData();
    }
  }

  function loadSyncConfig() {
    try {
      const raw = localStorage.getItem(SYNC_CFG_KEY);
      if (!raw) return Object.assign({}, DEFAULT_SYNC_CFG);
      return Object.assign({}, DEFAULT_SYNC_CFG, JSON.parse(raw));
    } catch (e) {
      return Object.assign({}, DEFAULT_SYNC_CFG);
    }
  }

  function saveSyncConfig() {
    try {
      localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(syncCfg));
    } catch (e) {}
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
  let activeCaseFilter = 'all';

  // Deep Work Timer (wall-clock accurate)
  let timerTotalSecs = 45 * 60;
  let timerRemainingSecs = 45 * 60;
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
    document.getElementById('theme-icon-sun').classList.toggle('hidden', !isDark);
    document.getElementById('theme-icon-moon').classList.toggle('hidden', isDark);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  }

  // GitHub Auto-Sync Engine
  function isSyncEnabled() {
    return !!(syncCfg.owner && syncCfg.repo && syncCfg.token);
  }

  function setSyncVisual(mode, label) {
    const dot = document.getElementById('sync-dot');
    const pillText = document.getElementById('sync-pill-text');
    const modalBadge = document.getElementById('modal-sync-badge');
    const saveStatus = document.getElementById('save-status');

    dot.className = 'sync-dot' + (mode ? ' ' + mode : '');
    pillText.textContent = label;
    if (modalBadge) {
      modalBadge.textContent = isSyncEnabled() ? label : 'Chưa kết nối';
    }
    if (saveStatus && mode === 'synced') {
      saveStatus.textContent = label;
    }
  }

  function updateSyncBannerVisibility() {
    const banner = document.getElementById('setup-sync-banner');
    let dismissed = false;
    try { dismissed = localStorage.getItem(BANNER_DISMISS_KEY) === '1'; } catch (e) {}
    banner.classList.toggle('hidden', isSyncEnabled() || dismissed);

    const syncNowBtn = document.getElementById('gh-sync-now-btn');
    const disconnectBtn = document.getElementById('gh-disconnect-btn');
    syncNowBtn.classList.toggle('hidden', !isSyncEnabled());
    disconnectBtn.classList.toggle('hidden', !isSyncEnabled());
  }

  function mergeDatasets(localData, remoteData) {
    const mergedCheckins = {};
    const allDates = new Set([
      ...Object.keys(remoteData.checkins || {}),
      ...Object.keys(localData.checkins || {})
    ]);
    for (const d of allDates) {
      const loc = localData.checkins[d];
      const rem = remoteData.checkins[d];
      if (loc && rem) {
        mergedCheckins[d] = (loc.updatedAt || 0) >= (rem.updatedAt || 0) ? loc : rem;
      } else {
        mergedCheckins[d] = loc || rem;
      }
    }

    const deletedSet = new Set([
      ...(remoteData.deletedCaseIds || []),
      ...(localData.deletedCaseIds || [])
    ]);

    const caseMap = new Map();
    for (const c of (remoteData.cases || [])) {
      if (!deletedSet.has(c.id)) caseMap.set(c.id, c);
    }
    for (const c of (localData.cases || [])) {
      if (deletedSet.has(c.id)) continue;
      const existing = caseMap.get(c.id);
      if (!existing || (c.updatedAt || 0) >= (existing.updatedAt || 0)) {
        caseMap.set(c.id, c);
      }
    }

    // Remove starter placeholder if user already has other real cases or updated starter
    const casesArr = Array.from(caseMap.values());

    return {
      version: 2,
      updatedAt: Math.max(localData.updatedAt || 0, remoteData.updatedAt || 0, Date.now()),
      checkins: mergedCheckins,
      cases: casesArr,
      deletedCaseIds: Array.from(deletedSet).slice(-100)
    };
  }

  function githubContentsUrl() {
    return 'https://api.github.com/repos/' +
      encodeURIComponent(syncCfg.owner.trim()) + '/' +
      encodeURIComponent(syncCfg.repo.trim()) + '/contents/' +
      syncCfg.path.split('/').map(encodeURIComponent).join('/');
  }

  function githubHeaders() {
    return {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + syncCfg.token.trim(),
      'X-GitHub-Api-Version': '2022-11-28'
    };
  }

  async function pullFromGitHub(silent) {
    if (!isSyncEnabled()) return { ok: false, reason: 'disabled' };
    if (!navigator.onLine) {
      setSyncVisual('error', 'Ngoại tuyến (lưu máy)');
      return { ok: false, reason: 'offline' };
    }

    setSyncVisual('syncing', 'Đang tải GitHub...');
    try {
      const res = await fetch(githubContentsUrl() + '?ref=' + encodeURIComponent(syncCfg.branch || 'main') + '&_=' + Date.now(), {
        headers: githubHeaders(),
        cache: 'no-store'
      });

      if (res.status === 404) {
        // File does not exist yet in repo -> push local data to create it
        remoteSha = null;
        return await pushToGitHub('Khởi tạo file tiến độ');
      }

      if (res.status === 401 || res.status === 403) {
        setSyncVisual('error', 'Lỗi quyền Token');
        if (!silent) showSyncFeedback('Token không hợp lệ hoặc thiếu quyền Contents (Read and write) cho kho ' + syncCfg.repo + '.', true);
        return { ok: false, reason: 'auth' };
      }

      if (!res.ok) {
        throw new Error('HTTP ' + res.status);
      }

      const json = await res.json();
      remoteSha = json.sha;
      const decoded = decodeBase64Utf8(json.content);
      const remoteData = normalizeData(JSON.parse(decoded));

      const beforeStr = JSON.stringify(state);
      const remoteStr = JSON.stringify(remoteData);
      state = mergeDatasets(state, remoteData);
      saveLocalOnly();
      lastPullAt = Date.now();

      renderCurrentTab();

      // If local had newer edits not yet in remote, push merged result back
      const mergedStr = JSON.stringify(state);
      if (mergedStr !== remoteStr) {
        return await pushToGitHub('Đồng bộ tiến độ');
      }

      const now = new Date();
      setSyncVisual('synced', 'Đã đồng bộ ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()));
      if (!silent) showSyncFeedback('Đã kết nối và đồng bộ thành công với ' + syncCfg.owner + '/' + syncCfg.repo + '!', false);
      return { ok: true, changed: mergedStr !== beforeStr };
    } catch (err) {
      setSyncVisual('error', 'Lỗi tải GitHub');
      if (!silent) showSyncFeedback('Không thể kết nối GitHub: ' + err.message, true);
      return { ok: false, reason: err.message };
    }
  }

  async function pushToGitHub(commitMsg, retryOnConflict) {
    if (!isSyncEnabled()) return { ok: false, reason: 'disabled' };
    if (!navigator.onLine) {
      hasPendingPush = true;
      setSyncVisual('error', 'Chờ mạng (đã lưu máy)');
      return { ok: false, reason: 'offline' };
    }
    if (isSyncing) {
      hasPendingPush = true;
      return { ok: false, reason: 'busy' };
    }

    isSyncing = true;
    hasPendingPush = false;
    setSyncVisual('syncing', 'Đang tự lưu GitHub...');

    try {
      // Ensure we know current SHA before first write
      if (remoteSha === null) {
        const probe = await fetch(githubContentsUrl() + '?ref=' + encodeURIComponent(syncCfg.branch || 'main') + '&_=' + Date.now(), {
          headers: githubHeaders(),
          cache: 'no-store'
        });
        if (probe.ok) {
          const pj = await probe.json();
          remoteSha = pj.sha;
          try {
            const remData = normalizeData(JSON.parse(decodeBase64Utf8(pj.content)));
            state = mergeDatasets(state, remData);
            saveLocalOnly();
          } catch (e) {}
        } else if (probe.status === 401 || probe.status === 403) {
          setSyncVisual('error', 'Lỗi quyền Token');
          showSyncFeedback('Token bị từ chối quyền ghi. Kiểm tra lại quyền Contents: Read and write.', true);
          isSyncing = false;
          return { ok: false, reason: 'auth' };
        }
      }

      const payload = {
        message: (commitMsg || 'Cập nhật tiến độ') + ' (' + formatDateKey(new Date()) + ')',
        content: encodeBase64Utf8(JSON.stringify(state, null, 2) + '\n'),
        branch: syncCfg.branch || 'main'
      };
      if (remoteSha) payload.sha = remoteSha;

      const res = await fetch(githubContentsUrl(), {
        method: 'PUT',
        headers: Object.assign({ 'Content-Type': 'application/json' }, githubHeaders()),
        body: JSON.stringify(payload)
      });

      if (res.status === 409 && retryOnConflict !== false) {
        // Remote changed from another device -> pull, merge, and push once more
        isSyncing = false;
        remoteSha = null;
        return await pullFromGitHub(true);
      }

      if (res.status === 401 || res.status === 403) {
        setSyncVisual('error', 'Lỗi quyền Token');
        showSyncFeedback('Token không có quyền ghi vào kho ' + syncCfg.repo + ' (cần Contents: Read and write).', true);
        isSyncing = false;
        return { ok: false, reason: 'auth' };
      }

      if (!res.ok) {
        throw new Error('HTTP ' + res.status);
      }

      const result = await res.json();
      remoteSha = result.content && result.content.sha ? result.content.sha : remoteSha;
      const now = new Date();
      setSyncVisual('synced', 'Đã tự lưu ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()));
      isSyncing = false;

      if (hasPendingPush) {
        scheduleAutoPush();
      }
      return { ok: true };
    } catch (err) {
      isSyncing = false;
      hasPendingPush = true;
      setSyncVisual('error', 'Lỗi tự lưu (đã lưu máy)');
      return { ok: false, reason: err.message };
    }
  }

  function scheduleAutoPush() {
    if (!isSyncEnabled()) return;
    setSyncVisual('syncing', 'Chờ tự lưu...');
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      pushToGitHub('Tự động lưu tiến độ');
    }, 1500);
  }

  function saveLocalOnly() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const statusEl = document.getElementById('save-status');
      if (statusEl && !isSyncEnabled()) {
        const now = new Date();
        statusEl.textContent = 'Đã lưu máy lúc ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
      }
    } catch (e) {}
  }

  function persistState() {
    state.updatedAt = Date.now();
    saveLocalOnly();
    scheduleAutoPush();
  }

  // Scoring & Streaks
  function computeDayBreakdown(entry) {
    const e = Object.assign(defaultDayEntry(), entry || {});
    const sleepPts = e.sleepHours >= 7 ? 10 : (e.sleepHours >= 6 ? 5 : 0);
    const cardioPts = e.cardioMins >= 20 ? 12 : (e.cardioMins >= 10 ? 6 : 0);
    const nutritionPts = e.nutrition ? 8 : 0;
    const p1 = sleepPts + cardioPts + nutritionPts;

    const phonePts = e.noMorningPhone ? 8 : 0;
    const shortsPts = e.noShortVideos ? 10 : 0;
    const deepPts = e.deepWorkMins >= 45 ? 12 : (e.deepWorkMins >= 20 ? 6 : 0);
    const p2 = phonePts + shortsPts + deepPts;

    const recallPts = e.activeRecall ? 10 : 0;
    const feynmanPts = (e.feynmanNote || '').trim().length >= 20 ? 10 : 0;
    const p3 = recallPts + feynmanPts;

    const p4 = e.problemSolvingDone ? 20 : 0;
    return { p1, p2, p3, p4, feynmanPts, total: p1 + p2 + p3 + p4 };
  }

  function getScoreTier(score) {
    if (score >= 85) return { text: 'Rất sắc bén', color: 'var(--success)' };
    if (score >= 60) return { text: 'Đạt chuẩn duy trì chuỗi', color: 'var(--primary)' };
    if (score > 0) return { text: 'Đang khởi động', color: 'var(--warning)' };
    return { text: 'Chưa check-in', color: 'var(--fg-muted)' };
  }

  function computeStreaks() {
    const todayKey = formatDateKey(new Date());
    let current = 0;
    let cursor = todayKey;
    if (computeDayBreakdown(state.checkins[todayKey]).total < 60) {
      cursor = shiftDateKey(todayKey, -1);
    }
    while (computeDayBreakdown(state.checkins[cursor]).total >= 60) {
      current++;
      cursor = shiftDateKey(cursor, -1);
    }

    const keys = Object.keys(state.checkins).sort();
    let best = 0, run = 0, prev = null;
    for (const k of keys) {
      if (computeDayBreakdown(state.checkins[k]).total >= 60) {
        run = (prev && shiftDateKey(prev, 1) === k) ? run + 1 : 1;
        if (run > best) best = run;
        prev = k;
      } else {
        run = 0;
        prev = null;
      }
    }
    return { current, best: Math.max(best, current) };
  }

  function updateHeaderStreak() {
    const { current } = computeStreaks();
    document.getElementById('streak-badge-text').textContent = current + ' ngày';
  }

  function ensureDayEntry(dateKey) {
    if (!state.checkins[dateKey]) {
      state.checkins[dateKey] = defaultDayEntry();
    }
    return state.checkins[dateKey];
  }

  // TAB 1: TODAY
  function renderTodayPanel() {
    document.getElementById('checkin-date').value = selectedDate;
    document.getElementById('date-friendly-label').textContent = formatFriendlyDate(selectedDate);

    const e = Object.assign(defaultDayEntry(), state.checkins[selectedDate] || {});
    document.getElementById('input-sleep').value = e.sleepHours;
    document.getElementById('label-sleep-val').textContent = e.sleepHours + ' giờ';

    document.getElementById('input-cardio').value = e.cardioMins;
    document.getElementById('label-cardio-val').textContent = e.cardioMins + ' phút';

    document.getElementById('check-nutrition').checked = !!e.nutrition;
    document.getElementById('check-morning-phone').checked = !!e.noMorningPhone;
    document.getElementById('check-no-shorts').checked = !!e.noShortVideos;

    document.getElementById('input-deepwork').value = e.deepWorkMins;
    document.getElementById('label-deepwork-val').textContent = e.deepWorkMins + ' phút';

    document.getElementById('check-recall').checked = !!e.activeRecall;
    document.getElementById('check-problem-solving').checked = !!e.problemSolvingDone;
    document.getElementById('input-feynman').value = e.feynmanNote || '';

    document.getElementById('input-clarity').value = e.clarity || 5;
    document.getElementById('label-clarity-val').textContent = (e.clarity || 5) + ' / 10';

    updateTodayScoreUI(e);
  }

  function updateTodayScoreUI(entry) {
    const b = computeDayBreakdown(entry);
    const tier = getScoreTier(b.total);

    document.getElementById('today-score-value').textContent = b.total;
    const tierEl = document.getElementById('today-score-tier');
    tierEl.textContent = tier.text;
    tierEl.style.color = tier.color;

    const circ = 2 * Math.PI * 27;
    const ring = document.getElementById('today-score-ring');
    ring.style.strokeDashoffset = (circ * (1 - b.total / 100)).toFixed(2);
    ring.style.stroke = tier.color;
    document.getElementById('today-score-pct').textContent = b.total + '%';

    document.getElementById('p1-score-badge').textContent = b.p1 + ' / 30đ';
    document.getElementById('p2-score-badge').textContent = b.p2 + ' / 30đ';
    document.getElementById('p34-score-badge').textContent = (b.p3 + b.p4) + ' / 40đ';

    const feyBadge = document.getElementById('feynman-earned-badge');
    feyBadge.textContent = b.feynmanPts > 0 ? '+10đ' : '0đ';
    feyBadge.style.color = b.feynmanPts > 0 ? 'var(--success)' : 'var(--fg-muted)';

    updateHeaderStreak();
  }

  function bindTodayInputs() {
    const updateField = (fn) => {
      const entry = ensureDayEntry(selectedDate);
      fn(entry);
      entry.updatedAt = Date.now();
      persistState();
      updateTodayScoreUI(entry);
    };

    document.getElementById('input-sleep').addEventListener('input', (ev) => {
      const v = parseFloat(ev.target.value) || 0;
      document.getElementById('label-sleep-val').textContent = v + ' giờ';
      updateField((e) => { e.sleepHours = v; });
    });

    document.getElementById('input-cardio').addEventListener('input', (ev) => {
      const v = parseInt(ev.target.value, 10) || 0;
      document.getElementById('label-cardio-val').textContent = v + ' phút';
      updateField((e) => { e.cardioMins = v; });
    });

    document.getElementById('check-nutrition').addEventListener('change', (ev) => {
      updateField((e) => { e.nutrition = ev.target.checked; });
    });

    document.getElementById('check-morning-phone').addEventListener('change', (ev) => {
      updateField((e) => { e.noMorningPhone = ev.target.checked; });
    });

    document.getElementById('check-no-shorts').addEventListener('change', (ev) => {
      updateField((e) => { e.noShortVideos = ev.target.checked; });
    });

    document.getElementById('input-deepwork').addEventListener('input', (ev) => {
      const v = parseInt(ev.target.value, 10) || 0;
      document.getElementById('label-deepwork-val').textContent = v + ' phút';
      updateField((e) => { e.deepWorkMins = v; });
    });

    document.getElementById('check-recall').addEventListener('change', (ev) => {
      updateField((e) => { e.activeRecall = ev.target.checked; });
    });

    document.getElementById('check-problem-solving').addEventListener('change', (ev) => {
      updateField((e) => { e.problemSolvingDone = ev.target.checked; });
    });

    document.getElementById('input-feynman').addEventListener('input', (ev) => {
      updateField((e) => { e.feynmanNote = ev.target.value; });
    });

    document.getElementById('input-clarity').addEventListener('input', (ev) => {
      const v = parseInt(ev.target.value, 10) || 5;
      document.getElementById('label-clarity-val').textContent = v + ' / 10';
      updateField((e) => { e.clarity = v; });
    });

    document.getElementById('checkin-date').addEventListener('change', (ev) => {
      if (ev.target.value) {
        selectedDate = ev.target.value;
        renderTodayPanel();
      }
    });

    document.getElementById('prev-day-btn').addEventListener('click', () => {
      selectedDate = shiftDateKey(selectedDate, -1);
      renderTodayPanel();
    });

    document.getElementById('next-day-btn').addEventListener('click', () => {
      selectedDate = shiftDateKey(selectedDate, 1);
      renderTodayPanel();
    });

    document.getElementById('jump-today-btn').addEventListener('click', () => {
      selectedDate = formatDateKey(new Date());
      renderTodayPanel();
    });
  }

  // Deep Work Timer (Wall-clock accurate)
  function playSoftChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch (e) {}
  }

  function renderTimer() {
    const mins = Math.floor(timerRemainingSecs / 60);
    const secs = timerRemainingSecs % 60;
    document.getElementById('timer-display').textContent = pad2(mins) + ':' + pad2(secs);
    const pct = timerTotalSecs > 0 ? ((timerTotalSecs - timerRemainingSecs) / timerTotalSecs) * 100 : 0;
    document.getElementById('timer-progress').style.width = pct.toFixed(1) + '%';

    const pill = document.getElementById('timer-state-pill');
    const toggleBtn = document.getElementById('timer-toggle-btn');
    const logBtn = document.getElementById('timer-log-btn');
    const elapsedMins = Math.round((timerTotalSecs - timerRemainingSecs) / 60);

    logBtn.textContent = elapsedMins > 0
      ? '+ Lưu ' + elapsedMins + ' phút đã chạy vào Check-in'
      : '+ Cộng nhanh 15 phút Deep Work';

    if (timerRunning) {
      pill.textContent = 'Đang tập trung';
      pill.style.color = 'var(--success)';
      toggleBtn.textContent = 'Tạm dừng';
    } else if (timerRemainingSecs === 0) {
      pill.textContent = 'Hoàn thành!';
      pill.style.color = 'var(--success)';
      toggleBtn.textContent = 'Bắt đầu lại';
    } else if (timerRemainingSecs < timerTotalSecs) {
      pill.textContent = 'Tạm dừng';
      pill.style.color = 'var(--warning)';
      toggleBtn.textContent = 'Tiếp tục';
    } else {
      pill.textContent = 'Sẵn sàng';
      pill.style.color = 'var(--fg-muted)';
      toggleBtn.textContent = 'Bắt đầu';
    }
  }

  function logElapsedDeepWork(mins) {
    if (mins <= 0) return;
    const entry = ensureDayEntry(selectedDate);
    entry.deepWorkMins = Math.min(240, (entry.deepWorkMins || 0) + mins);
    entry.updatedAt = Date.now();
    persistState();
    renderTodayPanel();
  }

  function tickTimer() {
    if (!timerRunning || !timerEndAt) return;
    const left = Math.max(0, Math.round((timerEndAt - Date.now()) / 1000));
    timerRemainingSecs = left;
    renderTimer();
    if (left === 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerRunning = false;
      timerEndAt = null;
      playSoftChime();
      logElapsedDeepWork(Math.round(timerTotalSecs / 60));
      renderTimer();
    }
  }

  function bindTimer() {
    document.querySelectorAll('.timer-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (timerInterval) clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        timerEndAt = null;
        const m = parseInt(btn.getAttribute('data-mins'), 10) || 45;
        timerTotalSecs = m * 60;
        timerRemainingSecs = m * 60;
        renderTimer();
      });
    });

    document.getElementById('timer-toggle-btn').addEventListener('click', () => {
      if (timerRunning) {
        tickTimer();
        clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        timerEndAt = null;
        renderTimer();
        return;
      }
      if (timerRemainingSecs <= 0) timerRemainingSecs = timerTotalSecs;
      timerRunning = true;
      timerEndAt = Date.now() + timerRemainingSecs * 1000;
      renderTimer();
      timerInterval = setInterval(tickTimer, 500);
    });

    document.getElementById('timer-reset-btn').addEventListener('click', () => {
      if (timerInterval) clearInterval(timerInterval);
      timerInterval = null;
      timerRunning = false;
      timerEndAt = null;
      timerRemainingSecs = timerTotalSecs;
      renderTimer();
    });

    document.getElementById('timer-log-btn').addEventListener('click', () => {
      if (timerRunning) tickTimer();
      const elapsedMins = Math.round((timerTotalSecs - timerRemainingSecs) / 60);
      if (elapsedMins > 0) {
        logElapsedDeepWork(elapsedMins);
        if (timerInterval) clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        timerEndAt = null;
        timerRemainingSecs = timerTotalSecs;
        renderTimer();
      } else {
        logElapsedDeepWork(15);
      }
    });
  }

  // TAB 2: PROBLEM SOLVING
  function renderSolvingPanel() {
    const doneByLevel = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let totalDone = 0;
    for (const c of state.cases) {
      if (c.status === 'done') {
        doneByLevel[c.level] = (doneByLevel[c.level] || 0) + 1;
        totalDone++;
      }
    }

    document.getElementById('overall-ps-progress').textContent = Math.min(totalDone, 15) + ' / 15 bài (' + totalDone + ' hoàn thành)';

    document.getElementById('levels-grid').innerHTML = LEVELS.map((lv) => {
      const count = doneByLevel[lv.level] || 0;
      const pct = Math.min(100, Math.round((count / 3) * 100));
      const mastered = count >= 3;
      return `
        <div class="level-card">
          <div>
            <div class="row-between" style="margin-bottom: 4px;">
              <span style="font-size: 12px; font-weight: 700; color: ${mastered ? 'var(--success)' : 'var(--primary)'};">Cấp ${lv.level}</span>
              <span class="tabular-nums text-muted" style="font-size: 12px;">${count}/3</span>
            </div>
            <div style="font-size: 13px; font-weight: 650; margin-bottom: 3px;">${escapeHtml(lv.title)}</div>
            <p class="check-desc">${escapeHtml(lv.desc)}</p>
          </div>
          <div class="progress-track" style="margin-top: 0;">
            <div class="progress-fill" style="width: ${pct}%; background-color: ${mastered ? 'var(--success)' : 'var(--primary)'};"></div>
          </div>
        </div>
      `;
    }).join('');

    document.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-filter') === activeCaseFilter);
    });

    const filtered = state.cases.filter((c) => {
      if (activeCaseFilter === 'all') return true;
      if (activeCaseFilter === 'done' || activeCaseFilter === 'in_progress') return c.status === activeCaseFilter;
      if (activeCaseFilter.startsWith('lvl-')) return String(c.level) === activeCaseFilter.replace('lvl-', '');
      return true;
    }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const listEl = document.getElementById('cases-list');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="sub-box text-muted" style="text-align: center; padding: 22px; font-size: 12px;">Chưa có bài tập nào khớp bộ lọc này. Bấm <strong>+ Ghi bài tập mới</strong> để lưu buổi luyện của bạn.</div>`;
    } else {
      listEl.innerHTML = filtered.map((c) => {
        const isDone = c.status === 'done';
        const tags = (c.frameworks || []).map((f) => `<span class="tag">${escapeHtml(f)}</span>`).join('');
        return `
          <article class="case-card">
            <div class="case-card-top">
              <div>
                <div class="case-meta">
                  <span class="status-badge" style="color: ${isDone ? 'var(--success)' : 'var(--warning)'};">${isDone ? 'Hoàn thành' : 'Đang luyện'}</span>
                  <span>Cấp ${c.level} · ${c.type === 'real_life' ? 'Vấn đề thực tế' : 'Bài tập tình huống'}</span>
                  <span class="tabular-nums">${escapeHtml(c.date || '')}</span>
                  ${c.rating > 0 ? `<span class="tabular-nums text-primary" style="font-weight: 650;">Điểm: ${c.rating}/10</span>` : ''}
                </div>
                <h3 class="case-title">${escapeHtml(c.title)}</h3>
              </div>
              <div class="row-wrap" style="gap: 4px;">
                <button type="button" data-action="edit" data-id="${escapeHtml(c.id)}" class="case-action-btn btn-link">Sửa</button>
                <button type="button" data-action="delete" data-id="${escapeHtml(c.id)}" class="case-action-btn btn-link text-error">Xóa</button>
              </div>
            </div>
            ${tags ? `<div class="tag-row">${tags}</div>` : ''}
            ${c.summary ? `<p class="case-summary">${escapeHtml(c.summary)}</p>` : ''}
            ${c.blindspot ? `<div class="blindspot-box"><strong class="text-warning">Điểm mù &amp; bài học:</strong> ${escapeHtml(c.blindspot)}</div>` : ''}
          </article>
        `;
      }).join('');
    }

    document.getElementById('frameworks-cheatsheet').innerHTML = FRAMEWORKS.map((fw) => `
      <div class="sub-box">
        <div style="font-size: 14px; font-weight: 650; margin-bottom: 3px;">${escapeHtml(fw.name)}</div>
        <div class="text-primary" style="font-size: 12px; font-weight: 600; margin-bottom: 5px;">“${escapeHtml(fw.q)}”</div>
        <p class="check-desc">${escapeHtml(fw.steps)}</p>
      </div>
    `).join('');
  }

  function openCaseForm(editCase) {
    document.getElementById('case-form').classList.remove('hidden');
    document.getElementById('case-form-title').textContent = editCase ? 'Cập nhật bài tập' : 'Thêm bài tập / vấn đề mới';
    document.getElementById('case-edit-id').value = editCase ? editCase.id : '';
    document.getElementById('case-title').value = editCase ? editCase.title : '';
    document.getElementById('case-level').value = editCase ? String(editCase.level) : '1';
    document.getElementById('case-status').value = editCase ? editCase.status : 'in_progress';
    document.getElementById('case-type').value = editCase ? editCase.type : 'case_study';
    document.getElementById('case-date').value = editCase ? (editCase.date || formatDateKey(new Date())) : formatDateKey(new Date());
    document.getElementById('case-rating').value = editCase && editCase.rating ? editCase.rating : 7;
    document.getElementById('case-summary').value = editCase ? (editCase.summary || '') : '';
    document.getElementById('case-blindspot').value = editCase ? (editCase.blindspot || '') : '';

    const set = new Set(editCase ? (editCase.frameworks || []) : []);
    document.querySelectorAll('.case-fw-cb').forEach((cb) => { cb.checked = set.has(cb.value); });
    document.getElementById('case-title').focus();
  }

  function closeCaseForm() {
    document.getElementById('case-form').classList.add('hidden');
    document.getElementById('case-edit-id').value = '';
  }

  function bindSolvingPanel() {
    document.getElementById('open-case-form-btn').addEventListener('click', () => openCaseForm(null));
    document.getElementById('cancel-case-form-btn').addEventListener('click', closeCaseForm);
    document.getElementById('cancel-case-btn-bottom').addEventListener('click', closeCaseForm);

    document.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCaseFilter = btn.getAttribute('data-filter');
        renderSolvingPanel();
      });
    });

    document.getElementById('case-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const title = document.getElementById('case-title').value.trim();
      if (!title) return;

      const editId = document.getElementById('case-edit-id').value;
      const frameworks = Array.from(document.querySelectorAll('.case-fw-cb'))
        .filter((cb) => cb.checked)
        .map((cb) => cb.value);

      const item = {
        id: editId || ('case-' + Date.now()),
        title,
        level: parseInt(document.getElementById('case-level').value, 10) || 1,
        status: document.getElementById('case-status').value,
        type: document.getElementById('case-type').value,
        date: document.getElementById('case-date').value || formatDateKey(new Date()),
        rating: Math.max(0, Math.min(10, parseInt(document.getElementById('case-rating').value, 10) || 0)),
        frameworks,
        summary: document.getElementById('case-summary').value.trim(),
        blindspot: document.getElementById('case-blindspot').value.trim(),
        updatedAt: Date.now()
      };

      if (editId) {
        const idx = state.cases.findIndex((c) => c.id === editId);
        if (idx >= 0) state.cases[idx] = item;
      } else {
        state.cases.unshift(item);
      }

      if (item.status === 'done' && item.date) {
        const d = ensureDayEntry(item.date);
        d.problemSolvingDone = true;
        d.updatedAt = Date.now();
      }

      persistState();
      closeCaseForm();
      renderSolvingPanel();
      renderTodayPanel();
    });

    document.getElementById('cases-list').addEventListener('click', (ev) => {
      const btn = ev.target.closest('.case-action-btn');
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
        renderSolvingPanel();
      }
    });
  }

  // TAB 3: ANALYTICS
  function renderStatsPanel() {
    const todayKey = formatDateKey(new Date());
    const streaks = computeStreaks();
    document.getElementById('stat-streak').textContent = streaks.current + ' ngày';
    document.getElementById('stat-best-streak').textContent = 'Kỷ lục: ' + streaks.best + ' ngày';

    let sumScore = 0, sumClarity = 0, clarityCount = 0;
    let sumDeep = 0, sumCardio = 0;
    let sumP1 = 0, sumP2 = 0, sumP3 = 0, sumP4 = 0, activeDays7 = 0;

    for (let i = 6; i >= 0; i--) {
      const k = shiftDateKey(todayKey, -i);
      const e = state.checkins[k];
      if (e) {
        const b = computeDayBreakdown(e);
        if (b.total > 0 || (e.feynmanNote || '').trim()) {
          activeDays7++;
          sumClarity += (e.clarity || 5);
          clarityCount++;
        }
        sumScore += b.total;
        sumDeep += (e.deepWorkMins || 0);
        sumCardio += (e.cardioMins || 0);
        sumP1 += b.p1; sumP2 += b.p2; sumP3 += b.p3; sumP4 += b.p4;
      }
    }

    const denom = Math.max(1, activeDays7);
    document.getElementById('stat-avg-score').textContent = Math.round(sumScore / 7) + ' / 100';
    document.getElementById('stat-avg-clarity').textContent = clarityCount > 0
      ? 'Minh mẫn TB: ' + (sumClarity / clarityCount).toFixed(1) + ' / 10'
      : 'Minh mẫn TB: chưa có dữ liệu';

    document.getElementById('stat-deepwork-total').textContent = sumDeep >= 60 ? (sumDeep / 60).toFixed(1) + ' giờ' : sumDeep + ' phút';
    document.getElementById('stat-cardio-total').textContent = 'Cardio 7 ngày: ' + sumCardio + ' phút';

    const doneCases = state.cases.filter((c) => c.status === 'done').length;
    const feynmanTotal = Object.values(state.checkins).filter((e) => (e.feynmanNote || '').trim().length >= 20).length;
    document.getElementById('stat-cases-done').textContent = doneCases + ' bài';
    document.getElementById('stat-feynman-count').textContent = 'Ghi chú Feynman: ' + feynmanTotal;

    renderTrendChart14(todayKey);
    renderHeatmap28(todayKey);
    renderPillarBalance(sumP1, sumP2, sumP3, sumP4, denom);
  }

  function renderTrendChart14(todayKey) {
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const k = shiftDateKey(todayKey, -i);
      const e = state.checkins[k];
      const b = computeDayBreakdown(e);
      const hasData = !!e && (b.total > 0 || (e.feynmanNote || '').trim().length > 0);
      days.push({
        key: k,
        label: k.slice(8, 10) + '/' + k.slice(5, 7),
        score: b.total,
        clarity: hasData ? (e.clarity || 5) : null,
        hasData,
        entry: e
      });
    }

    const W = 680, H = 220, padL = 36, padR = 16, padT = 18, padB = 34;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const stepX = plotW / days.length;
    const barW = Math.min(26, stepX * 0.56);
    const yFor = (val) => padT + plotH * (1 - val / 100);

    let gridSvg = '';
    [0, 25, 50, 75, 100].forEach((tick) => {
      const y = yFor(tick);
      gridSvg += `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-width="1" opacity="0.7" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="12" fill="var(--fg-muted)" class="tabular-nums">${tick}</text>
      `;
    });
    const y60 = yFor(60);
    gridSvg += `<line x1="${padL}" y1="${y60}" x2="${W - padR}" y2="${y60}" stroke="var(--success)" stroke-width="1" stroke-dasharray="4 4" opacity="0.7" />`;

    let barsSvg = '', dotsSvg = '';
    const linePoints = [];
    days.forEach((d, idx) => {
      const cx = padL + idx * stepX + stepX / 2;
      const bx = cx - barW / 2;
      const by = yFor(d.score);
      const bh = Math.max(2, padT + plotH - by);
      barsSvg += `
        <g class="trend-bar-group" style="cursor: pointer;" data-key="${d.key}">
          <rect x="${bx}" y="${by}" width="${barW}" height="${bh}" rx="4" fill="var(--chart-1)" opacity="${d.score >= 60 ? '0.92' : '0.42'}" />
          <rect x="${cx - stepX / 2}" y="${padT}" width="${stepX}" height="${plotH}" fill="transparent" />
        </g>
      `;
      if (idx % 2 === 0 || idx === days.length - 1) {
        barsSvg += `<text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="12" fill="var(--fg-muted)" class="tabular-nums">${d.label}</text>`;
      }
      if (d.clarity !== null) {
        const cy = yFor(d.clarity * 10);
        linePoints.push(cx.toFixed(1) + ',' + cy.toFixed(1));
        dotsSvg += `<circle cx="${cx}" cy="${cy}" r="4" fill="var(--chart-2)" stroke="var(--surface)" stroke-width="2" pointer-events="none" />`;
      }
    });

    const polylineSvg = linePoints.length >= 2
      ? `<polyline fill="none" stroke="var(--chart-2)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${linePoints.join(' ')}" pointer-events="none" />`
      : '';

    const container = document.getElementById('trend-chart-container');
    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width: 100%; min-width: 520px; height: auto; display: block;" role="img" aria-label="Biểu đồ xu hướng 14 ngày">
        ${gridSvg}${barsSvg}${polylineSvg}${dotsSvg}
      </svg>
    `;

    const readout = document.getElementById('trend-chart-readout');
    container.querySelectorAll('.trend-bar-group').forEach((g) => {
      const show = () => {
        const d = days.find((item) => item.key === g.getAttribute('data-key'));
        if (!d) return;
        if (!d.hasData) {
          readout.textContent = formatFriendlyDate(d.key) + ' — Chưa có dữ liệu check-in.';
        } else {
          readout.innerHTML = `<strong>${escapeHtml(formatFriendlyDate(d.key))}</strong> · Điểm não bộ: <strong class="tabular-nums">${d.score}/100</strong> · Minh mẫn: <strong class="tabular-nums">${d.clarity}/10</strong> · Ngủ: ${d.entry.sleepHours}h · Cardio: ${d.entry.cardioMins}p · Deep Work: ${d.entry.deepWorkMins}p`;
        }
      };
      g.addEventListener('click', show);
      g.addEventListener('mouseenter', show);
    });
  }

  function renderHeatmap28(todayKey) {
    const grid = document.getElementById('heatmap-grid');
    const cells = [];
    for (let i = 27; i >= 0; i--) {
      const k = shiftDateKey(todayKey, -i);
      const b = computeDayBreakdown(state.checkins[k]);
      let bg = 'var(--surface-subtle)', opacity = '1', textColor = 'var(--fg-muted)';
      if (b.total >= 80) { bg = 'var(--success)'; opacity = '1'; textColor = '#ffffff'; }
      else if (b.total >= 60) { bg = 'var(--success)'; opacity = '0.72'; textColor = '#ffffff'; }
      else if (b.total > 0) { bg = 'var(--success)'; opacity = '0.26'; textColor = 'var(--fg)'; }
      cells.push(`
        <button type="button" data-key="${k}" class="heatmap-cell tabular-nums" style="color: ${textColor};" title="${formatFriendlyDate(k)}: ${b.total}/100">
          <span class="heatmap-cell-bg" style="background-color: ${bg}; opacity: ${opacity};"></span>
          <span class="heatmap-cell-num">${k.slice(8, 10)}</span>
        </button>
      `);
    }
    grid.innerHTML = cells.join('');

    const detailEl = document.getElementById('heatmap-detail');
    grid.querySelectorAll('.heatmap-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        const k = cell.getAttribute('data-key');
        const e = state.checkins[k];
        const b = computeDayBreakdown(e);
        if (!e || (b.total === 0 && !(e.feynmanNote || '').trim())) {
          detailEl.innerHTML = `<strong>${escapeHtml(formatFriendlyDate(k))}</strong> — Chưa ghi nhận check-in. <button type="button" data-jump="${k}" class="heatmap-jump btn-link">Mở ngày này để điền</button>`;
        } else {
          detailEl.innerHTML = `
            <div class="row-between" style="margin-bottom: 4px;">
              <strong style="color: var(--fg);">${escapeHtml(formatFriendlyDate(k))}</strong>
              <strong class="tabular-nums" style="color: ${getScoreTier(b.total).color};">${b.total} / 100 điểm</strong>
            </div>
            <div>Ngủ ${e.sleepHours}h · Cardio ${e.cardioMins}p · Deep Work ${e.deepWorkMins}p · Minh mẫn ${e.clarity}/10</div>
            ${e.feynmanNote ? `<div style="color: var(--fg); margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--border-subtle);"><em>Feynman:</em> ${escapeHtml(e.feynmanNote)}</div>` : ''}
            <div style="margin-top: 4px;"><button type="button" data-jump="${k}" class="heatmap-jump btn-link" style="padding-left: 0;">Chỉnh sửa ngày này &rarr;</button></div>
          `;
        }
        const jumpBtn = detailEl.querySelector('.heatmap-jump');
        if (jumpBtn) {
          jumpBtn.addEventListener('click', () => {
            selectedDate = jumpBtn.getAttribute('data-jump');
            switchTab('today');
          });
        }
      });
    });
  }

  function renderPillarBalance(p1, p2, p3, p4, activeDays) {
    const pillars = [
      { name: '1. Phần cứng sinh học', pct: Math.round((p1 / (30 * activeDays)) * 100), color: 'var(--chart-1)' },
      { name: '2. Dọn rác & Tập trung sâu', pct: Math.round((p2 / (30 * activeDays)) * 100), color: 'var(--chart-2)' },
      { name: '3. Ghi nhớ & Feynman', pct: Math.round((p3 / (20 * activeDays)) * 100), color: 'var(--chart-3)' },
      { name: '4. Problem Solving', pct: Math.round((p4 / (20 * activeDays)) * 100), color: 'var(--chart-4)' }
    ];

    document.getElementById('pillar-balance-bars').innerHTML = pillars.map((p) => {
      const val = Math.max(0, Math.min(100, p.pct));
      return `
        <div>
          <div class="pillar-row-head">
            <span style="font-weight: 600;">${p.name}</span>
            <span class="tabular-nums text-muted" style="font-weight: 600;">${val}%</span>
          </div>
          <div class="pillar-bar-track">
            <div class="pillar-bar-fill" style="width: ${val}%; background-color: ${p.color};"></div>
          </div>
        </div>
      `;
    }).join('');

    const insightEl = document.getElementById('pillar-insight');
    if (p1 + p2 + p3 + p4 === 0) {
      insightEl.textContent = 'Hãy bắt đầu check-in ngày đầu tiên ở tab "Hôm nay" — biểu đồ cân bằng sẽ tự chỉ ra trụ cột nào cần ưu tiên nhất.';
    } else {
      const sorted = pillars.slice().sort((a, b) => a.pct - b.pct);
      insightEl.innerHTML = `Điểm mạnh 7 ngày qua là <strong>${sorted[3].name}</strong> (${sorted[3].pct}%). Mắt xích nên ưu tiên kéo lên ngày mai là <strong>${sorted[0].name}</strong> (${sorted[0].pct}%).`;
    }
  }

  // Navigation
  function renderCurrentTab() {
    if (activeTab === 'today') renderTodayPanel();
    if (activeTab === 'solving') renderSolvingPanel();
    if (activeTab === 'stats') renderStatsPanel();
    updateHeaderStreak();
  }

  function switchTab(name) {
    activeTab = name;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
    document.getElementById('panel-' + name).classList.remove('hidden');
    renderCurrentTab();
  }

  // Modal & Backup
  function showSyncFeedback(msg, isError) {
    const box = document.getElementById('sync-feedback');
    box.textContent = msg;
    box.style.color = isError ? 'var(--error)' : 'var(--success)';
    box.classList.remove('hidden');
  }

  function loadDemoData() {
    const todayKey = formatDateKey(new Date());
    const now = Date.now();
    const demoCheckins = {};
    const samples = [
      { d: -6, sleep: 6.5, cardio: 15, nut: true, phone: false, shorts: false, dw: 25, rec: false, ps: false, clarity: 4, note: '' },
      { d: -5, sleep: 7.0, cardio: 20, nut: true, phone: true, shorts: false, dw: 40, rec: true, ps: false, clarity: 6, note: 'Phân biệt giữa đọc thụ động và Active Recall: đóng sách lại tự viết mới nhớ sâu.' },
      { d: -4, sleep: 7.5, cardio: 25, nut: true, phone: true, shorts: true, dw: 45, rec: true, ps: true, clarity: 7, note: 'Cây vấn đề MECE giúp không nhảy thẳng vào chạy quảng cáo khi chưa rõ lỗi do chi phí hay khách.' },
      { d: -3, sleep: 7.0, cardio: 20, nut: false, phone: true, shorts: true, dw: 50, rec: true, ps: false, clarity: 7, note: 'Khi tắt thông báo 45 phút, tốc độ đọc hiểu tài liệu tăng rõ rệt.' },
      { d: -2, sleep: 8.0, cardio: 30, nut: true, phone: true, shorts: true, dw: 60, rec: true, ps: true, clarity: 8, note: 'Đảo ngược vấn đề (Inversion): liệt kê 3 cách chắc chắn gây hỏng kế hoạch trước khi bắt tay làm.' },
      { d: -1, sleep: 7.5, cardio: 25, nut: true, phone: true, shorts: true, dw: 65, rec: true, ps: true, clarity: 8, note: 'Hỏi 5 Whys buộc mình dừng việc đổ lỗi bề mặt và nhìn vào quy trình gốc.' },
      { d: 0, sleep: 7.5, cardio: 20, nut: true, phone: true, shorts: true, dw: 45, rec: true, ps: false, clarity: 8, note: 'Bắt đầu ngày không điện thoại 30p giúp đầu óc nhẹ hơn hẳn.' }
    ];
    samples.forEach((s) => {
      demoCheckins[shiftDateKey(todayKey, s.d)] = {
        sleepHours: s.sleep, cardioMins: s.cardio, nutrition: s.nut,
        noMorningPhone: s.phone, noShortVideos: s.shorts, deepWorkMins: s.dw,
        activeRecall: s.rec, feynmanNote: s.note, problemSolvingDone: s.ps,
        clarity: s.clarity, updatedAt: now
      };
    });

    state = {
      version: 2,
      updatedAt: now,
      checkins: demoCheckins,
      cases: [
        {
          id: 'case-demo-1',
          title: 'Bài tập 1: Quán cà phê hụt lợi nhuận 30%',
          type: 'case_study', level: 1, status: 'done',
          date: shiftDateKey(todayKey, -4), rating: 8,
          frameworks: ['Problem Framing', 'Issue Tree / MECE'],
          summary: 'Tách Lợi nhuận = Doanh thu − Chi phí. Kiểm tra doanh thu theo kênh (tại chỗ vs app) và chi phí cố định/biến đổi (hoa hồng app, hao hụt) trước khi khuyến mãi.',
          blindspot: 'Ban đầu quên tính chiết khấu hoa hồng của app giao đồ ăn tăng theo tỷ lệ đơn online.',
          updatedAt: now
        },
        {
          id: 'case-demo-2',
          title: 'Xử lý thói quen trì hoãn việc khó vào buổi sáng',
          type: 'real_life', level: 3, status: 'done',
          date: shiftDateKey(todayKey, -2), rating: 9,
          frameworks: ['5 Whys', 'Inversion'],
          summary: '5 Whys chỉ ra nguyên nhân gốc là cầm điện thoại ngay khi ngủ dậy. Đảo ngược: để điện thoại ngoài phòng ngủ và chuẩn bị sẵn 1 việc khó nhất từ tối hôm trước.',
          blindspot: 'Trước đây tưởng mình thiếu kỷ luật, thực ra do thiết kế môi trường sáng chưa hợp lý.',
          updatedAt: now
        }
      ],
      deletedCaseIds: ['case-starter-coffee']
    };
    persistState();
    renderCurrentTab();
    showSyncFeedback('Đã nạp dữ liệu mẫu 7 ngày! Mở tab Thống kê để xem biểu đồ.', false);
  }

  function bindModal() {
    const modal = document.getElementById('sync-modal');
    const openModal = () => {
      document.getElementById('gh-owner').value = syncCfg.owner || 'kienntlsn';
      document.getElementById('gh-repo').value = syncCfg.repo || 'mind-upgrade-data';
      document.getElementById('gh-token').value = syncCfg.token || '';
      document.getElementById('reset-confirm-box').classList.add('hidden');
      updateSyncBannerVisibility();
      modal.classList.remove('hidden');
    };
    const closeModal = () => {
      modal.classList.add('hidden');
      document.getElementById('sync-feedback').classList.add('hidden');
    };

    document.getElementById('sync-pill-btn').addEventListener('click', openModal);
    document.getElementById('banner-connect-btn').addEventListener('click', openModal);
    document.getElementById('banner-dismiss-btn').addEventListener('click', () => {
      try { localStorage.setItem(BANNER_DISMISS_KEY, '1'); } catch (e) {}
      updateSyncBannerVisibility();
    });
    document.getElementById('close-sync-modal-btn').addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });

    document.getElementById('gh-connect-btn').addEventListener('click', async () => {
      const owner = document.getElementById('gh-owner').value.trim();
      const repo = document.getElementById('gh-repo').value.trim();
      const token = document.getElementById('gh-token').value.trim();
      if (!owner || !repo || !token) {
        showSyncFeedback('Vui lòng nhập đầy đủ Tài khoản, Kho lưu trữ và GitHub Token.', true);
        return;
      }
      syncCfg.owner = owner;
      syncCfg.repo = repo;
      syncCfg.token = token;
      remoteSha = null;
      saveSyncConfig();
      updateSyncBannerVisibility();
      await pullFromGitHub(false);
    });

    document.getElementById('gh-sync-now-btn').addEventListener('click', async () => {
      await pullFromGitHub(false);
    });

    document.getElementById('gh-disconnect-btn').addEventListener('click', () => {
      syncCfg.token = '';
      remoteSha = null;
      saveSyncConfig();
      document.getElementById('gh-token').value = '';
      setSyncVisual('', 'Bật tự lưu GitHub');
      updateSyncBannerVisibility();
      showSyncFeedback('Đã ngắt kết nối và xóa token khỏi trình duyệt này.', false);
    });

    document.getElementById('export-file-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nang-cap-tu-duy-backup-' + formatDateKey(new Date()) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showSyncFeedback('Đã tải file sao lưu JSON.', false);
    });

    document.getElementById('import-file-input').addEventListener('change', (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result || '');
          if (!parsed || typeof parsed !== 'object' || typeof parsed.checkins !== 'object') {
            showSyncFeedback('File JSON không đúng định dạng.', true);
            return;
          }
          state = normalizeData(parsed);
          persistState();
          renderCurrentTab();
          showSyncFeedback('Đã khôi phục dữ liệu từ file JSON!', false);
        } catch (err) {
          showSyncFeedback('Lỗi đọc file JSON.', true);
        }
      };
      reader.readAsText(file);
      ev.target.value = '';
    });

    document.getElementById('load-demo-btn').addEventListener('click', loadDemoData);

    document.getElementById('reset-all-btn').addEventListener('click', () => {
      document.getElementById('reset-confirm-box').classList.remove('hidden');
    });
    document.getElementById('cancel-reset-btn').addEventListener('click', () => {
      document.getElementById('reset-confirm-box').classList.add('hidden');
    });
    document.getElementById('confirm-reset-btn').addEventListener('click', () => {
      state = createInitialData();
      persistState();
      document.getElementById('reset-confirm-box').classList.add('hidden');
      renderCurrentTab();
      showSyncFeedback('Đã xóa toàn bộ dữ liệu và đặt lại từ đầu.', false);
    });
  }

  // Lifecycle listeners for automatic cross-device sync
  window.addEventListener('online', () => {
    if (isSyncEnabled()) {
      if (hasPendingPush) pushToGitHub('Đồng bộ sau khi có mạng');
      else pullFromGitHub(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (timerRunning) tickTimer();
      if (isSyncEnabled() && !isSyncing && Date.now() - lastPullAt > 30000) {
        pullFromGitHub(true);
      }
    }
  });

  // Boot
  initTheme();
  document.getElementById('theme-toggle-btn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
  });

  bindTodayInputs();
  bindTimer();
  bindSolvingPanel();
  bindModal();
  renderTimer();
  updateSyncBannerVisibility();
  switchTab('today');

  if (isSyncEnabled()) {
    pullFromGitHub(true);
  } else {
    setSyncVisual('', 'Bật tự lưu GitHub');
  }
})();
