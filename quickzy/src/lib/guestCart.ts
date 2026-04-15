/**
 * Guest Cart — Redis Hash-backed cart for unauthenticated users.
 *
 * Key pattern: cart:guest:{guestId}
 * Structure: Hash where field = productId, value = JSON CartItem
 * TTL: 72 hours, reset on every write
 *
 * @see PRD §4.3
 */

import {
  redisHSet,
  redisHGetAll,
  redisHDel,
  redisExpire,
  redisDel,
} from "@/lib/redis";

const GUEST_CART_PREFIX = "cart:guest:";
const GUEST_CART_TTL = 72 * 60 * 60; // 72 hours in seconds

export interface GuestCartItem {
  productId: string;
  name: string;
  qty: number;
  price: number;
  imageUrl: string;
  addedAt: string;
}

function cartKey(guestId: string): string {
  return `${GUEST_CART_PREFIX}${guestId}`;
}

/**
 * Get the full guest cart as an array of items.
 */
export async function getGuestCart(guestId: string): Promise<GuestCartItem[]> {
  const key = cartKey(guestId);
  const raw = await redisHGetAll(key);

  if (!raw || Object.keys(raw).length === 0) return [];

  const items: GuestCartItem[] = [];
  for (const [, value] of Object.entries(raw)) {
    try {
      items.push(JSON.parse(value) as GuestCartItem);
    } catch {
      // Skip corrupted entries
    }
  }

  return items;
}

/**
 * Add or update an item in the guest cart.
 * Resets TTL to 72h on every write.
 */
export async function setGuestCartItem(
  guestId: string,
  item: GuestCartItem
): Promise<void> {
  const key = cartKey(guestId);

  await redisHSet(key, {
    [item.productId]: JSON.stringify(item),
  });

  // Reset TTL on every write
  await redisExpire(key, GUEST_CART_TTL);
}

/**
 * Update just the quantity of an existing item.
 * Returns false if item doesn't exist.
 */
export async function updateGuestCartQty(
  guestId: string,
  productId: string,
  qty: number
): Promise<boolean> {
  const key = cartKey(guestId);
  const raw = await redisHGetAll(key);
  const existing = raw[productId];

  if (!existing) return false;

  try {
    const item = JSON.parse(existing) as GuestCartItem;
    item.qty = qty;
    await redisHSet(key, { [productId]: JSON.stringify(item) });
    await redisExpire(key, GUEST_CART_TTL);
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove a single item from the guest cart.
 */
export async function deleteGuestCartItem(
  guestId: string,
  productId: string
): Promise<void> {
  const key = cartKey(guestId);
  await redisHDel(key, productId);
}

/**
 * Clear the entire guest cart (e.g. after merge).
 */
export async function clearGuestCart(guestId: string): Promise<void> {
  const key = cartKey(guestId);
  await redisDel(key);
}

/**
 * Get the number of items in the guest cart.
 */
export async function getGuestCartCount(guestId: string): Promise<number> {
  const items = await getGuestCart(guestId);
  return items.reduce((sum, item) => sum + item.qty, 0);
}
