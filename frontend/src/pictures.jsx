import React from "react";
import { ART, artUrl } from "./libraryData";
import PHOTOS from "./placePhotos.json";

// One way to show any picture the site has: a painting by its id in art.json, or a photograph of a
// real place as "place:<id>" from placePhotos.json. Photographs carry their licence with them, so
// show <Credit> wherever one is shown large; Contact lists every credit.

const PHOTO_ALT = {
  ayodhya: "A lit stone gateway inside the Ram temple complex, Ayodhya",
  badrinath: "The painted front of Badrinath temple under the mountains",
  bhadrachalam: "Bhadrachalam seen from the river Godavari",
  bithoor: "The river ghats at Bithoor",
  chitrakoot: "Boats and temples along the Mandakini at Chitrakoot",
  dhanushkodi: "The ruined church at Dhanushkodi, standing in sand",
  dwarka: "The tall spire of the Dwarkadhish temple",
  gangotri: "The temple at Gangotri beside the young river",
  gaya: "The dark stone Vishnupad temple at Gaya",
  govardhan: "The sandstone pavilions of Kusum Sarovar, reflected in its water",
  "guptar-ghat": "A flagged boat on the Sarayu at sunset",
  "hanuman-garhi": "The red spire of Hanuman Garhi, Ayodhya",
  haridwar: "Priests raise lamps of fire to the Ganga at Har Ki Pauri, Haridwar",
  janakpur: "The white palace-like Janaki Mandir in Janakpur",
  kailash: "The snow-covered north face of Mount Kailash",
  "kanak-bhavan": "The palace front of Kanak Bhavan",
  kanchipuram: "The sandstone Kailasanathar temple at Kanchipuram",
  kedarnath: "The stone temple of Kedarnath below snow peaks",
  kishkindha: "Boulders on Anjanadri hill, with the Hanuman temple at the top",
  kurukshetra: "The wide tank of Brahma Sarovar at Kurukshetra",
  lanka: "The Seetha Amman temple in the hills of Sri Lanka",
  lepakshi: "The great stone Nandi at Lepakshi, with the Jatayu rock behind",
  naimisharanya: "Bathers at the round tank of Chakra Tirtha, Naimisharanya",
  pampa: "Lotus leaves covering Pampa Sarovar, below hills of boulders",
  panchavati: "The Godavari ghats at Panchavati in Nashik",
  prayag: "Boats at the meeting of the rivers, Prayagraj",
  puri: "The white spires of the Jagannath temple, Puri",
  rameswaram: "The long painted corridor of the Ramanathaswamy temple",
  ramtek: "The red sandstone remains of the Trivikrama temple on Ramtek hill",
  sarayu: "Ayodhya's riverfront on the Sarayu",
  "sarayu-ghats": "Ram ki Paidi at night, its lit temples reflected in the water",
  setu: "The chain of shoals between India and Sri Lanka, seen from space",
  shringverpur: "The Ganga at Shringverpur",
  somnath: "The carved front of Somnath temple",
  tirumala: "The white gateway tower of the Tirumala temple",
  ujjain: "Bathers at Ram Ghat on the Shipra, Ujjain",
  varanasi: "The ghats of Varanasi rising from the Ganga",
  vrindavan: "Kesi Ghat at Vrindavan, seen across the Yamuna",
};

// Places that have no photograph yet are shown by a painting of their story, credited as a painting.
const PLACE_ART = {
  gangasagar: "ganga", kalighat: "shiva-devi", tamluk: "garuda", triveni: "madhu-kaitabha", phulia: "durga",
  nabadwip: "brahma-calves", kenduli: "storm", bakreshwar: "viradha", tarapith: "raktabija", sitakunda: "forest",
  kamakhya: "naraka",
};

export function picture(id) {
  if (id.startsWith("place:")) {
    const name = id.slice(6);
    const photo = PHOTOS[name];
    if (!photo) return picture(PLACE_ART[name]);
    return { src: `/places/${name}.jpg`, small: `/places/${name}-sm.jpg`, alt: PHOTO_ALT[name] || "", photo, w: photo.w, h: photo.h };
  }
  const art = ART[id];
  return { src: artUrl(id), small: artUrl(id, true), alt: art.alt, credit: art.credit, w: art.w, h: art.h };
}

export const PLACE_PHOTOS = Object.entries(PHOTOS).map(([id, photo]) => ({ id, alt: PHOTO_ALT[id] || id, ...photo }));

export function Picture({ id, small = false, decorative = false, className = "" }) {
  const p = picture(id);
  return <img className={className} src={small ? p.small : p.src} alt={decorative ? "" : p.alt} width={p.w} height={p.h} loading="lazy" />;
}

export function Credit({ id }) {
  const { photo, credit } = picture(id);
  if (!photo) return <span className="credit">{credit}</span>;
  return (
    <span className="credit">
      Photo: <a href={photo.page} target="_blank" rel="noreferrer">{photo.by}</a>,{" "}
      {photo.licenceUrl ? <a href={photo.licenceUrl} target="_blank" rel="noreferrer">{photo.licence}</a> : photo.licence}
    </span>
  );
}
