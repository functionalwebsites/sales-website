// The dashboard uses a shadow root. The studio uses its document.
window.FWColors.mountPicker = function (parent, root, host) {
  const palette = document.createElement('button');
  palette.className = 'palette';
  palette.setAttribute('aria-haspopup', 'dialog');
  palette.setAttribute('aria-expanded', 'false');
  palette.setAttribute('aria-label', 'Change text and background colors');
  parent.append(palette);
  const dialog = document.createElement('dialog');
  dialog.className = 'product-colors';
  dialog.setAttribute('aria-label', 'Choose colors');
  dialog.innerHTML = `<div class="picker-panel"></div>
    <div class="color-tools"></div>
    <button data-close aria-label="Close color picker">×</button>`;
  root.append(dialog);
  const panel = dialog.querySelector('.picker-panel');
  const close = dialog.querySelector('[data-close]');
  const picker = FWColors.createPicker(palette, panel, dialog.querySelector('.color-tools'));

  // The trigger is inert behind a modal. Give its entire hit area to the X.
  function positionClose() {
    const rect = palette.getBoundingClientRect();
    const left = Math.max(0, Math.min(rect.left, innerWidth - rect.width));
    const top = Math.max(0, Math.min(rect.top, innerHeight - rect.height));
    Object.assign(close.style, {
      left: left + 'px', top: top + 'px', width: rect.width + 'px', height: rect.height + 'px',
      justifyContent: left < innerWidth / 2 ? 'flex-start' : 'flex-end',
    });
  }
  palette.addEventListener('click', () => {
    const start = picker.capture();
    positionClose();
    host.setAttribute('data-picking', '');
    palette.setAttribute('aria-expanded', 'true');
    dialog.showModal();
    dialog.scrollTop = 0;
    panel.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    picker.expand(start);
    window.addEventListener('resize', positionClose);
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    window.removeEventListener('resize', positionClose);
    host.removeAttribute('data-picking');
    palette.setAttribute('aria-expanded', 'false');
    palette.focus({preventScroll:true});
  });
};
