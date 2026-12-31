// Scans open locally. Only an explicit new-tab action puts the payload in a
// fragment, which stays out of the HTTP request and works across app storage.
function showQRPage(raw, data, onBack) {
  const viewer = document.getElementById('viewer');
  const bar = document.createElement('nav');
  bar.setAttribute('aria-label', 'Scanned page controls');
  const back = document.createElement(onBack ? 'button' : 'a');
  if (onBack) {
    back.textContent = 'back';
    back.onclick = onBack;
  } else {
    back.textContent = 'scanner';
    back.href = '../scan/';
  }
  bar.append(back);
  const frame = document.createElement('iframe');
  frame.title = data.isText ? 'Scanned text' : 'Scanned page';
  frame.referrerPolicy = 'no-referrer';
  QRReader.render(frame, data.value, data.isText, false);
  if (!data.isText && /<script\b|\son\w+\s*=/i.test(data.value)) {
    const run = document.createElement('button');
    run.textContent = 'run JS';
    let running = false;
    run.onclick = () => {
      if (!running && !confirm('Only run JavaScript from a QR code you trust. Never enter passwords here. Run it?')) return;
      running = !running;
      QRReader.render(frame, data.value, false, running);
      run.textContent = running ? 'stop JS' : 'run JS';
    };
    bar.append(run);
  }
  const link = document.createElement('a');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (/^https?:\/\//i.test(raw.trim()) && !raw.includes('#q1.')) {
    // Ordinary URLs stay visible for inspection until the user follows one.
    try {
      const url = new URL(raw.trim());
      if (!url.username && !url.password) {
        link.href = url.href;
        link.textContent = 'open website';
      }
    } catch { /* Keep malformed URLs as plain text. */ }
  } else if (onBack) {
    link.href = '../view/#' + encodeURIComponent(raw);
    link.textContent = 'open in new tab';
  }
  if (link.hasAttribute('href')) bar.append(link);
  viewer.replaceChildren(bar, frame);
  viewer.hidden = false;
  back.focus();
}

if (!document.getElementById('scanner')) {
  (async () => {
    try {
      const raw = decodeURIComponent(location.hash.slice(1));
      showQRPage(raw, await QRWeb.decode(raw));
    } catch {
      document.querySelector('#viewer p').textContent = 'Incomplete page. Try scanning the code again.';
    }
  })();
}
