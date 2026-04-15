import { auth } from "@/auth";
import { redirect } from "next/navigation";
import connectDB from "@/lib/db";
import User from "@/models/user.model";
import Grocery from "@/models/grocery.model";
import Nav from "@/components/Nav";
import WishlistGrid from "./WishlistGrid";
import type { IUser } from "@/redux/userSlice";

export const metadata = {
  title: "My Wishlist | FRESHIBY",
  description: "Your saved grocery items on Freshiby.",
};

export default async function WishlistPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  await connectDB();
  const user = await User.findById(session.user.id).lean();

  if (!user) redirect("/signin");

  const wishlistIds = (user as { wishlist?: string[] }).wishlist || [];
  const products = wishlistIds.length > 0
    ? await Grocery.find({ _id: { $in: wishlistIds } }).lean()
    : [];

  const plainUser: IUser = {
    _id: String(user._id),
    name: (user as { name: string }).name,
    email: (user as { email: string }).email,
    role: (user as { role: string }).role as IUser["role"],
    image: (user as { image?: string }).image,
  };

  const plainProducts = products.map((p) => ({
    ...JSON.parse(JSON.stringify(p)),
    _id: String(p._id),
  }));

  return (
    <>
      <Nav user={plainUser} />
      <WishlistGrid products={plainProducts} />
    </>
  );
}
