// FindYogaRetreats: retreat detail page (booking card, tabs, reviews, gallery)
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ---------- Retreat data (would come from the database) ----------
  const ROOMS = {
    shared: { name: 'shared twin room', price: 890, minGuests: 1 },
    garden: { name: 'private garden room', price: 1190, minGuests: 1 },
    villa:  { name: 'private pool villa', price: 990, minGuests: 2 },
  };
  const DEPOSIT_RATE = 0.2;   // 20% paid today
  const FREE_CANCEL_DAYS = 14; // Flexible policy: full refund 14+ days before
  const MAX_GUESTS = 4;

  const state = { date: '2027-01-11', room: 'shared', guests: 1 };

  const gbp = n => '£' + Math.round(n).toLocaleString('en-GB');
  const roundTo5 = n => Math.round(n / 5) * 5;
  const parse = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (d, style = 'long') => d.toLocaleDateString('en-GB', { day: 'numeric', month: style, year: 'numeric' });
  const minusDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() - n); return x; };

  function render() {
    const room = ROOMS[state.room];
    if (state.guests < room.minGuests) state.guests = room.minGuests;

    const total = room.price * state.guests;
    const deposit = roundTo5(total * DEPOSIT_RATE);
    const arrival = total - deposit;
    const start = parse(state.date);
    const freeUntil = minusDays(start, FREE_CANCEL_DAYS);
    const guestsTxt = `${state.guests} guest${state.guests > 1 ? 's' : ''}`;

    // Booking card
    $('#gCount').textContent = state.guests;
    $('#guestLabel').textContent = guestsTxt;
    $('#gMinus').disabled = state.guests <= room.minGuests;
    $('#gPlus').disabled = state.guests >= MAX_GUESTS;
    $('#roomSelect').value = state.room;
    $('#bkFrom').textContent = gbp(room.price);
    $('#bdLine').textContent = `${gbp(room.price)} × ${guestsTxt}`;
    $('#bdSub').textContent = gbp(total);
    $('#bdTotal').textContent = gbp(total);
    $('#bdToday').textContent = gbp(deposit);
    $('#bdArrival').textContent = gbp(arrival);
    $('#bdFree').textContent = fmtDate(freeUntil, 'short');
    $('#bookBtn').textContent = `Book now, pay ${gbp(deposit)} today`;
    $('#bookBtn').href = `booking.html?date=${state.date}&room=${state.room}&guests=${state.guests}`;

    // Payment & cancellation section
    $('#pcSummary').textContent = `${guestsTxt} in a ${room.name} starting ${fmtDate(start)}`;
    $('#psToday').textContent = gbp(deposit);
    $('#psArrival').textContent = gbp(arrival);
    $('#pcFreeDate').textContent = fmtDate(freeUntil);
    $('#pcLateDate').textContent = fmtDate(freeUntil);
    $('#pcFull').textContent = gbp(deposit);

    // Room cards
    $$('.room').forEach(card => {
      const on = card.dataset.room === state.room;
      card.classList.toggle('selected', on);
      $('.btn', card).textContent = on ? 'Selected' : 'Select';
    });

    // Date buttons
    $$('.date-opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.date === state.date)));

    // Mobile bar
    $('#mbPrice').innerHTML = `${gbp(room.price)} <small>/ person</small>`;
    $('#mbNote').textContent = `${gbp(deposit)} deposit today · ${fmtDate(start, 'short')}`;
  }

  $$('.date-opt').forEach(b => b.addEventListener('click', () => { if (!b.disabled) { state.date = b.dataset.date; render(); } }));
  $('#roomSelect').addEventListener('change', e => { state.room = e.target.value; render(); });
  $$('.room').forEach(card => $('.btn', card).addEventListener('click', () => {
    state.room = card.dataset.room;
    render();
    $('#book').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  $('#gMinus').addEventListener('click', () => { state.guests--; render(); });
  $('#gPlus').addEventListener('click', () => { state.guests++; render(); });
  $$('#book a[href="#"], #mbar a').forEach(a => a.addEventListener('click', e => {
    if (a.getAttribute('href') === '#') e.preventDefault();
  }));
  render();
  window.fyrTrack && fyrTrack('view_item', { currency: 'GBP', value: ROOMS[state.room].price, items: [{ item_id: 'bali-jungle', item_name: document.querySelector('h1').textContent }] });
  $('#bookBtn').addEventListener('click', () => window.fyrTrack && fyrTrack('book_now_click', { item_id: 'bali-jungle', room: state.room, guests: state.guests, start_date: state.date }));

  // ---------- Section tabs: highlight the section in view ----------
  const tabLinks = $$('.r-tabs a');
  const sections = tabLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const setActive = id => tabLinks.forEach(a => {
    const on = a.getAttribute('href') === '#' + id;
    a.classList.toggle('active', on);
    if (on) { const bar = a.parentElement; bar.scrollLeft = a.offsetLeft - bar.clientWidth / 2 + a.offsetWidth / 2; }
  });
  const spy = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id); });
  }, { rootMargin: '-140px 0px -60% 0px' });
  sections.forEach(s => spy.observe(s));

  // ---------- Review filters ----------
  const rvTabs = $$('.tab[data-rv]');
  rvTabs.forEach(tab => tab.addEventListener('click', () => {
    rvTabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    const f = tab.dataset.rv;
    $$('.rv').forEach(r => { r.hidden = f !== 'all' && !r.dataset.tags.split(' ').includes(f); });
  }));

  // ---------- Gallery lightbox ----------
  const imgs = $$('#gallery img');
  const lb = $('#lightbox');
  let idx = 0;
  const show = i => {
    idx = (i + imgs.length) % imgs.length;
    $('#lbImg').src = imgs[idx].src.replace(/w=\d+/, 'w=1800');
    $('#lbImg').alt = imgs[idx].alt;
    $('#lbCount').textContent = `${idx + 1} / ${imgs.length}`;
  };
  const open = i => { show(i); lb.classList.add('open'); document.body.style.overflow = 'hidden'; $('#lbClose').focus(); };
  const close = () => { lb.classList.remove('open'); document.body.style.overflow = ''; };
  imgs.forEach((img, i) => img.addEventListener('click', () => open(i)));
  $('#galleryAll').addEventListener('click', () => open(0));
  $('#lbClose').addEventListener('click', close);
  $('#lbPrev').addEventListener('click', () => show(idx - 1));
  $('#lbNext').addEventListener('click', () => show(idx + 1));
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  document.addEventListener('keydown', e => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });

  // ---------- Save / share / compare ----------
  const toggle = (btn, onText, offText) => btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    $('span', btn).textContent = on ? onText : offText;
  });
  toggle($('#saveBtn'), 'Saved', 'Save');
  toggle($('#compareBtn'), 'Comparing', 'Compare');
  $('#shareBtn').addEventListener('click', async () => {
    const span = $('span', $('#shareBtn'));
    try {
      if (navigator.share) await navigator.share({ title: document.title, url: location.href });
      else { await navigator.clipboard.writeText(location.href); span.textContent = 'Link copied'; }
    } catch { /* user cancelled */ }
    setTimeout(() => { span.textContent = 'Share'; }, 2000);
  });
})();
