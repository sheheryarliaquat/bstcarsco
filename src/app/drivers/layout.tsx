import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Drive With Us",
  description: "Licensed private hire drivers: join Blue Star Airport Transfers LTD for steady airport and private hire work across the UK.",
  path: "/drivers",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
