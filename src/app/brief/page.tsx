import type { Metadata } from "next";
import { MatchBrief } from "@/components/film/pages/MatchBrief";

export const metadata: Metadata = { title: "Match Brief" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <MatchBrief />;
}
