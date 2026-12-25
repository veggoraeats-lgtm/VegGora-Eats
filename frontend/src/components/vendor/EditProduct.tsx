"use client";

import { useParams } from "next/navigation";
import ProductForm from "./ProductForm";

export default function EditProduct({ audience }: { audience: "vendor" | "admin" }) {
  const { id } = useParams<{ id: string }>();
  return <ProductForm audience={audience} productId={id} key={id} />;
}
