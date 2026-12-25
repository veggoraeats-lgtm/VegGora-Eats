"use client";

import { useState } from "react";
import { Badge } from "@/src/components/ui/Feedback";
import { SmartImage } from "@/src/components/ui/Visuals";
import { catalog } from "@/src/lib/services";
import { formatDate, formatINR } from "@/src/lib/format";
import ResourceManager from "@/src/components/panel/ResourceManager";
import { PageHeader, Tabs } from "@/src/components/panel/PanelUI";

type R = Record<string, unknown> & { _id: string };
const thumb = (url?: string, alt = "") => <span className="block h-11 w-11 overflow-hidden rounded-lg bg-surface-2"><SmartImage src={url} alt={alt} className="h-full w-full object-cover" /></span>;
const img = (r: R, k = "image") => (r[k] as { url?: string } | undefined)?.url;
const active = (r: R) => <Badge tone={r.isActive === false ? "gray" : "green"}>{r.isActive === false ? "Hidden" : "Active"}</Badge>;
const nameCell = (k: string) => (r: R) => <div className="flex items-center gap-3">{thumb(img(r), String(r[k]))}<b>{String(r[k])}</b></div>;
const catOptions = () => catalog.categories().then((c) => c.map((x) => ({ value: x._id, label: x.name })));

export function CategoriesAdmin() {
  const [tab, setTab] = useState<"c" | "s">("c");
  return (
    <>
      <PageHeader title="Categories" text="Food types shown on the home page and in filters. Every dish belongs to a category and a sub-category." />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: "c", label: "Categories" }, { value: "s", label: "Sub-categories" }]} /></div>
      {tab === "c" ? (
        <ResourceManager embedded title="Categories" path="categories" noun="category" defaults={{ isActive: true, sortOrder: 0 }}
          fields={[{ name: "name", label: "Name", type: "text", required: true }, { name: "sortOrder", label: "Sort order", type: "number" }, { name: "description", label: "Description", type: "textarea" }, { name: "image", label: "Image", type: "image", folder: "categories" }, { name: "isActive", label: "Visible", type: "switch" }]}
          columns={[{ key: "n", header: "Category", cell: nameCell("name") }, { key: "o", header: "Order", cell: (r) => String(r.sortOrder ?? 0) }, { key: "a", header: "Status", cell: active }]} />
      ) : (
        <ResourceManager embedded title="Sub-categories" path="subcategories" noun="sub-category" defaults={{ isActive: true, sortOrder: 0 }}
          fields={[{ name: "category", label: "Category", type: "select", required: true, optionsFrom: catOptions }, { name: "name", label: "Name", type: "text", required: true }, { name: "sortOrder", label: "Sort order", type: "number" }, { name: "isActive", label: "Visible", type: "switch" }]}
          toForm={(r) => ({ ...r, category: typeof r.category === "object" ? (r.category as { _id: string })._id : r.category })}
          columns={[{ key: "n", header: "Sub-category", cell: (r) => <b>{String(r.name)}</b> }, { key: "c", header: "Category", cell: (r) => (typeof r.category === "object" ? (r.category as { name: string }).name : "") }, { key: "a", header: "Status", cell: active }]} />
      )}
    </>
  );
}

export const CouponsAdmin = () => (
  <ResourceManager title="Coupons" text="Platform-funded discount codes." path="coupons" noun="coupon" defaults={{ type: "percentage", isActive: true, minOrderAmount: 0 }}
    toForm={(r) => ({ ...r, startDate: String(r.startDate).slice(0, 10), endDate: String(r.endDate).slice(0, 10) })}
    toApi={(b) => ({ ...b, startDate: new Date(String(b.startDate)).toISOString(), endDate: new Date(`${String(b.endDate)}T23:59:59`).toISOString() })}
    fields={[{ name: "code", label: "Code", type: "text", required: true }, { name: "type", label: "Type", type: "select", options: [{ value: "percentage", label: "Percentage off" }, { value: "flat", label: "Flat amount off" }] }, { name: "value", label: "Value", type: "number", required: true }, { name: "minOrderAmount", label: "Minimum order (₹)", type: "number" }, { name: "maxDiscountAmount", label: "Max discount (₹)", type: "number" }, { name: "usageLimit", label: "Total uses", type: "number" }, { name: "perUserLimit", label: "Uses per customer", type: "number" }, { name: "startDate", label: "Starts", type: "date", required: true }, { name: "endDate", label: "Ends", type: "date", required: true }, { name: "description", label: "Description", type: "text", full: true }, { name: "isActive", label: "Active", type: "switch" }]}
    columns={[{ key: "c", header: "Code", cell: (r) => <b className="font-mono">{String(r.code)}</b> }, { key: "v", header: "Offer", cell: (r) => (r.type === "percentage" ? `${r.value}% off` : `${formatINR(Number(r.value))} off`) }, { key: "u", header: "Used", cell: (r) => `${r.usedCount}${r.usageLimit ? ` / ${r.usageLimit}` : ""}` }, { key: "e", header: "Valid till", cell: (r) => formatDate(String(r.endDate)) }, { key: "a", header: "Status", cell: active }]} />
);

