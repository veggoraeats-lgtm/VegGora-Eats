import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function SectionHeading({ title, text, href, linkLabel = "View all" }: { title: string; text?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-7 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-3xl font-semibold sm:text-4xl">{title}</h2>
        {text && <p className="mt-1.5 max-w-xl text-text-secondary">{text}</p>}
      </div>
      {href && (
        <Link href={href} className="group hidden shrink-0 items-center gap-1 text-sm font-semibold text-primary sm:flex">
          {linkLabel}
          <ArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}
