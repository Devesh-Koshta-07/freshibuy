import { NextRequest, NextResponse } from 'next/server'

type IndiaPostOffice = {
  Name?: string
  District?: string
  State?: string
  Block?: string
  Division?: string
  Region?: string
  Circle?: string
  Pincode?: string
}

type IndiaPostResponseItem = {
  Status?: 'Success' | 'Error'
  Message?: string
  PostOffice?: IndiaPostOffice[] | null
}

type NominatimResult = {
  lat?: string
  lon?: string
  display_name?: string
}

const isValidPincode = (value: string) => /^\d{6}$/u.test(value)

export async function GET(request: NextRequest) {
  const pincode = request.nextUrl.searchParams.get('pincode')?.trim() ?? ''
  if (!isValidPincode(pincode)) {
    return NextResponse.json({ message: 'Invalid pincode. Expected 6 digits.' }, { status: 400 })
  }

  try {
    const indiaPostUrl = `https://api.postalpincode.in/pincode/${encodeURIComponent(pincode)}`
    const indiaPostRes = await fetch(indiaPostUrl, {
      cache: 'force-cache',
      next: { revalidate: 60 * 60 * 24 },
    })

    const indiaPostJson = (await indiaPostRes.json()) as unknown
    const indiaData = Array.isArray(indiaPostJson) ? (indiaPostJson[0] as IndiaPostResponseItem | undefined) : undefined

    const postOffice =
      indiaData?.Status === 'Success' && Array.isArray(indiaData.PostOffice) ? indiaData.PostOffice[0] : undefined

    const district = postOffice?.District?.trim() || null
    const state = postOffice?.State?.trim() || null
    const city = district
    const locality = postOffice?.Name?.trim() || postOffice?.Block?.trim() || null

    const nominatimUrl = new URL('https://nominatim.openstreetmap.org/search')
    nominatimUrl.searchParams.set('postalcode', pincode)
    nominatimUrl.searchParams.set('country', 'India')
    nominatimUrl.searchParams.set('format', 'jsonv2')
    nominatimUrl.searchParams.set('limit', '1')

    const userAgent =
      process.env.NOMINATIM_USER_AGENT ?? 'freshiby-checkout/0.1 (pincode lookup; set NOMINATIM_USER_AGENT)'

    const nominatimRes = await fetch(nominatimUrl.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': userAgent,
      },
      cache: 'force-cache',
      next: { revalidate: 60 * 60 * 24 },
    })

    const nominatimJson = (await nominatimRes.json()) as unknown
    const nominatimResult = Array.isArray(nominatimJson) ? (nominatimJson[0] as NominatimResult | undefined) : undefined

    let lat = nominatimResult?.lat ? Number(nominatimResult.lat) : null
    let lng = nominatimResult?.lon ? Number(nominatimResult.lon) : null

    if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && (locality || district || state)) {
      const fallbackUrl = new URL('https://nominatim.openstreetmap.org/search')
      fallbackUrl.searchParams.set('q', `${[locality, district, state, 'India'].filter(Boolean).join(', ')}`)
      fallbackUrl.searchParams.set('format', 'jsonv2')
      fallbackUrl.searchParams.set('limit', '1')

      const fallbackRes = await fetch(fallbackUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': userAgent,
        },
        cache: 'force-cache',
        next: { revalidate: 60 * 60 * 24 },
      })

      const fallbackJson = (await fallbackRes.json()) as unknown
      const fallbackResult = Array.isArray(fallbackJson) ? (fallbackJson[0] as NominatimResult | undefined) : undefined
      lat = fallbackResult?.lat ? Number(fallbackResult.lat) : lat
      lng = fallbackResult?.lon ? Number(fallbackResult.lon) : lng
    }

    const latSafe = Number.isFinite(lat) ? lat : null
    const lngSafe = Number.isFinite(lng) ? lng : null

    const locationLabelParts = [locality, district, state].filter(Boolean) as string[]
    const locationLabel = locationLabelParts.length ? `${locationLabelParts.join(', ')} - ${pincode}` : pincode

    return NextResponse.json(
      {
        pincode,
        city,
        state,
        district,
        locality,
        locationLabel,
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
    return NextResponse.json({ message: `Pincode lookup failed: ${String(error)}` }, { status: 500 })
  }
}
