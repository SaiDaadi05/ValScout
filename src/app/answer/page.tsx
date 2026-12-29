import type { Metadata } from "next";
import { Answer } from "@/components/film/pages/Answer";

export const metadata: Metadata = { title: "Answer" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <Answer />;
}
