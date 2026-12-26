import type { Metadata } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { MatchProvider } from "@/components/MatchContext";
import { OperatorProvider } from "@/components/playcall/OperatorContext";
import { PlaycallProvider } from "@/components/playcall/PlaycallContext";
import { Shell } from "@/components/Shell";
import "./globals.css";
import "@/components/playcall/styles/index.css";

// Archivo: one sans for the whole app, compact enough for tables and names on maps. JetBrains Mono: round clocks.
const body = Archivo({ variable: "--font-inter", subsets: ["latin"], axes: ["wdth"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "ValC9Scout", template: "%s, ValC9Scout" },
  description: "VALORANT match prep for coaches: opponent scouting, map tendencies, utility and Operator analytics.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${mono.variable} antialiased`}>
      <body>
        <MatchProvider>
          <PlaycallProvider>
            <OperatorProvider>
              <Shell>{children}</Shell>
            </OperatorProvider>
          </PlaycallProvider>
        </MatchProvider>
      </body>
    </html>
  );
}
