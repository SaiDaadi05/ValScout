import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Tells } from "@/components/playcall/pages/Tells";

export const metadata: Metadata = { title: "Tells" };

export default function Page() {
  return (
    <MapPage>
      <Tells />
    </MapPage>
  );
}
