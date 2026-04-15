import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import uploadOnCloudinary from "@/lib/cloudinary";
import connectDB from "@/lib/db";
import { emitAdminSidebarRefresh } from "@/lib/emitEventHandler";
import User from "@/models/user.model";

const asNumber = (value: unknown) => {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

export async function GET() {
  try {
    await connectDB();
    const session = await auth();

    if (session?.user?.role !== "admin") {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const user = (await User.findById(storeId).select("name image storeProfile").lean()) as
      | Record<string, unknown>
      | null;
    if (!user) {
      return NextResponse.json({ message: "Store not found" }, { status: 404 });
    }

    const storeProfile = (user.storeProfile ?? {}) as Record<string, unknown>;
    const fallbackName = typeof user.name === "string" ? user.name : "Store";
    const fallbackLogo = typeof user.image === "string" ? user.image : undefined;

    return NextResponse.json(
      {
        storeId,
        storeProfile: {
          name: typeof storeProfile.name === "string" && storeProfile.name.trim() ? storeProfile.name : fallbackName,
          logo:
            typeof storeProfile.logo === "string" && storeProfile.logo.trim() ? storeProfile.logo : fallbackLogo,
          address: typeof storeProfile.address === "string" ? storeProfile.address : "",
          latitude: typeof storeProfile.latitude === "number" ? storeProfile.latitude : undefined,
          longitude: typeof storeProfile.longitude === "number" ? storeProfile.longitude : undefined,
          radiusKm: typeof storeProfile.radiusKm === "number" ? storeProfile.radiusKm : 10,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json({ message: `get store profile error ${error}` }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await connectDB();
    const session = await auth();

    if (session?.user?.role !== "admin") {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as
      | {
          name?: unknown;
          address?: unknown;
          latitude?: unknown;
          longitude?: unknown;
          radiusKm?: unknown;
          logo?: unknown;
        }
      | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ message: "Invalid payload" }, { status: 400 });
    }

    const update: Record<string, unknown> = {};

    if (typeof body.name === "string") {
      const trimmed = body.name.trim();
      if (!trimmed) return NextResponse.json({ message: "Store name is required" }, { status: 400 });
      if (trimmed.length > 80) return NextResponse.json({ message: "Store name too long" }, { status: 400 });
      update["storeProfile.name"] = trimmed;
    }

    if (typeof body.address === "string") {
      update["storeProfile.address"] = body.address.trim();
    }

    if (typeof body.logo === "string") {
      update["storeProfile.logo"] = body.logo.trim();
    }

    if (body.latitude !== undefined) {
      const latitude = asNumber(body.latitude);
      if (latitude === null || latitude < -90 || latitude > 90) {
        return NextResponse.json({ message: "Invalid latitude" }, { status: 400 });
      }
      update["storeProfile.latitude"] = latitude;
    }

    if (body.longitude !== undefined) {
      const longitude = asNumber(body.longitude);
      if (longitude === null || longitude < -180 || longitude > 180) {
        return NextResponse.json({ message: "Invalid longitude" }, { status: 400 });
      }
      update["storeProfile.longitude"] = longitude;
    }

    if (body.radiusKm !== undefined) {
      const radiusKm = asNumber(body.radiusKm);
      if (radiusKm === null || radiusKm < 0 || radiusKm > 200) {
        return NextResponse.json({ message: "Invalid radius" }, { status: 400 });
      }
      update["storeProfile.radiusKm"] = radiusKm;
    }

    if (!Object.keys(update).length) {
      return NextResponse.json({ message: "No updates provided" }, { status: 400 });
    }

    const user = (await User.findByIdAndUpdate(storeId, { $set: update }, { new: true })
      .select("name image storeProfile")
      .lean()) as Record<string, unknown> | null;

    if (!user) {
      return NextResponse.json({ message: "Store not found" }, { status: 404 });
    }

    await emitAdminSidebarRefresh("store-profile-updated", {
      storeId,
    });

    return NextResponse.json(user, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: `update store profile error ${error}` }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const session = await auth();

    if (session?.user?.role !== "admin") {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const formData = await request.formData();
    const logoEntry = formData.get("logo");

    if (!(logoEntry instanceof Blob)) {
      return NextResponse.json({ message: "Logo file is required" }, { status: 400 });
    }

    const logoUrl = await uploadOnCloudinary(logoEntry);
    if (!logoUrl) {
      return NextResponse.json({ message: "Logo upload failed" }, { status: 400 });
    }

    await User.findByIdAndUpdate(storeId, { $set: { "storeProfile.logo": logoUrl } }, { new: false });

    await emitAdminSidebarRefresh("store-logo-updated", {
      storeId,
    });

    return NextResponse.json({ logo: logoUrl }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: `upload store logo error ${error}` }, { status: 500 });
  }
}
