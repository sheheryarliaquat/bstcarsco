// Shared SEO settings: site address, brand details and per-page metadata.

import type { Metadata } from "next";

export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://bstcars.co").replace(/\/+$/, "");
export const BRAND = "Blue Star Airport Transfers LTD";
export const SHORT_BRAND = "BST Cars";
export const PHONE = "+44 20 3002 9067";
export const PHONE_DISPLAY = "020 3002 9067";

/** Title, description, canonical URL and social tags for one public page. */
export function pageMetadata({
  title,
  description,
  path,
  absoluteTitle = false,
}: {
  title: string;
  description: string;
  path: string;
  /** Use the title as-is instead of adding "| Blue Star Airport Transfers LTD". */
  absoluteTitle?: boolean;
}): Metadata {
  const url = `${SITE_URL}${path === "/" ? "" : path}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { title: absoluteTitle ? title : `${title} | ${BRAND}`, description, url, siteName: BRAND, locale: "en_GB", type: "website" },
    twitter: { card: "summary", title, description },
  };
}

/** For pages that should not appear in Google (checkout, account and booking pages). */
export const NO_INDEX: Metadata = { robots: { index: false, follow: true } };

/** Site-wide JSON-LD: the business and the website. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TaxiService",
        "@id": `${SITE_URL}/#business`,
        name: BRAND,
        alternateName: SHORT_BRAND,
        url: SITE_URL,
        telephone: PHONE,
        areaServed: { "@type": "Country", name: "United Kingdom" },
        description:
          "Pre-booked, fixed-price airport transfers and private hire across the UK: saloon, executive, estate, MPV, minibus and wheelchair accessible cars.",
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: BRAND,
        publisher: { "@id": `${SITE_URL}/#business` },
        inLanguage: "en-GB",
      },
    ],
  };
}
