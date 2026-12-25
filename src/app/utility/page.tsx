import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Utility } from "@/components/playcall/pages/Utility";

export const metadata: Metadata = { title: "Utility" };

export default function Page() {
  return (
    <MapPage>
      <Utility />
    </MapPage>
  );
}
