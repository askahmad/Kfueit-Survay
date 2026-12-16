const feedbackForm = document.getElementById('feedbackForm');
const senderNameInput = document.getElementById('senderName');
const senderMessageInput = document.getElementById('senderMessage');
const formStatus = document.getElementById('formStatus');
const sendBtn = document.getElementById('sendBtn');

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
    const existing = await chrome.storage.local.get(['studentMessages']);
    const list = Array.isArray(existing.studentMessages) ? existing.studentMessages : [];
    list.push({
      name,
      message,
      createdAt: new Date().toISOString()
    });
    await chrome.storage.local.set({ studentMessages: list });

    senderMessageInput.value = '';
    senderNameInput.value = '';
    formStatus.textContent = 'Thanks for your kind words!';
    formStatus.className = 'form-status';
  } catch (err) {
    formStatus.textContent = 'Could not save message.';
    formStatus.className = 'form-status error';
  } finally {
    sendBtn.disabled = false;
  }
});
