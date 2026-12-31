// Shared by the studio, standalone scanner and full-page viewer.
const QRReader = (() => {
  'use strict';
  const escape = str => str.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  // The sandbox never grants same-origin access. Keep untrusted scans inert
  // until an explicit request to run, including redirects and external assets.
  function render(frame, value, isText, run) {
    const policy = `default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; script-src ${run ? "'unsafe-inline'" : "'none'"}`;
    const doc = document.implementation.createHTMLDocument('');
    doc.documentElement.innerHTML = isText ? '<pre style="white-space:pre-wrap;overflow-wrap:anywhere">' + escape(value) + '</pre>' : value;
    doc.querySelectorAll('meta,base,iframe,object,embed,link,frame').forEach(el => el.remove());
    if (!run) {
      doc.querySelectorAll('script,animate,set').forEach(el => el.remove());
      doc.querySelectorAll('a,area').forEach(el => {
        el.removeAttribute('href');
        el.removeAttribute('xlink:href');
      });
    }
    frame.setAttribute('sandbox', run ? 'allow-scripts' : '');
    frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${policy}">` + doc.documentElement.outerHTML;
  }

  function connectScanner({ beforeRead, onCode, onError }) {
    const $ = id => document.getElementById(id);
    $('image').onclick = () => { stopCamera(); $('photo').click(); };
    $('photo').onchange = async () => {
      const file = $('photo').files[0];
      $('photo').value = '';
      if (!file) return;
      stopCamera();
      beforeRead();
      const id = scanId;
      const img = new Image();
      img.src = URL.createObjectURL(file);
      try {
        await img.decode();
        if (id !== scanId) return;
        const value = QRWeb.scan(img, img.naturalWidth, img.naturalHeight);
        if (!value) throw new Error();
        await onCode(value);
      } catch {
        if (id === scanId) onError('No readable code. Try a closer photo with all four corners visible.');
      } finally { URL.revokeObjectURL(img.src); }
    };

    const camera = $('camera');
    let scanning = false, scanId = 0;
    function stopCamera() {
      scanId++;
      scanning = false;
      camera.srcObject?.getTracks().forEach(track => track.stop());
      camera.srcObject = null;
      camera.hidden = true;
      $('scan').textContent = 'start camera';
    }
    $('scan').onclick = async () => {
      if (scanning) return stopCamera();
      beforeRead();
      const id = ++scanId;
      scanning = true;
      $('scan').textContent = 'stop camera';
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal:'environment' }, width:{ideal:1280}, height:{ideal:960} }
        });
        if (id !== scanId) return stream.getTracks().forEach(track => track.stop());
        camera.srcObject = stream;
        camera.hidden = false;
        await camera.play();
        function frame() {
          if (scanId !== id) return;
          if (camera.readyState >= 2) {
            const value = QRWeb.scan(camera, camera.videoWidth, camera.videoHeight);
            if (value) return onCode(value);
          }
          setTimeout(frame, 180);
        }
        frame();
      } catch {
        if (id !== scanId) return;
        stopCamera();
        onError('Camera unavailable. Allow camera access over HTTPS or open a photo instead.');
      }
    };
    window.addEventListener('pagehide', stopCamera);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
    return stopCamera;
  }

  function checkOffline(offlineStatus, recheck, scanner = false) {
    const scriptURL = new URL(scanner ? '../sw.js' : './sw.js', location.href).href;
    let checkId = 0;
    function checkReader() {
      const id = ++checkId;
      const worker = navigator.serviceWorker.controller;
      const channel = new MessageChannel();
      const timer = setTimeout(() => finish(false), 15000);
      offlineStatus('checking offline copy…', 'Checking this reader’s saved files…');
      function finish(ok) {
        clearTimeout(timer);
        channel.port1.close();
        if (id !== checkId) return;
        if (recheck) recheck.disabled = false;
        if (!ok) {
          offlineStatus('offline copy unverified', 'Couldn’t verify this copy. Reconnect and check again before closing this tab.');
          return;
        }
        const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
        const where = installed ? 'this app' : 'this browser';
        offlineStatus('offline ready', 'offline ready in ' + where + ' · ' + location.host + location.pathname);
      }
      if (recheck) recheck.disabled = true;
      channel.port1.onmessage = event => finish(event.data === true);
      try {
        if (worker?.scriptURL === scriptURL) worker.postMessage(scanner ? 'check-scanner' : 'check-reader', [channel.port2]);
        else navigator.serviceWorker.register(scriptURL).catch(() => finish(false));
      } catch { finish(false); }
    }

    // An existing controller can verify its copy even if registration
    // updates are unavailable in airplane mode.
    navigator.serviceWorker.addEventListener('controllerchange', checkReader);
    window.addEventListener('online', checkReader);
    window.addEventListener('pageshow', event => { if (event.persisted) checkReader(); });
    if (recheck) recheck.onclick = checkReader;
    checkReader();
  }

  return { escape, render, connectScanner, checkOffline };
})();
