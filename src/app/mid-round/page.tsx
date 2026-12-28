import type { Metadata } from "next";
import { RoundsPage } from "@/components/playcall/rounds/RoundsPage";
import { MidRound } from "@/components/playcall/rounds/MidRound";

export const metadata: Metadata = { title: "Mid-Round Decisions" };

export default function Page() {
  return (
    <RoundsPage>
      <MidRound />
    </RoundsPage>
  );
}
