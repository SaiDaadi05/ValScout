import type { Metadata } from "next";
import { RoundsPage } from "@/components/playcall/rounds/RoundsPage";
import { Signs } from "@/components/playcall/rounds/Signs";

export const metadata: Metadata = { title: "Early-Round Signs" };

export default function Page() {
  return (
    <RoundsPage>
      <Signs />
    </RoundsPage>
  );
}
