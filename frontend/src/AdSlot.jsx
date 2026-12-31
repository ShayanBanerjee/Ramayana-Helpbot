import React from "react";
import { Megaphone } from "lucide-react";

/**
 * A plainly labelled advertisement: the superuser's own sponsor message, or a reserved space. No advertising
 * network is wired up, so nothing here follows a reader about. `level` is set for each tier in the dashboard:
 * 0 shows nothing, 1 the sidebar only, 2 the start page as well. It never appears among the answers or near
 * the question box.
 */
export default function AdSlot({ slot, level, sponsor }) {
  if (!level || (level === 1 && slot !== "sidebar")) return null;
  const words = sponsor?.text || "This space is reserved for a sponsor. Sponsors help keep Grantha free for everyone.";
  return (
    <div className="adSlot" data-slot={slot}>
      <Megaphone size={15} />
      <div className="adSlotText">
        <b>Advertisement</b>
        {sponsor?.text && sponsor.link?.startsWith("https://")
          ? <a href={sponsor.link} target="_blank" rel="sponsored noopener noreferrer">{words}</a>
          : <span>{words}</span>}
      </div>
    </div>
  );
}
