import React from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import Legends from "./Legends";
import SacredMap from "./SacredMap";
import Landing from "./Landing";
import { LEGENDS, LEGEND_REGIONS, legendAt, legendsIn } from "./legendsData";
import { SACRED_PLACES, placeById, placesIn } from "./sacredGeography";
import { picture } from "./pictures";

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

describe("local legends", () => {
  it("ties every legend to a real place, a picture, a region and its sources", () => {
    expect(new Set(LEGENDS.map((l) => l.id)).size).toBe(LEGENDS.length);
    for (const l of LEGENDS) {
      expect(placeById(l.place), l.id).toBeTruthy();
      expect(picture(l.image).src, l.id).toBeTruthy();
      expect(LEGEND_REGIONS.some((r) => r.id === l.region), l.id).toBe(true);
      expect(l.scripture.text && l.told && l.ask, l.id).toBeTruthy();
      if (l.scripture.quote) expect(l.scripture.cite, l.id).toMatch(/p+\. \d/);
    }
  });

  it("covers Bengal, and gives every place on the map a picture", () => {
    expect(legendsIn("bengal").length).toBeGreaterThan(7);
    expect(placesIn("bengal").length).toBeGreaterThan(7);
    for (const p of SACRED_PLACES) expect(picture(`place:${p.id}`).src, p.id).toBeTruthy();
  });

  it("opens a legend, asks about it, and shows it on the map", () => {
    const onAsk = vi.fn();
    const onMap = vi.fn();
    const legend = legendsIn("bengal")[0];
    render(<Legends initial={legend.id} onClose={vi.fn()} onAsk={onAsk} onMap={onMap} />);
    expect(screen.getByRole("heading", { name: legend.title })).toBeInTheDocument();
    click("Ask what the scriptures say");
    expect(onAsk).toHaveBeenCalledWith(legend.ask, { agent: "katha" });
    click("See it on the map");
    expect(onMap).toHaveBeenCalledWith(legend.place);
  });

  it("offers the legend from the map", () => {
    const onLegend = vi.fn();
    render(<SacredMap initial="kalighat" onClose={vi.fn()} onAsk={vi.fn()} onLegend={onLegend} />);
    const legend = legendAt("kalighat");
    fireEvent.click(screen.getByText(legend.title).closest("button"));
    expect(onLegend).toHaveBeenCalledWith(legend.id);
  });
});

describe("the start page", () => {
  it("opens the right room from each section", () => {
    const onOpen = vi.fn();
    render(<Landing composer={null} onAsk={vi.fn()} onOpen={onOpen} />);
    fireEvent.click(screen.getByText("The sacred map").closest("button"));
    expect(onOpen).toHaveBeenLastCalledWith({ place: null });
    click("All the stories of the sky");
    expect(onOpen).toHaveBeenLastCalledWith({ discover: "universe" });
    click("The whole shelf");
    expect(onOpen).toHaveBeenLastCalledWith({ discover: "scholars" });
    fireEvent.click(screen.getByText("Daily Aura Cleaning").closest("button"));
    expect(onOpen).toHaveBeenLastCalledWith({ aura: true });
  });
});
