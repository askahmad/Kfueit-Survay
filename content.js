(() => {
  if (window.__kfueitAutoCompleterLoaded) return;
  window.__kfueitAutoCompleterLoaded = true;

  const DASHBOARD_URL = 'https://my.kfueit.edu.pk/dashboard/student/surveys/links';
  const DASHBOARD_PATH = '/dashboard/student/surveys/links';
  const REVIEW_URL = 'https://chromewebstore.google.com/detail/kfueit-survey-auto-comple/ooibkphkdfmiebpbllnijjggncblohnk/reviews';
  const MAX_RETRIES = 2;

  const FEEDBACK_POOL = [
    'The course was well-structured and the instructor explained concepts clearly with practical examples.',
    'Overall a very informative and engaging course; the teaching methodology was effective and helpful.',
    'The instructor maintained a positive learning environment and encouraged student participation throughout.',
    'Course materials and lectures were well-organized, making complex topics easy to understand.',
    'Very satisfied with the course delivery, timely feedback, and clarity of the subject matter.',
    'The instructor demonstrated strong command over the subject and addressed student queries effectively.',
    'Great balance between theoretical concepts and practical applications during the semester.',
    'Assignments and assessments aligned well with the lecture content and course objectives.',
    'The learning experience was constructive and helped build a solid foundation in this subject.',
    'Clear communication, well-paced lectures, and supportive guidance from the instructor.',
    'The course content was relevant and delivered in an organized, easy-to-follow manner.',
    'Appreciate the instructor’s dedication and consistent support throughout the term.'
  ];

  const ASSESSMENT_FEEDBACK_POOL = [
    'Assessments were fair, well-aligned with the lectures, and graded in a timely manner.',
    'Quizzes and assignments effectively tested our understanding of key course concepts.',
    'Clear grading criteria and helpful feedback were provided on all assessments.',
    'The assessment schedule was well-balanced and gave adequate time for preparation.'
  ];

  const BEST_FEATURES_POOL = [
    'Clear explanations, practical examples, and well-structured lecture materials.',
    'Interactive class discussions and the instructor’s supportive attitude toward students.',
    'Well-organized course content and timely guidance on assignments and projects.',
    'Good balance between theoretical concepts and real-world applications.'
  ];

  const IMPROVEMENT_POOL = [
    'Adding a few more hands-on lab examples and case studies would make the course even better.',
    'Sharing additional practice exercises before exams would be very helpful for students.',
    'Providing extra reference materials and sample solutions would further enhance learning.',
    'More interactive problem-solving sessions during lectures would be great.'
  ];

  function pickFromPool(pool) {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function getFieldContextText(el) {
    const parts = [
      el.getAttribute('placeholder') || '',
      el.getAttribute('aria-label') || '',
      el.name || '',
      el.id || ''
    ];
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl) parts.push(lbl.textContent || '');
    }
    const parent = el.closest('.form-group, .question, .mb-3, .mb-4, div, td, li');
    if (parent) {
      parts.push(parent.textContent || '');
    }
    return parts.join(' ').toLowerCase();
  }

  function pickFeedbackForElement(el) {
    const ctx = getFieldContextText(el);
    if (/improv|suggest|recommend|weakness|better/i.test(ctx)) {
      return pickFromPool(IMPROVEMENT_POOL);
    }
    if (/best feature|strength|liked|good/i.test(ctx)) {
      return pickFromPool(BEST_FEATURES_POOL);
    }
    if (/assessment|exam|quiz|grading|midterm|final/i.test(ctx)) {
      return pickFromPool(ASSESSMENT_FEEDBACK_POOL);
    }
    return pickFromPool(FEEDBACK_POOL);
  }

  let activeAbortController = null;
  let badgeHost = null;
  let badgeShadow = null;

  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error('ABORTED'));
        return;
      }
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      function onAbort() {
        clearTimeout(timer);
        reject(new Error('ABORTED'));
      }
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  function getStorage(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, resolve);
    });
  }

  function setStorage(values) {
    return new Promise((resolve) => {
      chrome.storage.local.set(values, resolve);
    });
  }

  function isDashboardPage() {
    return window.location.pathname.includes(DASHBOARD_PATH);
  }

  function isLoginPage() {
    return (
      window.location.pathname.includes('/login') ||
      Boolean(document.querySelector('input[type="password"]'))
    );
  }

  function formatDuration(ms) {
    if (!ms || ms < 0) return 'a few seconds';
    const totalSec = Math.max(1, Math.round(ms / 1000));
    if (totalSec < 60) return `${totalSec}s`;
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }

  function formatTimestamp() {
    return new Date().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function pickFeedback() {
    const idx = Math.floor(Math.random() * FEEDBACK_POOL.length);
    return FEEDBACK_POOL[idx];
  }

  const SHORT_FEEDBACK_POOL = [
    'Very good experience.',
    'Clear and well-organized.',
    'Helpful and informative.',
    'Satisfied with the course.',
    'Good teaching methodology.'
  ];

  function pickRatingIndex(ratingMode, optionCount) {
    if (optionCount <= 1) return 0;
    if (ratingMode === 'best') return 0;
    if (ratingMode === 'good') return Math.min(1, optionCount - 1);
    if (ratingMode === 'neutral') return Math.min(2, optionCount - 1);
    if (ratingMode === 'balanced') {
      // ~55% Strongly Agree (0), ~30% Agree (1), ~15% Uncertain (2)
      const r = Math.random();
      const idx = r < 0.55 ? 0 : r < 0.85 ? 1 : 2;
      return Math.min(idx, optionCount - 1);
    }
    // Natural Positive Mix: randomly pick between Index 0 and Index 1 per question
    const randomIdx = Math.random() < 0.5 ? 0 : 1;
    return Math.min(randomIdx, optionCount - 1);
  }

  function resolveCommentText(el, commentMode, customComment) {
    if (commentMode === 'none') return null;
    if (commentMode === 'custom') {
      const trimmed = (customComment || '').trim();
      return trimmed || pickFeedbackForElement(el);
    }
    if (commentMode === 'short') {
      return pickFromPool(SHORT_FEEDBACK_POOL);
    }
    return pickFeedbackForElement(el);
  }

  function dispatchFormEvents(el, includeClick = false) {
    if (includeClick) {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setNativeValue(element, value) {
    const proto = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
  }

  // --- Floating Status Badge (Shadow DOM) ---
  function ensureBadge() {
    if (badgeHost && document.contains(badgeHost)) return;

    badgeHost = document.createElement('div');
    badgeHost.id = 'kfueit-auto-completer-badge-host';
    badgeHost.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';
    badgeShadow = badgeHost.attachShadow({ mode: 'open' });

    badgeShadow.innerHTML = `
      <style>
        .badge {
          display: flex;
          align-items: center;
          gap: 10px;
          background: rgba(15, 23, 42, 0.94);
          backdrop-filter: blur(10px);
          color: #f8fafc;
          border: 1px solid rgba(148, 163, 184, 0.25);
          border-radius: 12px;
          padding: 10px 14px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.45);
          font-size: 13px;
          line-height: 1.35;
          max-width: 480px;
        }
        .dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          flex-shrink: 0;
          background: #10b981;
        }
        .dot.running {
          background: #10b981;
          box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
          animation: pulse 1.5s infinite;
        }
        .dot.error {
          background: #ef4444;
        }
        .dot.idle {
          background: #64748b;
        }
        @keyframes pulse {
          0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.65); }
          70% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); }
          100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }
        .text {
          flex: 1;
          font-weight: 500;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .btn {
          background: rgba(239, 68, 68, 0.18);
          color: #fca5a5;
          border: 1px solid rgba(239, 68, 68, 0.4);
          border-radius: 7px;
          padding: 4px 9px;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.15s ease;
        }
        .btn:hover {
          background: rgba(239, 68, 68, 0.35);
          color: #ffffff;
        }
        .btn.dismiss {
          background: rgba(148, 163, 184, 0.16);
          color: #cbd5e1;
          border-color: rgba(148, 163, 184, 0.3);
        }
        .btn.dismiss:hover {
          background: rgba(148, 163, 184, 0.3);
        }
      </style>
      <div class="badge" id="badge">
        <span class="dot idle" id="dot"></span>
        <span class="text" id="text">KFUEIT Auto-Filler: Ready</span>
        <button class="btn" id="actionBtn" type="button">Stop</button>
      </div>
    `;

    badgeShadow.getElementById('actionBtn').addEventListener('click', async () => {
      const state = await getStorage(['isRunning']);
      if (state.isRunning) {
        if (activeAbortController) activeAbortController.abort();
        await chrome.runtime.sendMessage({ type: 'STOP_AUTOMATION' });
      } else {
        removeBadge();
      }
    });

    document.documentElement.appendChild(badgeHost);
  }

  function removeBadge() {
    if (badgeHost && badgeHost.parentNode) {
      badgeHost.parentNode.removeChild(badgeHost);
    }
    badgeHost = null;
    badgeShadow = null;
  }

  // --- Centered Completion Dialog (Shadow DOM) ---
  function showCompletionModal(completed, total, skippedCount = 0, durationText = '') {
    const existing = document.getElementById('kfueit-completion-modal-host');
    if (existing) existing.remove();

    const host = document.createElement('div');
    host.id = 'kfueit-completion-modal-host';
    const shadow = host.attachShadow({ mode: 'open' });

    const timePart = durationText ? ` in <strong>${durationText}</strong>` : '';
    const subtitle = skippedCount > 0
      ? `Total <strong>${total}</strong> surveys — <strong>${completed}</strong> completed &amp; saved${timePart} (${skippedCount} skipped).`
      : total > 0
        ? `Total <strong>${total}</strong> surveys completed &amp; saved${timePart}!`
        : `All surveys are already completed${timePart}!`;

    shadow.innerHTML = `
      <style>
        .overlay {
          position: fixed;
          inset: 0;
          z-index: 2147483647;
          background: rgba(9, 14, 28, 0.72);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
          animation: fadeIn 0.2s ease;
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .dialog {
          background: #111827;
          color: #f8fafc;
          border: 1.5px solid rgba(16, 185, 129, 0.55);
          border-radius: 18px;
          padding: 28px 26px;
          max-width: 440px;
          width: 100%;
          text-align: center;
          box-shadow: 0 24px 55px -12px rgba(0, 0, 0, 0.65);
        }
        .icon-circle {
          width: 58px;
          height: 58px;
          margin: 0 auto 14px;
          border-radius: 50%;
          background: rgba(16, 185, 129, 0.16);
          border: 2px solid #10b981;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 28px;
          color: #34d399;
        }
        h2 {
          margin: 0 0 8px;
          font-size: 21px;
          font-weight: 700;
          color: #f8fafc;
        }
        p {
          margin: 0 0 20px;
          font-size: 14px;
          line-height: 1.5;
          color: #94a3b8;
        }
        p strong {
          color: #f8fafc;
        }
        .btn-row {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 10px;
        }
        .ok-btn {
          background: linear-gradient(135deg, #10b981, #059669);
          color: #ffffff;
          border: none;
          border-radius: 10px;
          padding: 10px 22px;
          font-size: 13.5px;
          font-weight: 600;
          cursor: pointer;
          transition: filter 0.15s ease;
        }
        .ok-btn:hover {
          filter: brightness(1.08);
        }
        .review-btn {
          background: #1e293b;
          color: #fbbf24;
          border: 1px solid rgba(251, 191, 36, 0.4);
          border-radius: 10px;
          padding: 10px 18px;
          font-size: 13.5px;
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
          transition: background 0.15s ease;
        }
        .review-btn:hover {
          background: #283548;
        }
      </style>
      <div class="overlay" id="overlay">
        <div class="dialog" role="dialog" aria-modal="true">
          <div class="icon-circle">✓</div>
          <h2>All Surveys Completed</h2>
          <p>${subtitle}</p>
          <div class="btn-row">
            <a class="review-btn" href="${REVIEW_URL}" target="_blank" rel="noopener noreferrer">★ Leave a Review ↗</a>
            <button class="ok-btn" id="closeModalBtn" type="button">Done</button>
          </div>
        </div>
      </div>
    `;

    const close = () => host.remove();
    shadow.getElementById('closeModalBtn').addEventListener('click', close);
    shadow.getElementById('overlay').addEventListener('click', (e) => {
      if (e.target.id === 'overlay') close();
    });

    document.documentElement.appendChild(host);
  }

  function renderBadge(state) {
    const shouldShow =
      state.isRunning ||
      Boolean(state.lastError) ||
      (state.statusMessage && state.statusMessage !== 'Ready');

    if (!shouldShow) {
      removeBadge();
      return;
    }

    ensureBadge();
    const dot = badgeShadow.getElementById('dot');
    const text = badgeShadow.getElementById('text');
    const btn = badgeShadow.getElementById('actionBtn');

    dot.className = 'dot ' + (state.lastError ? 'error' : state.isRunning ? 'running' : 'idle');

    if (state.lastError) {
      text.textContent = `KFUEIT Auto-Filler: ${state.lastError}`;
      text.title = state.lastError;
      btn.textContent = 'Dismiss';
      btn.className = 'btn dismiss';
    } else if (state.isRunning) {
      const progress = state.totalSurveys > 0
        ? `Completed ${state.completedCount}/${state.totalSurveys} • Running...`
        : (state.statusMessage || 'Running...');
      text.textContent = `KFUEIT Auto-Filler: ${progress}`;
      text.title = state.currentSurveyTitle || progress;
      btn.textContent = 'Stop';
      btn.className = 'btn';
    } else {
      text.textContent = `KFUEIT Auto-Filler: ${state.statusMessage}`;
      text.title = state.statusMessage;
      btn.textContent = 'Dismiss';
      btn.className = 'btn dismiss';
    }
  }

  // --- Dashboard Table Parser ---
  function parseDashboardSurveys(skippedKeys = []) {
    const tables = Array.from(document.querySelectorAll('table'));
    if (tables.length === 0) return { found: false, table: null, rows: [], total: 0, completed: 0, pending: [] };

    let targetTable = tables[0];
    let bestScore = -1;

    for (const table of tables) {
      const text = (table.innerText || '').toLowerCase();
      let score = table.querySelectorAll('tr').length;
      if (text.includes('is completed') || text.includes('completed')) score += 50;
      if (text.includes('fill survey')) score += 50;
      if (score > bestScore) {
        bestScore = score;
        targetTable = table;
      }
    }

    const headerCells = Array.from(targetTable.querySelectorAll('thead th, tr:first-child th'));
    let titleIdx = -1;
    let courseIdx = -1;
    let completedIdx = -1;
    let linkIdx = -1;

    headerCells.forEach((th, idx) => {
      const h = th.textContent.trim().toLowerCase();
      if (h.includes('title')) titleIdx = idx;
      else if (h.includes('course')) courseIdx = idx;
      else if (h.includes('completed')) completedIdx = idx;
      else if (h.includes('link') || h.includes('action')) linkIdx = idx;
    });

    const bodyRows = Array.from(targetTable.querySelectorAll('tbody tr'));
    const allRows = bodyRows.length > 0
      ? bodyRows
      : Array.from(targetTable.querySelectorAll('tr')).filter((tr) => tr.querySelectorAll('td').length > 0);

    const parsedRows = [];

    allRows.forEach((tr, rowIndex) => {
      const cells = Array.from(tr.querySelectorAll('td'));
      if (cells.length === 0) return;

      let statusText = '';
      if (completedIdx >= 0 && cells[completedIdx]) {
        statusText = cells[completedIdx].textContent.trim().toLowerCase();
      } else {
        const statusCell = cells.find((td) => {
          const t = td.textContent.trim().toLowerCase();
          return t === 'yes' || t === 'no';
        });
        statusText = statusCell ? statusCell.textContent.trim().toLowerCase() : '';
      }

      if (statusText !== 'yes' && statusText !== 'no') return;

      let actionEl = null;
      if (linkIdx >= 0 && cells[linkIdx]) {
        actionEl = cells[linkIdx].querySelector('a, button, [onclick]');
      }
      if (!actionEl) {
        const candidates = Array.from(tr.querySelectorAll('a, button, [onclick]'));
        actionEl = candidates.find((el) => /fill|survey|start|open/i.test(el.textContent)) || candidates[0] || null;
      }

      const title = titleIdx >= 0 && cells[titleIdx]
        ? cells[titleIdx].textContent.trim()
        : (cells[1]?.textContent.trim() || `Survey #${rowIndex + 1}`);
      const course = courseIdx >= 0 && cells[courseIdx]
        ? cells[courseIdx].textContent.trim()
        : (cells[2]?.textContent.trim() || '');

      const href = actionEl && actionEl.tagName === 'A' ? actionEl.getAttribute('href') : null;
      const absoluteHref = actionEl && actionEl.href && !actionEl.href.startsWith('javascript:') && !actionEl.href.endsWith('#')
        ? actionEl.href
        : null;

      const rowKey = absoluteHref || `${rowIndex}::${title}::${course}`;

      parsedRows.push({
        sr: cells[0]?.textContent.trim() || String(rowIndex + 1),
        title,
        course,
        isCompleted: statusText === 'yes',
        actionEl,
        href: absoluteHref || href,
        rowKey,
        tr,
        actionCell: actionEl ? actionEl.closest('td') : cells[cells.length - 1]
      });
    });

    const skippedSet = new Set(Array.isArray(skippedKeys) ? skippedKeys : []);
    const completed = parsedRows.filter((r) => r.isCompleted).length;
    const allPending = parsedRows.filter((r) => !r.isCompleted && r.actionEl);
    const pending = allPending.filter((r) => !skippedSet.has(r.rowKey));

    return {
      found: parsedRows.length > 0,
      table: targetTable,
      rows: parsedRows,
      total: parsedRows.length,
      completed,
      skippedCount: allPending.length - pending.length,
      pending
    };
  }

  // --- Dashboard Inline Action Bar & Per-Row Skip Checkboxes ---
  async function enhanceDashboardUI() {
    if (!isDashboardPage()) return;
    const state = await getStorage(['isRunning', 'skippedKeys']);
    const skippedSet = new Set(Array.isArray(state.skippedKeys) ? state.skippedKeys : []);
    const parsed = parseDashboardSurveys(state.skippedKeys);
    if (!parsed.found || !parsed.table) return;

    // 1. Inject inline toolbar above table once
    let barHost = document.getElementById('kfueit-dashboard-bar-host');
    if (!barHost) {
      barHost = document.createElement('div');
      barHost.id = 'kfueit-dashboard-bar-host';
      barHost.style.cssText = 'margin: 0 0 12px 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;';
      const shadow = barHost.attachShadow({ mode: 'open' });
      shadow.innerHTML = `
        <style>
          .bar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            background: #0f172a;
            color: #f8fafc;
            border: 1px solid rgba(148, 163, 184, 0.25);
            border-radius: 12px;
            padding: 10px 14px;
            box-shadow: 0 6px 18px rgba(15, 23, 42, 0.14);
          }
          .info {
            display: flex;
            align-items: center;
            gap: 10px;
            font-size: 13px;
            font-weight: 600;
          }
          .pill {
            background: rgba(16, 185, 129, 0.16);
            color: #34d399;
            border: 1px solid rgba(16, 185, 129, 0.35);
            padding: 2px 9px;
            border-radius: 999px;
            font-size: 11.5px;
          }
          .btns {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .btn {
            border: none;
            border-radius: 8px;
            padding: 7px 14px;
            font-size: 12.5px;
            font-weight: 600;
            cursor: pointer;
            transition: filter 0.15s ease;
          }
          .btn:hover { filter: brightness(1.08); }
          .btn-start {
            background: linear-gradient(135deg, #10b981, #059669);
            color: #ffffff;
          }
          .btn-stop {
            background: rgba(239, 68, 68, 0.22);
            color: #fecaca;
            border: 1px solid rgba(239, 68, 68, 0.45);
          }
          .btn-settings {
            background: rgba(148, 163, 184, 0.16);
            color: #e2e8f0;
            border: 1px solid rgba(148, 163, 184, 0.3);
          }
          .tip-note {
            width: 100%;
            font-size: 11.5px;
            color: #94a3b8;
            margin-top: 2px;
          }
          .hidden { display: none; }
        </style>
        <div class="bar">
          <div class="info">
            <span>KFUEIT Survey Auto-Completer</span>
            <span class="pill" id="barCount">0 pending</span>
          </div>
          <div class="btns">
            <button class="btn btn-settings" id="barSettingsBtn" type="button" title="Click the extension icon in your top-right Chrome toolbar to change settings">⚙️ Settings</button>
            <button class="btn btn-start" id="barStartBtn" type="button">⚡ Auto-Complete Pending</button>
            <button class="btn btn-stop hidden" id="barStopBtn" type="button">Stop</button>
          </div>
          <div class="tip-note hidden" id="barTipNote">
            Tip: Click the <strong>KFUEIT Survey</strong> icon in the top-right Chrome toolbar (🧩) to change Rating Profile, Comment Style &amp; Delay.
          </div>
        </div>
      `;

      shadow.getElementById('barSettingsBtn').addEventListener('click', () => {
        const note = shadow.getElementById('barTipNote');
        note.classList.toggle('hidden');
      });

      shadow.getElementById('barStartBtn').addEventListener('click', async () => {
        await chrome.runtime.sendMessage({ type: 'START_BATCH' });
      });

      shadow.getElementById('barStopBtn').addEventListener('click', async () => {
        if (activeAbortController) activeAbortController.abort();
        await chrome.runtime.sendMessage({ type: 'STOP_AUTOMATION' });
      });

      parsed.table.parentNode.insertBefore(barHost, parsed.table);
    }

    const shadow = barHost.shadowRoot;
    const countEl = shadow.getElementById('barCount');
    const startBtn = shadow.getElementById('barStartBtn');
    const stopBtn = shadow.getElementById('barStopBtn');
    const skipNote = parsed.skippedCount > 0 ? ` (${parsed.skippedCount} skipped)` : '';
    countEl.textContent = `${parsed.pending.length} pending${skipNote}`;
    startBtn.classList.toggle('hidden', Boolean(state.isRunning) || parsed.pending.length === 0);
    stopBtn.classList.toggle('hidden', !state.isRunning);

    // 2. Inject Skip checkbox on each pending row
    parsed.rows.forEach((row) => {
      if (row.isCompleted || !row.actionCell) return;
      if (row.actionCell.querySelector('.kfueit-skip-wrap')) return;

      const wrap = document.createElement('label');
      wrap.className = 'kfueit-skip-wrap';
      wrap.style.cssText = 'display:inline-flex;align-items:center;gap:4px;margin-left:8px;font-size:12px;color:#64748b;cursor:pointer;user-select:none;';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = skippedSet.has(row.rowKey);
      cb.title = 'Skip this survey during batch auto-complete';
      cb.style.cssText = 'cursor:pointer;accent-color:#10b981;';

      cb.addEventListener('change', async () => {
        const cur = await getStorage(['skippedKeys']);
        const nextSet = new Set(Array.isArray(cur.skippedKeys) ? cur.skippedKeys : []);
        if (cb.checked) nextSet.add(row.rowKey);
        else nextSet.delete(row.rowKey);
        await setStorage({ skippedKeys: Array.from(nextSet) });
        enhanceDashboardUI();
      });

      const txt = document.createElement('span');
      txt.textContent = 'Skip';
      wrap.appendChild(cb);
      wrap.appendChild(txt);
      row.actionCell.appendChild(wrap);
    });
  }

  // --- Smart Form-Filling Engine ---
  async function fillSurveyForm({ ratingMode, commentMode = 'smart', customComment = '', shouldSubmit, submitDelayMs, signal }) {
    const radioInputs = Array.from(document.querySelectorAll('input[type="radio"]:not(:disabled)'));
    const radioGroups = new Map();

    radioInputs.forEach((radio, idx) => {
      const groupName = radio.name || `__unnamed_group_${idx}`;
      if (!radioGroups.has(groupName)) {
        radioGroups.set(groupName, []);
      }
      radioGroups.get(groupName).push(radio);
    });

    let filledGroups = 0;
    for (const [, group] of radioGroups.entries()) {
      const targetIdx = pickRatingIndex(ratingMode, group.length);
      const targetRadio = group[targetIdx];
      if (!targetRadio) continue;

      targetRadio.checked = true;
      dispatchFormEvents(targetRadio, true);

      // Re-assert in case a custom listener intercepted the click
      if (!targetRadio.checked) {
        targetRadio.checked = true;
        dispatchFormEvents(targetRadio, false);
      }
      filledGroups++;
    }

    const selects = Array.from(document.querySelectorAll('select:not(:disabled)'));
    let filledSelects = 0;
    for (const select of selects) {
      const options = Array.from(select.options);
      const validOptions = options.filter((opt, idx) => {
        if (opt.disabled) return false;
        const val = opt.value.trim();
        const txt = opt.textContent.trim();
        if (val === '') return false;
        if (idx === 0 && /^(select|choose|--|please)/i.test(txt)) return false;
        return true;
      });

      const pool = validOptions.length > 0 ? validOptions : options.filter((o) => !o.disabled);
      if (pool.length === 0) continue;

      const targetIdx = pickRatingIndex(ratingMode, pool.length);
      const chosen = pool[targetIdx];
      select.value = chosen.value;
      chosen.selected = true;
      dispatchFormEvents(select, false);
      filledSelects++;
    }

    const textareas = Array.from(document.querySelectorAll('textarea:not(:disabled):not([readonly])'));
    let filledTextareas = 0;
    if (commentMode !== 'none') {
      for (const ta of textareas) {
        const feedback = resolveCommentText(ta, commentMode, customComment);
        if (!feedback) continue;
        setNativeValue(ta, feedback);
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.dispatchEvent(new Event('change', { bubbles: true }));
        ta.dispatchEvent(new Event('blur', { bubbles: true }));
        filledTextareas++;
      }
    }

    const textInputs = Array.from(
      document.querySelectorAll('input[type="text"]:not(:disabled):not([readonly]), input:not([type]):not(:disabled):not([readonly])')
    ).filter((input) => {
      const style = window.getComputedStyle(input);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const meta = `${input.name || ''} ${input.id || ''} ${input.placeholder || ''}`.toLowerCase();
      if (/\b(csrf|token|search|email|phone|date|captcha)\b/.test(meta)) return false;
      return true;
    });

    let filledTextInputs = 0;
    if (commentMode !== 'none') {
      for (const input of textInputs) {
        const feedback = resolveCommentText(input, commentMode, customComment);
        if (!feedback) continue;
        setNativeValue(input, feedback);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.dispatchEvent(new Event('blur', { bubbles: true }));
        filledTextInputs++;
      }
    }

    const requiredCheckboxes = Array.from(
      document.querySelectorAll('input[type="checkbox"][required]:not(:disabled):not(:checked)')
    );
    let filledCheckboxes = 0;
    for (const cb of requiredCheckboxes) {
      cb.checked = true;
      dispatchFormEvents(cb, true);
      if (!cb.checked) {
        cb.checked = true;
        dispatchFormEvents(cb, false);
      }
      filledCheckboxes++;
    }

    const totalFields = filledGroups + filledSelects + filledTextareas + filledTextInputs + filledCheckboxes;
    if (totalFields === 0) {
      return { filled: false, reason: 'No fillable survey fields detected on this page.' };
    }

    if (!shouldSubmit) {
      return {
        filled: true,
        submitted: false,
        stats: { filledGroups, filledSelects, filledTextareas, filledTextInputs }
      };
    }

    const submitBtn = findSubmitButton();
    if (!submitBtn) {
      return {
        filled: true,
        submitted: false,
        reason: 'Fields filled, but no Submit button was found.'
      };
    }

    const delay = Math.max(500, Number(submitDelayMs) || 2000);
    await sleep(delay, signal);

    if (signal?.aborted) {
      throw new Error('ABORTED');
    }

    submitBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
    submitBtn.click();
    return {
      filled: true,
      submitted: true,
      stats: { filledGroups, filledSelects, filledTextareas, filledTextInputs }
    };
  }

  function findSubmitButton() {
    const directSubmit = document.querySelector('form button[type="submit"]:not(:disabled), form input[type="submit"]:not(:disabled)');
    if (directSubmit) return directSubmit;

    const anySubmit = document.querySelector('button[type="submit"]:not(:disabled), input[type="submit"]:not(:disabled)');
    if (anySubmit) return anySubmit;

    const buttons = Array.from(document.querySelectorAll('button:not(:disabled), input[type="button"]:not(:disabled), a.btn'));
    return buttons.find((btn) => {
      const label = (btn.textContent || btn.value || '').trim();
      return /^(submit|save|finish|complete)(\s+survey)?$/i.test(label);
    }) || null;
  }

  // --- Batch Runner ---
  async function runBatchStep() {
    if (activeAbortController) activeAbortController.abort();
    activeAbortController = new AbortController();
    const { signal } = activeAbortController;

    const state = await getStorage([
      'isRunning',
      'ratingMode',
      'commentMode',
      'customComment',
      'submitDelayMs',
      'completedCount',
      'totalSurveys',
      'retryCount',
      'lastAttemptedKey',
      'maxRetries',
      'skippedKeys',
      'batchStartTime'
    ]);

    if (!state.isRunning) return { status: 'idle' };

    try {
      if (isLoginPage()) {
        await setStorage({
          isRunning: false,
          retryCount: 0,
          lastAttemptedKey: '',
          lastError: 'Session expired — please log in again and resume.',
          statusMessage: 'Paused: Login required.'
        });
        return { status: 'login_required' };
      }

      if (isDashboardPage()) {
        // Give dynamic tables a brief moment to settle if needed
        await sleep(600, signal);

        const parsed = parseDashboardSurveys(state.skippedKeys);
        if (!parsed.found) {
          const bodyText = (document.body?.innerText || '').toLowerCase();
          const looksCompleted =
            (state.completedCount || 0) > 0 ||
            /no\s+(pending\s+)?surveys|all\s+surveys\s+completed|no\s+records/i.test(bodyText);

          if (looksCompleted) {
            const doneTotal = state.totalSurveys || state.completedCount || 0;
            const dur = state.batchStartTime ? formatDuration(Date.now() - state.batchStartTime) : '';
            const summary = doneTotal > 0
              ? `Completed ${doneTotal}/${doneTotal} surveys${dur ? ` in ${dur}` : ''} (${formatTimestamp()})`
              : `All surveys completed (${formatTimestamp()})`;
            await setStorage({
              isRunning: false,
              pendingCount: 0,
              retryCount: 0,
              lastAttemptedKey: '',
              lastError: null,
              currentSurveyTitle: '',
              lastRunSummary: summary,
              statusMessage: dur ? `All ${doneTotal} surveys saved in ${dur}!` : 'All surveys completed!'
            });
            showCompletionModal(doneTotal, doneTotal, 0, dur);
            return { status: 'completed' };
          }

          await setStorage({
            isRunning: false,
            lastError: 'Could not detect the surveys table on this page.',
            statusMessage: 'Survey table not found.'
          });
          return { status: 'error' };
        }

        if (parsed.pending.length === 0) {
          const dur = state.batchStartTime ? formatDuration(Date.now() - state.batchStartTime) : '';
          const summary = `Completed ${parsed.completed}/${parsed.total} surveys${dur ? ` in ${dur}` : ''} (${formatTimestamp()})`;
          await setStorage({
            isRunning: false,
            totalSurveys: parsed.total,
            completedCount: parsed.completed,
            pendingCount: 0,
            retryCount: 0,
            lastAttemptedKey: '',
            lastError: null,
            currentSurveyTitle: '',
            lastRunSummary: summary,
            statusMessage: parsed.skippedCount > 0
              ? `Done! ${parsed.completed}/${parsed.total} completed (${parsed.skippedCount} skipped).`
              : dur
                ? `All ${parsed.total} surveys saved in ${dur}!`
                : `All ${parsed.total} surveys completed!`
          });
          showCompletionModal(parsed.completed, parsed.total, parsed.skippedCount, dur);
          return { status: 'completed' };
        }

        const nextSurvey = parsed.pending[0];
        const maxRetries = state.maxRetries || MAX_RETRIES;
        let retryCount = state.retryCount || 0;

        if (nextSurvey.rowKey === state.lastAttemptedKey) {
          retryCount += 1;
          if (retryCount > maxRetries) {
            await setStorage({
              isRunning: false,
              totalSurveys: parsed.total,
              completedCount: parsed.completed,
              pendingCount: parsed.pending.length,
              lastError: `"${nextSurvey.title}" did not mark as completed after ${maxRetries} retries.`,
              statusMessage: 'Stopped by max-retry safeguard.'
            });
            return { status: 'max_retries' };
          }
        } else {
          retryCount = 0;
        }

        const displayTitle = nextSurvey.course
          ? `${nextSurvey.title} (${nextSurvey.course})`
          : nextSurvey.title;

        await setStorage({
          totalSurveys: parsed.total,
          completedCount: parsed.completed,
          pendingCount: parsed.pending.length,
          currentSurveyTitle: displayTitle,
          lastAttemptedKey: nextSurvey.rowKey,
          retryCount,
          lastError: null,
          statusMessage: `Opening ${displayTitle}...`
        });

        await sleep(750, signal);

        const freshState = await getStorage(['isRunning']);
        if (!freshState.isRunning) return { status: 'stopped' };

        if (nextSurvey.href && !nextSurvey.href.startsWith('javascript:') && !nextSurvey.href.endsWith('#')) {
          window.location.href = nextSurvey.href;
        } else {
          if (nextSurvey.actionEl.tagName === 'A') {
            nextSurvey.actionEl.removeAttribute('target');
          }
          nextSurvey.actionEl.click();
        }
        return { status: 'navigating' };
      }

      // Individual Survey Form or Confirmation Page
      await sleep(500, signal);
      const hasInputs = document.querySelectorAll('input[type="radio"]:not(:disabled), select:not(:disabled)').length > 0;

      if (!hasInputs) {
        // Likely a confirmation / thank-you page after submission
        await setStorage({ statusMessage: 'Confirmation detected, returning to dashboard...' });
        await sleep(2000, signal);

        if (!isDashboardPage()) {
          const backLink = document.querySelector(`a[href*="${DASHBOARD_PATH}"]`);
          if (backLink) {
            backLink.click();
          } else {
            window.location.href = DASHBOARD_URL;
          }
        }
        return { status: 'returning' };
      }

      await setStorage({ statusMessage: `Filling ${state.currentSurveyTitle || 'survey'}...` });

      const result = await fillSurveyForm({
        ratingMode: state.ratingMode || 'random',
        commentMode: state.commentMode || 'smart',
        customComment: state.customComment || '',
        shouldSubmit: true,
        submitDelayMs: state.submitDelayMs || 2000,
        signal
      });

      if (!result.filled || !result.submitted) {
        await setStorage({
          isRunning: false,
          lastError: result.reason || 'Could not submit the survey form.',
          statusMessage: 'Stopped due to form submission issue.'
        });
        return { status: 'error' };
      }

      // Fallback check: if still on the same page after 8s, return to dashboard so retry/completion check runs
      await sleep(8000, signal);
      const stillRunning = (await getStorage(['isRunning'])).isRunning;
      if (stillRunning && !isDashboardPage()) {
        window.location.href = DASHBOARD_URL;
      }

      return { status: 'submitted' };
    } catch (err) {
      if (err?.message === 'ABORTED') {
        return { status: 'aborted' };
      }
      await setStorage({
        isRunning: false,
        lastError: err?.message || String(err),
        statusMessage: 'Error occurred during automation.'
      });
      return { status: 'error', error: err?.message };
    }
  }

  // --- Single Survey Mode ---
  async function runSingleSurvey() {
    if (activeAbortController) activeAbortController.abort();
    activeAbortController = new AbortController();
    const { signal } = activeAbortController;

    const state = await getStorage(['ratingMode', 'commentMode', 'customComment', 'autoSubmit', 'submitDelayMs']);
    try {
      const result = await fillSurveyForm({
        ratingMode: state.ratingMode || 'random',
        commentMode: state.commentMode || 'smart',
        customComment: state.customComment || '',
        shouldSubmit: state.autoSubmit !== false,
        submitDelayMs: state.submitDelayMs || 2000,
        signal
      });

      if (!result.filled) {
        await setStorage({
          lastError: result.reason,
          statusMessage: result.reason
        });
      } else {
        const s = result.stats || {};
        const qCount = (s.filledGroups || 0) + (s.filledSelects || 0);
        const cCount = (s.filledTextareas || 0) + (s.filledTextInputs || 0);
        const msg = result.submitted
          ? `Submitted (${qCount} questions, ${cCount} comments)!`
          : `Filled ${qCount} questions & ${cCount} comments (review & submit).`;
        await setStorage({ lastError: null, statusMessage: msg });
      }
      return result;
    } catch (err) {
      if (err?.message === 'ABORTED') return { filled: false, aborted: true };
      await setStorage({ lastError: err?.message || String(err) });
      return { filled: false, error: err?.message };
    }
  }

  // --- Message Listener ---
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
      switch (message.type) {
        case 'RUN_BATCH_STEP': {
          const res = await runBatchStep();
          sendResponse(res);
          break;
        }
        case 'FILL_CURRENT_SURVEY': {
          const res = await runSingleSurvey();
          sendResponse(res);
          break;
        }
        case 'AUTOMATION_STOPPED': {
          if (activeAbortController) activeAbortController.abort();
          const state = await getStorage(['isRunning', 'statusMessage', 'lastError']);
          renderBadge(state);
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false });
      }
    })();
    return true;
  });

  // --- Storage Change Listener for Live Floating Badge ---
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    getStorage([
      'isRunning',
      'completedCount',
      'totalSurveys',
      'currentSurveyTitle',
      'statusMessage',
      'lastError'
    ]).then((st) => {
      renderBadge(st);
      if (isDashboardPage()) enhanceDashboardUI();
    });
  });

  // --- Auto-Resume on Page Load ---
  (async () => {
    const state = await getStorage([
      'isRunning',
      'completedCount',
      'totalSurveys',
      'currentSurveyTitle',
      'statusMessage',
      'lastError',
      'skippedKeys'
    ]);

    if (isDashboardPage()) {
      await enhanceDashboardUI();
    }

    if (state.isRunning) {
      renderBadge(state);
      await runBatchStep();
    } else if (isDashboardPage()) {
      // Passively sync table stats when user opens the dashboard
      const parsed = parseDashboardSurveys(state.skippedKeys);
      if (parsed.found) {
        await setStorage({
          totalSurveys: parsed.total,
          completedCount: parsed.completed,
          pendingCount: parsed.pending.length
        });
      }
    }
  })();
})();
