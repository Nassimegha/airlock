// Content script for detecting sensitive text pastes on AI chat sites
const SENSITIVE_REGEX = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|\+?[0-9]{8,15})/i;

document.addEventListener('paste', (event: ClipboardEvent) => {
  const pasteText = event.clipboardData?.getData('text') || '';
  if (pasteText && SENSITIVE_REGEX.test(pasteText)) {
    showAirlockToast();
  }
});

function showAirlockToast() {
  const existing = document.getElementById('airlock-toast');
  if (existing) return;

  const toast = document.createElement('div');
  toast.id = 'airlock-toast';
  toast.innerHTML = `
    <div style="position:fixed;bottom:24px;right:24px;z-index:999999;background:#020617;border:1px solid #0284c7;color:#f8fafc;padding:12px 16px;border-radius:8px;font-family:sans-serif;box-shadow:0 10px 25px rgba(0,0,0,0.5);display:flex;align-items:center;gap:12px;font-size:13px;">
      <span>🔒 <strong>Airlock:</strong> this may contain sensitive data — open side panel?</span>
      <button id="airlock-close-toast" style="background:#0369a1;border:none;color:#fff;padding:4px 8px;border-radius:4px;cursor:pointer;font-size:12px;">Dismiss</button>
    </div>
  `;
  document.body.appendChild(toast);

  document.getElementById('airlock-close-toast')?.addEventListener('click', () => {
    toast.remove();
  });

  setTimeout(() => {
    toast.remove();
  }, 7000);
}
