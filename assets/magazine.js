// Page-turning magazine reader. Two-page spreads on wide screens (cover and back cover alone),
// one page at a time on phones. Arrows, keyboard, swipe, page strip, full screen, print to PDF.
const fyr_magazine = () => {
  const reader = document.querySelector('[data-mag]');
  if (!reader) return;
  const pages = [...reader.querySelectorAll('.mag-page')];
  const thumbs = document.querySelector('[data-mag-thumbs]');
  const count = document.querySelector('[data-mag-count]');
  const wide = () => window.matchMedia('(min-width: 900px)').matches;
  let views = [], at = 0;

  // Which pages are shown together.
  const layout = () => {
    const keep = views[at] ? views[at][0] : 0;
    views = [];
    if (!wide()) pages.forEach((_, i) => views.push([i]));
    else {
      views.push([0]);
      for (let i = 1; i < pages.length - 1; i += 2) views.push(i + 1 < pages.length - 1 ? [i, i + 1] : [i]);
      if (pages.length > 1) views.push([pages.length - 1]);
    }
    at = Math.max(0, views.findIndex(v => v.includes(keep)));
    buildThumbs(); show(at, 0);
  };
  const buildThumbs = () => {
    thumbs.innerHTML = '';
    views.forEach((v, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = v.map(p => pages[p].dataset.title || `Page ${p}`).join(' · ');
      b.addEventListener('click', () => show(i, i > at ? 1 : -1));
      thumbs.appendChild(b);
    });
  };
  const show = (i, dir) => {
    if (i < 0 || i >= views.length) return;
    at = i;
    reader.classList.toggle('is-spread', views[i].length === 2);
    reader.classList.toggle('is-single', views[i].length === 1);
    pages.forEach((p, n) => {
      const on = views[i].includes(n);
      p.hidden = !on;
      p.classList.toggle('left', on && views[i].length === 2 && n === views[i][0]);
      p.classList.remove('turn-next', 'turn-prev');
      if (on && dir) { void p.offsetWidth; p.classList.add(dir > 0 ? 'turn-next' : 'turn-prev'); }
    });
    count.textContent = views[i].map(p => (p === 0 ? 'Cover' : p === pages.length - 1 ? 'Back cover' : `Page ${p}`)).join(' and ') + ` of ${pages.length - 1}`;
    [...thumbs.children].forEach((b, n) => b.setAttribute('aria-current', n === i ? 'true' : 'false'));
    reader.querySelector('[data-mag-prev]').disabled = i === 0;
    reader.querySelector('[data-mag-next]').disabled = i === views.length - 1;
  };
  const next = () => show(at + 1, 1);
  const prev = () => show(at - 1, -1);

  reader.querySelector('[data-mag-next]').addEventListener('click', next);
  reader.querySelector('[data-mag-prev]').addEventListener('click', prev);
  reader.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  });
  let x0 = null;
  reader.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  reader.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
    x0 = null;
  });
  document.querySelector('[data-mag-full]')?.addEventListener('click', () => {
    const box = reader.parentElement;
    if (document.fullscreenElement) document.exitFullscreen();
    else box.requestFullscreen?.();
  });
  // Download: the browser's "Save as PDF", one magazine page per sheet.
  document.querySelectorAll('[data-mag-print]').forEach(b => b.addEventListener('click', () => {
    const st = document.createElement('style');
    st.id = 'magPage'; st.textContent = '@page { size: A4 portrait; margin: 0; }';
    document.head.appendChild(st);
    document.body.classList.add('printing-mag');
    pages.forEach(p => { p.hidden = false; });
    window.print();
  }));
  window.addEventListener('afterprint', () => { document.body.classList.remove('printing-mag'); document.getElementById('magPage')?.remove(); show(at, 0); });
  if (/[?&]print=1/.test(location.search)) {
    const st = document.createElement('style');
    st.textContent = '@page { size: A4 portrait; margin: 0; }';
    document.head.appendChild(st);
    document.body.classList.add('printing-mag');
    pages.forEach(p => { p.hidden = false; });
    return;
  }
  let w = wide();
  window.addEventListener('resize', () => { if (wide() !== w) { w = wide(); layout(); } });
  layout();
};
// Wait until the page has finished starting up, so nothing else is still building these parts.
if (document.readyState === 'complete') setTimeout(fyr_magazine, 150);
else window.addEventListener('load', () => setTimeout(fyr_magazine, 150));
