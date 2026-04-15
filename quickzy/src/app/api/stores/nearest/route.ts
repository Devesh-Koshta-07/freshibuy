import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getCached } from "@/lib/cache";

/**
 * GET /api/stores/nearest?lat=<lat>&lng=<lng>
 *
 * Finds the nearest active store to the given coordinates.
 * Uses the earthdistance extension for distance calculation.
 * Result cached in Redis for 10 minutes.
 *
 * @see PRD §4.4
 */
export async function GET(req: NextRequest) {
  const lat = req.nextUrl.searchParams.get("lat");
  const lng = req.nextUrl.searchParams.get("lng");

  if (!lat || !lng) {
    return NextResponse.json(
      { error: "lat and lng query parameters are required" },
      { status: 400 }
    );
  }

  const latitude = parseFloat(lat);
  const longitude = parseFloat(lng);

  if (isNaN(latitude) || isNaN(longitude)) {
    return NextResponse.json(
      { error: "lat and lng must be valid numbers" },
      { status: 400 }
    );
  }

  // Validate coordinate ranges
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return NextResponse.json(
      { error: "Invalid coordinate range" },
      { status: 400 }
    );
  }

  try {
    // Cache key rounded to ~1km precision to improve hit rate
    const roundedLat = latitude.toFixed(2);
    const roundedLng = longitude.toFixed(2);
    const cacheKey = `store:nearest:${roundedLat}:${roundedLng}`;

    const result = await getCached(cacheKey, 600, async () => {
      const supabase = getSupabase();

      // Fetch all active stores and calculate distance using Haversine
      // (Works even without PostGIS/earthdistance extension)
      const { data: stores, error } = await supabase
        .from("stores")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: true });

      if (error) {
        throw new Error(`Supabase query error: ${error.message}`);
      }

      if (!stores || stores.length === 0) {
        return {
          found: false,
          store: null,
          eta: null,
          distance: null,
        };
      }

      // Calculate distance using Haversine formula
      const storesWithDistance = stores.map((store) => {
        const distance = haversineDistance(
          latitude,
          longitude,
          parseFloat(store.lat),
          parseFloat(store.lng)
        );
        return { ...store, distance };
      });

      // Sort by distance, take nearest
      storesWithDistance.sort((a, b) => a.distance - b.distance);
      const nearest = storesWithDistance[0];

      // Calculate ETA: base_eta + distance factor (1 min per km)
      const distanceKm = nearest.distance;
      const etaMinutes = Math.ceil(
        nearest.base_eta_minutes + distanceKm * 1
      );

      return {
        found: true,
        store: {
          id: nearest.id,
          name: nearest.name,
          address: nearest.address,
          city: nearest.city,
          lat: nearest.lat,
          lng: nearest.lng,
        },
        eta: {
          minutes: etaMinutes,
          label: etaMinutes <= 10 ? `${etaMinutes} min` : `${etaMinutes} mins`,
        },
        distance: {
          km: Math.round(distanceKm * 10) / 10,
          label:
            distanceKm < 1
              ? `${Math.round(distanceKm * 1000)}m away`
              : `${(Math.round(distanceKm * 10) / 10).toFixed(1)} km away`,
        },
      };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("[StoresNearest] Error:", error);
    return NextResponse.json(
      { error: "Failed to find nearest store" },
      { status: 500 }
    );
  }
}

/**
 * Haversine formula — calculates distance in kilometers between two lat/lng points.
 */
function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg: number): number {
  return deg * (Math.PI / 180);
}
