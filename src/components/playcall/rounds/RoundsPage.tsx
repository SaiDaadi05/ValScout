"use client";

import type { ReactNode } from "react";
import { MapPage } from "../MapPage";

/** The frame of a page on which every round is a dot. Its text grows with the window instead of being scaled with the page. */
export function RoundsPage({ children }: { children: ReactNode }) {
  return (
    <div className="pc dot-page">
      <MapPage>{children}</MapPage>
    </div>
  );
}
