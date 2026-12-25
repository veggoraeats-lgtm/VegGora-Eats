const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export const formatINR = (value: number | undefined | null, whole = false) => {
  const n = Number(value ?? 0);
  return (whole || Number.isInteger(n) ? inrWhole : inr).format(n);
};

export const formatCompact = (n: number) =>
  new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n);

export const formatDate = (value?: string | Date | null) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-";

export const formatDateTime = (value?: string | Date | null) =>
  value
    ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "-";

export const timeAgo = (value: string | Date) => {
  const seconds = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  const steps: [number, string][] = [[60, "s"], [60, "m"], [24, "h"], [7, "d"], [4.35, "w"], [12, "mo"]];
  let n = seconds;
  let unit = "s";
  for (const [size, label] of steps) {
    unit = label;
    if (n < size) break;
    n = Math.round(n / size);
    unit = label === "mo" ? "y" : unit;
  }
  return `${n}${unit} ago`;
};

export const humanize = (value = "") => value.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export const discountPercent = (price: number, selling: number) =>
  price > 0 && selling < price ? Math.round(((price - selling) / price) * 100) : 0;