export const BannersAdmin = () => (
  <ResourceManager title="Banners" text="Promo tiles on the home page. Use position “announcement” for the thin bar at the very top (title and link only)." path="banners" noun="banner" defaults={{ isActive: true, position: "home-hero", buttonText: "Order now" }}
    fields={[{ name: "title", label: "Title", type: "text", required: true }, { name: "subtitle", label: "Small heading", type: "text" }, { name: "description", label: "Description", type: "textarea" }, { name: "buttonText", label: "Button text", type: "text" }, { name: "link", label: "Link", type: "text", hint: "e.g. /restaurants or /collections/desserts" }, { name: "position", label: "Position", type: "select", options: [{ value: "home-hero", label: "Home promo tile" }, { value: "announcement", label: "Announcement bar" }] }, { name: "displayOrder", label: "Order", type: "number" }, { name: "image", label: "Image", type: "image", required: true }, { name: "isActive", label: "Active", type: "switch" }]}
    columns={[{ key: "n", header: "Banner", cell: nameCell("title") }, { key: "p", header: "Position", cell: (r) => String(r.position) }, { key: "a", header: "Status", cell: active }]} />
);

export const CarouselsAdmin = () => (
  <ResourceManager title="Hero slides" text="Large slides at the top of the home page. Without any, a default hero is shown." path="carousels" noun="slide" defaults={{ isActive: true, buttonText: "Order now" }}
    fields={[{ name: "title", label: "Headline", type: "text", required: true }, { name: "caption", label: "Badge text", type: "text" }, { name: "description", label: "Description", type: "textarea" }, { name: "buttonText", label: "Button text", type: "text" }, { name: "link", label: "Link", type: "text" }, { name: "displayOrder", label: "Order", type: "number" }, { name: "images", label: "Image (use a wide photo)", type: "images", required: true }, { name: "isActive", label: "Active", type: "switch" }]}
    columns={[{ key: "n", header: "Slide", cell: (r) => <div className="flex items-center gap-3">{thumb((r.images as { url: string }[])?.[0]?.url)}<b>{String(r.title)}</b></div> }, { key: "a", header: "Status", cell: active }]} />
);

export const CollectionsAdmin = () => (
  <ResourceManager title="Collections" text="Curated groups on the home page. Automatic collections fill themselves from a dish label." path="collections" noun="collection" defaults={{ type: "auto", isActive: true, isFeatured: true }}
    fields={[{ name: "name", label: "Name", type: "text", required: true }, { name: "type", label: "Type", type: "select", options: [{ value: "auto", label: "Automatic (by label)" }] }, { name: "tag", label: "Dish label", type: "select", required: true, options: ["featured", "best-seller", "new-arrival", "top-product", "trending", "hot-deal", "recommended"].map((t) => ({ value: t, label: t.replace("-", " ") })), hint: "Dishes with this label appear here. Set labels when adding a dish." }, { name: "sortOrder", label: "Order", type: "number" }, { name: "description", label: "Description", type: "textarea" }, { name: "image", label: "Cover image", type: "image" }, { name: "isFeatured", label: "Show on home page", type: "switch" }, { name: "isActive", label: "Active", type: "switch" }]}
    columns={[{ key: "n", header: "Collection", cell: nameCell("name") }, { key: "t", header: "Label", cell: (r) => String(r.tag ?? "") }, { key: "a", header: "Status", cell: active }]} />
);
