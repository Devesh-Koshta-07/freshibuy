/**
 * Delivery ETA Calculation (PRD §4.4)
 *
 * Formula: base_eta_minutes + distance_factor
 *
 * Uses OSRM for driving distance estimation, falling back to
 * straight-line (Haversine) calculation when OSRM is unavailable.
 *
 * The `baseEtaMinutes` comes from the store profile (defaults to 15).
 */

// ── Default constants ──

const DEFAULT_BASE_ETA_MINUTES = 15;
const AVERAGE_SPEED_KMH = 25;           // Typical delivery speed in urban areas
const PREPARATION_BUFFER_MINUTES = 5;    // Packing / handoff time
const OSRM_BASE_URL = process.env.OSRM_BASE_URL || "https://router.project-osrm.org";

// ── Haversine fallback ──

function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── OSRM route distance ──

async function getOsrmDrivingDistanceKm(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number,
): Promise<number | null> {
  if (!OSRM_BASE_URL) return null;

  try {
    const url = `${OSRM_BASE_URL}/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=false`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) return null;

    const data = (await res.json()) as {
      code: string;
      routes?: Array<{ distance: number; duration: number }>;
    };

    if (data.code !== "Ok" || !data.routes?.length) return null;

    return data.routes[0].distance / 1000; // meters → km
  } catch {
    return null;
  }
}

// ── Public API ──

export interface DeliveryEtaResult {
  /** Estimated total delivery time in minutes */
  etaMinutes: number;
  /** Distance from store to delivery address in km (approximate) */
  distanceKm: number;
  /** Whether the distance was calculated via OSRM (true) or Haversine fallback (false) */
  isOsrmRouted: boolean;
  /** Base preparation time from store config */
  baseEtaMinutes: number;
  /** Driving time estimate in minutes */
  drivingTimeMinutes: number;
}

export interface CalculateEtaInput {
  /** Store latitude */
  storeLat: number;
  /** Store longitude */
  storeLng: number;
  /** Delivery address latitude */
  deliveryLat: number;
  /** Delivery address longitude */
  deliveryLng: number;
  /** Base ETA from store profile (default: 15 minutes) */
  baseEtaMinutes?: number;
}

/**
 * Calculate the estimated delivery time for an order.
 *
 * Returns:
 *   etaMinutes = baseEtaMinutes + drivingTime + preparationBuffer
 */
export async function calculateDeliveryEta(
  input: CalculateEtaInput,
): Promise<DeliveryEtaResult> {
  const baseEta = input.baseEtaMinutes ?? DEFAULT_BASE_ETA_MINUTES;

  // Try OSRM first for accurate routing distance
  const osrmDistance = await getOsrmDrivingDistanceKm(
    input.storeLat,
    input.storeLng,
    input.deliveryLat,
    input.deliveryLng,
  );

  const isOsrmRouted = osrmDistance !== null;
  const distanceKm = osrmDistance ?? haversineDistanceKm(
    input.storeLat,
    input.storeLng,
    input.deliveryLat,
    input.deliveryLng,
  );

  // If Haversine was used, multiply by 1.3 to approximate road distance
  const adjustedDistance = isOsrmRouted ? distanceKm : distanceKm * 1.3;

  const drivingTimeMinutes = Math.ceil((adjustedDistance / AVERAGE_SPEED_KMH) * 60);
  const etaMinutes = baseEta + drivingTimeMinutes + PREPARATION_BUFFER_MINUTES;

  return {
    etaMinutes,
    distanceKm: Math.round(adjustedDistance * 10) / 10,
    isOsrmRouted,
    baseEtaMinutes: baseEta,
    drivingTimeMinutes,
  };
}

/**
 * Quick ETA estimate without network calls (for homepage display etc.)
 */
export function estimateEtaQuick(distanceKm: number, baseEtaMinutes = DEFAULT_BASE_ETA_MINUTES): number {
  const adjustedDistance = distanceKm * 1.3;
  const drivingTimeMinutes = Math.ceil((adjustedDistance / AVERAGE_SPEED_KMH) * 60);
  return baseEtaMinutes + drivingTimeMinutes + PREPARATION_BUFFER_MINUTES;
}
