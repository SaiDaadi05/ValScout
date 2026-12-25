import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Opponent } from "@/components/playcall/pages/Opponent";

export const metadata: Metadata = { title: "Opponent" };

export default function Page() {
  return (
    <MapPage>
      <Opponent />
    </MapPage>
  );
}
