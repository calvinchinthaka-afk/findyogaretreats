// FindYogaRetreats: cookie consent + Google Analytics 4 (loaded on every page, before main.js).
//
// UK rules (PECR/GDPR) need consent before analytics cookies are set, so Google's
// script is only loaded after the visitor clicks "Accept analytics". The choice is
// remembered in localStorage and can be changed from "Cookie settings" in the footer.
//
// Anywhere on the site can call  fyrTrack('event_name', { ...params })  safely:
// events are sent only if analytics is switched on, otherwise they're ignored.
(() => {
  const KEY = 'fyr-consent';
  const GA_ID = window.FYR_GA_ID || '';
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const save = v => { try { localStorage.setItem(KEY, v); } catch { /* private mode: ask again next time */ } };

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };
  let loaded = false;

  function loadAnalytics() {
    if (loaded || !GA_ID) return;
    loaded = true;
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', GA_ID, { anonymize_ip: true });
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(s);
  }

  window.fyrTrack = (name, params = {}) => {
    if (loaded) gtag('event', name, params);
    else if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') console.debug('[analytics off]', name, params);
  };

  const choice = read();
  if (choice === 'granted') loadAnalytics();

  const banner = () => document.getElementById('cookieBanner');
  const show = () => { const b = banner(); if (!b) return; b.hidden = false; void b.offsetWidth; b.classList.add('show'); };
  const hide = () => { const b = banner(); if (!b) return; b.classList.remove('show'); setTimeout(() => { b.hidden = true; }, 250); };
  document.addEventListener('DOMContentLoaded', () => { if (!choice) show(); });
  // Caught on the document, so the buttons still work after a form swaps the page without a full load.
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest('[data-cookie-settings]')) { e.preventDefault(); show(); return; }
    const b = e.target.closest('#cookieBanner [data-consent]');
    if (!b) return;
    const v = b.dataset.consent, before = read();
    save(v);
    hide();
    if (v === 'granted') loadAnalytics();
    // Turning analytics off after it was on: reload so Google's script is no longer on the page.
    if (v === 'denied' && before === 'granted') location.reload();
  });
})();
