import { Suspense } from "react";
import AuthForm from "@/src/components/account/AuthForm";

export default function Page() {
  return <Suspense><AuthForm mode="vendor-register" /></Suspense>;
}
