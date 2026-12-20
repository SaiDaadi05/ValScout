"use client";

import { Page } from "@/components/Page";
import { TacticsBoard } from "@/components/TacticsBoard";
import { Card, SectionTitle } from "@/components/ui";
import type { TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";

export default function CoachPage() {
  return (
    <Page href="/coach" title={({ them }) => `Plan against ${them.team.name}`}>
      {({ them, scope }) => <Coach them={them} scope={scope} />}
    </Page>
  );
}

function Coach({ them, scope }: { them: TeamProfile; scope: Scope }) {
  const map = scope.map ?? "ascent";
  return (
    <Card>
      <SectionTitle hint="Build both lineups, drag agents and abilities onto the map, turn them to see what they cover and what they can see, and draw your plan on top.">Tactics board</SectionTitle>
      <TacticsBoard key={map} map={map} theirComp={them.comps[map]?.[0]?.agents} theirName={them.team.name} />
    </Card>
  );
}
