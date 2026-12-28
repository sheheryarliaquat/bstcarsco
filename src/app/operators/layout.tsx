import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Partner Operators",
  description: "Licensed private hire operators: partner with Blue Star Airport Transfers LTD and receive airport transfer bookings in your area.",
  path: "/operators",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
