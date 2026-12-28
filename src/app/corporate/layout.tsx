import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Corporate & Business Travel",
  description: "Business accounts for airport transfers and staff travel across the UK: fixed prices, executive cars, monthly invoicing and 24/7 support.",
  path: "/corporate",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
