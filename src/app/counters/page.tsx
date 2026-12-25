import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Counters } from "@/components/playcall/pages/Counters";

export const metadata: Metadata = { title: "Counters" };

export default function Page() {
  return (
    <MapPage>
      <Counters />
    </MapPage>
  );
}
