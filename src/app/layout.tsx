import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { MatchProvider } from "@/components/MatchContext";
import { Shell } from "@/components/Shell";
import "./globals.css";

// Manrope: open, round letters that stay readable at small sizes on the dark glass surfaces.
const body = Manrope({ variable: "--font-inter", subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"] });
const display = Manrope({ variable: "--font-grotesk", subsets: ["latin"], weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "ValC9Scout",
  description: "VALORANT match prep for coaches: opponent scouting, map tendencies, utility and Operator analytics.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} antialiased`}>
      <body>
        <MatchProvider>
          <Shell>{children}</Shell>
        </MatchProvider>
      </body>
    </html>
  );
}
