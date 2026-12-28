import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "UK Airport Transfers – Heathrow, Gatwick, Stansted & More",
  description:
    "Fixed-price airport taxis to and from every major UK airport: Heathrow, Gatwick, Stansted, Luton, London City, Manchester, Birmingham and more. Meet & greet, flight tracking, 24/7.",
  path: "/airport-transfers",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
