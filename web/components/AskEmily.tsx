import { Emily } from "./Emily";

/** A compact "Ask Emily" panel for other pages (Find a teacher, Magazine, Journal). */
export function AskEmily({ title = "Ask Emily, our digital yogi", lede, suggestions, placeholder, band = false }: { title?: string; lede: string; suggestions?: string[]; placeholder?: string; band?: boolean }) {
  return (
    <section className={`emily-section${band ? "" : " plain"}`} id="ask-emily" aria-labelledby="askEmilyTitle">
      <div className="wrap">
        <div className="emily-intro">
          <span className="emily-face" aria-hidden="true">E</span>
          <div><p className="eyebrow">Ask Emily</p><h2 id="askEmilyTitle">{title}</h2><p className="lede">{lede}</p></div>
        </div>
        <Emily suggestions={suggestions} placeholder={placeholder} />
      </div>
    </section>
  );
}
