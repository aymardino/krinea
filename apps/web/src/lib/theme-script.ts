export type Theme = "light" | "dark" | "system";

export const THEME_KEY = "krinea-theme";

/** Runs in the head, before anything is painted, so that a dark page does not flash white
 *  (D-82). Without a choice the page is light. Kept in step with lib/theme.ts. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
