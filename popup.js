const statusPill = document.getElementById('statusPill');
const contextBanner = document.getElementById('contextBanner');
const contextText = document.getElementById('contextText');
const progressCount = document.getElementById('progressCount');
const progressBar = document.getElementById('progressBar');
const statusText = document.getElementById('statusText');
const historyText = document.getElementById('historyText');
const errorBox = document.getElementById('errorBox');
const errorText = document.getElementById('errorText');
const clearErrorBtn = document.getElementById('clearErrorBtn');

const ratingInputs = Array.from(document.querySelectorAll('input[name="ratingMode"]'));
const commentInputs = Array.from(document.querySelectorAll('input[name="commentMode"]'));
const customCommentWrap = document.getElementById('customCommentWrap');
const customCommentInput = document.getElementById('customCommentInput');

const submitDelaySlider = document.getElementById('submitDelay');
const delayValue = document.getElementById('delayValue');
const autoSubmitToggle = document.getElementById('autoSubmitToggle');

const fillSingleBtn = document.getElementById('fillSingleBtn');
const startBatchBtn = document.getElementById('startBatchBtn');
const stopBtn = document.getElementById('stopBtn');
const openDashboardBtn = document.getElementById('openDashboardBtn');

function renderContextBanner(pageContext, state) {
  contextBanner.className = 'context-banner';
  if (pageContext === 'dashboard') {
    contextBanner.classList.add('context-dashboard');
    const pending = Number(state.pendingCount) || 0;
    contextText.textContent = state.totalSurveys > 0
      ? `Dashboard • ${pending} pending survey${pending === 1 ? '' : 's'}`
      : 'Survey Dashboard detected';
    openDashboardBtn.classList.add('hidden');
  } else if (pageContext === 'survey') {
    contextBanner.classList.add('context-survey');
    contextText.textContent = 'Survey form detected — ready to fill';
    openDashboardBtn.classList.remove('hidden');
  } else if (pageContext === 'portal') {
    contextBanner.classList.add('context-other');
    contextText.textContent = 'KFUEIT Portal detected';
    openDashboardBtn.classList.remove('hidden');
  } else {
    contextBanner.classList.add('context-other');
    contextText.textContent = 'Open KFUEIT portal to start';
    openDashboardBtn.classList.remove('hidden');
  }
}

function renderState(state, pageContext = 'other') {
  if (!state) return;

  renderContextBanner(pageContext, state);

  // Rating mode
  const ratingMode = state.ratingMode || 'random';
  ratingInputs.forEach((input) => {
    input.checked = input.value === ratingMode;
  });

  // Comment mode & custom text
  const commentMode = state.commentMode || 'smart';
  commentInputs.forEach((input) => {
    input.checked = input.value === commentMode;
  });
  customCommentWrap.classList.toggle('hidden', commentMode !== 'custom');
  if (document.activeElement !== customCommentInput) {
    customCommentInput.value = state.customComment || '';
  }

  // Delay & autoSubmit
  const delayMs = Number(state.submitDelayMs) || 2000;
  submitDelaySlider.value = String(delayMs);
  delayValue.textContent = `${(delayMs / 1000).toFixed(2).replace(/\.00$/, '.0')}s`;
  autoSubmitToggle.checked = state.autoSubmit !== false;

  // Progress
  const total = Number(state.totalSurveys) || 0;
  const completed = Number(state.completedCount) || 0;
  progressCount.textContent = `${completed} / ${total}`;
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  progressBar.style.width = `${pct}%`;

  // Status pill & message
  if (state.lastError) {
    statusPill.textContent = 'Error';
    statusPill.className = 'pill pill-error';
    errorText.textContent = state.lastError;
    errorBox.classList.remove('hidden');
  } else {
    errorBox.classList.add('hidden');
    if (state.isRunning) {
      statusPill.textContent = 'Running';
      statusPill.className = 'pill pill-running';
    } else if (total > 0 && state.pendingCount === 0) {
      statusPill.textContent = 'Done';
      statusPill.className = 'pill pill-running';
    } else {
      statusPill.textContent = 'Ready';
      statusPill.className = 'pill pill-idle';
    }
  }

  statusText.textContent = state.statusMessage || 'Ready';
  if (state.lastRunSummary) {
    historyText.textContent = state.lastRunSummary;
    historyText.classList.remove('hidden');
  } else {
    historyText.classList.add('hidden');
  }

  // Buttons
  const running = Boolean(state.isRunning);
  fillSingleBtn.disabled = running;
  startBatchBtn.disabled = running;
  stopBtn.classList.toggle('hidden', !running);
}

async function loadState() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  if (res?.ok) {
    if (res.state?.showOnboardingTip) {
      chrome.storage.local.set({ showOnboardingTip: false });
    }
    renderState(res.state, res.pageContext);
  }
}

ratingInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (input.checked) {
      chrome.storage.local.set({ ratingMode: input.value });
    }
  });
});

commentInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (input.checked) {
      customCommentWrap.classList.toggle('hidden', input.value !== 'custom');
      chrome.storage.local.set({ commentMode: input.value });
    }
  });
});

let commentSaveTimer = null;
customCommentInput.addEventListener('input', () => {
  clearTimeout(commentSaveTimer);
  commentSaveTimer = setTimeout(() => {
    chrome.storage.local.set({ customComment: customCommentInput.value });
  }, 200);
});

submitDelaySlider.addEventListener('input', () => {
  const ms = Number(submitDelaySlider.value);
  delayValue.textContent = `${(ms / 1000).toFixed(2).replace(/\.00$/, '.0')}s`;
});

submitDelaySlider.addEventListener('change', () => {
  chrome.storage.local.set({ submitDelayMs: Number(submitDelaySlider.value) });
});

autoSubmitToggle.addEventListener('change', () => {
  chrome.storage.local.set({ autoSubmit: autoSubmitToggle.checked });
});

clearErrorBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'CLEAR_ERROR' });
  await loadState();
});

fillSingleBtn.addEventListener('click', async () => {
  fillSingleBtn.disabled = true;
  const res = await chrome.runtime.sendMessage({ type: 'FILL_SINGLE' });
  if (!res?.ok) {
    await chrome.storage.local.set({ lastError: res?.error || 'Failed to fill survey.' });
  }
  await loadState();
});

startBatchBtn.addEventListener('click', async () => {
  startBatchBtn.disabled = true;
  const res = await chrome.runtime.sendMessage({ type: 'START_BATCH' });
  if (!res?.ok) {
    await chrome.storage.local.set({
      isRunning: false,
      lastError: res?.error || 'Failed to start batch automation.'
    });
  }
  await loadState();
});

stopBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'STOP_AUTOMATION' });
  await loadState();
});

openDashboardBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' });
  window.close();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local') {
    loadState();
  }
});

loadState();
