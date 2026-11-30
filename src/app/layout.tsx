import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { siteConfig } from "@/lib/config";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["SOFT"] });

export function generateMetadata(): Metadata {
  const { eventTitle, honoreeName } = siteConfig();
  return {
    title: { default: eventTitle, template: `%s · ${eventTitle}` },
    description: `Leave a message, video or voice note for ${honoreeName}'s 80th birthday.`,
    // Family site shared by link only: keep it out of search engines.
    robots: { index: false, follow: false },
    openGraph: {
      title: eventTitle,
      description: `Leave a message, video or voice note for ${honoreeName}.`,
      type: "website",
    },
  };
}

export const viewport: Viewport = { themeColor: "#fbf7f0" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
