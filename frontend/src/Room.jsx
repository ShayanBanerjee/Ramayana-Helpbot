import React, { useEffect, useRef } from "react";
import { ArrowLeft, X } from "lucide-react";
import { Credit, picture } from "./pictures";
import useDismiss from "./useDismiss";

/**
 * The shell every sub-section opens in, so that all of them share one size, one banner, one place
 * for tabs, one way back and one way out (the close button, Escape, or a click outside).
 *
 * `art` is a picture id for the banner. With `back` set ({ label, onClick }) the room is showing one
 * thing inside itself: the banner steps aside and the bar holds the way back. `top` is any value;
 * when it changes, the room scrolls up again.
 */
export default function Room({
  title, sanskrit, subtitle, label = title, art, focus = "50% 40%",
  tabs, tab, onTab, back, top, className = "", onClose, children,
}) {
  const panelRef = useDismiss(onClose);
  const scrollRef = useRef(null);
  const tabsRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [top]);
  useEffect(() => {
    const row = tabsRef.current;
    const active = row?.querySelector(".active");
    if (active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [tab]);

  return (
    <div className="shlokaOverlay" onClick={onClose}>
      <div
        className={"shlokaPanel room " + className}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="shlokaCloseBtn roomClose" onClick={onClose} title="Close" type="button">
          <X size={20} />
        </button>
        <div className="roomScroll" ref={scrollRef}>
          {back ? (
            <div className="roomBar">
              <button type="button" className="roomBack" onClick={back.onClick}>
                <ArrowLeft size={18} /> {back.label}
              </button>
            </div>
          ) : (
            <>
              <header className="roomBanner">
                <img className="roomBannerArt" src={picture(art).src} alt="" style={{ objectPosition: focus }} />
                <div className="roomTitle">
                  {sanskrit && <p lang="sa">{sanskrit}</p>}
                  <h2>{title}</h2>
                  <p>{subtitle}</p>
                </div>
                <Credit id={art} />
              </header>
              {tabs?.length > 1 && (
                <div className="roomBar">
                  <div className="shlokaTabs" ref={tabsRef}>
                    {tabs.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={"shlokaTab" + (t.id === tab ? " active" : "")}
                        aria-pressed={t.id === tab}
                        onClick={() => onTab(t.id)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          <div className="roomBody">{children}</div>
        </div>
      </div>
    </div>
  );
}
