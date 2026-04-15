import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import { v4 as uuidv4 } from "uuid";

export type CartItem = {
  _id: string;
  name: string;
  category: string;
  price: string;
  originalPrice?: string;
  discountPercent?: number;
  unit: string;
  quantity: number;
  image: string;
  storeId?: string;
  storeName?: string;
  storeLogo?: string;
  stock?: number;
  createdAt?: string;
  updatedAt?: string;
};

interface CartState {
  cartData: CartItem[];
  guestId: string | null;
  isMerging: boolean;
  mergeError: string | null;
}

// ── Guest ID management ──

function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "";
  let guestId = localStorage.getItem("freshiby_guest_id");
  if (!guestId) {
    guestId = uuidv4();
    localStorage.setItem("freshiby_guest_id", guestId);
  }
  return guestId;
}

function clearGuestId(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("freshiby_guest_id");
}

// ── Async thunks for guest cart API ──

/** Sync a single item to the guest cart in Redis */
export const syncGuestCartItem = createAsyncThunk(
  "cart/syncGuestCartItem",
  async (item: CartItem) => {
    const guestId = getOrCreateGuestId();
    const res = await fetch("/api/cart/guest", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guestId,
        productId: item._id,
        name: item.name,
        qty: item.quantity,
        price: parseFloat(item.price) || 0,
        imageUrl: item.image,
      }),
    });
    return res.json();
  }
);

/** Fetch the full guest cart from Redis */
export const fetchGuestCart = createAsyncThunk(
  "cart/fetchGuestCart",
  async () => {
    const guestId = getOrCreateGuestId();
    if (!guestId) return { items: [] };
    const res = await fetch(`/api/cart/guest?guestId=${guestId}`);
    return res.json();
  }
);

/** Merge guest cart into user cart on login */
export const mergeGuestCart = createAsyncThunk(
  "cart/mergeGuestCart",
  async (_, { rejectWithValue }) => {
    const guestId = getOrCreateGuestId();
    if (!guestId) return { merged: false };

    try {
      const res = await fetch("/api/cart/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestId }),
      });

      const data = await res.json();

      if (!res.ok) {
        return rejectWithValue(data.error || "Merge failed");
      }

      // Clear guest ID after successful merge
      clearGuestId();
      return data;
    } catch (error) {
      return rejectWithValue(
        error instanceof Error ? error.message : "Merge failed"
      );
    }
  }
);

// ── Helpers ──

const normalizeQuantity = (quantity: unknown) => {
  const parsed = typeof quantity === "number" ? quantity : Number(quantity);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.floor(parsed));
};

export const normalizeCartItems = (items: CartItem[]) => {
  const deduped = new Map<string, CartItem>();

  for (const item of items) {
    const id = typeof item?._id === "string" ? item._id.trim() : "";
    const quantity = normalizeQuantity(item?.quantity);

    if (!id || quantity <= 0) continue;

    const existing = deduped.get(id);
    if (existing) {
      existing.quantity += quantity;
      continue;
    }

    deduped.set(id, { ...item, _id: id, quantity });
  }

  return Array.from(deduped.values());
};

export const getCartLineCount = (items: CartItem[]) => normalizeCartItems(items).length;

// ── Initial state ──

const initialState: CartState = {
  cartData: [],
  guestId: null,
  isMerging: false,
  mergeError: null,
};

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    initGuestId: (state) => {
      if (typeof window !== "undefined") {
        state.guestId = getOrCreateGuestId();
      }
    },
    setCartData: (state, action: PayloadAction<CartItem[]>) => {
      state.cartData = normalizeCartItems(action.payload);
    },
    clearCart: (state) => {
      state.cartData = [];
    },
    addToCart: (state, action: PayloadAction<CartItem>) => {
      const incomingQuantity = normalizeQuantity(action.payload.quantity);
      if (incomingQuantity <= 0) return;

      const existing = state.cartData.find(
        (item) => item._id === action.payload._id,
      );

      if (existing) {
        existing.quantity += incomingQuantity;
        return;
      }

      state.cartData.push({ ...action.payload, quantity: incomingQuantity });
    },
    increaseQuantity: (state, action: PayloadAction<string>) => {
      const existing = state.cartData.find((item) => item._id === action.payload);
      if (!existing) return;
      existing.quantity += 1;
    },
    decreaseQuantity: (state, action: PayloadAction<string>) => {
      const existing = state.cartData.find((item) => item._id === action.payload);
      if (!existing) return;

      if (existing.quantity > 1) {
        existing.quantity -= 1;
        return;
      }

      state.cartData = state.cartData.filter((item) => item._id !== action.payload);
    },
    removeFromCart: (state, action: PayloadAction<string>) => {
      state.cartData = state.cartData.filter((item) => item._id !== action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Merge guest cart ──
      .addCase(mergeGuestCart.pending, (state) => {
        state.isMerging = true;
        state.mergeError = null;
      })
      .addCase(mergeGuestCart.fulfilled, (state) => {
        state.isMerging = false;
        state.guestId = null;
      })
      .addCase(mergeGuestCart.rejected, (state, action) => {
        state.isMerging = false;
        state.mergeError = action.payload as string;
      });
  },
});

export const {
  initGuestId,
  setCartData,
  clearCart,
  addToCart,
  increaseQuantity,
  decreaseQuantity,
  removeFromCart,
} = cartSlice.actions;
export default cartSlice.reducer;
