import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface LocationState {
  lat: number | null;
  lng: number | null;
  city: string | null;
  pincode: string | null;
  nearestStoreId: string | null;
  nearestStoreName: string | null;
  etaMinutes: number | null;
  etaLabel: string | null;
  distanceLabel: string | null;
  isDetecting: boolean;
  lastUpdated: string | null;
}

const initialState: LocationState = {
  lat: null,
  lng: null,
  city: null,
  pincode: null,
  nearestStoreId: null,
  nearestStoreName: null,
  etaMinutes: null,
  etaLabel: null,
  distanceLabel: null,
  isDetecting: false,
  lastUpdated: null,
};

// Hydrate from localStorage on client
function loadFromStorage(): Partial<LocationState> {
  if (typeof window === "undefined") return {};
  try {
    const saved = localStorage.getItem("freshiby_location");
    if (saved) return JSON.parse(saved);
  } catch {
    // ignore
  }
  return {};
}

const locationSlice = createSlice({
  name: "location",
  initialState: { ...initialState, ...loadFromStorage() },
  reducers: {
    setCoordinates(state, action: PayloadAction<{ lat: number; lng: number }>) {
      state.lat = action.payload.lat;
      state.lng = action.payload.lng;
      state.lastUpdated = new Date().toISOString();
      persistToStorage(state);
    },

    setCity(state, action: PayloadAction<{ city: string; pincode?: string }>) {
      state.city = action.payload.city;
      state.pincode = action.payload.pincode || null;
      persistToStorage(state);
    },

    setNearestStore(
      state,
      action: PayloadAction<{
        storeId: string;
        storeName: string;
        etaMinutes: number;
        etaLabel: string;
        distanceLabel: string;
      }>
    ) {
      state.nearestStoreId = action.payload.storeId;
      state.nearestStoreName = action.payload.storeName;
      state.etaMinutes = action.payload.etaMinutes;
      state.etaLabel = action.payload.etaLabel;
      state.distanceLabel = action.payload.distanceLabel;
      persistToStorage(state);
    },

    setDetecting(state, action: PayloadAction<boolean>) {
      state.isDetecting = action.payload;
    },

    clearLocation(state) {
      Object.assign(state, initialState);
      if (typeof window !== "undefined") {
        localStorage.removeItem("freshiby_location");
      }
    },
  },
});

function persistToStorage(state: LocationState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      "freshiby_location",
      JSON.stringify({
        lat: state.lat,
        lng: state.lng,
        city: state.city,
        pincode: state.pincode,
        nearestStoreId: state.nearestStoreId,
        nearestStoreName: state.nearestStoreName,
        etaMinutes: state.etaMinutes,
        etaLabel: state.etaLabel,
        distanceLabel: state.distanceLabel,
        lastUpdated: state.lastUpdated,
      })
    );
  } catch {
    // Storage full or unavailable — non-fatal
  }
}

export const {
  setCoordinates,
  setCity,
  setNearestStore,
  setDetecting,
  clearLocation,
} = locationSlice.actions;

export default locationSlice.reducer;
