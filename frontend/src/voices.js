import { agentById } from "./agentsData";
import { personaById } from "./personasData";

/** Anyone who can speak in an answer: a guide of the Sabha or a character. */
export const voiceById = (id) => {
  const agent = agentById(id);
  if (agent) return agent;
  const persona = personaById(id);
  return persona && { ...persona, role: `In ${id === "ishvara" ? "scripture's" : "their own"} voice` };
};
