import type { Metadata } from "next";
import { PlayerStats } from "@/components/film/pages/PlayerStats";

export const metadata: Metadata = { title: "Player Stats" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <PlayerStats />;
}
