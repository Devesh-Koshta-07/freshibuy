import { auth } from "@/auth";
import connectDB from "@/lib/db";
import User from "@/models/user.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

type AddressPayload = {
  label?: string;
  fullName?: string;
  mobile?: string;
  city?: string;
  state?: string;
  pincode?: string;
  fullAddress?: string;
  latitude?: number;
  longitude?: number;
};

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const toFiniteNumber = (value: unknown) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

export async function GET() {
  try {
    await connectDB();
    const session = await auth();

    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const user = (await User.findById(userId).select("addresses").lean()) as
      | { addresses?: unknown[] }
      | null;
    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    return NextResponse.json(
      { addresses: Array.isArray(user.addresses) ? user.addresses : [] },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json(
      { message: `get addresses error ${error}` },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const session = await auth();

    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as AddressPayload | null;
    if (!body) {
      return NextResponse.json({ message: "Invalid request body" }, { status: 400 });
    }

    const latitude = toFiniteNumber(body.latitude);
    const longitude = toFiniteNumber(body.longitude);

    if (
      !isNonEmptyString(body.fullName) ||
      !isNonEmptyString(body.mobile) ||
      !isNonEmptyString(body.city) ||
      !isNonEmptyString(body.state) ||
      !isNonEmptyString(body.pincode) ||
      !isNonEmptyString(body.fullAddress) ||
      latitude === null ||
      longitude === null
    ) {
      return NextResponse.json(
        { message: "Missing required address fields" },
        { status: 400 },
      );
    }

    const nextAddress = {
      label: isNonEmptyString(body.label) ? body.label.trim() : "Saved Address",
      fullName: body.fullName.trim(),
      mobile: body.mobile.trim(),
      city: body.city.trim(),
      state: body.state.trim(),
      pincode: body.pincode.trim(),
      fullAddress: body.fullAddress.trim(),
      latitude,
      longitude,
    };

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $push: { addresses: nextAddress } },
      { new: true, strict: false },
    )
      .select("addresses")
      .lean();

    if (!updatedUser) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    return NextResponse.json(
      { addresses: Array.isArray(updatedUser.addresses) ? updatedUser.addresses : [] },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json(
      { message: `save address error ${error}` },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await connectDB();
    const session = await auth();

    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const addressId = request.nextUrl.searchParams.get("id");
    if (!addressId || !mongoose.Types.ObjectId.isValid(addressId)) {
      return NextResponse.json({ message: "Invalid address id" }, { status: 400 });
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $pull: { addresses: { _id: addressId } } },
      { new: true, strict: false },
    )
      .select("addresses")
      .lean();

    if (!updatedUser) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    return NextResponse.json(
      { addresses: Array.isArray(updatedUser.addresses) ? updatedUser.addresses : [] },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json(
      { message: `delete address error ${error}` },
      { status: 500 },
    );
  }
}
