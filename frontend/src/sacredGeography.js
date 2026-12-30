// The places of the Ramayana and the wider tradition. `lat` and `lon` are real coordinates; at()
// turns them into a position on /sacred-map.jpg, which backend/scripts/make_map.py draws in the same
// projection and bounds. `nudge` moves a marker by a few pixels where two places nearly touch.
// Identifying a modern place with one in the story is tradition, so `tradition` always says who
// holds it. Photographs, one per id, are in placePhotos.json.

const WEST = 66.5;
const EAST = 92.5;
const NORTH = 35.5;
export const MAP_W = 1000;
export const MAP_H = 1269.5;

const mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const PER_RADIAN = MAP_W / (((EAST - WEST) * Math.PI) / 180);

/** Where a coordinate falls on the map, in its 1000-wide units. */
export const at = ({ lat, lon }) => ({
  x: ((lon - WEST) / (EAST - WEST)) * MAP_W,
  y: (mercator(NORTH) - mercator(lat)) * PER_RADIAN,
});

/** Straight-line distance in km. */
export function kmBetween(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export const PLACE_GROUPS = [
  { id: "road", label: "Rama's road", blurb: "Fourteen years on foot, from Ayodhya to Lanka." },
  { id: "near", label: "Also in the epic", blurb: "Places off the road that tradition ties to the story." },
  { id: "beyond", label: "Beyond the epic", blurb: "The rivers, peaks and cities of the Puranas and the Mahabharata." },
];

// The road is in the order the story walks it; Previous and Next, and the drawn route, follow it.
export const SACRED_PLACES = [
  {
    id: "ayodhya", group: "road", name: "Ayodhya", modern: "Uttar Pradesh, India", era: "Birth and return",
    lat: 26.8, lon: 82.2, major: true, side: "right",
    summary:
      "Capital of Kosala on the Sarayu, where Rama is born, loses a throne overnight, and comes back to it fourteen years later. The poem opens in Dasharatha's court here, and its sixth book closes with Rama's coronation.",
    cite: "Valmiki Ramayana, Griffith, p. 1801",
    tradition:
      "One of the Sapta Puri, the seven cities held to grant liberation. The temple at the traditional birthplace was consecrated in January 2024.",
  },
  {
    id: "shringverpur", group: "road", name: "Shringverpur", modern: "On the Ganga, near Prayagraj, India", era: "Leaving home",
    lat: 25.59, lon: 81.64, side: "left",
    summary:
      "The poem's Shringavera, home of Guha, chief of the Nishadas. He offers Rama his whole kingdom, sits up through the night beside Lakshmana while Rama sleeps on the ground, and has the three ferried across the Ganga in the morning.",
    cite: "Valmiki Ramayana, Griffith, p. 555",
    tradition:
      "The river steps are still pointed out as the place of the crossing. Archaeologists have uncovered a great brick water tank here, about two thousand years old.",
  },
  {
    id: "prayag", group: "road", name: "Prayag", modern: "Prayagraj, Uttar Pradesh, India", era: "Early exile",
    lat: 25.43, lon: 81.88, nudge: [9, 7], side: "right",
    summary:
      "Bharadvaja's hermitage, where the Ganga meets the Yamuna. The sage takes the three in for a night and tells them where to live: the hill of Chitrakoot. Later he feeds the whole of Bharata's army.",
    cite: "Valmiki Ramayana, Griffith, p. 576",
    tradition:
      "The meeting of the rivers, the Sangam, is one of the holiest bathing places in India, and the site of the largest Kumbh Mela.",
  },
  {
    id: "chitrakoot", group: "road", name: "Chitrakoot", modern: "Uttar Pradesh and Madhya Pradesh, India", era: "Early exile",
    lat: 25.18, lon: 80.87, side: "left",
    summary:
      "A hill above the Mandakini where they build their first hut and, for a while, are happy. Bharata comes with the whole court to beg Rama to return. Rama refuses, and Bharata carries his sandals home to rule in his name.",
    cite: "Valmiki Ramayana, Griffith, p. 801",
    tradition: "Pilgrims bathe at Ramghat and walk around Kamadgiri, the hill held to be where the three lived.",
  },
  {
    id: "ramtek", group: "road", name: "Ramtek", modern: "Near Nagpur, Maharashtra, India", era: "The forest years",
    lat: 21.4, lon: 79.33, side: "right",
    summary:
      "The poem sends Rama from hermitage to hermitage through the Dandaka forest for ten years, promising the sages protection from the rakshasas. It names few places that can be found on a map today.",
    tradition:
      "Local belief holds that Rama rested on this hill. Many scholars take it for the Ramagiri where Kalidasa's exiled lover sees the cloud messenger. Its oldest temples are from the 5th century.",
  },
  {
    id: "panchavati", group: "road", name: "Panchavati", modern: "Nashik, Maharashtra, India", era: "The abduction",
    lat: 20.007, lon: 73.79, major: true, side: "right",
    summary:
      "The hut among five banyans near the Godavari. Shurpanakha finds them here. So does the golden deer. While Rama follows it, Ravana comes to the door dressed as a beggar, and Sita is gone.",
    cite: "Valmiki Ramayana, Griffith, p. 891",
    tradition: "Panchavati is now a quarter of Nashik. Pilgrims bathe at Ramkund and visit a cave shrine known as Sita Gufa.",
  },
  {
    id: "pampa", group: "road", name: "Pampa", modern: "Near Anegundi, Karnataka, India", era: "The search",
    lat: 15.354, lon: 76.477, nudge: [-9, -9], side: "left",
    summary:
      "A lake of lotuses. Sabari, an old ascetic who has waited years to see him, receives Rama nearby and then leaves the world. The spring flowers on the shore undo him, and he weeps for Sita.",
    cite: "Valmiki Ramayana, Griffith, p. 1150",
    tradition:
      "Pampa Sarovar is counted among five sacred lakes. The story that Sabari tasted each fruit before offering it is a later and much loved addition; Valmiki doesn't tell it.",
  },
  {
    id: "kishkindha", group: "road", name: "Kishkindha", modern: "Hampi and Anegundi, Karnataka, India", era: "The alliance",
    lat: 15.335, lon: 76.46, nudge: [7, 7], major: true, side: "right",
    summary:
      "The cave city of the vanaras. Rama meets Hanuman, makes an ally of Sugriva, and kills Vali from hiding, the act readers have argued over ever since. From here the search parties go out in four directions.",
    tradition: "The boulder hills around Hampi are held to be Kishkindha, and Anjanadri, in the picture, to be Hanuman's birthplace.",
  },
  {
    id: "rameswaram", group: "road", name: "Rameswaram", modern: "Tamil Nadu, India", era: "The crossing",
    lat: 9.288, lon: 79.317, nudge: [-8, -5], major: true, side: "left",
    summary:
      "The army reaches the sea. Rama waits three days for the ocean to let him pass, then reaches for his bow. The ocean god gives way, and Nala builds the bridge.",
    cite: "Valmiki Ramayana, Griffith, p. 1586",
    tradition:
      "Tradition says Rama worshipped Shiva here, and the linga of the Ramanathaswamy temple is held to be the one Sita shaped from sand. Its corridors are among the longest of any temple in India.",
  },
  {
    id: "dhanushkodi", group: "road", name: "Dhanushkodi", modern: "The tip of Pamban island, India", era: "The crossing",
    lat: 9.152, lon: 79.446, nudge: [8, 3], side: "right",
    summary:
      "The last land before Lanka. A chain of shoals runs from here to Sri Lanka, known as Rama Setu or Adam's Bridge, and shows pale under the water in pictures from space.",
    tradition:
      "The name means the end of the bow: with it, people say, Rama broke the bridge after the war. The town was destroyed by a cyclone in December 1964 and never rebuilt.",
  },
  {
    id: "lanka", group: "road", name: "Lanka", modern: "Sri Lanka", era: "The war",
    lat: 6.93, lon: 80.81, major: true, side: "right",
    summary:
      "Ravana's golden city. Hanuman finds Sita in the ashoka grove and sets the city alight. The war is fought at its gates, Ravana falls, and Sita walks through fire.",
    cite: "Valmiki Ramayana, Griffith, p. 1445",
    tradition:
      "Sri Lanka has dozens of places tied to the story. The Seetha Amman temple at Seetha Eliya, in the picture, is held to stand by the grove where she was kept.",
  },

  {
    id: "janakpur", group: "near", name: "Janakpur", modern: "Madhesh Province, Nepal", era: "The wedding",
    lat: 26.73, lon: 85.92, major: true, side: "right",
    summary:
      "Mithila, the city of King Janaka, who finds Sita in a furrow as he ploughs. Rama lifts and breaks Shiva's bow here, and marries her.",
    cite: "Valmiki Ramayana, Griffith, p. 281",
    tradition: "The Janaki Mandir marks the traditional site. Every winter the wedding is acted out again at Vivah Panchami.",
  },
  {
    id: "bithoor", group: "near", name: "Bithoor", modern: "Near Kanpur, Uttar Pradesh, India", era: "The last book",
    lat: 26.61, lon: 80.27, side: "left",
    summary:
      "In the last book Sita, sent away, is sheltered by Valmiki. Her sons Kusha and Lava are born in his hermitage and learn the poem by heart, and one day sing it to their father.",
    tradition: "Bithoor, on the Ganga, is one of several places that claim Valmiki's hermitage.",
  },
  {
    id: "lepakshi", group: "near", name: "Lepakshi", modern: "Andhra Pradesh, India", era: "The abduction",
    lat: 13.8, lon: 77.61, side: "right",
    summary:
      "Old Jatayu, king of vultures, throws himself at Ravana's chariot and is cut down. He lives just long enough to tell Rama which way Sita was taken.",
    cite: "Valmiki Ramayana, Griffith, p. 1115",
    tradition:
      "People here say this is where he fell. The village is famous for its 16th-century Virabhadra temple and for this Nandi, carved from one block of granite.",
  },
  {
    id: "bhadrachalam", group: "near", name: "Bhadrachalam", modern: "Telangana, India", era: "The forest years",
    lat: 17.67, lon: 80.89, major: true, side: "right",
    summary:
      "On the Godavari, in what the poem calls the Dandaka forest. The nearby village of Parnasala also claims the hut from which Sita was taken.",
    tradition:
      "The temple was built in the 17th century by Kancharla Gopanna, known as Ramadasu, who was jailed for spending the tax money on it. The songs he wrote are still sung.",
  },

  {
    id: "kailash", group: "beyond", name: "Mount Kailash", modern: "Tibet", era: "Shiva's mountain",
    lat: 31.067, lon: 81.312, major: true, side: "left",
    summary:
      "The seat of Shiva and Parvati. Ravana once tried to uproot it. Shiva pressed down with a toe, and the king of Lanka, pinned below, sang to him.",
    tradition: "Sacred to Hindus, Buddhists, Jains and followers of Bon. Pilgrims walk around it, and nobody is known to have climbed it.",
  },
  {
    id: "gangotri", group: "beyond", name: "Gangotri", modern: "Uttarakhand, India", era: "The descent of the Ganga",
    lat: 30.994, lon: 78.941, nudge: [-7, -7], side: "left",
    summary:
      "King Bhagiratha stands in penance for ages to bring the river down from heaven, so that its water can free his ancestors. Shiva catches her in his hair, so that her fall won't break the earth.",
    tradition: "The temple marks where he is said to have prayed. The river now rises from a glacier about 19 km further up.",
  },
  {
    id: "kedarnath", group: "beyond", name: "Kedarnath", modern: "Uttarakhand, India", era: "Shiva",
    lat: 30.735, lon: 79.067, nudge: [-6, 8], side: "left",
    summary: "After the great war the Pandavas come looking for Shiva, to be forgiven for killing their own kin.",
    tradition:
      "Tradition says he fled from them as a bull, and that the stone worshipped here is its hump. One of the twelve jyotirlingas, at about 3,580 metres, closed by snow for half the year.",
  },
  {
    id: "badrinath", group: "beyond", name: "Badrinath", modern: "Uttarakhand, India", era: "Vishnu",
    lat: 30.744, lon: 79.493, nudge: [10, 0], side: "right",
    summary: "The hermitage of Nara and Narayana, the two sages who are Vishnu in two forms, and who return as Arjuna and Krishna.",
    tradition: "One of the four dhams at the corners of India. Tradition credits Adi Shankara with restoring its worship.",
  },
  {
    id: "haridwar", group: "beyond", name: "Haridwar", modern: "Uttarakhand, India", era: "The Ganga",
    lat: 29.957, lon: 78.171, side: "left",
    summary:
      "Where the Ganga leaves the mountains for the plains. The Puranas place Daksha's sacrifice near here, the one Sati walked into and Shiva destroyed.",
    tradition: "One of the four Kumbh cities. Lamps are floated on the river at Har Ki Pauri every evening.",
  },
  {
    id: "kurukshetra", group: "beyond", name: "Kurukshetra", modern: "Haryana, India", era: "The Bhagavad Gita",
    lat: 29.96, lon: 76.83, major: true, side: "left",
    summary:
      "The field of dharma. Two armies of cousins face each other, Arjuna puts down his bow, and Krishna speaks the Gita to him before a single arrow flies.",
    tradition: "Pilgrims bathe in Brahma Sarovar, especially at a solar eclipse. A banyan at nearby Jyotisar is shown as the spot where the Gita was spoken.",
  },
  {
    id: "vrindavan", group: "beyond", name: "Vrindavan", modern: "Uttar Pradesh, India", era: "Krishna's childhood",
    lat: 27.58, lon: 77.7, nudge: [7, -5], major: true, side: "right",
    summary: "The woods and riverbank where Krishna grazes cattle, plays his flute, dances on the serpent Kaliya, and is loved.",
    tradition: "Kesi Ghat, in the picture, is held to be where he killed the horse demon Keshi.",
  },
  {
    id: "govardhan", group: "beyond", name: "Govardhan", modern: "Uttar Pradesh, India", era: "Krishna's childhood",
    lat: 27.5, lon: 77.46, nudge: [-7, 5], side: "left",
    summary:
      "Krishna tells the herders to honour their own hill instead of Indra. Indra answers with a flood. Krishna lifts the hill on one finger and holds it over them for seven days.",
    tradition: "Pilgrims walk the 21 km around the hill, many barefoot. Kusum Sarovar, in the picture, is on the way.",
  },
  {
    id: "naimisharanya", group: "beyond", name: "Naimisharanya", modern: "Uttar Pradesh, India", era: "Where the Puranas are told",
    lat: 27.35, lon: 80.48, side: "right",
    summary: "The forest where the storyteller Suta sits down among the sages and begins. Most of the Puranas open here.",
    tradition: "Also called Neemsar. Pilgrims bathe in Chakra Tirtha, a round spring said to be where the rim of Brahma's wheel came to rest.",
  },
  {
    id: "varanasi", group: "beyond", name: "Varanasi", modern: "Uttar Pradesh, India", era: "Shiva's city",
    lat: 25.3, lon: 83.0, major: true, side: "right",
    summary:
      "Kashi, the city of light, which Shiva is said never to leave. King Harishchandra, who would not break his word, ends up tending its cremation ground.",
    tradition: "To die here is held to bring release. The fires at Manikarnika and Harishchandra ghats burn day and night.",
  },
  {
    id: "gaya", group: "beyond", name: "Gaya", modern: "Bihar, India", era: "The ancestors",
    lat: 24.78, lon: 85.0, side: "right",
    summary: "Vishnu sets his foot on the demon Gaya, whose body was so holy that everyone who saw it went to heaven.",
    tradition:
      "Families come to make offerings to their dead at the Vishnupad temple, built over a footprint in rock and rebuilt in the 18th century by Ahilyabai Holkar.",
  },
  {
    id: "ujjain", group: "beyond", name: "Ujjain", modern: "Madhya Pradesh, India", era: "Avanti",
    lat: 23.18, lon: 75.77, side: "left",
    summary: "Ancient Avanti, on the Shipra. Krishna and Balarama come here as boys, to study under Sandipani.",
    tradition: "Home of the Mahakaleshwar jyotirlinga, and one of the four Kumbh cities.",
  },
  {
    id: "dwarka", group: "beyond", name: "Dwarka", modern: "Gujarat, India", era: "Krishna the king",
    lat: 22.238, lon: 68.968, major: true, side: "right",
    summary: "The city Krishna builds by the western sea to keep his people safe. On the day he leaves the world, the sea takes it back.",
    tradition: "One of the four dhams and of the Sapta Puri. The Dwarkadhish temple stands where his palace is said to have been.",
  },
  {
    id: "somnath", group: "beyond", name: "Somnath", modern: "Gujarat, India", era: "Prabhasa",
    lat: 20.888, lon: 70.401, side: "right",
    summary:
      "Prabhasa, where the Moon, cursed to waste away, bathes and worships Shiva and begins to wax again. Here too Krishna's clan destroys itself.",
    tradition: "Named first among the twelve jyotirlingas. Broken and rebuilt many times; the present temple dates from 1951.",
  },
  {
    id: "puri", group: "beyond", name: "Puri", modern: "Odisha, India", era: "Jagannath",
    lat: 19.805, lon: 85.818, major: true, side: "right",
    summary: "King Indradyumna longs to see Vishnu, and is given an unfinished image in wood: Jagannath, lord of the world.",
    tradition: "The 12th-century temple is one of the four dhams. Each summer the gods ride out in great wooden chariots, built new every year.",
  },
  {
    id: "tirumala", group: "beyond", name: "Tirumala", modern: "Andhra Pradesh, India", era: "Venkateswara",
    lat: 13.683, lon: 79.347, side: "right",
    summary: "Vishnu comes down to the hill of Venkata, and stays for the sake of this present, difficult age.",
    tradition: "The seven hills are held to be the coils of the serpent Shesha. It is one of the most visited temples in the world.",
  },
  {
    id: "kanchipuram", group: "beyond", name: "Kanchipuram", modern: "Tamil Nadu, India", era: "City of temples",
    lat: 12.838, lon: 79.703, nudge: [2, 4], major: true, side: "right",
    summary: "The one southern city among the Sapta Puri, sacred to Shiva, to Vishnu, and to the Goddess as Kamakshi.",
    tradition: "The Kailasanathar temple in the picture was built by the Pallava kings in the early 8th century.",
  },
];

export const placesIn = (group) => SACRED_PLACES.filter((p) => p.group === group);
export const placeById = (id) => SACRED_PLACES.find((p) => p.id === id) || null;
