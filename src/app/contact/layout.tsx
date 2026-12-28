import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Contact Us",
  description: "Contact Blue Star Airport Transfers LTD for bookings, quotes and help with your airport transfer or private hire journey. Call 020 3002 9067 or send us a message.",
  path: "/contact",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
