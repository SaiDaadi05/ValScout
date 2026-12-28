import type { Metadata } from "next";
import { RoundsPage } from "@/components/playcall/rounds/RoundsPage";
import { Teams } from "@/components/playcall/rounds/Teams";

export const metadata: Metadata = { title: "Next to other teams" };

export default function Page() {
  return (
    <RoundsPage>
      <Teams />
    </RoundsPage>
  );
}
