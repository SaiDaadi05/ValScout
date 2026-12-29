import type { Metadata } from "next";
import { Counters } from "@/components/film/pages/Counters";

export const metadata: Metadata = { title: "Counters" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <Counters />;
}
