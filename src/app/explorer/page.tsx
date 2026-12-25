import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Explorer } from "@/components/playcall/pages/Explorer";

export const metadata: Metadata = { title: "Explorer" };

export default function Page() {
  return (
    <MapPage>
      <Explorer />
    </MapPage>
  );
}
