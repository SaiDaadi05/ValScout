import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Operator } from "@/components/playcall/pages/operator/Operator";

export const metadata: Metadata = { title: "Operator" };

export default function Page() {
  return (
    <MapPage>
      <Operator />
    </MapPage>
  );
}
