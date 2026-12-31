(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const views = ['studio', 'reader', 'guide'];
  const tabs = document.querySelectorAll('[data-tab]');
  let noticeTimer;
  function notice(message) {
    $('notice').textContent = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => $('notice').textContent = '', 4000);
  }
  function view(name) {
    stopCamera();
    for (const id of views) $(id).hidden = id !== name;
    document.querySelectorAll('[data-view]').forEach(button =>
      button.setAttribute('aria-pressed', button.dataset.view === name));
    for (const id of ['preview','result']) if ($(id).closest('section[hidden]')) $(id).removeAttribute('srcdoc');
    if (name === 'studio') {
      if (location.hash === '#reader' || location.hash.startsWith('#q1.')) history.replaceState(null, '', location.pathname);
      renderPreview();
    }
    if (name === 'reader' && received) renderReceived();
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-view]').forEach(button => button.onclick = () => view(button.dataset.view));

  FWColors.mountPicker(document.querySelector('header'), document.body, document.documentElement);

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

  let active = 'design';
  let draft = { text: '', html: '', css: '', js: '' };
  const tips = {
    html: 'Write the page content here. CSS and JS are added when you export.',
    css: 'Style your page here. Try changing the background or font size.',
    js: 'This runs after your HTML. Choose run JS to try it.',
    text: 'A separate note. Every character counts, including spaces and line breaks.'
  };
  const face = '<svg width="64" viewBox="0 0 8 8" aria-label="Smiley"><path fill="currentColor" d="M1 0h2v3H1zm4 0h2v3H5zM0 4h1v1h1v1h4V5h1V4h1v2H7v1H6v1H2V7H1V6H0z"/></svg>\n';
  function design() {
    const lines = $('smile').checked ? face : '';
    const size = $('size').value;
    draft.html = lines + `<h1>${escape($('heading').value)}</h1>\n<p>${escape($('message').value).replaceAll('\n','<br>')}</p>`;
    draft.css = `body {
  background: ${$('bg').value};
  color: ${$('fg').value};
  font: 16px/1.4 ${$('font').value};
  text-align: ${$('align').value};
  padding: 8%;
  overflow-wrap: anywhere;
}
h1 { font-size: ${size}px }`;
  }
  const page = () => (draft.css ? '<style>' + draft.css + '</style>\n' : '') + draft.html +
    (draft.js ? '\n<script>' + draft.js.replace(/<\/script/gi, '<\\/script') + '</script>' : '');
  const isText = () => active === 'text';
  const content = () => isText() ? draft.text : page();
  const standalone = () => isText() ? draft.text :
    (/^\s*<!doctype/i.test(draft.html) ? '' : '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n') + page();
  function renderPreview(run = false) {
    $('run').hidden = isText() || !/<script\b|\son\w+\s*=/i.test(page());
    $('run').textContent = run ? 'stop JS' : 'run JS';
    $('previewNote').textContent = $('run').hidden ? '' :
      run ? 'JavaScript is running. Editing stops it.' : 'Scripts paused. Only run code you trust.';
    render($('preview'), content(), isText(), run);
  }
  $('run').onclick = () => renderPreview($('run').textContent === 'run JS');
  const { publicReader } = QRWeb;
  const defaultFormat = window.CompressionStream && QRWeb.reader.startsWith('https:') && location.protocol !== 'file:' ? 'link' : 'auto';
  let websiteFormat = defaultFormat;
  let noteFormat = defaultFormat === 'link' ? 'link' : 'raw';
  $('format').value = websiteFormat;
  function tab(next) {
    const wasText = isText();
    if (next === 'design' && (draft.html !== generated.html || draft.css !== generated.css)) {
      if (!confirm('Use the visual design again? This replaces your custom HTML and CSS. Save a copy first if you need it.')) return;
      design();
    }
    active = next;
    for (const button of tabs) button.setAttribute('aria-pressed', button.dataset.tab === next);
    $('design').hidden = next !== 'design';
    $('source').hidden = next === 'design';
    $('code').value = draft[next] || '';
    $('codeLabel').textContent = next === 'text' ? 'Plain text' : next.toUpperCase();
    $('tip').textContent = tips[next] || '';
    $('copySource').textContent = isText() ? 'copy text' : 'copy HTML';
    $('saveSource').textContent = isText() ? 'save text' : 'save HTML';
    $('restore').hidden = isText();
    if (wasText !== isText()) {
      if (wasText) noteFormat = $('format').value;
      else websiteFormat = $('format').value;
      $('format').querySelector('[value=raw]').hidden = !isText();
      $('format').value = isText() ? noteFormat : websiteFormat;
    }
    update();
  }
  for (const button of tabs) button.onclick = () => tab(button.dataset.tab);
  let generated = {};
  function applyDesign() {
    design();
    generated = { html: draft.html, css: draft.css };
    update();
  }
  // Keep partial typing out of the live page until the value is usable.
  for (const key of ['size', 'fg', 'bg']) {
    const control = $(key);
    const field = $(key + 'Value');
    control.oninput = () => {
      field.value = control.value;
      field.removeAttribute('aria-invalid');
    };
    field.oninput = event => {
      if (!field.validity.valid) {
        field.setAttribute('aria-invalid', 'true');
        event.stopPropagation();
        return;
      }
      field.removeAttribute('aria-invalid');
      control.value = key === 'size' ? field.value : '#' + field.value.replace(/^#/, '');
    };
    field.onblur = () => {
      if (!field.validity.valid) notice(key === 'size' ? 'Enter a whole number from 16 to 64.' : 'Use six hex digits, like #00ff00.');
      field.value = control.value;
      field.removeAttribute('aria-invalid');
    };
  }
  $('design').oninput = applyDesign;
  $('code').oninput = () => { draft[active] = $('code').value; update(); };
  function example() {
    for (const input of $('design').querySelectorAll('input,textarea,select')) {
      if (input.type === 'checkbox') input.checked = input.defaultChecked;
      else if (input.tagName === 'SELECT') input.selectedIndex = 0;
      else input.value = input.defaultValue;
    }
    draft.js = `const title = document.querySelector('h1')\nif (title.textContent === 'Hello, paper!') title.textContent = 'Hello, human!'`;
    applyDesign();
    tab('design');
  }
  $('restore').onclick = () => { if (confirm('Replace this page with the example?')) example(); };
  $('blank').onclick = () => {
    if (content() && !confirm(isText() ? 'Clear this note?' : 'Clear the HTML, CSS and JS?')) return;
    if (isText()) draft.text = '';
    else Object.assign(draft, { html:'', css:'', js:'' });
    tab(isText() ? 'text' : 'html');
    $('code').focus();
  };
  function load(data) {
    if ((data.isText ? draft.text : page()) && !confirm('Replace the current ' + (data.isText ? 'note' : 'page') + ' in the studio?')) return;
    if (data.isText) draft.text = data.value;
    else Object.assign(draft, { html:data.value, css:'', js:'' });
    tab(data.isText ? 'text' : 'html');
    if (!data.isText) $('tip').textContent = 'Opened as one file. You can also add styles and scripts in CSS and JS.';
    view('studio');
  }
  $('openFile').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file) return;
    if (file.size > 65536) return notice('Choose a file under 64 KiB.');
    load({ value: await file.text(), isText: /\.txt$/i.test(file.name) });
  };

  let current, timer, revision = 0;
  const actions = ['png','svg','print','test','enlarge'];
  const descriptions = {
    packed: 'Scan inside a saved qr(web) reader. No web address or connection needed.',
    link: 'Online, use your phone’s Camera. In airplane mode, open the saved qr(web) reader and tap “start camera.”',
    raw: 'No link needed. Scan the words with the reader or a text-capable scanner.',
    data: 'iPhone Camera may ignore data URLs. Try a reader link or scan inside the reader.'
  };
  function update() {
    clearTimeout(timer);
    const id = ++revision;
    current = null;
    document.querySelector('[data-sample=mine]').disabled = true;
    for (const key of [...actions, 'copyQR']) $(key).disabled = true;
    $('payload').value = '';
    $('sourceSize').textContent = '';
    $('symbol').replaceChildren();
    $('details').textContent = 'Measuring…';
    $('percent').textContent = '';
    $('usage').value = 0;
    const format = $('format').value;
    $('copyQR').textContent = format === 'raw' ? 'copy note' : format === 'link' ? 'copy reader link' : format === 'packed' ? 'copy code' : 'copy data URL';
    $('compat').textContent = format === 'link' && QRWeb.reader.startsWith('http:')
      ? 'Local test link only. Use the reader to scan it on another device.' : descriptions[format] || descriptions.data;
    renderPreview();
    timer = setTimeout(async () => {
      const source = content();
      const level = $('level').value;
      const max = QRWeb.limits[level];
      try {
        if (!source.trim()) throw new Error('Add something to make a code.');
        const [payload, kind] = await QRWeb.encode(source, format, isText());
        if (id !== revision) return;
        const bytes = QRWeb.size(payload);
        $('payload').value = payload;
        $('copyQR').disabled = false;
        $('sourceSize').textContent = QRWeb.size(source) + ' source bytes';
        $('usage').max = max;
        $('usage').value = bytes;
        const percent = bytes / max * 100;
        $('percent').textContent = percent.toFixed(1) + '%';
        $('details').textContent = `${bytes} / ${max} bytes · ${kind}`;
        if (bytes > max) {
          $('symbol').textContent = `${bytes - max} bytes over. Try a shorter page, packed format or lower correction.`;
          return;
        }
        const symbol = QRWeb.symbol(payload, level);
        current = { ...symbol, payload, source };
        document.querySelector('[data-sample=mine]').disabled = false;
        $('symbol').replaceChildren(symbol.canvas);
        for (const key of actions) $(key).disabled = false;
      } catch (error) {
        if (id === revision) $('details').textContent = error.message || 'Couldn’t make this code.';
      }
    }, 160);
  }
  $('format').onchange = $('level').onchange = update;

  function download(blob, extension) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'qrweb.' + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      notice('Copied.');
    } catch {
      prompt('Select and copy the contents', value);
    }
  }
  $('copyQR').onclick = () => copy($('payload').value);
  $('copySource').onclick = () => copy(standalone());
  $('saveSource').onclick = () => download(new Blob([standalone()], {type:isText() ? 'text/plain' : 'text/html'}), isText() ? 'txt' : 'html');
  $('png').onclick = () => current.canvas.toBlob(blob => download(blob, 'png'));
  $('svg').onclick = () => download(new Blob([current.svg], {type:'image/svg+xml'}), 'svg');
  $('print').onclick = () => window.print();
  $('test').onclick = async () => {
    const original = current;
    try {
      const { canvas } = original;
      const value = QRWeb.scan(canvas, canvas.width, canvas.height);
      if (value !== original.payload || (await QRWeb.decode(value)).value !== original.source) throw new Error();
      if (current === original) notice('Image decoded here. Test the link on your phone too.');
    } catch {
      notice('Couldn’t verify this image. Try a shorter message or a different format.');
    }
  };

  // Show one symbol at a time. Keep the tests separate from the user's draft.
  const scanView = $('scanView');
  const samples = scanView.querySelectorAll('[data-sample]');
  let displayed;
  function fitCode() {
    if (!displayed || !scanView.open) return;
    const box = $('bigCode');
    const pixels = Math.min(box.clientWidth, box.clientHeight) * devicePixelRatio;
    const step = Math.max(1, Math.floor(pixels / displayed.total));
    displayed.canvas.style.width = step * displayed.total / devicePixelRatio + 'px';
  }
  new ResizeObserver(fitCode).observe($('bigCode'));
  const note = 'You just opened a message from inside a QR code.';
  const shortLink = window.CompressionStream
    ? QRWeb.encode(note, 'packed', true).then(([fragment]) => publicReader + fragment).catch(() => null)
    : null;
  let scanRequest = 0;
  async function showCode(sample) {
    const request = ++scanRequest;
    const mine = sample === 'mine';
    const link = sample === 'tiny' ? await shortLink : publicReader;
    if (request !== scanRequest) return;
    if (!link) {
      $('scanHelp').textContent = 'This browser cannot compress the example. Try a newer browser.';
      return;
    }
    const symbol = mine ? current : QRWeb.symbol(link, 'M');
    if (!symbol) return;
    // Draw a separate copy so closing the dialog leaves the preview untouched.
    const canvas = symbol.canvas.cloneNode();
    canvas.getContext('2d').drawImage(symbol.canvas, 0, 0);
    displayed = { canvas, total: symbol.total };
    $('bigCode').replaceChildren(canvas);
    $('scanTitle').textContent = mine ? 'Your code' : 'Camera test';
    for (const button of samples) {
      button.disabled = button.dataset.sample === 'mine' && !current;
      button.setAttribute('aria-pressed', button.dataset.sample === sample);
    }
    $('scanHelp').textContent = mine
      ? $('compat').textContent
      : sample === 'home'
        ? 'Point your phone at this screen. Look for qr.funweb.dev. If nothing appears, try Scan Code in Control Center.'
        : 'Tap the link while online. It should show “' + note + '”';
    if (!scanView.open) scanView.showModal();
    fitCode();
  }
  $('enlarge').onclick = () => showCode('mine');
  $('checkCamera').onclick = () => showCode('home');
  for (const button of samples) button.onclick = () => showCode(button.dataset.sample);
  $('closeScan').onclick = () => scanView.close();
  scanView.onclose = () => {
    scanRequest++;
    displayed = null;
    $('bigCode').replaceChildren();
    if (location.hash === '#check') history.replaceState(null, '', location.pathname);
  };

  let received, readId = 0;
  function renderReceived(run = false) {
    $('execute').textContent = run ? 'stop JS' : 'run JS';
    $('warning').textContent = run ? 'Scripts running. Never enter passwords here.' :
      'Scripts are off. Only run code you trust. Never enter passwords here.';
    render($('result'), received.value, received.isText, run);
  }
  function clearReader() {
    readId++;
    received = null;
    $('result').removeAttribute('srcdoc');
    $('result').hidden = $('received').hidden = $('decoded').hidden = true;
    $('decoded').textContent = '';
    $('inspect').textContent = 'view source';
    $('readStatus').textContent = '';
  }
  async function read(value) {
    stopCamera();
    clearReader();
    const id = readId;
    $('paste').value = value;
    try {
      const data = await QRWeb.decode(value);
      if (id !== readId) return;
      received = data;
      $('decoded').textContent = data.value;
      $('readStatus').textContent = (data.isText ? 'Plain text' : 'HTML page') + ' · ' + QRWeb.size(data.value) + ' bytes';
      $('result').hidden = $('received').hidden = false;
      $('execute').hidden = $('warning').hidden = data.isText;
      renderReceived();
      if (matchMedia('(max-width:760px)').matches) $('readStatus').scrollIntoView();
    } catch {
      if (id === readId) $('readStatus').textContent = 'Can’t read this code. Check the full text or try another scan.';
    }
  }
  $('paste').oninput = clearReader;
  $('read').onclick = () => read($('paste').value);
  $('paste').addEventListener('focus', stopCamera);
  $('inspect').onclick = () => {
    $('decoded').hidden = !$('decoded').hidden;
    $('inspect').textContent = $('decoded').hidden ? 'view source' : 'hide source';
  };
  $('execute').onclick = () => renderReceived($('execute').textContent === 'run JS');
  $('edit').onclick = () => load(received);
  $('image').onclick = () => { stopCamera(); $('photo').click(); };
  $('photo').onchange = async () => {
    const file = $('photo').files[0];
    $('photo').value = '';
    if (!file) return;
    clearReader();
    const id = readId;
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
      await img.decode();
      if (id !== readId) return;
      const value = QRWeb.scan(img, img.naturalWidth, img.naturalHeight);
      if (!value) throw new Error();
      await read(value);
    } catch {
      $('readStatus').textContent = 'No readable code. Try a closer photo with all four corners visible.';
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
    clearReader();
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
          if (value) return read(value);
        }
        setTimeout(frame, 180);
      }
      frame();
    } catch {
      if (id !== scanId) return;
      stopCamera();
      $('readStatus').textContent = 'Camera unavailable. Allow camera access over HTTPS or open a photo instead.';
    }
  };
  window.addEventListener('pagehide', stopCamera);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
  function openFragment() {
    if (location.hash === '#check') {
      view('studio');
      return showCode('home');
    }
    if (location.hash === '#reader') return view('reader');
    if (!location.hash.startsWith('#q1.')) return;
    view('reader');
    read(location.href);
  }
  window.addEventListener('hashchange', openFragment);
  example();
  if (!location.hash && !navigator.onLine && location.protocol !== 'file:') view('reader');
  else openFragment();

  function offlineStatus(label, detail) {
    $('offline').textContent = label;
    $('readerOffline').textContent = detail;
  }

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
      $('recheck').disabled = false;
      if (!ok) {
        offlineStatus('offline copy unverified', 'Couldn’t verify this copy. Reconnect and check again before closing this tab.');
        return;
      }
      const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
      const where = installed ? 'this app' : 'this browser';
      offlineStatus('offline ready', 'offline ready in ' + where + ' · ' + location.host + location.pathname);
    }
    $('recheck').disabled = true;
    channel.port1.onmessage = event => finish(event.data === true);
    try {
      if (worker?.scriptURL === new URL('./sw.js', location.href).href) worker.postMessage('check-reader', [channel.port2]);
      else navigator.serviceWorker.register('./sw.js').catch(() => finish(false));
    } catch { finish(false); }
  }

  if (location.protocol === 'file:') {
    $('portable').hidden = true;
    $('offlineHelp').hidden = true;
    offlineStatus('offline studio · reader links open qr.funweb.dev', 'Offline file · open a QR image or paste its contents.');
  } else if ('serviceWorker' in navigator) {
    // An existing controller can verify its copy even if registration
    // updates are unavailable in airplane mode.
    navigator.serviceWorker.addEventListener('controllerchange', checkReader);
    window.addEventListener('online', checkReader);
    window.addEventListener('pageshow', event => { if (event.persisted) checkReader(); });
    $('recheck').onclick = checkReader;
    checkReader();
  } else {
    $('recheck').hidden = true;
    offlineStatus('offline caching unavailable', 'This browser can’t save an offline copy. Keep this tab open to scan.');
  }
})();
