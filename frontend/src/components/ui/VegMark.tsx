import { cn } from "@/src/lib/cn";

/** The Indian "veg" food mark. Everything on Veggora is 100% vegan, so it is always green. */
export default function VegMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-[3px] border-[1.5px] border-success bg-white", className)} title="100% vegan" aria-label="100% vegan">
      <span className="h-[7px] w-[7px] rounded-full bg-success" />
    </span>
  );
}
