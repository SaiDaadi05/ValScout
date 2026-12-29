import type { Metadata } from "next";
import { CallSheet } from "@/components/film/pages/CallSheet";

export const metadata: Metadata = { title: "Call Sheet" };

// the stage shows the page once the rounds are read, so there is nothing to check ahead of time
export const instant = false;

export default function Page() {
  return <CallSheet />;
}
