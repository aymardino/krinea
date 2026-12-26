"use client";

import { useEffect } from "react";

/** The title of the window, from the page to the product: "Screening · My review · Krinea". The
 *  pages of the application are drawn in the browser, so it is set there. */
export function useTitle(...parts: (string | undefined | null)[]) {
  const title = [...parts.filter(Boolean), "Krinea"].join(" · ");
  useEffect(() => { document.title = title; }, [title]);
}
