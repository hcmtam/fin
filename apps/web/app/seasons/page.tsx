import type { Metadata } from "next";
import { SeasonsStory } from "@/components/SeasonsStory";
import { getStoryGeo } from "@/lib/geo";
import { getStory } from "@/lib/story";
import "./seasons.css";

export const metadata: Metadata = {
  title: "Fin: a year of orcas, season by season",
  description: "Scroll through a year of orca sightings in the Salish Sea, from January to December.",
};

// Server component: runs at build time (static export), like the main page.
export default async function Seasons() {
  const [story, geo] = await Promise.all([getStory(), getStoryGeo()]);
  const info = geo.list.find((s) => s.id === "gbif");
  if (!info) throw new Error("The seasons page needs the GBIF sightings: run the ETL with --source gbif");
  return <SeasonsStory story={story} info={info} data={geo.sources[info.id]!} />;
}
