// UK cities with their own airport transfer / private hire landing page
// (/airport-transfers/<slug>). Each entry carries local facts so every page
// says something specific about that city, not just a swapped name.

export interface CityAirport {
  code: string;
  name: string;
  lat: number;
  lng: number;
}

export interface City {
  slug: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  /** Postcode areas / districts the city covers. */
  postcodes: string[];
  stations: string[];
  areas: string[];
  /** One or two sentences about why people book transfers here. */
  intro: string;
  /** Extra local note (cruise ports, events, universities...). */
  highlight: string;
  /** Real road distance where the straight-line estimate is misleading (e.g. across water). */
  roadOverrides?: Record<string, { miles: number; minutes: number }>;
}

export const UK_AIRPORTS_FOR_CITIES: CityAirport[] = [
  { code: "LHR", name: "London Heathrow", lat: 51.47, lng: -0.4543 },
  { code: "LGW", name: "London Gatwick", lat: 51.1537, lng: -0.1821 },
  { code: "STN", name: "London Stansted", lat: 51.886, lng: 0.2389 },
  { code: "LTN", name: "London Luton", lat: 51.8747, lng: -0.3683 },
  { code: "LCY", name: "London City", lat: 51.5048, lng: 0.0495 },
  { code: "MAN", name: "Manchester Airport", lat: 53.3537, lng: -2.275 },
  { code: "BHX", name: "Birmingham Airport", lat: 52.4539, lng: -1.748 },
  { code: "LPL", name: "Liverpool John Lennon Airport", lat: 53.3336, lng: -2.8497 },
  { code: "LBA", name: "Leeds Bradford Airport", lat: 53.8659, lng: -1.6606 },
  { code: "EMA", name: "East Midlands Airport", lat: 52.8311, lng: -1.3281 },
  { code: "BRS", name: "Bristol Airport", lat: 51.3827, lng: -2.7191 },
  { code: "CWL", name: "Cardiff Airport", lat: 51.3967, lng: -3.3433 },
  { code: "SOU", name: "Southampton Airport", lat: 50.9503, lng: -1.3568 },
  { code: "NCL", name: "Newcastle International Airport", lat: 55.0375, lng: -1.6917 },
  { code: "GLA", name: "Glasgow Airport", lat: 55.8719, lng: -4.4331 },
  { code: "EDI", name: "Edinburgh Airport", lat: 55.95, lng: -3.3725 },
];

