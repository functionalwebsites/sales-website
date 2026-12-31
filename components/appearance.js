// Apply the saved palette before paint. Keep the chosen colors separate from
// the rendered foreground so changing the paper restores the original hue.
(() => {
  const key = 'fw2027.colors';
  const colors = { black: '#000000', green: '#00ff00', red: '#ff0000', blue: '#0000ff', white: '#ffffff' };
  const root = document.documentElement;
  const channels = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16));
  function luminance(hex) {
    const [r, g, b] = channels(hex).map(value => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  }

  function readable(ink, paper, minimum) {
    const bg = luminance(paper);
    const contrast = hex => {
      const fg = luminance(hex);
      return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
    };
    if (contrast(ink) >= minimum) return ink;
    const end = contrast(colors.black) > contrast(colors.white) ? 0 : 255;
    const rgb = channels(ink);
    for (let step = 1; step <= 100; step++) {
      const hex = '#' + rgb.map(c => Math.round(c + (end - c) * step / 100).toString(16).padStart(2, '0')).join('');
      if (contrast(hex) >= minimum) return hex;
    }
  }

  let choice = { text: 'black', background: 'white' };
  function apply() {
    const paper = colors[choice.background];
    const ink = colors[choice.text];
    const text = readable(ink, paper, 4.5);
    root.dataset.fwPaper = choice.background;
    root.style.setProperty('--paper', paper);
    root.style.setProperty('--ink', text);
    root.style.setProperty('--display', readable(ink, paper, 3));
    root.style.colorScheme = luminance(paper) < 0.18 ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
    return { ...choice, adjusted: text !== ink };
  }
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && Object.hasOwn(colors, saved.text) && Object.hasOwn(colors, saved.background)) {
        choice = { text: saved.text, background: saved.background };
      }
    } catch { /* Private browsing can disable storage. */ }
    return apply();
  }
  function select(part, color) {
    if (part === 'reset') choice = { text: 'black', background: 'white' };
    else if (Object.hasOwn(colors, color)) {
      // Selecting the other color swaps the pair, so ink never disappears.
      const other = part === 'text' ? 'background' : 'text';
      if (choice[other] === color) choice[other] = choice[part];
      choice[part] = color;
    }
    try { localStorage.setItem(key, JSON.stringify(choice)); } catch {}
    return apply();
  }
  // The site swaps views. The builder and studio use a modal. Both provide
  // the same three slots so the controls and the motion stay identical.
  function createPicker(palette, panel, tools) {
    const swatches = ['black', 'green', 'red', 'blue'];
    let editing = 'text';
    let theme = read();
    palette.innerHTML = swatches.map(color => `<span style="--swatch:${colors[color]}"></span>`).join('');
    tools.innerHTML = `<button data-part="text">text</button>
      <button data-part="background">background</button>`;
    panel.insertAdjacentHTML('beforeend', `
      <div class="swatches" role="group">
        ${swatches.map(color => `<button data-color="${color}" style="--swatch:${colors[color]}" aria-label="${color}" title="${color}"><span>${color}</span></button>`).join('')}
      </div>
      <div class="color-options">
        <button data-color="white">white</button>
        <button data-reset>reset</button>
        <span role="status"></span>
      </div>
    `);

    function paint() {
      for (const button of tools.querySelectorAll('[data-part]')) {
        button.setAttribute('aria-pressed', button.dataset.part === editing);
      }
      panel.querySelector('.swatches').setAttribute('aria-label', `Choose ${editing} color`);
      for (const button of panel.querySelectorAll('[data-color]')) {
        const color = button.dataset.color;
        button.setAttribute('aria-pressed', color === theme[editing]);
        button.classList.toggle('paper', color === theme.background);
      }
      panel.querySelector('[role=status]').textContent = `${theme.text} on ${theme.background}${theme.adjusted ? ' · adjusted for contrast' : ''}`;
      palette.querySelectorAll('span').forEach((dot, i) => {
        dot.classList.toggle('paper', theme.background === swatches[i]);
      });
    }

    tools.addEventListener('click', event => {
      const button = event.target.closest('[data-part]');
      if (!button) return;
      editing = button.dataset.part;
      paint();
    });
    panel.addEventListener('click', event => {
      const button = event.target.closest('[data-color], [data-reset]');
      if (!button) return;
      theme = select(button.dataset.color ? editing : 'reset', button.dataset.color);
      paint();
    });

    function expand(start) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      panel.querySelectorAll('.swatches button').forEach((button, i) => {
        const rect = button.getBoundingClientRect();
        const dot = start[i];
        if (!dot.width || !rect.width) return;
        const x = dot.left - rect.left + (dot.width - rect.width) / 2;
        const y = dot.top - rect.top + (dot.height - rect.height) / 2;
        button.animate?.([{ transform: `translate(${x}px,${y}px) scale(${dot.width / rect.width})` }, { transform: 'none' }],
          { duration: 340, easing: 'cubic-bezier(.22,.8,.3,1)' });
      });
    }
    paint();
    addEventListener('pageshow', () => { theme = read(); paint(); });
    return { capture: () => Array.from(palette.children, dot => dot.getBoundingClientRect()), expand };
  }

  read();
  window.FWColors = { colors, read, select, createPicker };
})();
