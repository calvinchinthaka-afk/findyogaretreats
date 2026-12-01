// FindYogaRetreats: interactions for inner pages.
// Every block checks that its elements exist, so one file serves all pages.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const gbp = n => '£' + Math.round(n).toLocaleString('en-GB');

  // ---------- Single-select chip groups ----------
  $$('[data-single]').forEach(group => {
    $$('.chip', group).forEach(chip => chip.addEventListener('click', () => {
      $$('.chip', group).forEach(c => { const on = c === chip; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
    }));
  });

  // ---------- Card filtering (search page + quick chips) ----------
  const cardsWrap = $('#cards');
  const cards = cardsWrap ? $$('.card', cardsWrap) : [];
  const setCount = n => $$('[data-count]').forEach(el => { el.textContent = n; });

  // Search page
  const filters = $('#filters');
  if (filters && cards.length) {
    let budget = [0, 99999];
    const labels = { asia: 'Asia & Oceania', europe: 'Europe', americas: 'Americas', africa: 'Africa', beginner: 'Beginners', solo: 'Solo travellers', women: 'Women only', winter: 'Winter sun', meditation: 'Meditation', detox: 'Detox', surf: 'Surf & yoga', luxury: 'Luxury', meals: 'All meals' };
    const regions = ['asia', 'europe', 'americas', 'africa'];

    const apply = () => {
      const on = $$('input[data-f]:checked', filters).map(i => i.dataset.f);
      const reg = on.filter(f => regions.includes(f));
      const rest = on.filter(f => !regions.includes(f));
      const freeOnly = $('#freeOnly').checked;
      const topRated = $('#topRated').checked;
      let shown = 0;
      cards.forEach(c => {
        const tags = c.dataset.tags.split(' ');
        const price = +c.dataset.price;
        const ok = (!reg.length || reg.some(r => tags.includes(r)))
          && rest.every(f => tags.includes(f))
          && price >= budget[0] && price < budget[1]
          && (!freeOnly || !$('.policy', c).classList.contains('is-flex'))
          && (!topRated || +c.dataset.rating >= 4.8);
        c.hidden = !ok;
        if (ok) shown++;
      });
      setCount(shown);
      $('#noResults').hidden = shown > 0;
      // active filter chips
      const af = $('#activeFilters');
      af.innerHTML = '';
      const addChip = (text, clear) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip'; b.innerHTML = `${text} <svg class="icon"><use href="#i-x"/></svg>`;
        b.addEventListener('click', clear); af.appendChild(b);
      };
      on.forEach(f => addChip(labels[f] || f, () => { $(`input[data-f="${f}"]`, filters).checked = false; apply(); }));
      if (budget[1] !== 99999 || budget[0] !== 0) addChip($('[data-budget-group] .chip[aria-pressed="true"]').textContent, () => { $('[data-budget="0-99999"]').click(); });
      if (freeOnly) addChip('Free cancellation', () => { $('#freeOnly').checked = false; apply(); });
      if (topRated) addChip('Rated 4.8+', () => { $('#topRated').checked = false; apply(); });
    };

    $$('input', filters).forEach(i => i.addEventListener('change', apply));
    $$('[data-budget]', filters).forEach(chip => chip.addEventListener('click', () => {
      $$('[data-budget]', filters).forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
      budget = chip.dataset.budget.split('-').map(Number);
      apply();
    }));
    $$('.fgroup .chips:not([data-budget-group]) .chip', filters).forEach(chip => chip.addEventListener('click', () => {
      chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
    }));
    const clearAll = () => {
      $$('input[type="checkbox"]', filters).forEach(i => { i.checked = false; });
      $('[data-budget="0-99999"]').click();
    };
    $('#clearFilters').addEventListener('click', clearAll);
    $('#clearFilters2')?.addEventListener('click', clearAll);

    // sort
    const original = [...cards];
    $('#sort').addEventListener('change', e => {
      const v = e.target.value;
      const sorted = v === 'rec' ? original : [...cards].sort((a, b) =>
        v === 'price-asc' ? a.dataset.price - b.dataset.price
          : v === 'price-desc' ? b.dataset.price - a.dataset.price
            : b.dataset.rating - a.dataset.rating);
      sorted.forEach(c => cardsWrap.appendChild(c));
    });

    // mobile filter drawer
    const setDrawer = open => { filters.classList.toggle('open', open); document.body.style.overflow = open ? 'hidden' : ''; };
    $('#openFilters').addEventListener('click', () => setDrawer(true));
    $('#applyFilters').addEventListener('click', () => setDrawer(false));

    // list / map
    $$('[data-view]').forEach(b => b.addEventListener('click', () => {
      $$('[data-view]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      $('#results').classList.toggle('show-map', b.dataset.view === 'map');
    }));
    $$('.price-pin').forEach(p => p.addEventListener('click', () => {
      $$('.price-pin').forEach(x => x.classList.toggle('on', x === p));
    }));

    // compare
    const bar = $('#compareBar');
    $$('[data-compare]').forEach(cb => cb.addEventListener('change', () => {
      const picked = $$('[data-compare]:checked');
      if (picked.length > 3) { cb.checked = false; return; }
      $('#cmpCount').textContent = picked.length;
      bar.classList.toggle('show', picked.length > 0);
    }));
    apply();
  }

  // Quick chips on destination / teacher training pages
  const quick = $$('[data-quick]');
  if (quick.length && cards.length) {
    quick.forEach(chip => chip.addEventListener('click', () => {
      quick.forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
      const q = chip.dataset.quick;
      let n = 0;
      cards.forEach(c => {
        const ok = q === 'all' || (q === 'budget' ? +c.dataset.price < 500 : c.dataset.tags.split(' ').includes(q));
        const text = norm(c.textContent + ' ' + d.location);
      const hit = ok && words.every((w) => text.includes(w));
      c.hidden = !hit; if (hit) n++;
      });
      setCount(n);
    }));
  }

  // ---------- Wishlist ----------
  if ($('[data-wishlist]')) {
    $$('[data-wishlist] .heart').forEach(h => {
      h.setAttribute('aria-pressed', 'true');
      h.setAttribute('aria-label', 'Remove from wishlist');
      h.addEventListener('click', () => {
        const card = h.closest('.card');
        card.style.transition = 'opacity .3s, transform .3s';
        card.style.opacity = '0'; card.style.transform = 'scale(.97)';
        setTimeout(() => {
          card.remove();
          const left = $$('[data-wishlist] .card').length;
          setCount(left);
          $('#noResults').hidden = left > 0;
        }, 300);
      });
    });
    $('#shareList')?.addEventListener('click', async () => {
      const span = $('#shareList span');
      try { await navigator.clipboard.writeText(location.href); span.textContent = 'Link copied'; } catch { span.textContent = 'Copy failed'; }
      setTimeout(() => { span.textContent = 'Share list'; }, 2000);
    });
  }

  // ---------- Match quiz ----------
  if ($('#quizShell')) {
    const Q = [
      { t: 'How much yoga have you done?', h: 'Be honest: there are great retreats for every level.', k: 'level',
        o: [['Never tried it', 'Complete beginner'], ['A few classes', 'Know the basics'], ['I practise regularly', 'Weekly or more'], ['I teach', 'Looking to deepen']] },
      { t: 'What do you need most right now?', h: 'Pick the one that feels most true.', k: 'need',
        o: [['Rest & quiet', 'Switch off properly'], ['Adventure', 'Yoga plus surf or hikes'], ['A reset', 'Detox, food and sleep'], ['Go deeper', 'Longer, stronger practice']] },
      { t: 'Who’s coming?', h: 'This helps us match room types and group feel.', k: 'who',
        o: [['Just me', 'Solo-friendly groups'], ['With a partner', 'Private or double rooms'], ['With friends', 'Shared rooms OK'], ['Women only', 'Women’s retreats']] },
      { t: 'Budget per person?', h: 'Including accommodation, meals and classes. Flights not included.', k: 'budget',
        o: [['Under £500', 'Great value'], ['£500 – £1,000', 'Most popular'], ['£1,000 – £2,000', 'More comfort'], ['Treat myself', 'Luxury']] },
      { t: 'How far will you travel?', h: 'From the UK.', k: 'where',
        o: [['Short flight', 'Europe & North Africa'], ['Long haul is fine', 'Asia & Americas'], ['Somewhere warm', 'Winter sun'], ['Surprise me', 'Anywhere good']] },
    ];
    const icons = ['i-leaf', 'i-sun', 'i-heart', 'i-star'];
    const answers = [];
    let i = 0;
    const render = () => {
      const q = Q[i];
      $('#qStep').textContent = `Question ${i + 1} of ${Q.length}`;
      $('#qBar').style.width = `${(i / Q.length) * 100}%`;
      $('#qTitle').textContent = q.t;
      $('#qHelp').textContent = q.h;
      $('#qBack').disabled = i === 0;
      const box = $('#qOpts');
      box.innerHTML = '';
      q.o.forEach(([label, sub], n) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'q-opt';
        b.setAttribute('aria-pressed', String(answers[i] === label));
        b.innerHTML = `<span class="emoji"><svg class="icon"><use href="#${icons[n]}"/></svg></span><span><b>${label}</b><small>${sub}</small></span>`;
        b.addEventListener('click', () => {
          answers[i] = label;
          b.setAttribute('aria-pressed', 'true');
          setTimeout(() => { if (i < Q.length - 1) { i++; render(); } else finish(); }, 220);
        });
        box.appendChild(b);
      });
    };
    const finish = () => {
      $('#qBar').style.width = '100%';
      $('#quizShell').hidden = true;
      const s = $('#matchSummary');
      s.innerHTML = answers.map(a => `<span class="badge green">${a}</span>`).join('');
      $('#matchResults').classList.add('show');
      window.fyrTrack && fyrTrack('quiz_complete', { level: answers[0], need: answers[1], who: answers[2], budget: answers[3], where: answers[4] });
      $$('#matchResults .card').forEach((c, n) => {
        const tag = document.createElement('span');
        tag.className = 'match-score'; tag.textContent = `${[96, 91, 88][n]}% match`;
        $('.card-media', c).appendChild(tag);
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    $('#qBack').addEventListener('click', () => { if (i > 0) { i--; render(); } });
    $('#qRestart').addEventListener('click', () => {
      answers.length = 0; i = 0;
      $$('.match-score').forEach(m => m.remove());
      $('#matchResults').classList.remove('show');
      $('#quizShell').hidden = false; render();
    });
    render();
  }

  // ---------- Compare ----------
  $$('[data-remove]').forEach(btn => btn.addEventListener('click', () => {
    const col = btn.dataset.remove;
    $$(`#compareTable [data-col="${col}"]`).forEach(c => c.remove());
    const left = $$('#compareTable thead .cmp-head').length;
    $('#compareTable thead th .small').textContent = `${left} of 3 selected`;
  }));

  // ---------- Booking ----------
  if ($('#bookingFlow')) {
    const ROOMS = { shared: ['Shared twin room', 890], garden: ['Private garden room', 1190], villa: ['Private pool villa', 990] };
    const p = new URLSearchParams(location.search);
    const room = ROOMS[p.get('room')] ? p.get('room') : 'shared';
    const guests = Math.min(4, Math.max(room === 'villa' ? 2 : 1, +p.get('guests') || 1));
    const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(p.get('date') || '') ? p.get('date') : '2027-01-11';
    const [y, m, d] = dateIso.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = new Date(start); end.setDate(end.getDate() + 6);
    const free = new Date(start); free.setDate(free.getDate() - 30);
    const total = ROOMS[room][1] * guests;
    const deposit = Math.round(total * 0.2 / 5) * 5;
    const fmt = (dt, o) => dt.toLocaleDateString('en-GB', o);
    const vals = {
      dates: `${fmt(start, { day: 'numeric' })} – ${fmt(end, { day: 'numeric', month: 'short', year: 'numeric' })}`,
      room: ROOMS[room][0], guests: String(guests),
      line: `${gbp(ROOMS[room][1])} × ${guests} guest${guests > 1 ? 's' : ''}`,
      total: gbp(total), deposit: gbp(deposit), arrival: gbp(total - deposit),
      free: fmt(free, { day: 'numeric', month: 'long', year: 'numeric' }),
    };
    $$('[data-sum]').forEach(el => { el.textContent = vals[el.dataset.sum]; });
    $('#payBtn').textContent = `Pay ${gbp(deposit)} deposit`;
    const item = { item_id: 'bali-jungle', item_name: ROOMS[room][0], price: ROOMS[room][1], quantity: guests };
    window.fyrTrack && fyrTrack('begin_checkout', { currency: 'GBP', value: total, items: [item] });

    const step = n => {
      $$('[data-stepper]').forEach(s => {
        const k = +s.dataset.stepper;
        s.classList.toggle('on', k === n); s.classList.toggle('done', k < n);
      });
      $('#stepDetails').hidden = n !== 1;
      $('#stepPay').hidden = n !== 2;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    $('#stepDetails').addEventListener('submit', e => {
      e.preventDefault();
      const req = $$('#stepDetails [required]');
      const bad = req.filter(i => !i.value.trim() || (i.type === 'email' && !i.value.includes('@')));
      req.forEach(i => { i.style.borderColor = bad.includes(i) ? '#c4693d' : ''; });
      if (bad.length) { bad[0].focus(); return; }
      step(2);
    });
    $('#backToDetails').addEventListener('click', () => step(1));
    $('#stepPay').addEventListener('submit', e => {
      e.preventDefault();
      if (!$('#agree').checked) { $('#agreeErr').style.display = 'block'; return; }
      $('#doneName').textContent = $('#fn').value.trim() || 'friend';
      window.fyrTrack && fyrTrack('purchase', { transaction_id: 'FYR-27-4K9T', currency: 'GBP', value: total, deposit, items: [item] });
      $('.checkout').hidden = true;
      $('#stepDone').hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('#agree').addEventListener('change', () => { $('#agreeErr').style.display = 'none'; });
  }

  // ---------- Tabbed dashboards (account, host) ----------
  const tabRoot = $('[data-tabs]');
  if (tabRoot) {
    const show = id => {
      if (!$(`#${id}.tab-pane`)) return;
      $$('.tab-pane', tabRoot).forEach(p => p.classList.toggle('on', p.id === id));
      $$('.side-nav [data-tab]', tabRoot).forEach(b => b.classList.toggle('on', b.dataset.tab === id));
      history.replaceState(null, '', `#${id}`);
    };
    $$('[data-tab]', tabRoot).forEach(b => b.addEventListener('click', e => { e.preventDefault(); show(b.dataset.tab); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
    if (location.hash) show(location.hash.slice(1));
    $$('[data-accept]').forEach(b => b.addEventListener('click', () => {
      b.parentElement.outerHTML = '<span class="badge green">Confirmed</span>';
    }));
  }
  const composer = $('#composer');
  if (composer) {
    composer.addEventListener('submit', e => {
      e.preventDefault();
      const input = $('#msgIn');
      if (!input.value.trim()) return;
      const m = document.createElement('div');
      m.className = 'msg me';
      m.textContent = input.value.trim();
      const t = document.createElement('time'); t.textContent = 'Just now'; m.appendChild(t);
      $('#msgs').appendChild(m);
      input.value = '';
    });
  }
  $('#reviewForm')?.addEventListener('submit', e => {
    e.preventDefault();
    e.target.innerHTML = '<div class="empty" style="box-shadow:none;padding:32px"><div class="ico-circle"><svg class="icon"><use href="#i-check"/></svg></div><h3>Thank you for your review</h3><p>It will appear on the retreat page within a few minutes.</p></div>';
  });

  // ---------- Sign in / create account ----------
  $$('[data-auth]').forEach(b => b.addEventListener('click', () => {
    const up = b.dataset.auth === 'up';
    $$('[data-auth]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    $$('[data-up]').forEach(el => { el.hidden = !up; });
    $$('[data-in]').forEach(el => { el.hidden = up; });
    $('#authTitle').textContent = up ? 'Create your account' : 'Welcome back';
    $('#authBtn').textContent = up ? 'Create account' : 'Sign in';
    $('#aPw').autocomplete = up ? 'new-password' : 'current-password';
  }));

  $('#authForm')?.addEventListener('submit', () => {
    const up = $('[data-auth="up"]').getAttribute('aria-selected') === 'true';
    window.fyrTrack && fyrTrack(up ? 'sign_up' : 'login', { method: 'email' });
  });
  $('#compareBar a')?.addEventListener('click', () => window.fyrTrack && fyrTrack('compare_start', { count: $$('[data-compare]:checked').length }));

  // ---------- Help search ----------
  const helpQ = $('#helpQ');
  if (helpQ) {
    helpQ.addEventListener('input', () => {
      const q = helpQ.value.trim().toLowerCase();
      let n = 0;
      $$('#helpList details').forEach(d => {
        const ok = !q || d.textContent.toLowerCase().includes(q);
        d.hidden = !ok; if (ok) n++;
        d.open = !!q && ok;
      });
      $$('#helpList h2').forEach(h => { h.hidden = !!q; });
      $('#helpNone').style.display = n ? 'none' : 'block';
    });
  }

  // ---------- Simple forms that just confirm ----------
  [['#contactForm', '#contactDone'], ['#groupForm', '#groupDone'], ['#hostForm', '#hostDone'], ['#adForm', '#adDone']].forEach(([f, done]) => {
    const form = $(f);
    if (!form) return;
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const type = f.replace('#', '').replace('Form', '');
      const btn = $('[type="submit"]', form);
      const finish = () => {
        $(done).hidden = false;
        window.fyrTrack && fyrTrack('generate_lead', { lead_type: type });
        btn.disabled = true;
      };
      // On the live site (web/), send the enquiry to the team. Field names come from the labels.
      if (!window.FYR_FORMS) { finish(); return; }
      const fields = {};
      $$('input, select, textarea', form).forEach(el => {
        if (!el.value || ((el.type === 'radio' || el.type === 'checkbox') && !el.checked)) return;
        const tidy = s => (s || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const choice = el.type === 'radio' || el.type === 'checkbox';
        const group = el.closest('.fld') && $('.lbl', el.closest('.fld'));
        const lbl = (el.id && $(`label[for="${el.id}"]`, form)) || (!choice && el.closest('label')) || group || el.closest('.fld');
        const key = tidy((lbl && lbl.textContent) || el.name || el.id || 'field');
        const val = choice && el.value === 'on' ? tidy(el.closest('label') && el.closest('label').textContent) || 'yes' : el.value;
        fields[key] = fields[key] ? fields[key] + ', ' + val : val;
      });
      btn.disabled = true;
      fetch('/api/forms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form: type === 'host' ? 'host-lead' : 'group', fields }) })
        .then(r => r.json()).then(r => { if (r.ok) finish(); else { btn.disabled = false; alert(r.error || 'Sorry, that didn’t send. Please try again.'); } })
        .catch(() => { btn.disabled = false; alert('Sorry, that didn’t send. Please try again.'); });
    });
  });

  // ---------- Gift card preview ----------
  if ($('#giftCard')) {
    const card = $('#giftCard');
    $$('#gAmts .chip').forEach(c => c.addEventListener('click', () => {
      $('#gAmt').textContent = c.textContent; $('#gTotal').textContent = c.textContent;
    }));
    $$('#gSwatches .swatch').forEach(s => s.addEventListener('click', () => {
      $$('#gSwatches .swatch').forEach(x => x.setAttribute('aria-pressed', String(x === s)));
      card.className = 'gift-card' + (s.dataset.theme ? ' ' + s.dataset.theme : '');
    }));
    $('#gTo').addEventListener('input', e => { $('#gToPrev').textContent = e.target.value || 'someone special'; });
    $('#gMsg').addEventListener('input', e => { $('#gMsgPrev').textContent = e.target.value ? `“${e.target.value}”` : ''; });
    $('#giftForm').addEventListener('submit', e => { e.preventDefault(); window.fyrTrack && fyrTrack('gift_card_checkout', { currency: 'GBP', value: +$('#gTotal').textContent.replace(/[^0-9]/g, '') }); $('[type="submit"]', e.target).textContent = 'Prototype: payment would open here'; });
  }
})();

/* Find a teacher: filter the cards on the page (static preview). */
(() => {
  const form = document.getElementById('teacherFilters');
  if (!form) return;
  const cards = [...document.querySelectorAll('#teacherGrid .teacher-card')];
  const val = (id) => document.getElementById(id).value;
  const apply = () => {
    const where = val('tfWhere'), style = val('tfStyle'), exp = val('tfExp'), lang = val('tfLang'), years = +val('tfYears');
    const norm = (x) => x.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const words = norm(document.getElementById('tfQ')?.value || '').split(/\s+/).filter((w) => w.length > 1 && !['in', 'and', 'the', 'yoga', 'teacher'].includes(w));
    let n = 0;
    cards.forEach((c) => {
      const d = c.dataset;
      const ok = (!where || d.country === where) && (!style || d.styles.split('|').includes(style)) &&
        (!exp || d.expertise.split('|').includes(exp)) && (!lang || d.langs.split('|').includes(lang)) && +d.years >= years;
      const text = norm(c.textContent + ' ' + d.location);
      const hit = ok && words.every((w) => text.includes(w));
      c.hidden = !hit; if (hit) n++;
    });
    document.getElementById('teacherCount').textContent = n === 1 ? '1 teacher' : `${n} teachers`;
    document.getElementById('teacherNone').hidden = n > 0;
  };
  form.addEventListener('change', apply);
  form.addEventListener('reset', () => setTimeout(apply));
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(); });
  const q = document.getElementById('tfQ');
  if (q) { q.addEventListener('input', apply); document.getElementById('tfGo').addEventListener('click', apply); }
})();
