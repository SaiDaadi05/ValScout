import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Players } from "@/components/playcall/pages/Players";

export const metadata: Metadata = { title: "Players" };

export default function Page() {
  return (
    <MapPage>
      <Players />
    </MapPage>
  );
}
