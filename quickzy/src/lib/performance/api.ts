import { NextResponse } from "next/server";

const SLOW_API_THRESHOLD_MS = 700;

const sanitizeMetricName = (value: string) => value.replace(/[^a-z0-9_-]/gi, "-").toLowerCase();

export function finalizeApiResponse(response: NextResponse, routeName: string, startTime: number) {
  const duration = Math.round(performance.now() - startTime);
  response.headers.set("Server-Timing", `${sanitizeMetricName(routeName)};dur=${duration}`);
  response.headers.set("X-Response-Time", `${duration}ms`);

  if (duration > SLOW_API_THRESHOLD_MS) {
    console.warn(`[performance][api] Slow route "${routeName}" took ${duration}ms`);
  }

  return response;
}
