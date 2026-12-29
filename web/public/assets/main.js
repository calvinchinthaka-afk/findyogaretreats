// FindYogaRetreats: shared interactions (every block checks its elements exist,
// so this file can be loaded on any page)
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // Header: switch to solid once past the hero (pages without a hero use .always-solid)
  const header = $('#header');
  const hero = $('.hero');
  if (header && hero) {
    const onScroll = () => header.classList.toggle('is-solid', window.scrollY > hero.offsetHeight - 80);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Clicks are caught on the document, because signing in or sending a form can swap the page (and its header) without a full load.
  // Mobile drawer
  const setDrawer = (open) => {
    const drawer = $('#drawer'), opener = $('#menuOpen');
    if (!drawer) return;
    drawer.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    opener?.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) $('#menuClose')?.focus(); else if (drawer.contains(document.activeElement)) opener?.focus();
  };
  $('#menuOpen')?.setAttribute('aria-expanded', 'false');
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest('#menuOpen')) setDrawer(true);
    else if (e.target.closest('#menuClose, #drawer a')) setDrawer(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#drawer')?.classList.contains('open')) setDrawer(false); });

  // Wishlist hearts
  document.addEventListener('click', e => {
    const btn = e.target instanceof Element && e.target.closest('.heart');
    if (!btn) return;
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Remove from wishlist' : 'Save to wishlist');
    if (on) window.fyrTrack && fyrTrack('add_to_wishlist', { item_id: btn.closest('[data-id]')?.dataset.id || location.pathname });
  });

  // Analytics: search forms + newsletter
  $$('form[role="search"]').forEach(f => f.addEventListener('submit', () => {
    window.fyrTrack && fyrTrack('search', { search_term: $('input', f)?.value || '' });
  }));
  // Newsletter: saved on the live site; the static preview has nowhere to save it.
  $$('.news-form').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault();
    const btn = $('button', f), input = $('input', f);
    const say = t => { btn.textContent = t; btn.disabled = false; };
    if (!window.FYR_FORMS) { say('Not open yet'); return; }
    btn.disabled = true;
    fetch('/api/forms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form: 'newsletter', fields: { email: input.value } }) })
      .then(r => r.json()).then(r => { if (!r.ok) { say('Try again'); return; } say('Thank you ✓'); input.value = ''; window.fyrTrack && fyrTrack('newsletter_signup'); })
      .catch(() => say('Try again'));
  }));

  // Retreat filter tabs
  const filterTabs = $$('.tab[data-filter]');
  filterTabs.forEach(tab => tab.addEventListener('click', () => {
    filterTabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    const f = tab.dataset.filter;
    $$('#cards .card').forEach(card => {
      card.hidden = f !== 'all' && !card.dataset.tags.split(' ').includes(f);
    });
  }));

  // Quiz preview
  const questions = [
    { q: 'How much yoga have you done?', a: ['Never tried it', 'A few classes', 'I practise regularly', 'I teach'] },
    { q: 'What do you need most right now?', a: ['Rest & quiet', 'Adventure', 'Detox & reset', 'Deepen my practice'] },
    { q: 'Who’s coming?', a: ['Just me', 'With a partner', 'With friends', 'Women-only group'] },
    { q: 'Budget per person?', a: ['Under £500', '£500 – £1,000', '£1,000 – £2,000', 'Treat myself'] },
    { q: 'How far will you travel?', a: ['Short flight (Europe)', 'Long haul is fine', 'Somewhere warm', 'Surprise me'] },
  ];
  let step = 0;
  const picked = [];
  const renderQuiz = () => {
    const { q, a } = questions[step];
    $('#quizQ').textContent = q;
    $('#quizStep').textContent = `Question ${step + 1} of ${questions.length}`;
    $('#quizBar').style.width = `${((step + 1) / questions.length) * 100}%`;
    const opts = $('#quizOpts');
    opts.innerHTML = '';
    a.forEach((label, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        b.setAttribute('aria-pressed', 'true');
        picked[step] = n;
        setTimeout(() => {
          if (step < questions.length - 1) { step++; renderQuiz(); }
          else {
            $('#quizQ').textContent = 'Lovely. Here’s what fits you best.';
            $('#quizStep').textContent = 'All done';
            opts.innerHTML = `<a class="btn btn-dark" href="${window.FYR_FORMS ? '/search?fit=' + picked.join('') : 'match.html'}">See my matches</a>`;
          }
        }, 260);
      });
      opts.appendChild(b);
    });
  };
  if ($('#quiz')) renderQuiz();

  // Host earnings calculator
  const fmt = n => '£' + Math.round(n).toLocaleString('en-GB');
  const range = $('#calcPrice');
  if (range) {
  const calc = () => {
    const p = +range.value;
    $('#calcOut').textContent = fmt(p);
    $('#cGuest').textContent = fmt(p);
    $('#cFee').textContent = '– ' + fmt(p * 0.12);
    $('#cKeep').textContent = fmt(p * 0.88);
    if ($('#cIntl')) { $('#cIntl').textContent = '– ' + fmt(p * 0.02); $('#cKeepIntl').textContent = fmt(p * 0.86); }
    if ($('#cOther')) $('#cOther').textContent = fmt(p * 0.85 - 10 - p * 0.03); // 15% + ~3% processing + payout fee
  };
  range.addEventListener('input', calc);
  calc();
  }

  // Reveal on scroll
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach(el => io.observe(el));
})();
