// Friendly display names for known indexed texts — falls back to a cleaned
// up version of the raw filename for anything not in this list (uploaded
// PDFs, future additions), so a technical .pdf filename never has to be
// the primary thing the user reads in a citation.
const SOURCE_DISPLAY_NAMES = {
  "valmiki_ramayana_griffith.pdf": "Valmiki Ramayana (Griffith)",
  "bhagavad_gita_telang.pdf": "Bhagavad Gita (Telang)",
  "vishnu_purana_dutt.pdf": "Vishnu Purana (Dutt)",
  "ramcharitmanas_growse.pdf": "Ramcharitmanas (Growse)",
  "markandeya_purana_dutt.pdf": "Markandeya Purana (Dutt)",
  "upanishads_max_muller_vol1.pdf": "The Upanishads, Vol. 1 (Müller)",
  "devi_bhagavata_purana.pdf": "Devi Bhagavata Purana (Vijnanananda)",
  "garuda_puranam_dutt.pdf": "Garuda Purana (Dutt)",
  "agni_puranam_dutt.pdf": "Agni Purana (Dutt)",
  "srimad_bhagavatam_dutt.pdf": "Srimad Bhagavatam (Dutt)",
  "ramayana_uttara_kandam_dutt.pdf": "Valmiki Ramayana, Uttara Kanda (Dutt)",
  "adhyatma_ramayana_baijnath.pdf": "Adhyatma Ramayana (Baij Nath)",
  "uttara_rama_charita_belvalkar.pdf": "Bhavabhuti's Uttara Rama Charita (Belvalkar)",
  "bhagavata_purana_study_sinha.pdf": "A Study of the Bhagavata Purana (Sinha)",
  "upanishads_max_muller_vol2.pdf": "The Upanishads, Vol. 2 (Müller)",
  "vedanta_sutras_shankara_thibaut_part1.pdf": "Vedanta Sutras with Shankara, Part 1 (Thibaut)",
  "vedanta_sutras_shankara_thibaut_part2.pdf": "Vedanta Sutras with Shankara, Part 2 (Thibaut)",
  "vivekachudamani_madhavananda.pdf": "Vivekachudamani (Madhavananda)",
  "mandukya_gaudapada_dvivedi.pdf": "Mandukya Upanishad with Gaudapada (Dvivedi)",
  "laghu_yoga_vasishtha_aiyer.pdf": "Laghu Yoga Vasishtha (Aiyer)",
  "jnana_yoga_vivekananda.pdf": "Jnana Yoga (Vivekananda)",
  "atma_bodha_taylor.pdf": "Prabodha Chandrodaya & Atma Bodha (Taylor)",
  "padma_purana.pdf": "Padma Purana",
  "shiva_purana_shastri_part1.pdf": "Shiva Purana, Part 1 (Shastri)",
  "rigveda_griffith_vol1.pdf": "Rig Veda, Vol. 1 (Griffith)",
  "rigveda_griffith_vol2.pdf": "Rig Veda, Vol. 2 (Griffith)",
};

export function displaySourceName(fileName) {
  if (!fileName) return "unknown";
  if (SOURCE_DISPLAY_NAMES[fileName]) return SOURCE_DISPLAY_NAMES[fileName];
  return fileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
}
