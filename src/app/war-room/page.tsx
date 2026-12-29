import type { Metadata } from "next";
import { WarRoom } from "@/components/film/pages/WarRoom";

export const metadata: Metadata = { title: "War Room" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <WarRoom />;
}
