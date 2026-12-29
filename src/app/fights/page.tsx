import type { Metadata } from "next";
import { Fights } from "@/components/film/pages/Fights";

export const metadata: Metadata = { title: "Fights" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <Fights />;
}
