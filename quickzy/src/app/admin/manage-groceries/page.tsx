import { redirect } from "next/navigation";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { isAdminOrAbove } from "@/lib/rbac";
import Grocery from "@/models/grocery.model";
import ManageGroceriesClient from "./ManageGroceriesClient";

type PlainGrocery = {
  _id: string;
  name: string;
  category: string;
  price: string;
  unit: string;
  image: string;
  imageUrls?: string[];
  description?: string;
  productHighlights?: string[];
  isIndependentSeller?: boolean;
  stock: number;
  discountPercent: number;
  isActive: boolean;
  createdAtLabel: string;
  createdAtMs: number;
};

type LeanGrocery = {
  _id: unknown;
  name?: string;
  category?: string;
  price?: string;
  unit?: string;
  image?: string;
  imageUrls?: unknown;
  description?: string;
  productHighlights?: unknown;
  seller?: unknown;
  stock?: number;
  discountPercent?: number;
  isActive?: boolean;
  createdAt?: Date;
};

const formatDateTimeUTC = (value?: Date) => {
  if (!value) return "\u2014";
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);

  const time = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(value);

  return `${date} \u00B7 ${time}`;
};

export default async function ManageGroceriesPage() {
  const session = await auth();
  const userId = session?.user?.id;
  const role = session?.user?.role;

  if (!userId) {
    redirect("/signin");
  }
  if (!isAdminOrAbove(role)) {
    redirect("/unauthorized");
  }

  let groceries: PlainGrocery[] = [];
  let errorMessage: string | null = null;

  try {
    await connectDB();


    const docs = (await Grocery.find({ store: userId })
      .sort({ createdAt: -1 })
      .select("name category price unit image imageUrls description productHighlights seller stock discountPercent isActive createdAt")
      .lean()) as LeanGrocery[];

    groceries = docs.map((doc) => {
      const createdAtMs = doc.createdAt ? doc.createdAt.getTime() : 0;
      return {
        _id: String(doc._id),
        name: typeof doc.name === "string" ? doc.name : "",
        category: typeof doc.category === "string" ? doc.category : "",
        price: typeof doc.price === "string" ? doc.price : "",
        unit: typeof doc.unit === "string" ? doc.unit : "",
        image: typeof doc.image === "string" ? doc.image : "",
        imageUrls: Array.isArray(doc.imageUrls)
          ? doc.imageUrls.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
          : [],
        description: typeof doc.description === "string" ? doc.description : "",
        productHighlights: Array.isArray(doc.productHighlights)
          ? doc.productHighlights.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
          : [],
        isIndependentSeller: Boolean(doc.seller),
        stock: typeof doc.stock === "number" && Number.isFinite(doc.stock) ? doc.stock : 0,
        discountPercent:
          typeof doc.discountPercent === "number" && Number.isFinite(doc.discountPercent) ? doc.discountPercent : 0,
        isActive: typeof doc.isActive === "boolean" ? doc.isActive : true,
        createdAtLabel: formatDateTimeUTC(doc.createdAt),
        createdAtMs,
      };
    });
  } catch {
    groceries = [];
    errorMessage =
      "We couldn't load groceries right now. Please refresh. If you're running locally, verify `MONGODB_URL` in `.env.local`.";
  }

  return <ManageGroceriesClient groceries={groceries} errorMessage={errorMessage} />;
}




