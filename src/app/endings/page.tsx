import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Endings } from "@/components/playcall/pages/Endings";

export const metadata: Metadata = { title: "Two endings" };

export default function Page() {
  return (
    <MapPage>
      <Endings />
    </MapPage>
  );
}
