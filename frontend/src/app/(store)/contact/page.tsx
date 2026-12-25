import type { Metadata } from "next";
import ContactForm from "@/src/components/account/ContactForm";

export const metadata: Metadata = { title: "Contact us" };

export default function ContactPage() {
  return (
    <div className="container-x max-w-2xl py-12 sm:py-16">
      <h1 className="text-5xl font-semibold">Contact us</h1>
      <p className="mb-10 mt-3 text-text-secondary">Questions about an order, a kitchen or partnering with us? Write to us.</p>
      <ContactForm />
    </div>
  );
}
