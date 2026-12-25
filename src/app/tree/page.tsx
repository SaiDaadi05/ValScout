import type { Metadata } from "next";
import { MapPage } from "@/components/playcall/MapPage";
import { Tree } from "@/components/playcall/pages/Tree";

export const metadata: Metadata = { title: "Tree" };

export default function Page() {
  return (
    <MapPage>
      <Tree />
    </MapPage>
  );
}
