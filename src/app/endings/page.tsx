import type { Metadata } from "next";
import { TwoEndings } from "@/components/film/pages/TwoEndings";

export const metadata: Metadata = { title: "Same Start, Two Endings" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <TwoEndings />;
}
