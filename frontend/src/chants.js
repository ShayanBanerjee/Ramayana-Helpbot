/**
 * Real Sanskrit chant recordings, all CC0/public-domain or Free Art License (freely reusable, not
 * commercial copyrighted film audio), from Wikimedia Commons. The files here are gentler copies made by
 * backend/scripts/master_chants.py (less hiss, a little of the air of a stone hall, one loudness for all);
 * the originals are in backend/scripts/chants/. They are general devotional mantras and stotras, not
 * recordings of the verses in shlokas.js: never attach one to a verse as if it were "the recording of" it.
 *
 * `repeat`: the two shortest are single recitations of about twenty seconds. A session repeats each in
 * place before moving on, which is also the traditional practice (japa).
 *
 * `sa` is the chant's home note in Hz, measured from the recording: where its phrases come to rest. The
 * tanpura (tanpura.js) is tuned to it. `pa` says the melody also rests on the fifth below, so that string
 * may sound; the two Vedic mantras move on three notes only and have none. Measure both for a new chant.
 */
export const CHANTS = [
  {
    id: "gayatri",
    title: "Gayatri Mantra",
    devanagari: "ॐ भूर्भुवः स्वः तत्सवितुर्वरेण्यं भर्गो देवस्य धीमहि धियो यो नः प्रचोदयात्",
    blurb: "The most widely chanted Vedic mantra, invoking the sun's illuminating power for clarity of mind.",
    src: "/audio/temple/gayatri.mp3",
    durationSec: 24,
    voice: "A low solo voice",
    sa: 163,
    repeat: 7,
    license: "CC0 1.0 (public domain)",
    attribution: "Wilfredor, via Wikimedia Commons. Remastered",
  },
  {
    id: "mrityunjaya",
    title: "Mahamrityunjaya Mantra",
    devanagari: "ॐ त्र्यम्बकं यजामहे सुगन्धिं पुष्टिवर्धनम्",
    blurb: "A mantra of healing and release, addressed to Shiva — chanted for protection and inner peace.",
    src: "/audio/temple/mrityunjaya.mp3",
    durationSec: 21,
    voice: "A solo voice, unadorned",
    sa: 142,
    repeat: 8,
    license: "Free Art License",
    attribution: "Rameshvar, via Wikimedia Commons. Remastered",
  },
  {
    id: "aarti",
    title: "Aarti Puja Chant",
    devanagari: "आरती पूजा मन्त्र",
    blurb: "A devotional aarti recitation in a female voice, of the kind offered at the close of temple worship.",
    src: "/audio/temple/aarti_puja.mp3",
    durationSec: 134,
    voice: "A woman's voice, from a Jaipur temple",
    sa: 150,
    pa: true,
    repeat: 1,
    license: "CC0 1.0 (public domain)",
    attribution: "Aarti Shri Radha Govind Dev Ji, Jaipur — via Wikimedia Commons. Remastered",
  },
  {
    id: "guru-stotram",
    title: "Guru Stotram",
    devanagari: "गुरुस्तोत्रम्",
    blurb: "A longer chant in praise of the Guru as guide and remover of darkness — well suited to sustained listening.",
    src: "/audio/temple/guru_stotram.mp3",
    durationSec: 297,
    voice: "Swami Atmananda",
    sa: 125,
    pa: true,
    repeat: 1,
    license: "CC0 1.0 (public domain)",
    attribution: "Swami Atmananda, via Wikimedia Commons. Remastered",
  },
];
