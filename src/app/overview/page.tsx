import type { Metadata } from "next";
import { RoundsPage } from "@/components/playcall/rounds/RoundsPage";
import { Overview } from "@/components/playcall/rounds/Overview";

export const metadata: Metadata = { title: "Opponent Overview" };

export default function Page() {
  return (
    <RoundsPage>
      <Overview />
    </RoundsPage>
  );
}