export const CITIES: City[] = [
  {
    slug: "london", name: "London", region: "Greater London", lat: 51.5074, lng: -0.1278,
    postcodes: ["EC", "WC", "W", "SW", "SE", "N", "NW", "E"],
    stations: ["King's Cross St Pancras", "Paddington", "Victoria", "Waterloo", "Liverpool Street", "Euston"],
    areas: ["Westminster", "the City", "Canary Wharf", "Kensington", "Shoreditch", "Mayfair"],
    intro: "London is served by five major airports, so most of our journeys start or end here, from hotel pickups in the West End to early flights out of Stansted.",
    highlight: "Eurostar passengers at St Pancras and business travellers in the City and Canary Wharf book fixed fares so the price doesn't change with London traffic.",
  },
  {
    slug: "manchester", name: "Manchester", region: "North West England", lat: 53.4808, lng: -2.2426,
    postcodes: ["M"],
    stations: ["Manchester Piccadilly", "Manchester Victoria", "Manchester Oxford Road"],
    areas: ["the City Centre", "Salford Quays", "MediaCityUK", "Didsbury", "Chorlton", "Trafford"],
    intro: "Manchester Airport is the busiest in the North, and we cover pickups across the city and Greater Manchester for early departures and late arrivals.",
    highlight: "Match-day and concert traffic around Old Trafford, the Etihad and the AO Arena is easier with a car booked in advance.",
  },
  {
    slug: "birmingham", name: "Birmingham", region: "West Midlands", lat: 52.4862, lng: -1.8904,
    postcodes: ["B"],
    stations: ["Birmingham New Street", "Moor Street", "Snow Hill", "Birmingham International"],
    areas: ["the City Centre", "Jewellery Quarter", "Edgbaston", "Solihull", "Digbeth"],
    intro: "Birmingham sits in the middle of the motorway network, so we run transfers to Birmingham Airport as well as the London and East Midlands airports.",
    highlight: "Exhibitors and visitors at the NEC and ICC book fixed-price cars between hotels, stations and venues.",
  },
  {
    slug: "liverpool", name: "Liverpool", region: "North West England", lat: 53.4084, lng: -2.9916,
    postcodes: ["L"],
    stations: ["Liverpool Lime Street", "Liverpool Central", "Moorfields"],
    areas: ["the City Centre", "Albert Dock", "Anfield", "Allerton", "Aigburth"],
    intro: "From Liverpool we cover John Lennon Airport on the doorstep and Manchester Airport for long-haul flights.",
    highlight: "Cruise passengers at the Liverpool Cruise Terminal and fans heading to Anfield or Goodison book cars ahead of busy days.",
  },
  {
    slug: "leeds", name: "Leeds", region: "West Yorkshire", lat: 53.8008, lng: -1.5491,
    postcodes: ["LS"],
    stations: ["Leeds station"],
    areas: ["the City Centre", "Headingley", "Roundhay", "Horsforth", "Chapel Allerton"],
    intro: "Leeds Bradford Airport is just north of the city, and we also run regular transfers to Manchester for wider flight choice.",
    highlight: "Students at the University of Leeds and Leeds Beckett book estate cars and MPVs for luggage-heavy journeys at the start and end of term.",
  },
  {
    slug: "glasgow", name: "Glasgow", region: "Scotland", lat: 55.8642, lng: -4.2518,
    postcodes: ["G"],
    stations: ["Glasgow Central", "Glasgow Queen Street"],
    areas: ["the City Centre", "West End", "Merchant City", "Finnieston", "Southside"],
    intro: "Glasgow Airport is close to the city, and we also cover Edinburgh Airport and Prestwick for travellers across the west of Scotland.",
    highlight: "Visitors to the SEC and the OVO Hydro use pre-booked cars to avoid queues after big events.",
  },
  {
    slug: "edinburgh", name: "Edinburgh", region: "Scotland", lat: 55.9533, lng: -3.1883,
    postcodes: ["EH"],
    stations: ["Edinburgh Waverley", "Haymarket"],
    areas: ["the Old Town", "the New Town", "Leith", "Morningside", "Stockbridge"],
    intro: "Edinburgh Airport is west of the city centre, and our drivers handle hotel, station and home pickups across the Lothians.",
    highlight: "During the August festivals the city gets very busy, so a fixed-price car booked in advance saves hunting for a taxi.",
  },
  {
    slug: "bristol", name: "Bristol", region: "South West England", lat: 51.4545, lng: -2.5879,
    postcodes: ["BS"],
    stations: ["Bristol Temple Meads", "Bristol Parkway"],
    areas: ["the City Centre", "Clifton", "Harbourside", "Bedminster", "Redland"],
    intro: "Bristol Airport is south of the city, and we also run longer transfers to Heathrow and Cardiff for more flight options.",
    highlight: "Heathrow runs from Bristol are popular for long-haul flights, with a fixed price agreed before you travel.",
  },
  {
    slug: "newcastle", name: "Newcastle", region: "North East England", lat: 54.9783, lng: -1.6178,
    postcodes: ["NE"],
    stations: ["Newcastle Central"],
    areas: ["the Quayside", "Jesmond", "Gosforth", "Gateshead", "Heaton"],
    intro: "Newcastle International Airport is a short drive north of the city, and we cover the wider Tyneside area.",
    highlight: "Ferry passengers using the Port of Tyne at North Shields book cars to and from the terminal.",
  },
  {
    slug: "sheffield", name: "Sheffield", region: "South Yorkshire", lat: 53.3811, lng: -1.4701,
    postcodes: ["S"],
    stations: ["Sheffield station", "Meadowhall Interchange"],
    areas: ["the City Centre", "Ecclesall Road", "Crookes", "Hillsborough", "Meadowhall"],
    intro: "Sheffield doesn't have its own airport, so we run fixed-price transfers to Manchester, Leeds Bradford and East Midlands.",
    highlight: "Manchester Airport transfers across the Snake Pass or the M1 are priced up front, so long journeys hold no surprises.",
  },
  {
    slug: "nottingham", name: "Nottingham", region: "East Midlands", lat: 52.9548, lng: -1.1581,
    postcodes: ["NG"],
    stations: ["Nottingham station"],
    areas: ["the City Centre", "the Lace Market", "West Bridgford", "Beeston", "Mapperley"],
    intro: "East Midlands Airport is the closest to Nottingham, and we also cover Birmingham and Manchester airports.",
    highlight: "Cricket at Trent Bridge and events at the Motorpoint Arena are easier with a car waiting afterwards.",
  },
  {
    slug: "leicester", name: "Leicester", region: "East Midlands", lat: 52.6369, lng: -1.1398,
    postcodes: ["LE"],
    stations: ["Leicester station"],
    areas: ["the City Centre", "Oadby", "Wigston", "Braunstone", "Evington"],
    intro: "Leicester is within easy reach of East Midlands and Birmingham airports, with regular runs to Heathrow and Luton too.",
    highlight: "Families travelling for holidays often book MPVs and minibuses from Leicester to the London airports.",
  },
  {
    slug: "cardiff", name: "Cardiff", region: "Wales", lat: 51.4816, lng: -3.1791,
    postcodes: ["CF"],
    stations: ["Cardiff Central", "Cardiff Queen Street"],
    areas: ["Cardiff Bay", "the City Centre", "Pontcanna", "Roath", "Llandaff"],
    intro: "Cardiff Airport is west of the city, and many travellers also book transfers to Bristol and Heathrow.",
    highlight: "Rugby internationals and concerts at the Principality Stadium make pre-booking a car the easier option.",
    roadOverrides: { BRS: { miles: 56, minutes: 70 } },
  },
  {
    slug: "southampton", name: "Southampton", region: "South East England", lat: 50.9097, lng: -1.4044,
    postcodes: ["SO"],
    stations: ["Southampton Central", "Southampton Airport Parkway"],
    areas: ["the City Centre", "Ocean Village", "Shirley", "Portswood", "Bitterne"],
    intro: "Southampton is a major cruise port, so we run transfers between the cruise terminals, Southampton Airport and the London airports.",
    highlight: "Cruise passengers at the Ocean, Mayflower, City and QEII terminals book estate cars and MPVs for extra luggage.",
  },
  {
    slug: "brighton", name: "Brighton", region: "South East England", lat: 50.8225, lng: -0.1372,
    postcodes: ["BN"],
    stations: ["Brighton station", "Hove"],
    areas: ["Hove", "Kemptown", "the Lanes", "Preston Park", "Rottingdean"],
    intro: "Gatwick is under an hour from Brighton, making it our most-booked airport run from the city, with Heathrow close behind.",
    highlight: "Early Gatwick departures are covered around the clock, with the price fixed when you book.",
  },
  {
    slug: "oxford", name: "Oxford", region: "South East England", lat: 51.752, lng: -1.2577,
    postcodes: ["OX"],
    stations: ["Oxford station", "Oxford Parkway"],
    areas: ["the City Centre", "Headington", "Summertown", "Cowley", "Jericho"],
    intro: "Heathrow is the main airport for Oxford, and we also cover Birmingham, Gatwick and Luton.",
    highlight: "University students, visiting academics and conference guests book fixed-price transfers between the colleges and the airports.",
  },
  {
    slug: "cambridge", name: "Cambridge", region: "East of England", lat: 52.2053, lng: 0.1218,
    postcodes: ["CB"],
    stations: ["Cambridge station", "Cambridge North"],
    areas: ["the City Centre", "Trumpington", "Chesterton", "Cherry Hinton", "the Cambridge Science Park"],
    intro: "Stansted is the closest airport to Cambridge, and we also run regular transfers to Heathrow and Luton.",
    highlight: "Science park and biomedical campus visitors book executive cars between the airports and their meetings.",
  },
  {
    slug: "reading", name: "Reading", region: "South East England", lat: 51.4543, lng: -0.9781,
    postcodes: ["RG"],
    stations: ["Reading station"],
    areas: ["the Town Centre", "Caversham", "Green Park", "Earley", "Tilehurst"],
    intro: "Reading is just along the M4 from Heathrow, one of the quickest airport runs we do outside London.",
    highlight: "Business parks like Green Park and Thames Valley Park keep weekday Heathrow transfers busy.",
  },
  {
    slug: "milton-keynes", name: "Milton Keynes", region: "South East England", lat: 52.0406, lng: -0.7594,
    postcodes: ["MK"],
    stations: ["Milton Keynes Central", "Bletchley", "Wolverton"],
    areas: ["Central Milton Keynes", "Bletchley", "Wolverton", "Newport Pagnell", "Kingston"],
    intro: "Luton is the nearest airport to Milton Keynes, with Heathrow, Birmingham and Stansted all within easy reach.",
    highlight: "Visitors to Bletchley Park and the many offices in Central Milton Keynes book cars to and from the station and airports.",
  },
  {
    slug: "slough", name: "Slough", region: "Berkshire", lat: 51.5105, lng: -0.5950,
    postcodes: ["SL1", "SL2", "SL3"],
    stations: ["Slough station", "Langley", "Burnham"],
    areas: ["the Town Centre", "Cippenham", "Langley", "Burnham", "Slough Trading Estate"],
    intro: "Slough is one of the closest towns to Heathrow, so short Heathrow transfers are a large part of what we do here.",
    highlight: "We also cover nearby Windsor, Eton and Maidenhead, and the Slough Trading Estate for business travellers.",
  },
];

export function getCity(slug: string): City | undefined {
  return CITIES.find((c) => c.slug === slug);
}

function haversineMiles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The closest airports by approximate road distance, with a rough drive time. */
export function nearestAirports(city: City, count = 4): { airport: CityAirport; miles: number; minutes: number }[] {
  return UK_AIRPORTS_FOR_CITIES.map((airport) => {
    const fixed = city.roadOverrides?.[airport.code];
    if (fixed) return { airport, ...fixed };
    const miles = Math.round(haversineMiles(city.lat, city.lng, airport.lat, airport.lng) * 1.25);
    // Roughly 30 mph in town for short trips, 50 mph for longer motorway runs.
    const minutes = Math.round(miles < 15 ? (miles / 30) * 60 + 5 : (miles / 50) * 60 + 10);
    return { airport, miles, minutes };
  })
    .sort((a, b) => a.miles - b.miles)
    .slice(0, count);
}
