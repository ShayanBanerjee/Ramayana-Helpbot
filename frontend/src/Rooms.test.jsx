import React from "react";
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import AtmaVichara from "./AtmaVichara";
import AuraCleaning from "./AuraCleaning";
import AyodhyaSpecial from "./AyodhyaSpecial";
import ContactPanel from "./ContactPanel";
import Drishti from "./Drishti";
import Granthalaya from "./Granthalaya";
import PromptLibrary from "./PromptLibrary";
import Sabha from "./Sabha";
import SacredMap, { layNames } from "./SacredMap";
import ShlokaLibrary from "./ShlokaLibrary";
import Vijnana from "./Vijnana";
import PHOTOS from "./placePhotos.json";
import { AGENTS } from "./agentsData";
import { AYODHYA_PLACES } from "./ayodhyaData";
import { PLACE_PHOTOS, picture } from "./pictures";
import { PROMPT_CATEGORIES } from "./promptData";
import { MAP_H, MAP_W, PLACE_GROUPS, SACRED_PLACES, at, kmBetween, placeById } from "./sacredGeography";
import { SCIENCE } from "./scienceData";
import { SHLOKAS } from "./shlokas";

const ROOMS = { AtmaVichara, AuraCleaning, AyodhyaSpecial, ContactPanel, Drishti, Granthalaya, PromptLibrary, Sabha, SacredMap, ShlokaLibrary, Vijnana };

describe("every sub-section", () => {
  it.each(Object.entries(ROOMS))("%s is a dialog with a banner, and closes on Escape and by its button", (_, Section) => {
    const onClose = vi.fn();
    render(<Section onClose={onClose} onAsk={() => {}} onSelect={() => {}} />);
    expect(screen.getByRole("dialog").querySelector(".roomBanner img")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByTitle("Close"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("pictures", () => {
  it("exist for everything that names one, small copy included", () => {
    const ids = [
      ...SHLOKAS.map((s) => s.image),
      ...AGENTS.map((a) => a.image),
      ...SCIENCE.map((s) => s.image),
      ...PROMPT_CATEGORIES.map((c) => c.image),
      ...SACRED_PLACES.map((p) => `place:${p.id}`),
      ...AYODHYA_PLACES.filter((p) => p.image).map((p) => `place:${p.image}`),
    ];
    for (const id of ids) {
      const { src, small, alt } = picture(id);
      expect(alt, id).toBeTruthy();
      expect(existsSync(`public${src}`), src).toBe(true);
      expect(existsSync(`public${small}`), small).toBe(true);
    }
  });

  it("credits every photograph, with its licence", () => {
    render(<ContactPanel onClose={() => {}} />);
    expect(PLACE_PHOTOS.length).toBe(Object.keys(PHOTOS).length);
    for (const p of PLACE_PHOTOS) {
      expect(p.by && p.page && p.alt !== p.id, p.id).toBeTruthy();
      expect(p.licence).toMatch(/^(CC0|Public domain|CC BY(-SA)? \d)/);
      expect(document.querySelector(`.creditList a[href="${p.page}"]`), p.id).toBeTruthy();
    }
  });
});

describe("Sacred Geography", () => {
  it("puts places where they are", () => {
    const [ayodhya, lanka, dwarka, puri] = ["ayodhya", "lanka", "dwarka", "puri"].map((id) => at(placeById(id)));
    expect(lanka.y).toBeGreaterThan(ayodhya.y);
    expect(dwarka.x).toBeLessThan(puri.x);
    for (const p of SACRED_PLACES) {
      const { x, y } = at(p);
      expect(x > 0 && x < MAP_W && y > 0 && y < MAP_H, p.id).toBe(true);
      expect(PLACE_GROUPS.some((g) => g.id === p.group), p.id).toBe(true);
    }
    expect(at({ lat: 5, lon: 92.5 }).y).toBeCloseTo(MAP_H, -1); // the picture's bottom edge
    expect(kmBetween(placeById("ayodhya"), placeById("lanka"))).toBeGreaterThan(2100);
  });

  it("walks the road stop by stop, and asks about the place shown", () => {
    const onAsk = vi.fn();
    render(<SacredMap onClose={() => {}} onAsk={onAsk} />);
    expect(screen.getByRole("heading", { name: "Ayodhya", level: 3 })).toBeInTheDocument();
    expect(screen.getByTitle("Previous place")).toBeDisabled();
    fireEvent.click(screen.getByTitle("Next place"));
    fireEvent.click(screen.getByRole("button", { name: "Ask about Shringverpur" }));
    expect(onAsk.mock.calls[0][0]).toContain("Shringverpur");
    fireEvent.click(screen.getByRole("button", { name: "Beyond the epic" }));
    expect(screen.getByRole("button", { name: "Ask about Mount Kailash" })).toBeInTheDocument();
  });
});

describe("names on the map", () => {
  const pin = (id, x, more) => ({ id, name: "Ayodhya", side: "right", r: 10, x, y: 100, ...more });
  it("turn to the other side, or wait, rather than cover a neighbour", () => {
    expect(layNames([pin("a", 200), pin("b", 240)], 600)).toEqual({ a: "left", b: "right" });
    expect(layNames([pin("a", 200), pin("b", 230), pin("c", 260)], 600).b).toBeUndefined();
  });
  it("stay inside the frame", () => {
    expect(layNames([pin("a", 580)], 600)).toEqual({ a: "left" });
  });
});
