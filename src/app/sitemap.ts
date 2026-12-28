import type { MetadataRoute } from 'next'
import { CITIES } from '@/data/cities'

export const dynamic = "force-static"

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://bstcars.co'
  const publicPages = [
    '',
    '/about',
    '/how-it-works',
    '/private-hire-services',
    '/airport-transfers',
    '/corporate',
    '/areas-we-cover',
    '/drivers',
    '/operators',
    '/contact',
    '/faq',
    '/terms',
    '/privacy',
    '/cookie-policy',
    ...CITIES.map((c) => `/airport-transfers/${c.slug}`),
  ]

  return publicPages.map(page => ({
    url: `${baseUrl}${page}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: page === '' ? 1.0 : page.startsWith('/airport-transfers') ? 0.9 : 0.7,
  }))
}
