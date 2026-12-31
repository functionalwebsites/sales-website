(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let request = 0;
  let lastScan;
  function clear() {
    request++;
    $('error').textContent = '';
  }
  function toggle(button, expanded) {
    $(button).setAttribute('aria-expanded', expanded);
    $($(button).getAttribute('aria-controls')).hidden = !expanded;
  }
  const stopCamera = QRReader.connectScanner({
    beforeRead() {
      clear();
      toggle('install', false);
      toggle('pasteToggle', false);
    },
    onCode: read,
    onError(message) { $('error').textContent = message; }
  });

  function showResult() {
    stopCamera();
    $('scanner').hidden = true;
    showQRPage(lastScan.raw, lastScan.data, () => history.back());
  }
  async function read(raw) {
    stopCamera();
    clear();
    const id = request;
    try {
      const data = await QRWeb.decode(raw);
      if (id !== request) return;
      lastScan = { raw, data };
      $('paste').value = '';
      toggle('pasteToggle', false);
      // Keep local scans out of the address bar and history storage.
      history.pushState({ reading: true }, '', '#page');
      showResult();
    } catch {
      if (id === request) $('error').textContent = 'Can’t read this code. Try a QR Web page, text or an HTML data URL.';
    }
  }
  window.addEventListener('popstate', () => {
    clear();
    if (history.state?.reading && lastScan) return showResult();
    $('viewer').replaceChildren();
    $('viewer').hidden = true;
    $('scanner').hidden = false;
    $('scan').focus();
  });
  if (location.hash === '#page') history.replaceState(null, '', location.pathname);
  $('install').onclick = () => {
    stopCamera();
    toggle('pasteToggle', false);
    toggle('install', $('help').hidden);
  };
  $('pasteToggle').onclick = () => {
    stopCamera();
    toggle('install', false);
    toggle('pasteToggle', $('manual').hidden);
    if (!$('manual').hidden) $('paste').focus();
  };
  $('paste').oninput = clear;
  $('manual').onsubmit = event => {
    event.preventDefault();
    read($('paste').value);
  };
  if ('serviceWorker' in navigator) {
    QRReader.checkOffline(label => $('offline').textContent = label, null, true);
  } else {
    $('offline').textContent = 'offline caching unavailable';
  }
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) $('install').hidden = true;
})();
