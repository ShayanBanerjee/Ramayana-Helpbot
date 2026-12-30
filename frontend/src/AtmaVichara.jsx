import React, { useState } from "react";
import { X, Eye, RotateCcw } from "lucide-react";
import { ADVAITA_IDEAS, ART, ATMAN_CORE, KOSHAS, artUrl } from "./libraryData";
import useDismiss from "./useDismiss";

/**
 * "Who am I?" — a guided self-inquiry through the five sheaths. Each answer
 * the reader sets aside falls away from the figure, until only the light that
 * was behind all of them is left.
 */
export default function AtmaVichara({ onClose, onAsk }) {
  const [step, setStep] = useState(0);
  const panelRef = useDismiss(onClose);
  const done = step >= KOSHAS.length;
  const kosha = KOSHAS[step];

  const ask = (text) => {
    onAsk(text, { agent: "atman" });
    onClose();
  };

  return (
    <div className="shlokaOverlay" onClick={onClose}>
      <div
        className="shlokaPanel atmaPanel"
        role="dialog"
        aria-modal="true"
        aria-label="Who am I?"
        tabIndex={-1}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shlokaHeader">
          <div className="shlokaHeaderTitle">
            <span className="shlokaHeaderIcon">
              <Eye size={17} />
            </span>
            <div>
              <h2>Who am I?</h2>
              <p>A self-inquiry from Advaita Vedanta. Take each answer seriously before you let it go.</p>
            </div>
          </div>
          <button className="shlokaCloseBtn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        <div className="atmaBody">
          <div className="atmaInquiry">
            <div className={"koshaFigure" + (done ? " revealed" : "")} aria-hidden="true">
              {KOSHAS.map((k, i) => (
                <span
                  key={k.id}
                  className={"koshaRing" + (i < step ? " shed" : "") + (i === step ? " current" : "")}
                  style={{ "--i": i }}
                />
              ))}
              <span className="koshaLight" />
            </div>

            <div className="atmaStep" aria-live="polite">
              {done ? (
                <>
                  <p className="koshaSanskrit" lang="sa">{ATMAN_CORE.sanskrit}</p>
                  <h3>{ATMAN_CORE.title}</h3>
                  <p>{ATMAN_CORE.text}</p>
                  <blockquote className="folioVoice">
                    <p>{ATMAN_CORE.quote}</p>
                    <cite>{ATMAN_CORE.cite}</cite>
                  </blockquote>
                  <div className="atmaActions">
                    <button type="button" className="btnPrimary" onClick={() => ask("Who am I, according to Advaita Vedanta?")}>
                      Ask Atman: who am I?
                    </button>
                    <button type="button" className="atmaReset" onClick={() => setStep(0)}>
                      <RotateCcw size={14} /> Begin again
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="koshaSanskrit" lang="sa">{kosha.sanskrit}</p>
                  <p className="koshaGloss">
                    {kosha.name}, {kosha.gloss}
                  </p>
                  <h3>“{kosha.claim}”</h3>
                  <p>{kosha.inquiry}</p>
                  <div className="atmaActions">
                    <button type="button" className="btnPrimary" onClick={() => setStep(step + 1)}>
                      Not this
                    </button>
                    {step > 0 && (
                      <button type="button" className="atmaReset" onClick={() => setStep(step - 1)}>
                        Go back
                      </button>
                    )}
                    <span className="atmaCount">{step + 1} of {KOSHAS.length}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="atmaIdeas">
            <figure>
              <img src={artUrl("shankara")} alt={ART.shankara.alt} loading="lazy" />
              <figcaption>{ART.shankara.credit}</figcaption>
            </figure>
            <dl>
              {ADVAITA_IDEAS.map((i) => (
                <div key={i.term}>
                  <dt>
                    {i.term} <span>{i.gloss}</span>
                  </dt>
                  <dd>
                    {i.text}{" "}
                    <button type="button" className="inlineAsk" onClick={() => ask(i.ask)}>
                      Ask about this
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
