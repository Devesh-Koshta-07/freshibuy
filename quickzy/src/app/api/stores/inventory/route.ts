import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

/**
 * GET /api/stores/inventory?storeId=<uuid>&productIds=id1,id2,id3
 *
 * Batch-fetches inventory for given products at a specific store.
 * Used to filter out-of-stock items from product listings.
 *
 * @see PRD §4.4
 */
export async function GET(req: NextRequest) {
  const storeId = req.nextUrl.searchParams.get("storeId");
  const productIdsParam = req.nextUrl.searchParams.get("productIds");

  if (!storeId) {
    return NextResponse.json(
      { error: "storeId is required" },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabase();

    let query = supabase
      .from("store_inventory")
      .select("product_id, stock_qty, max_order_qty, last_synced_at")
      .eq("store_id", storeId);

    // If specific product IDs are requested, filter
    if (productIdsParam) {
      const productIds = productIdsParam.split(",").map((id) => id.trim()).filter(Boolean);
      if (productIds.length > 0) {
        query = query.in("product_id", productIds);
      }
    }

    const { data: inventory, error } = await query;

    if (error) {
      throw new Error(`Supabase query error: ${error.message}`);
    }

    // Build a map: productId → { inStock, qty, maxOrderQty }
    const stockMap: Record<string, {
      inStock: boolean;
      stockQty: number;
      maxOrderQty: number;
      lastSynced: string | null;
    }> = {};

    for (const item of inventory || []) {
      stockMap[item.product_id] = {
        inStock: item.stock_qty > 0,
        stockQty: item.stock_qty,
        maxOrderQty: item.max_order_qty,
        lastSynced: item.last_synced_at,
      };
    }

    return NextResponse.json({
      success: true,
      storeId,
      inventory: stockMap,
      totalItems: Object.keys(stockMap).length,
    });
  } catch (error) {
    console.error("[StoreInventory] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch inventory" },
      { status: 500 }
    );
  }
}
