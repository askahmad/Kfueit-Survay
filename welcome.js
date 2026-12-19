const STORE_URL = 'https://chromewebstore.google.com/detail/kfueit-survey-auto-comple/ooibkphkdfmiebpbllnijjggncblohnk';
const FEEDBACK_ENDPOINT = 'https://formsubmit.co/ajax/ahmadkha8143@gmail.com';

const feedbackForm = document.getElementById('feedbackForm');
const senderNameInput = document.getElementById('senderName');
const senderMessageInput = document.getElementById('senderMessage');
const formStatus = document.getElementById('formStatus');
const sendBtn = document.getElementById('sendBtn');
const shareBtn = document.getElementById('shareBtn');

shareBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(STORE_URL);
    const original = shareBtn.textContent;
    shareBtn.textContent = 'Link Copied!';
    setTimeout(() => {
      shareBtn.textContent = original;
    }, 2000);
  } catch {
    window.open(STORE_URL, '_blank', 'noopener,noreferrer');
  }
});

feedbackForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const message = senderMessageInput.value.trim();
  const name = senderNameInput.value.trim() || 'Anonymous Student';

  if (!message) {
    formStatus.textContent = 'Please write a short message first.';
    formStatus.className = 'form-status error';
    senderMessageInput.focus();
    return;
  }

  sendBtn.disabled = true;
  try {
    if (FEEDBACK_ENDPOINT) {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name,
          message,
          _subject: 'New Review — KFUEIT Survey Auto-Completer',
          _captcha: 'false',
          source: 'kfueit-survey-auto-completer'
        })
      });
      if (!res.ok) throw new Error('Network error');
    } else {
      const existing = await chrome.storage.local.get(['studentMessages']);
      const list = Array.isArray(existing.studentMessages) ? existing.studentMessages : [];
      list.push({ name, message, createdAt: new Date().toISOString() });
      await chrome.storage.local.set({ studentMessages: list });
    }

    senderMessageInput.value = '';
    senderNameInput.value = '';
    formStatus.textContent = 'Thanks for your kind words!';
    formStatus.className = 'form-status';
  } catch {
    formStatus.textContent = 'Could not send message. Please try again.';
    formStatus.className = 'form-status error';
  } finally {
    sendBtn.disabled = false;
  }
});
