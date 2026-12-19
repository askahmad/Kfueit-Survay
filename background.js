const DASHBOARD_URL = 'https://my.kfueit.edu.pk/dashboard/student/surveys/links';

const DEFAULT_STATE = {
  isRunning: false,
  ratingMode: 'random',
  commentMode: 'smart',
  customComment: '',
  autoSubmit: true,
  submitDelayMs: 2000,
  completedCount: 0,
  totalSurveys: 0,
  pendingCount: 0,
  currentSurveyTitle: '',
  retryCount: 0,
  lastAttemptedKey: '',
  maxRetries: 2,
  skippedKeys: [],
  batchStartTime: 0,
  lastRunSummary: '',
  showOnboardingTip: false,
  statusMessage: 'Ready',
  lastError: null
};

chrome.runtime.onInstalled.addListener(async (details) => {
  const existing = await chrome.storage.local.get(Object.keys(DEFAULT_STATE));
  const merged = { ...DEFAULT_STATE, ...existing };
  // Never auto-resume a stale batch run after extension install/reload
  merged.isRunning = false;
  if (details.reason === 'install') {
    merged.showOnboardingTip = true;
  }
  await chrome.storage.local.set(merged);
  updateActionBadge(merged);

  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  chrome.storage.local.get(Object.keys(DEFAULT_STATE), (state) => {
    updateActionBadge(state);
  });
});

function updateActionBadge(state) {
  if (state.lastError) {
    chrome.action.setBadgeText({ text: 'ERR' });
    chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    return;
  }

  if (state.isRunning) {
    const text = state.totalSurveys > 0
      ? `${state.completedCount}/${state.totalSurveys}`
      : 'RUN';
    chrome.action.setBadgeText({ text });
    chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    return;
  }

  if (state.totalSurveys > 0 && state.pendingCount === 0) {
    chrome.action.setBadgeText({ text: 'DONE' });
    chrome.action.setBadgeBackgroundColor({ color: '#059669' });
    return;
  }

  if (state.showOnboardingTip) {
    chrome.action.setBadgeText({ text: 'TIP' });
    chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    return;
  }

  chrome.action.setBadgeText({ text: '' });
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

async function sendToTabWithFallback(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (err) {
    // Content script may not be injected yet if the tab was open before extension install
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });
    return await chrome.tabs.sendMessage(tabId, message);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case 'GET_STATE': {
          const state = await chrome.storage.local.get(Object.keys(DEFAULT_STATE));
          const tab = await getActiveTab();
          const url = tab?.url || '';
          let pageContext = 'other';
          if (url.includes('/dashboard/student/surveys/links')) {
            pageContext = 'dashboard';
          } else if (url.includes('survey.kfueit.edu.pk/') || url.includes('/survey/')) {
            pageContext = 'survey';
          } else if (url.includes('.kfueit.edu.pk/')) {
            pageContext = 'portal';
          }
          sendResponse({ ok: true, state: { ...DEFAULT_STATE, ...state }, pageContext });
          break;
        }

        case 'CLEAR_ERROR': {
          await chrome.storage.local.set({ lastError: null, statusMessage: 'Ready' });
          sendResponse({ ok: true });
          break;
        }

        case 'STOP_AUTOMATION': {
          await chrome.storage.local.set({
            isRunning: false,
            retryCount: 0,
            lastAttemptedKey: '',
            statusMessage: 'Automation stopped by user.'
          });
          const tab = await getActiveTab();
          if (tab && tab.url && tab.url.includes('.kfueit.edu.pk/')) {
            chrome.tabs.sendMessage(tab.id, { type: 'AUTOMATION_STOPPED' }).catch(() => {});
          }
          sendResponse({ ok: true });
          break;
        }

        case 'START_BATCH': {
          const tab = await getActiveTab();
          if (!tab) {
            sendResponse({ ok: false, error: 'No active tab found.' });
            return;
          }

          await chrome.storage.local.set({
            isRunning: true,
            completedCount: 0,
            retryCount: 0,
            lastAttemptedKey: '',
            lastError: null,
            currentSurveyTitle: '',
            batchStartTime: Date.now(),
            statusMessage: 'Starting batch automation...'
          });

          if (!tab.url || !tab.url.includes('/dashboard/student/surveys/links')) {
            await chrome.tabs.update(tab.id, { url: DASHBOARD_URL });
            sendResponse({ ok: true, navigated: true });
            return;
          }

          const res = await sendToTabWithFallback(tab.id, { type: 'RUN_BATCH_STEP' });
          sendResponse({ ok: true, result: res });
          break;
        }

        case 'FILL_SINGLE': {
          const tab = await getActiveTab();
          if (!tab || !tab.url || !tab.url.includes('.kfueit.edu.pk/')) {
            sendResponse({
              ok: false,
              error: 'Please open a survey page on kfueit.edu.pk first.'
            });
            return;
          }

          await chrome.storage.local.set({
            lastError: null,
            statusMessage: 'Filling current survey...'
          });

          const res = await sendToTabWithFallback(tab.id, { type: 'FILL_CURRENT_SURVEY' });
          sendResponse({ ok: true, result: res });
          break;
        }

        case 'OPEN_DASHBOARD': {
          const tab = await getActiveTab();
          if (tab) {
            await chrome.tabs.update(tab.id, { url: DASHBOARD_URL });
          } else {
            await chrome.tabs.create({ url: DASHBOARD_URL });
          }
          sendResponse({ ok: true });
          break;
        }

        default:
          sendResponse({ ok: false, error: `Unknown message type: ${message.type}` });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();

  return true;
});
