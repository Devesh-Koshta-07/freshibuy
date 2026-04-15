/**
 * FRESHIBY Event Tracker
 * Client-side utility for tracking user behavioral events.
 * Import and call these functions from any component — no modifications to existing code required.
 */

const SESSION_KEY = "freshiby_session_id";

function getSessionId(): string {
  if (typeof window === "undefined") return "";
  let sessionId = sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    sessionId = `s_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    sessionStorage.setItem(SESSION_KEY, sessionId);
  }
  return sessionId;
}

type EventType =
  | "view"
  | "click"
  | "add_to_cart"
  | "remove_from_cart"
  | "search"
  | "purchase"
  | "hover";

interface EventMetadata {
  searchQuery?: string;
  hoverDurationMs?: number;
  quantity?: number;
  category?: string;
  source?: string;
  position?: number;
  orderId?: string;
  orderTotal?: number;
}

// Batch buffer for efficient event sending
let eventBuffer: Array<{
  eventType: EventType;
  productId?: string;
  metadata?: EventMetadata;
  sessionId: string;
  timestamp: string;
}> = [];

let flushTimer: ReturnType<typeof setTimeout> | null = null;
const FLUSH_INTERVAL_MS = 3000; // Send batch every 3 seconds
const MAX_BUFFER_SIZE = 10; // Or when buffer hits 10 events

async function flushEvents() {
  if (eventBuffer.length === 0) return;

  const eventsToSend = [...eventBuffer];
  eventBuffer = [];

  try {
    await fetch("/api/events/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: eventsToSend }),
    });
  } catch {
    // Silently fail — never break the main site for tracking
    console.debug("[FRESHIBY Tracker] Failed to send events, will retry");
    // Put events back for retry (limit to prevent infinite growth)
    eventBuffer = [...eventsToSend.slice(-MAX_BUFFER_SIZE), ...eventBuffer].slice(
      0,
      MAX_BUFFER_SIZE * 2
    );
  }
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushEvents();
  }, FLUSH_INTERVAL_MS);
}

function trackEvent(
  eventType: EventType,
  productId?: string,
  metadata?: EventMetadata
) {
  const sessionId = getSessionId();
  if (!sessionId) return;

  eventBuffer.push({
    eventType,
    productId,
    metadata,
    sessionId,
    timestamp: new Date().toISOString(),
  });

  if (eventBuffer.length >= MAX_BUFFER_SIZE) {
    flushEvents();
  } else {
    scheduleFlush();
  }
}

// —— Public API ——

export function trackProductView(
  productId: string,
  category?: string,
  source?: string
) {
  trackEvent("view", productId, { category, source });
}

export function trackProductClick(
  productId: string,
  category?: string,
  source?: string,
  position?: number
) {
  trackEvent("click", productId, { category, source, position });
}

export function trackAddToCart(
  productId: string,
  quantity: number,
  category?: string
) {
  trackEvent("add_to_cart", productId, { quantity, category });
}

export function trackRemoveFromCart(productId: string, quantity: number) {
  trackEvent("remove_from_cart", productId, { quantity });
}

export function trackSearch(searchQuery: string) {
  trackEvent("search", undefined, { searchQuery });
}

export function trackPurchase(
  orderId: string,
  orderTotal: number,
  productIds: string[]
) {
  // Track one event per product in the order
  for (const productId of productIds) {
    trackEvent("purchase", productId, { orderId, orderTotal });
  }
}

export function trackHover(productId: string, hoverDurationMs: number) {
  // Only track hovers longer than 500ms to avoid noise
  if (hoverDurationMs < 500) return;
  trackEvent("hover", productId, { hoverDurationMs });
}

// Flush remaining events when user leaves the page
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    if (eventBuffer.length > 0) {
      // Use sendBeacon for reliable delivery on page unload
      const blob = new Blob(
        [JSON.stringify({ events: eventBuffer })],
        { type: "application/json" }
      );
      navigator.sendBeacon("/api/events/track", blob);
      eventBuffer = [];
    }
  });
}
