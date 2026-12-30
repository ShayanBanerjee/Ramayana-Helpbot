import React from "react";
import { CalendarDays, Lightbulb, MapPin, Plane, TrainFront } from "lucide-react";
import Room from "./Room";
import { Credit, Picture } from "./pictures";
import { AYODHYA_OVERVIEW, AYODHYA_PLACES, AYODHYA_PRACTICAL } from "./ayodhyaData";

const MODE_ICON = { "By air": Plane, "By rail": TrainFront, "By road": MapPin };

/** Ayodhya today: its temples and river steps, in photographs, and how to visit. */
export default function AyodhyaSpecial({ onClose, onAsk }) {
  const ask = (text) => {
    onAsk(text);
    onClose();
  };
  const visit = [
    ...AYODHYA_PRACTICAL.gettingThere.map((g) => ({ ...g, Icon: MODE_ICON[g.mode] })),
    { mode: "Best time to visit", detail: AYODHYA_PRACTICAL.bestTime, Icon: CalendarDays },
  ];

  return (
    <Room
      title="Ayodhya Special"
      sanskrit="अयोध्या"
      subtitle="Rama's city today: what to see there, and why each place matters."
      art="place:sarayu"
      focus="50% 50%"
      onClose={onClose}
    >
      <p className="roomLede">{AYODHYA_OVERVIEW}</p>
      <div className="cityPlaces">
        {AYODHYA_PLACES.map((p) => (
          <article key={p.id} className={"cityPlace" + (p.image ? "" : " plain")}>
            {p.image && (
              <figure>
                <Picture id={`place:${p.image}`} />
                <figcaption><Credit id={`place:${p.image}`} /></figcaption>
              </figure>
            )}
            <div>
              <p className="placeEra">{p.tag}</p>
              <h3>{p.name}</h3>
              <p>{p.summary}</p>
              <p>{p.importance}</p>
              <p className="cityTip"><Lightbulb size={18} /> {p.tip}</p>
              <button
                type="button"
                className="quietBtn"
                onClick={() => ask(`Tell me about ${p.name} in Ayodhya and its role in the Ramayana.`)}
              >
                Ask about {p.name}
              </button>
            </div>
          </article>
        ))}
      </div>
      <h3 className="roomHeading">Getting there, and when to go</h3>
      <dl className="visitList">
        {visit.map(({ mode, detail, Icon }) => (
          <div key={mode}>
            <Icon size={20} />
            <dt>{mode}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
    </Room>
  );
}
