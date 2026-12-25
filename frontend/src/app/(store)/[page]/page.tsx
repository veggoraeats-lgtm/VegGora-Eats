import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PAGES } from "@/src/lib/pages-content";

export function generateStaticParams() {
  return Object.keys(PAGES).map((page) => ({ page }));
}
export async function generateMetadata({ params }: { params: Promise<{ page: string }> }): Promise<Metadata> {
  const { page } = await params;
  return { title: PAGES[page]?.title };
}

export default async function InfoPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const content = PAGES[page];
  if (!content) notFound();
  return (
    <article className="container-x max-w-3xl py-12 sm:py-16">
      <h1 className="text-5xl font-semibold">{content.title}</h1>
      <p className="mt-4 text-lg text-text-secondary">{content.intro}</p>
      <div className="mt-10 space-y-8">{content.sections.map(([h, t]) => <section key={h}><h2 className="text-2xl font-semibold">{h}</h2><p className="prose-veg mt-2">{t}</p></section>)}</div>
    </article>
  );
}
