import React from "react";
import { Scale, Flower2, Eye, ScrollText, Columns3, Orbit, Compass, Users, Sparkles, Atom, HandHeart, SearchCheck, Network, Palette, GitFork, Map, Milestone } from "lucide-react";

const ICONS = {
  nyaya: Scale,
  maithili: Flower2,
  atman: Eye,
  katha: ScrollText,
  tulana: Columns3,
  loka: Orbit,
  sarathi: Compass,
  vijnana: Atom,
  bhakta: HandHeart,
  tarka: SearchCheck,
  chitra: Palette,
  vamsha: GitFork,
  yatra: Map,
  krama: Milestone,
  sabha: Network,
};

/** The small sign of whoever is answering: a guide, a character, a council or the full Sabha. */
export default function AgentIcon({ id, size = 16 }) {
  const Icon = id === "council" ? Users : ICONS[id] || Sparkles;
  return <Icon size={size} />;
}
