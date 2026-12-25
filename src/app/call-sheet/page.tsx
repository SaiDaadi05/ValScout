import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { CallSheet } from "@/components/playcall/pages/CallSheet";

export const metadata: Metadata = { title: "Call sheet" };

export default function Page() {
  return (
    <MapPage>
      <CallSheet />
    </MapPage>
  );
}
