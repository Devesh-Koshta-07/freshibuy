export type PincodeLookupResponse = {
  pincode: string
  city: string | null
  state: string | null
  district: string | null
  locality: string | null
  locationLabel: string
  lat: number | null
  lng: number | null
}

export type GeoSearchResponse = {
  query: string
  locationLabel: string
  locality: string | null
  city: string | null
  state: string | null
  postcode: string | null
  lat: number | null
  lng: number | null
}

