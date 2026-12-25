import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { WarRoom } from "@/components/playcall/pages/WarRoom";

export const metadata: Metadata = { title: "War room" };

export default function Page() {
  return (
    <MapPage>
      <WarRoom />
    </MapPage>
  );
}
