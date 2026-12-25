"use client";
import { photo, THUMB } from "@/lib/photo.ts";
import { useEffect, useRef, useState } from "react";
import type { EmilyMsg, EmilyResult, EmilyContext } from "@/lib/emily";

type Turn = EmilyMsg & { result?: EmilyResult };
type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

const SUGGESTIONS = ["A beginner retreat in Portugal", "Yin teacher who speaks Spanish", "Something in Bali under £1,500", "A women-only retreat this spring"];
const gbp = (n: number) => `£${n.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
/** Emily's replies may use **bold**: show it as bold, and read it aloud without the stars. */
const rich = (t: string) => t.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <b key={i}>{part.slice(2, -2)}</b> : part));
const plain = (t: string) => t.replace(/\*\*/g, "").replace(/^[-*]\s+/gm, "");
const shortDate = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const Mic = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const Wave = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const Send = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Emily, the digital yogi: type, dictate, or talk to her in voice mode. */
export function Emily({ suggestions = SUGGESTIONS, placeholder = "Ask Emily anything: where, when, your budget, your level…", context }: { suggestions?: string[]; placeholder?: string; context?: EmilyContext } = {}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const recRef = useRef<SR | null>(null);
  const voiceRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setCanListen(!!((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition)); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [turns, busy]);
  useEffect(() => { voiceRef.current = voiceMode; if (!voiceMode) { recRef.current?.stop(); window.speechSynthesis?.cancel(); } }, [voiceMode]);

  const speak = (say: string, then?: () => void) => {
    const s = window.speechSynthesis;
    if (!s) { then?.(); return; }
    s.cancel();
    const u = new SpeechSynthesisUtterance(plain(say));
    u.lang = "en-GB";
    const v = s.getVoices().find((x) => x.lang === "en-GB" && /female|libby|sonia|serena|kate|martha/i.test(x.name)) ?? s.getVoices().find((x) => x.lang === "en-GB");
    if (v) u.voice = v;
    u.rate = 1;
    u.onend = () => then?.();
    s.speak(u);
  };

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    const next: Turn[] = [...turns, { role: "user", content: question }];
    setTurns(next); setText(""); setBusy(true);
    try {
      const res = await fetch("/api/emily", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })), context }) });
      const data = (await res.json()) as EmilyResult;
      setTurns([...next, { role: "assistant", content: data.reply, result: data }]);
      if (voiceRef.current) speak(data.reply, () => { if (voiceRef.current) listen(true); });
    } catch {
      setTurns([...next, { role: "assistant", content: "Sorry, I couldn’t connect. Please try again." }]);
    } finally { setBusy(false); }
  };

  const listen = (autoSend: boolean) => {
    const W = window as unknown as Record<string, new () => SR>;
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return;
    if (recRef.current) { recRef.current.stop(); return; }
    const rec = new Ctor();
    rec.lang = "en-GB"; rec.interimResults = true; rec.continuous = false;
    let heard = "";
    rec.onresult = (e) => { heard = Array.from(e.results).map((r) => r[0].transcript).join(""); setText(heard); };
    rec.onend = () => { recRef.current = null; setListening(false); if (autoSend && heard.trim()) ask(heard); };
    rec.onerror = () => { recRef.current = null; setListening(false); };
    recRef.current = rec; setListening(true); rec.start();
  };

  const toggleVoice = () => {
    const on = !voiceMode;
    setVoiceMode(on);
    if (on) { voiceRef.current = true; speak(turns.length ? "I’m listening." : "Hi, I’m Emily. Tell me what kind of retreat you’re dreaming of.", () => listen(true)); }
  };

  return (
    <div className={`emily${turns.length ? " has-chat" : ""}`}>
      {turns.length > 0 && (
        <div className="emily-chat" aria-live="polite">
          {turns.map((t, i) => (
            <div key={i} className={`emily-msg ${t.role}`}>
              {t.role === "assistant" && <span className="emily-av" aria-hidden="true">E</span>}
              <div className="emily-bubble">
                <p style={{ whiteSpace: "pre-line" }}>{t.role === "assistant" ? rich(t.content) : t.content}</p>
                {t.result && (t.result.retreats.length > 0 || t.result.teachers.length > 0) && (
                  <div className="emily-cards">
                    {t.result.retreats.map((r) => (
                      <a key={r.slug} className="emily-card" href={`/retreats/${r.slug}`}>
                        {r.image && <img {...photo(r.image, THUMB)} alt="" loading="lazy" />}
                        <span><b>{r.title}</b><small>{r.place} · {r.days} days{r.next ? ` · from ${shortDate(r.next)}` : ""}</small>{r.from != null && <small className="price">from {gbp(r.from)} pp</small>}</span>
                      </a>
                    ))}
                    {t.result.teachers.map((x) => (
                      <a key={x.slug} className="emily-card" href={`/teachers/${x.slug}`}>
                        {x.photo && <img {...photo(x.photo, THUMB)} alt="" loading="lazy" />}
                        <span><b>{x.name}</b><small>Teacher · {x.place}</small><small>{x.styles.join(", ")}</small></span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="emily-msg assistant"><span className="emily-av" aria-hidden="true">E</span><div className="emily-bubble"><p className="emily-typing"><i /><i /><i /></p></div></div>}
          <div ref={endRef} />
        </div>
      )}
      <form className="emily-input" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <label htmlFor="emilyQ" className="visually-hidden">Ask Emily</label>
        <textarea id="emilyQ" rows={1} value={text} placeholder={listening ? "Listening…" : placeholder}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(text); } }} />
        <div className="emily-tools">
          {canListen && <button type="button" className={`emily-btn${listening && !voiceMode ? " on" : ""}`} onClick={() => listen(false)} aria-label={listening ? "Stop dictation" : "Dictate"} title="Dictate"><Mic /></button>}
          {canListen && <button type="button" className={`emily-btn voice${voiceMode ? " on" : ""}`} onClick={toggleVoice} aria-pressed={voiceMode} aria-label={voiceMode ? "End voice mode" : "Talk to Emily (voice mode)"} title="Voice mode"><Wave /></button>}
          <button type="submit" className="emily-btn send" disabled={!text.trim() || busy} aria-label="Send"><Send /></button>
        </div>
      </form>
      {voiceMode && <p className="emily-voice-note">{listening ? "Listening… speak now" : busy ? "Emily is thinking…" : "Emily is talking. Tap the wave to end voice mode."}</p>}
      {!turns.length && (
        <div className="emily-suggest">{suggestions.map((s) => <button key={s} type="button" onClick={() => ask(s)}>{s}</button>)}</div>
      )}
    </div>
  );
}
