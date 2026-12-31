import React from "react";
import ReactMarkdown from "react-markdown";
import { ART, artUrl } from "./libraryData";
import Figure, { FIGURE_KINDS } from "./Figure";

// Answers name pictures as ![](art:<id>). Only ids in our own library are drawn: nothing the model
// writes can load an image from somewhere else.
const keepArt = (url) => (url.startsWith("art:") ? url : /^(https?:|mailto:|#|\/)/.test(url) ? url : "");

function Picture({ src }) {
  const id = src?.startsWith("art:") ? src.slice(4) : null;
  const art = id && Object.hasOwn(ART, id) ? ART[id] : null;
  if (!art) return null;
  // Spans, because Markdown puts an image inside a paragraph.
  return (
    <span className="answerArt">
      <img src={artUrl(id)} alt={art.alt} width={art.w} height={art.h} loading="lazy" />
      <span className="answerArtText">
        <b>{art.title}</b>
        <span>{art.credit}</span>
      </span>
    </span>
  );
}

// A fenced block named after a drawing becomes that drawing; any other stays code.
function Block({ children }) {
  const { className = "", children: text } = children?.props || {};
  const kind = className.replace("language-", "");
  return FIGURE_KINDS.includes(kind) ? <Figure kind={kind} source={String(text ?? "")} /> : <pre>{children}</pre>;
}

const COMPONENTS = { img: Picture, pre: Block };

/** Markdown from the model, with paintings and drawings. Hides a picture code that is still being typed. */
export default function Prose({ children }) {
  const text = (children || "").replace(/!(\[[^\]]*(\](\([^)]*)?)?)?$/, "");
  return <ReactMarkdown urlTransform={keepArt} components={COMPONENTS}>{text}</ReactMarkdown>;
}
