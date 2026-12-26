import { notFound } from "next/navigation";

// Asked for each time: an address that leads nowhere is not worth keeping.
export const dynamic = "force-dynamic";

/** Any address that no page answers, so that the page that says so (not-found.tsx) is drawn in the
 *  language of the address, inside the layout of the site. */
export default function UnknownPage() {
  notFound();
}
