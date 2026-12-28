import type { Metadata } from "next";
import { SITE_URL, organizationJsonLd } from "@/lib/seo";
import { Inter, Space_Grotesk } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Blue Star Airport Transfers LTD | UK Private Hire Booking",
    template: "%s | Blue Star Airport Transfers LTD",
  },
  description:
    "Book fixed-price airport transfers and private hire across the UK. Every major UK airport, saloon to minibus, 24/7, instant online quote.",
  keywords: [
    "UK car hire booking",
    "private hire comparison",
    "airport transfer UK",
    "book car hire online",
    "UK minicab",
  ],
  openGraph: {
    title: "Blue Star Airport Transfers LTD",
    description:
      "Book fixed-price airport transfers and private hire across the UK.",
    locale: "en_GB",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
        />
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
