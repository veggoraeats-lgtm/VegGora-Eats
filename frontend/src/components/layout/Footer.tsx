"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Leaf, PackageCheck, ShieldCheck, Sprout } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { catalog } from "@/src/lib/services";
import { useCategories } from "@/src/hooks/useSiteData";
import Logo from "@/src/components/ui/Logo";

const trust = [
  { icon: Leaf, title: "100% vegan", text: "Every listing is checked for animal-free ingredients." },
  { icon: Sprout, title: "Cruelty-free", text: "No animal testing, ever, across all brands." },
  { icon: ShieldCheck, title: "Secure payments", text: "UPI, cards and cash on delivery." },
  { icon: PackageCheck, title: "Easy cancellations", text: "Cancel before it ships and get a refund." },
];
const company = [["About us", "/about"], ["Contact", "/contact"], ["Restaurants", "/restaurants"], ["Partner with us", "/become-a-vendor"]];
const support = [["FAQs", "/faq"], ["Shipping policy", "/shipping-policy"], ["Returns & refunds", "/returns-refunds"], ["Privacy policy", "/privacy-policy"], ["Terms of use", "/terms"]];

export default function Footer() {
  const { categories } = useCategories();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => setYear(new Date().getFullYear()), []); // avoids freezing the year into the prerendered page

  const subscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await catalog.subscribe(email.trim()); toast.success("You are on the list. Welcome!"); setEmail(""); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const col = "space-y-2.5 text-sm text-sidebar-text";
  const head = "mb-4 text-sm font-bold text-white";
  return (
    <footer className="mt-24 bg-sidebar text-sidebar-text">
      <div className="border-b border-white/10">
        <div className="container-x grid gap-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
          {trust.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-accent"><Icon className="h-5 w-5" /></span>
              <div><p className="font-semibold text-white">{title}</p><p className="text-[13px]">{text}</p></div>
            </div>
          ))}
        </div>
      </div>
      <div className="container-x grid gap-10 py-14 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed">India&apos;s marketplace for vegan, cruelty-free living. Discover independent brands, one conscious choice at a time.</p>
          <form onSubmit={subscribe} className="mt-6 flex max-w-sm gap-2" aria-label="Newsletter">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email for offers" aria-label="Email address"
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-sidebar-text/60 focus:border-accent" />
            <button disabled={busy} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition hover:brightness-95 disabled:opacity-60" aria-label="Subscribe"><ArrowRight className="h-5 w-5" /></button>
          </form>
        </div>
        <div><p className={head}>Shop</p><ul className={col}>
          {categories.slice(0, 7).map((c) => <li key={c._id}><Link className="hover:text-white" href={`/shop?category=${c.slug}`}>{c.name}</Link></li>)}
          <li><Link className="hover:text-white" href="/shop">All products</Link></li>
        </ul></div>
        <div><p className={head}>Company</p><ul className={col}>{company.map(([l, h]) => <li key={h}><Link className="hover:text-white" href={h}>{l}</Link></li>)}</ul></div>
        <div><p className={head}>Support</p><ul className={col}>{support.map(([l, h]) => <li key={h}><Link className="hover:text-white" href={h}>{l}</Link></li>)}</ul></div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col items-center justify-between gap-2 py-5 text-xs sm:flex-row">
          <p>© {year ?? ""} Veggora. All rights reserved.</p>
          <p>Live green. Live kind.</p>
        </div>
      </div>
    </footer>
  );
}
