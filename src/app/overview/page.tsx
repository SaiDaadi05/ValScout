import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Overview } from "@/components/playcall/pages/Overview";

export const metadata: Metadata = { title: "Overview" };

export default function Page() {
  return (
    <MapPage>
      <Overview />
    </MapPage>
  );
}
