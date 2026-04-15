import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { estimateEtaQuick } from "@/lib/deliveryEta";

/**
 * GET /api/stores/nearest-eta?lat=...&lon=...
 * Returns the dynamic ETA from the nearest store based on Haversine distance.
 */
export async function GET(req: NextRequest) {
  const lat = parseFloat(req.nextUrl.searchParams.get("lat") || "0");
  const lon = parseFloat(req.nextUrl.searchParams.get("lon") || "0");

  if (!lat || !lon) {
    return NextResponse.json({ etaMinutes: 8 }); // default
  }

  try {
    await connectDB();

    // Try to find nearest store with location
    const mongoose = await import("mongoose");
    const Store = mongoose.models.Store;

    if (Store) {
      const stores = await Store.find({}).lean();
      let minDistance = Infinity;
      let baseEta = 15;

      for (const store of stores as Array<{ latitude?: number; longitude?: number; baseEtaMinutes?: number }>) {
        if (store.latitude && store.longitude) {
          const R = 6371;
          const dLat = ((store.latitude - lat) * Math.PI) / 180;
          const dLon = ((store.longitude - lon) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos((lat * Math.PI) / 180) *
              Math.cos((store.latitude * Math.PI) / 180) *
              Math.sin(dLon / 2) ** 2;
          const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

          if (dist < minDistance) {
            minDistance = dist;
            baseEta = store.baseEtaMinutes || 15;
          }
        }
      }

      if (minDistance < Infinity) {
        const eta = estimateEtaQuick(minDistance, baseEta);
        return NextResponse.json({ etaMinutes: eta, distanceKm: Math.round(minDistance * 10) / 10 });
      }
    }

    // Fallback: return default ETA
    return NextResponse.json({ etaMinutes: 8 });
  } catch (error) {
    console.error("[nearest-eta] Error:", error);
    return NextResponse.json({ etaMinutes: 8 });
  }
}
