import type { Metadata } from "next";
import { HomePage } from "@/components/home/HomePage";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Airport Transfers & Private Hire UK – Fixed Prices | BST Cars",
  description:
    "Book fixed-price airport transfers and private hire across the UK. Heathrow, Gatwick, Stansted, Luton and every UK airport. Saloon to minibus, 24/7, instant online quote.",
  path: "/",
  absoluteTitle: true,
});

export default function Page() {
  return <HomePage />;
}
