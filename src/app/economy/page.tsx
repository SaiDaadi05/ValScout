import type { Metadata } from "next";
import { Economy } from "@/components/film/pages/Economy";

export const metadata: Metadata = { title: "Economy" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <Economy />;
}
