(() => {
  const progress = document.querySelector('[data-blog-progress]');
  const toc = document.querySelector('[data-blog-toc]');
  const article = document.querySelector('[data-blog-article]');
  if (!article || !toc) return;

  // Use the published index order, including for visitors arriving at a direct link.
  async function addAdjacentNotes(pager) {
    const response = await fetch('/blog/');
    if (!response.ok) return;
    const index = new DOMParser().parseFromString(await response.text(), 'text/html');
    const cards = Array.from(index.querySelectorAll('a.blog-card[href^="/blog/"]'));
    const path = location.pathname.replace(/(?:\/index\.html|\/)?$/, '/');
    const current = cards.findIndex(card => card.getAttribute('href') === path);
    if (current < 0) return;
    for (const [card, rel, label] of [
      [cards[current - 1], 'prev', 'previous note'],
      [cards[current + 1], 'next', 'next note']
    ]) {
      if (!card) continue;
      const anchor = document.createElement('a');
      anchor.href = card.getAttribute('href');
      anchor.rel = rel;
      anchor.textContent = label;
      const title = card.querySelector('h2')?.textContent.trim();
      if (title) {
        anchor.title = title;
        anchor.setAttribute('aria-label', label + ', ' + title);
      }
      pager.append(anchor);
    }
  }
  const pager = document.querySelector('.reading-pager');
  if (pager) addAdjacentNotes(pager).catch(() => {
    // Home and all notes remain usable when the index is unavailable.
    pager.hidden = true;
  });

  const headings = Array.from(article.querySelectorAll('h2[id], h3[id]'));
  const list = document.createElement('ol');
  const links = headings.map(heading => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = '#' + heading.id;
    link.textContent = heading.textContent;
    item.append(link);
    list.append(item);
    return link;
  });
  toc.hidden = !links.length;
  toc.append(list);

  // The same link jumps to the list on phones and focuses the sticky index on desktop.
  document.addEventListener('click', event => {
    if (!event.target.closest('.actions a[href="#contents"]') || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (getComputedStyle(toc).position !== 'sticky' || !links.length) return;
    event.preventDefault();
    const active = toc.querySelector('[aria-current]') || links[0];
    active.focus({ preventScroll: true });
    active.scrollIntoView({ block: 'nearest' });
  });

  let current = -1;
  function updateReadingPosition() {
    if (article.closest('[hidden]')) return;
    const top = document.querySelector('.mast')?.offsetHeight || 0;
    const bottom = innerHeight - (document.querySelector('.dock')?.offsetHeight || 0);
    if (progress) {
      // The newsletter and directory aren't part of the article.
      const distance = scrollY + article.getBoundingClientRect().bottom - bottom;
      const fraction = distance > 0 ? Math.min(1, scrollY / distance) : 1;
      progress.style.width = (fraction * 100) + '%';
    }
    const next = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= top + 32);
    if (next === current) return;
    links[current]?.removeAttribute('aria-current');
    current = next;
    const active = links[current];
    if (!active) return;
    active.setAttribute('aria-current', 'location');
    if (toc.scrollHeight > toc.clientHeight && !toc.contains(document.activeElement)) {
      const offset = active.offsetTop;
      if (offset < toc.scrollTop || offset + active.offsetHeight > toc.scrollTop + toc.clientHeight) {
        toc.scrollTop = offset - toc.clientHeight / 3;
      }
    }
  }

  let frame;
  function requestUpdate() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      updateReadingPosition();
    });
  }
  new ResizeObserver(requestUpdate).observe(article);
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  requestUpdate();
})();
