"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { admin, catalog, vendor as vendorApi } from "@/src/lib/services";
import type { Category, Img, Product } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import Button from "@/src/components/ui/Button";
import { Field, Input, Select, Switch, Textarea } from "@/src/components/ui/Field";
import { PageLoader } from "@/src/components/ui/Feedback";
import ImageUploader from "@/src/components/panel/ImageUploader";
import { Card, PageHeader } from "@/src/components/panel/PanelUI";
import VegMark from "@/src/components/ui/VegMark";
import { ChipSelect, Grid, TagInput, Toggle } from "./formKit";

const KINDS = [["prepared_food", "Prepared food / dish"], ["packaged_food", "Packaged food"], ["daily_essential", "Daily essential"]] as const;
const DIETARY = ["gluten_free", "nut_free", "soy_free", "sugar_free", "jain", "organic", "high_protein", "low_calorie"] as const;
const TAGS = ["featured", "best-seller", "new-arrival", "top-product", "trending", "hot-deal", "recommended"] as const;

interface VariantRow { _id?: string; label: string; price: string; discountedPrice: string; stock: string; isActive: boolean }
const blankVariant = (label = ""): VariantRow => ({ label, price: "", discountedPrice: "", stock: "", isActive: true });

export default function ProductForm({ audience, productId }: { audience: "vendor" | "admin"; productId?: string }) {
  const router = useRouter();
  const editing = !!productId;
  const existing = useQuery(() => (audience === "admin" ? admin.product(productId!) : vendorApi.product(productId!)), [productId], { enabled: editing });
  const cats = useQuery(() => catalog.categories(), []);
  const vendors = useQuery(() => admin.vendors({ limit: 100, status: "approved,draft,submitted,under_review,more_info,on_hold,compliance_expired" }), [], { enabled: audience === "admin" && !editing });

  const [vendorId, setVendorId] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("prepared_food");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [shortDescription, setShort] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<Img[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([blankVariant("Regular")]);
  const [trackStock, setTrackStock] = useState(true);
  const [ingredients, setIngredients] = useState("");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [spiceLevel, setSpice] = useState("none");
  const [prepTimeMins, setPrep] = useState("");
  const [serves, setServes] = useState("");
  const [netQuantity, setNet] = useState("");
  const [shelfLife, setShelf] = useState("");
  const [storage, setStorage] = useState("");
  const [mfrName, setMfrName] = useState("");
  const [mfrAddress, setMfrAddress] = useState("");
  const [labelImages, setLabelImages] = useState<Img[]>([]);
  const [isPreorder, setPreorder] = useState(false);
  const [leadTimeHours, setLead] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [isActive, setActive] = useState(true);
  const [vegan, setVegan] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p: Product | undefined = existing.data;
    if (!p) return;
    setName(p.name); setKind(p.kind ?? "prepared_food"); setCategoryId(p.category?._id ?? ""); setSubCategoryId(p.subCategory?._id ?? "");
    setShort(p.shortDescription ?? ""); setDescription(p.description ?? ""); setImages(p.images ?? []); setTrackStock(p.trackStock !== false);
    setVariants(p.variants.map((v) => ({ _id: v._id, label: v.label, price: String(v.price), discountedPrice: v.discountedPrice ? String(v.discountedPrice) : "", stock: String(v.stock), isActive: v.isActive })));
    setIngredients(p.ingredients ?? ""); setAllergens(p.allergens ?? []); setDietaryTags(p.dietaryTags ?? []); setSpice(p.spiceLevel ?? "none");
    setPrep(p.prepTimeMins ? String(p.prepTimeMins) : ""); setServes(p.serves ? String(p.serves) : ""); setNet(p.netQuantity ?? ""); setShelf(p.shelfLife ?? ""); setStorage(p.storageInstructions ?? "");
    setMfrName(p.manufacturer?.name ?? ""); setMfrAddress(p.manufacturer?.address ?? ""); setLabelImages(p.labelImages ?? []);
    setPreorder(!!p.isPreorder); setLead(p.leadTimeHours ? String(p.leadTimeHours) : ""); setTags(p.tags ?? []); setActive(p.isActive !== false); setVegan(p.veganConfirmed !== false);
    if (typeof p.vendor === "object" && p.vendor?._id) setVendorId(p.vendor._id);
  }, [existing.data]);

  const category: Category | undefined = cats.data?.find((c) => c._id === categoryId);
  const packaged = kind !== "prepared_food";
  const setVariant = (i: number, patch: Partial<VariantRow>) => setVariants((v) => v.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (audience === "admin" && !editing && !vendorId) return toast.error("Choose which vendor this dish belongs to.");
    if (name.trim().length < 2) return toast.error("Enter the dish or product name.");
    if (!categoryId || !subCategoryId) return toast.error("Choose a category and sub-category.");
    if (!images.length) return toast.error("Add at least one photo.");
    if (!vegan) return toast.error("Only 100% vegan items can be listed on Veggora.");
    for (const v of variants) {
      const price = Number(v.price); const sell = v.discountedPrice ? Number(v.discountedPrice) : 0;
      if (!v.label.trim() || !(price > 0)) return toast.error("Every size or portion needs a name and a price.");
      if (sell && sell > price) return toast.error(`"${v.label}": selling price cannot be higher than the price.`);
    }
    const payload = {
      name: name.trim(), kind, category: categoryId, subCategory: subCategoryId, shortDescription: shortDescription.trim(), description,
      images, trackStock, ingredients: ingredients.trim(), allergens, dietaryTags, spiceLevel,
      prepTimeMins: prepTimeMins ? Number(prepTimeMins) : undefined, serves: serves ? Number(serves) : undefined,
      netQuantity: netQuantity.trim(), shelfLife: shelfLife.trim(), storageInstructions: storage.trim(),
      manufacturer: packaged ? { name: mfrName.trim(), address: mfrAddress.trim() } : undefined, labelImages: packaged ? labelImages : [],
      isPreorder, leadTimeHours: isPreorder && leadTimeHours ? Number(leadTimeHours) : undefined, veganConfirmed: true,
      ...(audience === "admin" ? { tags } : {}), isActive,
      variants: variants.map((v) => ({ ...(v._id ? { _id: v._id } : {}), label: v.label.trim(), price: Number(v.price), discountedPrice: v.discountedPrice ? Number(v.discountedPrice) : 0, stock: trackStock && v.stock ? Number(v.stock) : 0, isActive: v.isActive })),
    };
    setBusy(true);
    try {
      if (editing) { audience === "admin" ? await admin.updateProduct(productId!, payload) : await vendorApi.updateProduct(productId!, payload); toast.success("Saved"); }
      else { audience === "admin" ? await admin.createProduct({ ...payload, vendor: vendorId }) : await vendorApi.createProduct(payload); toast.success(audience === "admin" ? "Dish added to the vendor's menu" : "Dish submitted"); }
      router.push(audience === "admin" ? "/admin/products" : "/vendor/products");
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  if (editing && existing.loading && !existing.data) return <PageLoader />;

  return (
    <form onSubmit={submit} className="mx-auto max-w-4xl pb-24">
      <PageHeader title={editing ? "Edit dish" : audience === "admin" ? "Add a dish for a vendor" : "Add a dish"} text={audience === "admin" ? "Pick the vendor, then fill in the details. Admin-added dishes are approved automatically." : "New dishes are reviewed by the Veggora team before they appear."} />
      <div className="space-y-6">
        {audience === "admin" && !editing && (
          <Card title="Vendor">
            <Field label="Which kitchen is this dish for?" hint="The dish appears on this vendor's menu. It becomes visible to customers once the vendor is live.">
              <Select value={vendorId} onChange={(e) => setVendorId(e.target.value)}><option value="">Select a vendor</option>{vendors.data?.items.map((v) => <option key={v._id} value={v._id}>{v.storeName} · {v.address?.city ?? "no city"} ({v.status.replace(/_/g, " ")})</option>)}</Select>
            </Field>
          </Card>
        )}

        <Card title="Basics">
          <div className="space-y-5">
            <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder="e.g. Rainbow Buddha Bowl" /></Field>
            <Field label="Type"><div className="flex flex-wrap gap-2">{KINDS.map(([v, l]) => <button key={v} type="button" aria-pressed={kind === v} onClick={() => setKind(v)} className={`rounded-full border px-4 py-2 text-[13px] font-semibold ${kind === v ? "border-primary bg-primary text-white" : "border-border-strong"}`}>{l}</button>)}</div></Field>
            <Grid>
              <Field label="Category"><Select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setSubCategoryId(""); }}><option value="">Select</option>{cats.data?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select></Field>
              <Field label="Sub-category"><Select value={subCategoryId} onChange={(e) => setSubCategoryId(e.target.value)} disabled={!category}><option value="">Select</option>{category?.subCategories?.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</Select></Field>
            </Grid>
            <Field label="Short description" hint="One line shown on cards."><Input value={shortDescription} onChange={(e) => setShort(e.target.value)} maxLength={500} /></Field>
            <Field label="Full description"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={5} /></Field>
            <ImageUploader label="Photos (first one is the cover)" value={images} onChange={setImages} max={8} folder="products" />
          </div>
        </Card>

        <Card title="Sizes, price and availability" action={<Button type="button" size="sm" variant="outline" onClick={() => setVariants((v) => [...v, blankVariant()])}><Plus className="h-4 w-4" />Add size</Button>}>
          <p className="mb-4 text-sm text-text-secondary">Add each size or portion (for example Half / Full, or 250 g / 500 g). Each has its own price.</p>
          <div className="space-y-3">
            {variants.map((v, i) => (
              <div key={v._id ?? i} className="grid items-end gap-3 rounded-2xl bg-surface-2/60 p-4 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
                <Field label="Size / portion"><Input value={v.label} onChange={(e) => setVariant(i, { label: e.target.value })} placeholder="e.g. Regular" /></Field>
                <Field label="Price (₹)"><Input inputMode="decimal" value={v.price} onChange={(e) => setVariant(i, { price: e.target.value.replace(/[^\d.]/g, "") })} /></Field>
                <Field label="Selling price (₹)" hint="If discounted"><Input inputMode="decimal" value={v.discountedPrice} onChange={(e) => setVariant(i, { discountedPrice: e.target.value.replace(/[^\d.]/g, "") })} /></Field>
                <Field label="Stock"><Input inputMode="numeric" disabled={!trackStock} value={trackStock ? v.stock : "∞"} onChange={(e) => setVariant(i, { stock: e.target.value.replace(/\D/g, "") })} /></Field>
                <div className="flex items-center gap-2 pb-1.5">
                  {editing && <Switch checked={v.isActive} onChange={(x) => setVariant(i, { isActive: x })} />}
                  {variants.length > 1 && <button type="button" onClick={() => setVariants((all) => all.filter((_, idx) => idx !== i))} aria-label="Remove size" className="rounded-full p-2 text-text-muted hover:bg-error-light hover:text-error"><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4"><Toggle checked={!trackStock} onChange={(v) => setTrackStock(!v)} label="Made to order. No stock limit" hint="Turn this on for dishes you cook when ordered. Leave it off to track quantities." /></div>
        </Card>

        <Card title="Food details">
          <div className="space-y-5">
            <Grid>
              <Field label="Ingredients"><Textarea rows={3} value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder="List every ingredient, including sauces and toppings" /></Field>
              <Field label="Allergens" hint="e.g. nuts, soy, gluten, sesame"><TagInput value={allergens} onChange={setAllergens} placeholder="Add allergen" max={20} /></Field>
            </Grid>
            <Field label="Dietary labels"><ChipSelect options={DIETARY} value={dietaryTags} onChange={setDietaryTags} /></Field>
            <Grid>
              <Field label="Spice level"><Select value={spiceLevel} onChange={(e) => setSpice(e.target.value)}><option value="none">Not spicy</option><option value="mild">Mild</option><option value="medium">Medium</option><option value="hot">Hot</option></Select></Field>
              <Field label="Preparation time (minutes)"><Input inputMode="numeric" value={prepTimeMins} onChange={(e) => setPrep(e.target.value.replace(/\D/g, ""))} /></Field>
              <Field label="Serves (people)"><Input inputMode="numeric" value={serves} onChange={(e) => setServes(e.target.value.replace(/\D/g, ""))} /></Field>
              <Field label="Net quantity / weight"><Input value={netQuantity} onChange={(e) => setNet(e.target.value)} placeholder="e.g. 250 g" /></Field>
            </Grid>
            {packaged && (
              <div className="space-y-5 rounded-2xl bg-surface-2/60 p-5">
                <p className="text-sm font-bold">Packaged product details</p>
                <Grid>
                  <Field label="Best before / shelf life"><Input value={shelfLife} onChange={(e) => setShelf(e.target.value)} placeholder="e.g. 6 months from packing" /></Field>
                  <Field label="Storage instructions"><Input value={storage} onChange={(e) => setStorage(e.target.value)} /></Field>
                  <Field label="Manufacturer / packer"><Input value={mfrName} onChange={(e) => setMfrName(e.target.value)} /></Field>
                  <Field label="Manufacturer address"><Input value={mfrAddress} onChange={(e) => setMfrAddress(e.target.value)} /></Field>
                </Grid>
                <ImageUploader label="Pack label photos" value={labelImages} onChange={setLabelImages} max={4} folder="products" />
              </div>
            )}
            <Toggle checked={isPreorder} onChange={setPreorder} label="Pre-order only" hint="Customers must order ahead (for example custom cakes)." />
            {isPreorder && <Field label="Lead time (hours)"><Input inputMode="numeric" value={leadTimeHours} onChange={(e) => setLead(e.target.value.replace(/\D/g, ""))} className="max-w-xs" /></Field>}
          </div>
        </Card>

        <Card title="Publishing">
          <div className="space-y-4">
            {audience === "admin" && <Field label="Homepage labels"><ChipSelect options={TAGS} value={tags} onChange={setTags} /></Field>}
            <Switch checked={isActive} onChange={setActive} label="Show this dish on the menu" />
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-success/30 bg-success-light/50 p-4"><input type="checkbox" checked={vegan} onChange={(e) => setVegan(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--success)]" /><span className="text-sm"><b className="flex items-center gap-2"><VegMark />I confirm this item is 100% vegan</b><span className="text-text-secondary">No meat, fish, eggs, dairy, honey or any animal-derived ingredient, including sauces, toppings, fillings and garnishes.</span></span></label>
          </div>
        </Card>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:left-[264px]">
        <div className="mx-auto flex max-w-4xl justify-end gap-3"><Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button><Button type="submit" loading={busy}>{editing ? "Save changes" : audience === "admin" ? "Add dish" : "Submit dish"}</Button></div>
      </div>
    </form>
  );
}
