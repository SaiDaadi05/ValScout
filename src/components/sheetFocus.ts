"use client";

import { useEffect, useRef, useState } from "react";

/** Moves focus into a sheet when it opens, and back to what opened it when it closes. Put the ref on the sheet and give it tabIndex -1. */
export function useSheetFocus<T extends HTMLElement = HTMLElement>() {
  const box = useRef<T>(null);
  // read before the sheet is in the page: the page behind it may turn inert with it, which drops the focus
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | SVGElement | null)));
  useEffect(() => {
    box.current?.focus();
    return () => {
      // only when the focus went away with the sheet, not when somebody already moved on
      const now = document.activeElement;
      if ((!now || now === document.body) && opener?.isConnected) opener.focus();
    };
  }, [opener]);
  return box;
}
