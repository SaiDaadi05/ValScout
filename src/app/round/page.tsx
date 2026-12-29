import type { Metadata } from "next";
import { MapVideo } from "@/components/film/pages/MapVideo";

export const metadata: Metadata = { title: "Map Video" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <MapVideo />;
}
