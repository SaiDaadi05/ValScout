import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Round } from "@/components/playcall/pages/Round";

export const metadata: Metadata = { title: "Round" };

export default function Page() {
  return (
    <MapPage>
      <Round />
    </MapPage>
  );
}
