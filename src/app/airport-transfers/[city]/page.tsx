import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock, MapPin, Plane, ShieldCheck, Train, Users } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { BookingSearch } from "@/components/booking/BookingSearch";
import { CITIES, getCity, nearestAirports } from "@/data/cities";
import { BRAND, PHONE, PHONE_DISPLAY, SITE_URL, pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return CITIES.map((c) => ({ city: c.slug }));
}

type Props = { params: Promise<{ city: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city: slug } = await params;
  const city = getCity(slug);
  if (!city) return {};
  const airports = nearestAirports(city, 3).map((a) => a.airport.name.replace(" Airport", ""));
  return pageMetadata({
    title: `${city.name} Airport Transfers & Private Hire – Fixed Prices`,
    description: `Pre-book a fixed-price taxi in ${city.name} to ${airports.join(", ")} and anywhere in the UK. Saloon to minibus, meet & greet, 24/7. Instant quote online.`,
    path: `/airport-transfers/${city.slug}`,
  });
}

export default async function CityPage({ params }: Props) {
  const { city: slug } = await params;
  const city = getCity(slug);
  if (!city) notFound();

  const airports = nearestAirports(city, 4);
  const closest = airports[0];
  const others = CITIES.filter((c) => c.slug !== city.slug);
  const url = `${SITE_URL}/airport-transfers/${city.slug}`;

  const faqs = [
    {
      q: `How far is ${closest.airport.name} from ${city.name}?`,
      a: `${closest.airport.name} is roughly ${closest.miles} miles from central ${city.name}, about ${closest.minutes} minutes by car in normal traffic. Your exact price is fixed when you book.`,
    },
    {
      q: `Is the price fixed for ${city.name} airport transfers?`,
      a: "Yes. You see the full price before you book, including any airport charges shown on the booking page. It does not change with traffic or delays.",
    },
    {
      q: `Which areas of ${city.name} do you cover?`,
      a: `We pick up anywhere in ${city.name}, including ${city.areas.slice(0, 4).join(", ")}, and all ${city.postcodes.join(", ")} postcodes, plus stations such as ${city.stations[0]}.`,
    },
    {
      q: "Can the driver meet me inside the airport?",
      a: "Yes. Add meet & greet when you book and your driver waits in arrivals with a name board. Flight times are monitored for airport pickups.",
    },
    {
      q: "What cars can I book?",
      a: "Saloon, executive, estate, MPV (up to 6 passengers), minibus (up to 8) and wheelchair accessible cars, subject to availability.",
    },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TaxiService",
        "@id": `${url}#service`,
        name: `${city.name} Airport Transfers – ${BRAND}`,
        url,
        telephone: PHONE,
        provider: { "@id": `${SITE_URL}/#business` },
        areaServed: { "@type": "City", name: city.name },
        serviceType: "Airport transfer and private hire",
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Airport Transfers", item: `${SITE_URL}/airport-transfers` },
          { "@type": "ListItem", position: 3, name: city.name, item: url },
        ],
      },
    ],
  };

  return (
    <PublicLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="bg-gradient-to-br from-[#0F1B2D] to-[#0A1422] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <nav aria-label="Breadcrumb" className="mb-4 text-sm text-gray-400">
            <Link href="/" className="hover:text-white">Home</Link>
            <span className="mx-2">/</span>
            <Link href="/airport-transfers" className="hover:text-white">Airport Transfers</Link>
            <span className="mx-2">/</span>
            <span className="text-gray-200">{city.name}</span>
          </nav>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {city.name} Airport Transfers &amp; Private Hire
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-gray-300">{city.intro}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="#price"
              className="inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-5 py-3 font-semibold text-[#0F1B2D] hover:bg-[#F5B82E]/90"
            >
              Get a fixed price <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={`tel:${PHONE.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-5 py-3 font-semibold text-white hover:bg-white/10"
            >
              Call {PHONE_DISPLAY}
            </a>
          </div>
        </div>
      </section>

      <section id="price" className="bg-[#F4F6F9] px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-4 text-xl font-bold text-[#0F1B2D]">Get your {city.name} transfer price</h2>
          <BookingSearch />
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[3fr_2fr]">
          <div>
            <h2 className="text-2xl font-bold text-[#0F1B2D]">Airports near {city.name}</h2>
            <p className="mt-2 text-gray-600">
              Approximate road distance and drive time from central {city.name}. Your price is fixed when you book.
            </p>
            <div className="mt-5 overflow-hidden rounded-xl border border-[#E2E6EC]">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F4F6F9] text-xs font-semibold uppercase tracking-wide text-[#5B6577]">
                  <tr>
                    <th className="px-4 py-3">Airport</th>
                    <th className="px-4 py-3">Distance</th>
                    <th className="px-4 py-3">Drive time</th>
                  </tr>
                </thead>
                <tbody>
                  {airports.map(({ airport, miles, minutes }) => (
                    <tr key={airport.code} className="border-t border-[#EEF1F5]">
                      <td className="px-4 py-3 font-medium text-[#0F1B2D]">
                        <Plane className="mr-2 inline h-4 w-4 text-[#1F4FD8]" />
                        {airport.name} <span className="text-xs text-[#5B6577]">({airport.code})</span>
                      </td>
                      <td className="px-4 py-3 text-gray-700">about {miles} miles</td>
                      <td className="px-4 py-3 text-gray-700">
                        about {minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-6 text-gray-700">{city.highlight}</p>
          </div>

          <div className="space-y-5">
            <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F1B2D]">
                <Train className="h-5 w-5 text-[#1F4FD8]" /> Stations we cover
              </h2>
              <ul className="mt-3 space-y-1 text-sm text-gray-700">
                {city.stations.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F1B2D]">
                <MapPin className="h-5 w-5 text-[#1F4FD8]" /> Popular pickup areas
              </h2>
              <p className="mt-3 text-sm text-gray-700">
                {city.areas.join(", ")}. All {city.postcodes.join(", ")} postcodes in {city.region}.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#F4F6F9] px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold text-[#0F1B2D]">Why book your {city.name} transfer with us</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              { icon: ShieldCheck, title: "Fixed price, no surprises", text: "The price you see is the price you pay, whatever the traffic." },
              { icon: Clock, title: "24/7, flights tracked", text: `Early departures and late arrivals in ${city.name}, with flight monitoring on airport pickups.` },
              { icon: Users, title: "Cars for every group", text: "Saloon, executive, estate, MPV, minibus and wheelchair accessible vehicles." },
            ].map((f) => (
              <div key={f.title} className="rounded-xl bg-white p-5 ring-1 ring-[#E2E6EC]">
                <f.icon className="h-6 w-6 text-[#1F4FD8]" />
                <h3 className="mt-3 font-semibold text-[#0F1B2D]">{f.title}</h3>
                <p className="mt-1 text-sm text-gray-600">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-2xl font-bold text-[#0F1B2D]">{city.name} transfer questions</h2>
          <div className="mt-6 divide-y divide-[#E2E6EC] rounded-xl border border-[#E2E6EC] bg-white">
            {faqs.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="cursor-pointer list-none font-semibold text-[#0F1B2D]">{f.q}</summary>
                <p className="mt-2 text-sm text-gray-600">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#F4F6F9] px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold text-[#0F1B2D]">Airport transfers in other cities</h2>
          <div className="mt-5 flex flex-wrap gap-2">
            {others.map((c) => (
              <Link
                key={c.slug}
                href={`/airport-transfers/${c.slug}`}
                className="rounded-full border border-[#E2E6EC] bg-white px-3 py-1.5 text-sm font-medium text-[#0F1B2D] hover:border-[#1F4FD8] hover:text-[#1F4FD8]"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
