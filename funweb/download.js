// The server verifies the token again before releasing the portable Pro archive.
async function downloadPortablePro(button) {
  const status = document.getElementById('portable-download-status');
  const token = typeof getProToken === 'function' ? getProToken() : '';
  if (!token) {
    status.textContent = 'Unlock Pro with your purchase token first.';
    showProTokenModal();
    return;
  }
  button.disabled = true;
  status.textContent = 'Preparing your Pro download…';
  try {
    const response = await fetch('/api/pro-download', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }), cache: 'no-store'
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'The download is unavailable. Please try again.');
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'funweb-pro-local.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    status.textContent = 'Download ready. Unzip it and open START-HERE.txt. Keep a separate ZIP backup of each website and your custom library.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
