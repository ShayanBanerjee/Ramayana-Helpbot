import React from "react";
import { Database, Mail, ShieldQuestion } from "lucide-react";
import Logo from "./Logo";
import Room from "./Room";
import { PLACE_PHOTOS } from "./pictures";

const CONTACT_EMAIL = "shayanbanerjee96@gmail.com";

export default function ContactPanel({ onClose }) {
  return (
    <Room
      title="Contact & About"
      sanskrit="संपर्क"
      subtitle="Questions, corrections to a citation, or feedback on the assistant."
      art="bharadvaja"
      focus="50% 68%"
      onClose={onClose}
    >
      <div className="aboutIntro">
        <Logo size={88} />
        <p className="roomLede">
          Grantha answers from the texts themselves: the Valmiki Ramayana, the Bhagavad Gita, the Puranas, the Upanishads
          and more. Every answer is traced back to the page it came from.
        </p>
      </div>
      <dl className="aboutFacts">
        <div>
          <Mail size={22} />
          <dt>Email</dt>
          <dd><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></dd>
        </div>
        <div>
          <ShieldQuestion size={22} />
          <dt>A note on scope</dt>
          <dd>
            This assistant answers from its indexed texts only, and declines topics outside them. It is a study companion,
            not a substitute for guidance from a qualified scholar or guru.
          </dd>
        </div>
        <div>
          <Database size={22} />
          <dt>What is kept</dt>
          <dd>
            Questions, answers and feedback are saved, and the people who run Grantha read them to correct and improve it.
            Questions are sent to an AI provider to be answered. Deleting a conversation deletes it here too.
          </dd>
        </div>
      </dl>
      <h3 className="roomHeading">Picture credits</h3>
      <p className="roomNote">
        The paintings are from museums that place them in the public domain, and each is credited where it is shown. The
        photographs of places are by these photographers on Wikimedia Commons, resized to fit.
      </p>
      <ul className="creditList">
        {PLACE_PHOTOS.map((p) => (
          <li key={p.id}>
            <a href={p.page} target="_blank" rel="noreferrer">{p.alt}</a>
            <span>
              {p.by}, {p.licenceUrl ? <a href={p.licenceUrl} target="_blank" rel="noreferrer">{p.licence}</a> : p.licence}
            </span>
          </li>
        ))}
      </ul>
      <p className="epigraph roomEpigraph">जय सीताराम</p>
    </Room>
  );
}
