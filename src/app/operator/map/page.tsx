import type { Metadata } from "next";
import { OperatorMap } from "@/components/playcall/pages/operator/tree/OperatorMap";

export const metadata: Metadata = { title: "Operator map" };

export default function Page() {
  return <OperatorMap />;
}
