"use client";

import { Page } from "@/components/Page";
import { TacticsBoard } from "@/components/TacticsBoard";
import { Card } from "@/components/ui";
import type { TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";
import { shortTeam } from "@/lib/playcall/names";

export default function CoachPage() {
  return (
    <Page href="/coach" title={({ them }) => `Plan against ${shortTeam(them.team.name)}`}>
      {({ them, scope }) => <Coach them={them} scope={scope} />}
    </Page>
  );
}

function Coach({ them, scope }: { them: TeamProfile; scope: Scope }) {
  const map = scope.map ?? "ascent";
  return (
    <Card>
      <TacticsBoard key={map} map={map} theirComp={them.comps[map]?.[0]?.agents} theirName={them.team.name} />
    </Card>
  );
}
