import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Lab } from "@/lab/Lab";

export const metadata: Metadata = { title: "Section prototypes" };

/** Design prototypes of the three scouting sections. Only `npm run dev` serves this page. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Lab />
    </Suspense>
  );
}
