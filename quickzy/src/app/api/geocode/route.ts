import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/geocode?lat=...&lon=...
 * Reverse geocode via Nominatim (OpenStreetMap) — no API key needed.
 */
export async function GET(req: NextRequest) {
  const lat = req.nextUrl.searchParams.get("lat");
  const lon = req.nextUrl.searchParams.get("lon");

  if (!lat || !lon) {
    return NextResponse.json({ error: "lat and lon are required" }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`,
      {
        headers: { "User-Agent": "Freshiby/1.0 (grocery-platform)" },
        next: { revalidate: 86400 }, // cache for 24hrs
      }
    );

    const data = await res.json();
    const address = data.address || {};

    return NextResponse.json({
      displayName: data.display_name,
      short: [
        address.house_number,
        address.road || address.neighbourhood,
        address.suburb || address.city_district,
      ]
        .filter(Boolean)
        .join(", "),
      city: address.city || address.town || address.village || "",
      state: address.state || "",
      pincode: address.postcode || "",
      lat: parseFloat(lat),
      lon: parseFloat(lon),
    });
  } catch (error) {
    console.error("[geocode] Error:", error);
    return NextResponse.json({ error: "Geocode failed" }, { status: 500 });
  }
}
