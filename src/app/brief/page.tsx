import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Brief } from "@/components/playcall/pages/Brief";

export const metadata: Metadata = { title: "Match brief" };

export default function Page() {
  return (
    <MapPage>
      <Brief />
    </MapPage>
  );
}
