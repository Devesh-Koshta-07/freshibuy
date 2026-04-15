import { NextRequest, NextResponse } from 'next/server'

type NominatimAddress = {
  city?: string
  town?: string
  village?: string
  county?: string
  state?: string
  postcode?: string
  suburb?: string
  neighbourhood?: string
  city_district?: string
  hamlet?: string
}

type NominatimSearchResult = {
  lat?: string
  lon?: string
  display_name?: string
  address?: NominatimAddress
}

const normalize = (value: unknown) => (typeof value === 'string' ? value.trim() : null)

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get('q')?.trim() ?? ''

  if (!query) {
    return NextResponse.json({ message: 'Missing search query.' }, { status: 400 })
  }
  if (query.length < 3) {
    return NextResponse.json({ message: 'Query too short. Type a bit more to search.' }, { status: 400 })
  }
  if (query.length > 180) {
    return NextResponse.json({ message: 'Query too long.' }, { status: 400 })
  }

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search')
    url.searchParams.set('q', query)
    url.searchParams.set('format', 'jsonv2')
    url.searchParams.set('limit', '1')
    url.searchParams.set('addressdetails', '1')
    url.searchParams.set('countrycodes', 'in')

    const userAgent =
      process.env.NOMINATIM_USER_AGENT ?? 'freshiby-checkout/0.1 (address search; set NOMINATIM_USER_AGENT)'

    const response = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': userAgent,
      },
      cache: 'force-cache',
      next: { revalidate: 60 * 60 * 24 },
    })

    if (!response.ok) {
      return NextResponse.json({ message: `Search failed (${response.status}).` }, { status: 502 })
    }

    const json = (await response.json()) as unknown
    const result = Array.isArray(json) ? (json[0] as NominatimSearchResult | undefined) : undefined

    if (!result) {
      return NextResponse.json({ message: 'No results found for this search.' }, { status: 404 })
    }

    const lat = result.lat ? Number(result.lat) : null
    const lng = result.lon ? Number(result.lon) : null

    const latSafe = Number.isFinite(lat) ? lat : null
    const lngSafe = Number.isFinite(lng) ? lng : null

    const address = result.address ?? {}
    const state = normalize(address.state)
    const postcode = normalize(address.postcode)
    const city = normalize(address.city ?? address.town ?? address.village ?? address.county)
    const locality = normalize(address.suburb ?? address.neighbourhood ?? address.city_district ?? address.hamlet)

    const locationLabel = normalize(result.display_name) ?? query

    return NextResponse.json(
      {
        query,
        locationLabel,
        locality,
        city,
        state,
        postcode,
        lat: latSafe,
        lng: lngSafe,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400',
        },
      },
    )
  } catch (error) {
    return NextResponse.json({ message: `Search failed: ${String(error)}` }, { status: 500 })
  }
}

