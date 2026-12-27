"use client";

import dynamic from "next/dynamic";
import { Safe } from "../../../Stage";

const Wait = () => (
  <div className="pc">
    <div className="message">Loading the Operator map</div>
  </div>
);
// it measures and draws in the browser, and no other page needs its libraries
const OperatorTree = dynamic(() => import("./OperatorTree"), { ssr: false, loading: Wait });

export function OperatorMap() {
  return (
    <div className="optree-page">
      <Safe>
        <OperatorTree />
      </Safe>
    </div>
  );
}
