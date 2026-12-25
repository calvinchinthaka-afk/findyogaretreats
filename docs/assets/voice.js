/* Voice search: adds a microphone button to any <input data-voice>. Uses the browser's own
   speech recognition (Chrome, Edge, Safari); browsers without it simply don't show the button. */
const fyr_voice = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const mic = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  document.querySelectorAll('input[data-voice]').forEach((input) => {
    if (input.dataset.voiceReady) return;
    input.dataset.voiceReady = '1';
    const wrap = document.createElement('span');
    wrap.className = 'voice-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'voice-btn';
    btn.setAttribute('aria-label', 'Search by voice');
    btn.title = 'Search by voice';
    btn.innerHTML = mic;
    wrap.appendChild(btn);
    let rec = null;
    btn.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = document.documentElement.lang || 'en-GB';
      rec.interimResults = true;
      btn.classList.add('listening');
      btn.setAttribute('aria-label', 'Listening… tap to stop');
      rec.onresult = (e) => { input.value = [...e.results].map((r) => r[0].transcript).join('').replace(/[.?!]$/, ''); };
      rec.onend = () => {
        btn.classList.remove('listening');
        btn.setAttribute('aria-label', 'Search by voice');
        rec = null;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (input.value && input.dataset.voice === 'submit' && input.form) input.form.requestSubmit();
      };
      rec.onerror = () => { btn.classList.remove('listening'); rec = null; };
      rec.start();
    });
  });
};
// Wait until the page has finished starting up, so nothing else is still building these parts.
if (document.readyState === 'complete') setTimeout(fyr_voice, 150);
else window.addEventListener('load', () => setTimeout(fyr_voice, 150));
