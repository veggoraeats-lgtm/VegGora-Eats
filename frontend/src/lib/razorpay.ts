/** Loads Razorpay Checkout on demand and opens it. */
interface RazorpayResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RazorpayOptions {
  key: string; amount: number; currency: string; order_id: string; name: string; description?: string;
  prefill?: { name?: string; email?: string; contact?: string };
  theme?: { color?: string };
  handler: (r: RazorpayResponse) => void;
  modal?: { ondismiss?: () => void };
}
interface RazorpayInstance { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void }
declare global { interface Window { Razorpay?: new (o: RazorpayOptions) => RazorpayInstance } }

let loading: Promise<boolean> | null = null;
export function loadRazorpay() {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  loading ??= new Promise<boolean>((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => { loading = null; resolve(false); };
    document.body.appendChild(s);
  });
  return loading;
}

export async function openRazorpay(opts: Omit<RazorpayOptions, "name" | "theme"> & { onFailed?: (message: string) => void }) {
  const ok = await loadRazorpay();
  if (!ok || !window.Razorpay) throw new Error("Could not load the payment window. Check your connection and try again.");
  const { onFailed, ...rest } = opts;
  const rzp = new window.Razorpay({ ...rest, name: "Veggora", theme: { color: "#1b5e3f" } });
  rzp.on("payment.failed", (r) => onFailed?.(r.error?.description ?? "Payment failed"));
  rzp.open();
}
