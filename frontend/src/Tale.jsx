import React from "react";
import { Credit, Picture } from "./pictures";

/** One story told in full: its picture, its paragraphs, and the line of the book it rests on. */
export default function Tale({ image, title, paragraphs, quote, cite, children }) {
  return (
    <article className="universeEntry">
      <figure>
        <Picture id={image} />
        <figcaption><Credit id={image} /></figcaption>
      </figure>
      <h3>{title}</h3>
      {paragraphs.map((p) => <p key={p}>{p}</p>)}
      <blockquote>
        {quote.split(" / ").map((line) => <span key={line}>{line}</span>)}
        <cite>{cite}</cite>
      </blockquote>
      {children}
    </article>
  );
}
