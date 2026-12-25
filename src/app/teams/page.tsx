import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Teams } from "@/components/playcall/pages/Teams";

export const metadata: Metadata = { title: "Teams" };

export default function Page() {
  return (
    <MapPage>
      <Teams />
    </MapPage>
  );
}
