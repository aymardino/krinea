/** Where to go after signing in: a page of Krinea only. The same rule as the API's for Google
 *  sign-in (oauth.safe_next): an address given in a link must not lead out of the site. */
export function safeNext(next: string | null | undefined): string {
  const p = (next ?? "").trim();
  return p.startsWith("/") && !p.startsWith("//") && !p.includes("\\") && !/[\u0000-\u001f]/.test(p) ? p : "/app";
}
