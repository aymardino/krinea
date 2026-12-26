import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@/i18n/navigation";
import { Contents, HeadingLink } from "@/components/marketing/contents";
import type { Heading } from "@/components/marketing/headings";
import { Photo, PhotoCredit } from "@/components/marketing/photo";
import { cn } from "@/lib/utils";

type ProseImage = {
  slug: Parameters<typeof Photo>[0]["slug"];
  alt: string;
  credit: string;
  /** CSS object-position, for example "50% 60%". */
  position?: string;
};

/** The layout of the reading pages (about, guide, privacy, terms, legal notice, security): a column
 *  of 48rem whose text keeps to 38rem, about seventy characters, with the contents beside it on
 *  the long pages, or a photograph above it on the About page. */
export function ProseLayout({ title, description, image, contents, children }: {
  title: string; description?: string; image?: ProseImage; contents?: Heading[]; children: ReactNode;
}) {
  const header = (
    <header>
      <h1 className="title-page max-w-[22ch] text-ink-950">{title}</h1>
      {description && <p className="lede mt-4 max-w-[36rem] text-ink-700">{description}</p>}
    </header>
  );
  if (contents) {
    const items = contents.filter((h) => h.level === 2).map(({ id, text }) => ({ id, text }));
    return (
      <article className="container-site py-12 md:py-16 lg:grid lg:grid-cols-[14rem_minmax(0,48rem)] lg:justify-center lg:gap-16 lg:py-20 print:block">
        <Contents items={items} />
        <div className="min-w-0">
          {header}
          <Contents items={items} folded />
          <div className="prose-krinea mt-10">{children}</div>
        </div>
      </article>
    );
  }
  return (
    <article className="container-site py-12 md:py-16 lg:py-20">
      <div className="mx-auto max-w-3xl">{header}</div>
      {image && (
        <figure className="mx-auto mt-10 max-w-5xl md:mt-12">
          <Photo slug={image.slug} alt={image.alt} sizes="(min-width: 1024px) 64rem, 100vw" width={1280} height={960} position={image.position} className="aspect-[3/2] overflow-hidden rounded-2xl md:aspect-[21/9]" />
          <PhotoCredit className="mt-3">{image.credit}</PhotoCredit>
        </figure>
      )}
      <div className={cn("prose-krinea mx-auto max-w-3xl", image ? "mt-10 md:mt-12" : "mt-10")}>{children}</div>
    </article>
  );
}

/** Renders the Markdown of a page. `headings` gives each heading its anchor (headings.ts);
 *  `figures` puts a picture after the paragraph that starts on a given line. */
export function Markdown({ source, headings, figures }: { source: string; headings: Heading[]; figures?: Map<number, ReactNode> }) {
  const byLine = new Map(headings.map((h) => [h.line, h]));
  /* The link stands beside the heading and not in it, so that the name of the heading stays its text. */
  const heading = (Tag: "h2" | "h3") =>
    function MarkdownHeading({ node, children }: { node?: { position?: { start: { line: number } } }; children?: ReactNode }) {
      const h = byLine.get(node?.position?.start.line ?? 0);
      return (
        <div className="heading-row group/heading">
          <Tag id={h?.id} className="scroll-mt-24">{children}</Tag>
          {h && <HeadingLink id={h.id} text={h.text} />}
        </div>
      );
    };
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h2: heading("h2"),
        h3: heading("h3"),
        p: ({ node, children }) => <><p>{children}</p>{figures?.get(node?.position?.start.line ?? 0)}</>,
        table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
        a: ({ href, children }) => {
          const h = href ?? "#";
          if (h.startsWith("/")) return <Link href={h}>{children}</Link>;
          const external = /^https?:\/\//.test(h);
          return <a href={h} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>{children}</a>;
        },
      }}
    >
      {source}
    </ReactMarkdown>
  );
}
