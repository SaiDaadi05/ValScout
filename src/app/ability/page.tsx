import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Ability } from "@/components/playcall/pages/Ability";

export const metadata: Metadata = { title: "Ability" };

export default function Page() {
  return (
    <MapPage>
      <Ability />
    </MapPage>
  );
}
