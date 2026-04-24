import { NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import User from "@/models/user.model";

export async function GET() {
  try {
    await connectDB();
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const stores = (await User.find({ role: "admin" }).select("name image storeProfile").lean()) as unknown as Array<
      Record<string, unknown>
    >;

    const items = stores.map((store) => {
      const storeProfile = (store.storeProfile ?? {}) as Record<string, unknown>;
      const fallbackName = typeof store.name === "string" && store.name.trim() ? store.name : "Store";
      const fallbackLogo = typeof store.image === "string" ? store.image : undefined;
      return {
        _id: store._id ? String(store._id) : "",
        name:
          typeof storeProfile.name === "string" && storeProfile.name.trim() ? storeProfile.name : fallbackName,
        logo: typeof storeProfile.logo === "string" && storeProfile.logo.trim() ? storeProfile.logo : fallbackLogo,
        address: typeof storeProfile.address === "string" ? storeProfile.address : undefined,
        latitude: typeof storeProfile.latitude === "number" ? storeProfile.latitude : undefined,
        longitude: typeof storeProfile.longitude === "number" ? storeProfile.longitude : undefined,
        radiusKm: typeof storeProfile.radiusKm === "number" ? storeProfile.radiusKm : undefined,
      };
    }).filter((x) => x._id);

    return NextResponse.json({ items }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: `get stores error ${error}` }, { status: 500 });
  }
}

