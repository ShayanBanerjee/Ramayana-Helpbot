import React, { useState } from "react";
import { BookOpen, MapPin, Users } from "lucide-react";
import Room from "./Room";
import { Credit, Picture } from "./pictures";
import { LegendCard } from "./cards";
import { LEGENDS, LEGEND_REGIONS, legendById, legendsIn } from "./legendsData";
import { placeById } from "./sacredGeography";

function Legend({ legend, onAsk, onMap, onOpen }) {
  const place = placeById(legend.place);
  const next = LEGENDS[(LEGENDS.indexOf(legend) + 1) % LEGENDS.length];
  const { scripture } = legend;
  return (
    <article className="legend">
      <figure>
        <Picture id={legend.image} />
        <figcaption><Credit id={legend.image} /></figcaption>
      </figure>
      <div className="legendText">
        <p className="placeEra">{place.name}, {place.modern}</p>
        <h3>{legend.title}</h3>
        {legend.story.map((p) => <p key={p.slice(0, 30)}>{p}</p>)}

        <dl className="legendSources">
          <div>
            <dt><BookOpen size={17} /> In the books</dt>
            <dd>
              {scripture.text}
              {scripture.quote && (
                <blockquote>{scripture.quote.split(" / ").map((line) => <span key={line}>{line}</span>)}</blockquote>
              )}
              {scripture.cite && <cite>{scripture.cite}</cite>}
            </dd>
          </div>
          <div>
            <dt><Users size={17} /> Told by people</dt>
            <dd>{legend.told}</dd>
          </div>
        </dl>

        <div className="placeActions">
          <button type="button" className="btnPrimary" onClick={() => onAsk(legend.ask, { agent: "katha" })}>Ask what the scriptures say</button>
          <button type="button" className="quietBtn withIcon" onClick={() => onMap(place.id)}><MapPin size={16} /> See it on the map</button>
        </div>
        <button type="button" className="quietBtn" onClick={() => onOpen(next.id)}>Next legend: {next.title}</button>
      </div>
    </article>
  );
}

/** Lok Katha: what people tell about places, set beside what the books record. */
export default function Legends({ onClose, onAsk, onMap = () => {}, initial = null }) {
  const [openId, setOpenId] = useState(initial);
  const legend = legendById(openId);
  const [region, setRegion] = useState(legend?.region || "bengal");
  const shown = LEGEND_REGIONS.find((r) => r.id === region);

  return (
    <Room
      title="Local legends"
      sanskrit="लोककथा"
      subtitle="Stories people tell about the places they love, with what the scriptures say beside them."
      art="storm"
      focus="50% 45%"
      tabs={LEGEND_REGIONS}
      tab={region}
      onTab={setRegion}
      back={legend && {
        label: `Legends of ${LEGEND_REGIONS.find((r) => r.id === legend.region).label}`,
        onClick: () => { setRegion(legend.region); setOpenId(null); },
      }}
      top={openId}
      onClose={onClose}
    >
      {legend ? (
        <Legend
          key={legend.id}
          legend={legend}
          onOpen={setOpenId}
          onAsk={(text, opts) => { onAsk(text, opts); onClose(); }}
          onMap={(place) => { onClose(); onMap(place); }}
        />
      ) : (
        <>
          <p className="roomLede">{shown.blurb}</p>
          <div className="legendGrid">
            {legendsIn(region).map((l) => <LegendCard key={l.id} legend={l} onClick={() => setOpenId(l.id)} />)}
          </div>
        </>
      )}
    </Room>
  );
}
