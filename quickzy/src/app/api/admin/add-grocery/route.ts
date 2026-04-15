import { auth } from "@/auth";
import uploadOnCloudinary from "@/lib/cloudinary";
import connectDB from "@/lib/db";
import { emitAdminSidebarRefresh } from "@/lib/emitEventHandler";
import { PRODUCT_HIGHLIGHT_OPTIONS } from "@/lib/marketplace/constants";
import { invalidateAllProductCaches } from "@/lib/productCache";
import Grocery from "@/models/grocery.model";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const session = await auth();

    if (session?.user?.role !== "admin") {
      return NextResponse.json(
        { message: "Unauthorized access" },
        { status: 403 }
      );
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json(
        { message: "Unauthenticated" },
        { status: 401 },
      );
    }

    const formData = await request.formData();
    const name = formData.get("name") as string;
    const category = formData.get("category") as string;
    const unit = formData.get("unit") as string;
    const price = formData.get("price") as string;
    const description = String(formData.get("description") ?? "").trim();
    const rawStock = formData.get("stock");
    const rawDiscountPercent = formData.get("discountPercent");
    const imageEntries = formData
      .getAll("images")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const fallbackImageEntry = formData.get("image");
    const productHighlights = formData
      .getAll("productHighlights")
      .map((entry) => String(entry).trim())
      .filter(
        (entry): entry is (typeof PRODUCT_HIGHLIGHT_OPTIONS)[number] =>
          Boolean(entry) && PRODUCT_HIGHLIGHT_OPTIONS.includes(entry as (typeof PRODUCT_HIGHLIGHT_OPTIONS)[number]),
      );

    if (!name || !category || !unit || !price) {
      return NextResponse.json(
        { message: "Missing required grocery fields" },
        { status: 400 }
      );
    }

    const uploads =
      imageEntries.length > 0
        ? imageEntries
        : fallbackImageEntry instanceof File && fallbackImageEntry.size > 0
          ? [fallbackImageEntry]
          : [];

    if (!uploads.length) {
      return NextResponse.json(
        { message: "At least one image is required" },
        { status: 400 }
      );
    }

    if (uploads.length > 6) {
      return NextResponse.json(
        { message: "You can upload up to 6 product images" },
        { status: 400 },
      );
    }

    const stock =
      rawStock === null || rawStock === undefined || rawStock === ""
        ? 0
        : Number(rawStock);

    if (!Number.isFinite(stock) || stock < 0) {
      return NextResponse.json({ message: "Invalid stock" }, { status: 400 });
    }

    const discountPercent =
      rawDiscountPercent === null || rawDiscountPercent === undefined || rawDiscountPercent === ""
        ? 0
        : Number(rawDiscountPercent);

    if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 90) {
      return NextResponse.json({ message: "Invalid discount percent" }, { status: 400 });
    }

    const uploadedImages = (
      await Promise.all(uploads.map((file) => uploadOnCloudinary(file)))
    ).filter((url): url is string => typeof url === "string" && url.trim().length > 0);

    if (!uploadedImages.length) {
      return NextResponse.json(
        { message: "Product image upload failed" },
        { status: 400 }
      );
    }

    const grocery = await Grocery.create({
      name: name.trim(),
      category: category.trim(),
      unit: unit.trim(),
      price: price.trim(),
      description,
      productHighlights,
      image: uploadedImages[0],
      imageUrls: uploadedImages.slice(1),
      store: storeId,
      stock: Math.floor(stock),
      discountPercent,
    });

    await invalidateAllProductCaches(String(grocery._id));

    await emitAdminSidebarRefresh("grocery-created", {
      groceryId: String(grocery._id),
      storeId,
    });

    return NextResponse.json(grocery, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { message: `add grocery error ${error}` },
      { status: 500 }
    );
  }
}
