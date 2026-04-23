import mongoose from "mongoose";
import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { isAdminOrAbove } from "@/lib/rbac";
import Grocery from "@/models/grocery.model";
import { NextRequest, NextResponse } from "next/server";

/* ================================================================
   Real Indian grocery seed data — 55 products across 10 categories
   ================================================================ */

type SeedProduct = {
  name: string;
  category: string;
  price: string;
  unit: string;
  image: string;
  stock: number;
  discountPercent: number;
  rating: number;
  reviewCount: number;
};

const SEED_PRODUCTS: SeedProduct[] = [
  // ── Fruits & Vegetables (8) ──
  { name: "Kashmiri Apple", category: "Fruits & Vegetables", price: "180", unit: "kg", image: "https://images.unsplash.com/photo-1568702846914-96b305d2aaeb?w=400&q=80", stock: 120, discountPercent: 10, rating: 4.6, reviewCount: 234 },
  { name: "Fresh Banana", category: "Fruits & Vegetables", price: "45", unit: "dozen", image: "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=400&q=80", stock: 200, discountPercent: 0, rating: 4.3, reviewCount: 189 },
  { name: "Organic Tomato", category: "Fruits & Vegetables", price: "35", unit: "kg", image: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400&q=80", stock: 150, discountPercent: 5, rating: 4.4, reviewCount: 312 },
  { name: "Baby Spinach", category: "Fruits & Vegetables", price: "40", unit: "250g", image: "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=400&q=80", stock: 80, discountPercent: 0, rating: 4.5, reviewCount: 98 },
  { name: "Green Capsicum", category: "Fruits & Vegetables", price: "30", unit: "500g", image: "https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?w=400&q=80", stock: 90, discountPercent: 0, rating: 4.2, reviewCount: 76 },
  { name: "Fresh Broccoli", category: "Fruits & Vegetables", price: "55", unit: "pcs", image: "https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?w=400&q=80", stock: 60, discountPercent: 8, rating: 4.5, reviewCount: 145 },
  { name: "Alphonso Mango", category: "Fruits & Vegetables", price: "350", unit: "dozen", image: "https://images.unsplash.com/photo-1553279768-865429fa0078?w=400&q=80", stock: 45, discountPercent: 0, rating: 4.9, reviewCount: 567 },
  { name: "Fresh Coriander", category: "Fruits & Vegetables", price: "15", unit: "bunch", image: "https://images.unsplash.com/photo-1592165786578-3a24a4028e07?w=400&q=80", stock: 200, discountPercent: 0, rating: 4.1, reviewCount: 43 },

  // ── Dairy & Eggs (6) ──
  { name: "Amul Toned Milk", category: "Dairy & Eggs", price: "28", unit: "500ml", image: "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400&q=80", stock: 300, discountPercent: 0, rating: 4.5, reviewCount: 890 },
  { name: "Amul Butter", category: "Dairy & Eggs", price: "56", unit: "100g", image: "https://images.unsplash.com/photo-1588253834831-5f4825325d66?w=400&q=80", stock: 150, discountPercent: 5, rating: 4.7, reviewCount: 1023 },
  { name: "Farm Fresh Eggs", category: "Dairy & Eggs", price: "85", unit: "12pcs", image: "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=400&q=80", stock: 180, discountPercent: 0, rating: 4.4, reviewCount: 456 },
  { name: "Greek Yogurt", category: "Dairy & Eggs", price: "65", unit: "400g", image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=400&q=80", stock: 90, discountPercent: 12, rating: 4.3, reviewCount: 178 },
  { name: "Paneer (Cottage Cheese)", category: "Dairy & Eggs", price: "95", unit: "200g", image: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=400&q=80", stock: 120, discountPercent: 0, rating: 4.6, reviewCount: 567 },
  { name: "Amul Cheese Slices", category: "Dairy & Eggs", price: "120", unit: "200g", image: "https://images.unsplash.com/photo-1634487359989-3e90c9432133?w=400&q=80", stock: 80, discountPercent: 8, rating: 4.4, reviewCount: 345 },

  // ── Rice, Flour & Grains (5) ──
  { name: "India Gate Basmati Rice", category: "Rice, Flour & Grains", price: "450", unit: "5kg", image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80", stock: 100, discountPercent: 15, rating: 4.8, reviewCount: 1245 },
  { name: "Aashirvaad Atta", category: "Rice, Flour & Grains", price: "280", unit: "5kg", image: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=400&q=80", stock: 120, discountPercent: 10, rating: 4.6, reviewCount: 987 },
  { name: "Organic Quinoa", category: "Rice, Flour & Grains", price: "320", unit: "500g", image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80", stock: 50, discountPercent: 0, rating: 4.3, reviewCount: 123 },
  { name: "Toor Dal (Arhar)", category: "Rice, Flour & Grains", price: "150", unit: "kg", image: "https://images.unsplash.com/photo-1613743983303-b3e89f8a2b80?w=400&q=80", stock: 200, discountPercent: 5, rating: 4.5, reviewCount: 567 },
  { name: "Moong Dal", category: "Rice, Flour & Grains", price: "130", unit: "kg", image: "https://images.unsplash.com/photo-1613743983303-b3e89f8a2b80?w=400&q=80", stock: 180, discountPercent: 0, rating: 4.4, reviewCount: 345 },

  // ── Snacks & Cookies (6) ──
  { name: "Lay's Classic Salted", category: "Snacks & Cookies", price: "20", unit: "52g", image: "https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=400&q=80", stock: 300, discountPercent: 0, rating: 4.2, reviewCount: 2345 },
  { name: "Parle-G Gold Biscuits", category: "Snacks & Cookies", price: "30", unit: "100g", image: "https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=400&q=80", stock: 500, discountPercent: 0, rating: 4.5, reviewCount: 3456 },
  { name: "Haldiram's Aloo Bhujia", category: "Snacks & Cookies", price: "85", unit: "200g", image: "https://images.unsplash.com/photo-1599490659213-e2b9527b711e?w=400&q=80", stock: 200, discountPercent: 10, rating: 4.6, reviewCount: 876 },
  { name: "Dark Fantasy Choco Fills", category: "Snacks & Cookies", price: "40", unit: "75g", image: "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=400&q=80", stock: 150, discountPercent: 5, rating: 4.4, reviewCount: 654 },
  { name: "Britannia Marie Gold", category: "Snacks & Cookies", price: "35", unit: "250g", image: "https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=400&q=80", stock: 400, discountPercent: 0, rating: 4.3, reviewCount: 1234 },
  { name: "Kurkure Masala Munch", category: "Snacks & Cookies", price: "20", unit: "90g", image: "https://images.unsplash.com/photo-1599490659213-e2b9527b711e?w=400&q=80", stock: 350, discountPercent: 0, rating: 4.1, reviewCount: 1876 },

  // ── Spices & Condiments (6) ──
  { name: "MDH Garam Masala", category: "Spices & Condiments", price: "75", unit: "100g", image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=400&q=80", stock: 200, discountPercent: 0, rating: 4.7, reviewCount: 2345 },
  { name: "Everest Turmeric Powder", category: "Spices & Condiments", price: "45", unit: "100g", image: "https://images.unsplash.com/photo-1615485500834-bc10199bc727?w=400&q=80", stock: 250, discountPercent: 5, rating: 4.5, reviewCount: 1234 },
  { name: "Kashmiri Red Chilli", category: "Spices & Condiments", price: "120", unit: "200g", image: "https://images.unsplash.com/photo-1583119022894-919a68a3d0e3?w=400&q=80", stock: 150, discountPercent: 0, rating: 4.6, reviewCount: 567 },
  { name: "Organic Cumin Seeds", category: "Spices & Condiments", price: "90", unit: "200g", image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=400&q=80", stock: 180, discountPercent: 8, rating: 4.4, reviewCount: 345 },
  { name: "Kissan Tomato Ketchup", category: "Spices & Condiments", price: "110", unit: "500g", image: "https://images.unsplash.com/photo-1472476443507-c7a5948772fc?w=400&q=80", stock: 300, discountPercent: 12, rating: 4.3, reviewCount: 2100 },
  { name: "Saffola Mustard Oil", category: "Spices & Condiments", price: "195", unit: "1L", image: "https://images.unsplash.com/photo-1474979266404-7eaacdc948b6?w=400&q=80", stock: 100, discountPercent: 0, rating: 4.5, reviewCount: 876 },

  // ── Beverages & Juices (5) ──
  { name: "Tata Tea Gold", category: "Beverages & Juices", price: "260", unit: "500g", image: "https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400&q=80", stock: 180, discountPercent: 10, rating: 4.6, reviewCount: 1567 },
  { name: "Nescafe Classic Coffee", category: "Beverages & Juices", price: "350", unit: "200g", image: "https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=400&q=80", stock: 120, discountPercent: 5, rating: 4.5, reviewCount: 2345 },
  { name: "Real Mango Juice", category: "Beverages & Juices", price: "99", unit: "1L", image: "https://images.unsplash.com/photo-1546173159-315724a31696?w=400&q=80", stock: 200, discountPercent: 0, rating: 4.2, reviewCount: 876 },
  { name: "Paper Boat Aam Panna", category: "Beverages & Juices", price: "30", unit: "200ml", image: "https://images.unsplash.com/photo-1534353473418-4cfa6c56fd38?w=400&q=80", stock: 300, discountPercent: 0, rating: 4.4, reviewCount: 543 },
  { name: "Bisleri Water", category: "Beverages & Juices", price: "20", unit: "1L", image: "https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=400&q=80", stock: 500, discountPercent: 0, rating: 4.0, reviewCount: 3456 },

  // ── Personal Care (5) ──
  { name: "Dove Beauty Bar", category: "Personal Care", price: "55", unit: "100g", image: "https://images.unsplash.com/photo-1600857062241-98e5dba7f214?w=400&q=80", stock: 200, discountPercent: 0, rating: 4.5, reviewCount: 2345 },
  { name: "Head & Shoulders Shampoo", category: "Personal Care", price: "195", unit: "340ml", image: "https://images.unsplash.com/photo-1631729371254-42c2892f0e6e?w=400&q=80", stock: 120, discountPercent: 15, rating: 4.3, reviewCount: 1234 },
  { name: "Colgate MaxFresh", category: "Personal Care", price: "95", unit: "150g", image: "https://images.unsplash.com/photo-1571019613531-fbeaeb5b5a18?w=400&q=80", stock: 300, discountPercent: 0, rating: 4.4, reviewCount: 987 },
  { name: "Nivea Body Lotion", category: "Personal Care", price: "250", unit: "400ml", image: "https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=400&q=80", stock: 80, discountPercent: 10, rating: 4.6, reviewCount: 567 },
  { name: "Dettol Handwash", category: "Personal Care", price: "99", unit: "200ml", image: "https://images.unsplash.com/photo-1584305574647-0cc949a2bb9e?w=400&q=80", stock: 250, discountPercent: 0, rating: 4.2, reviewCount: 876 },

  // ── Household Essentials (5) ──
  { name: "Vim Dishwash Gel", category: "Household Essentials", price: "120", unit: "500ml", image: "https://images.unsplash.com/photo-1585441695325-21557c1c2580?w=400&q=80", stock: 180, discountPercent: 8, rating: 4.3, reviewCount: 1234 },
  { name: "Harpic Toilet Cleaner", category: "Household Essentials", price: "85", unit: "500ml", image: "https://images.unsplash.com/photo-1585441695325-21557c1c2580?w=400&q=80", stock: 200, discountPercent: 0, rating: 4.2, reviewCount: 678 },
  { name: "Surf Excel Detergent", category: "Household Essentials", price: "230", unit: "1kg", image: "https://images.unsplash.com/photo-1610557892470-55d9e80c0bce?w=400&q=80", stock: 150, discountPercent: 12, rating: 4.5, reviewCount: 2345 },
  { name: "Garbage Bags (Large)", category: "Household Essentials", price: "99", unit: "30pcs", image: "https://images.unsplash.com/photo-1610557892470-55d9e80c0bce?w=400&q=80", stock: 300, discountPercent: 0, rating: 4.1, reviewCount: 234 },
  { name: "Scotch-Brite Scrub Pad", category: "Household Essentials", price: "30", unit: "3pcs", image: "https://images.unsplash.com/photo-1585441695325-21557c1c2580?w=400&q=80", stock: 400, discountPercent: 0, rating: 4.3, reviewCount: 567 },

  // ── Instant & Ready-to-Eat (5) ──
  { name: "Maggi 2-Minute Noodles", category: "Instant & Ready-to-Eat", price: "14", unit: "70g", image: "https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=400&q=80", stock: 500, discountPercent: 0, rating: 4.4, reviewCount: 5678 },
  { name: "MTR Ready-to-Eat Paneer", category: "Instant & Ready-to-Eat", price: "95", unit: "300g", image: "https://images.unsplash.com/photo-1505253758473-96b7015fcd40?w=400&q=80", stock: 100, discountPercent: 5, rating: 4.2, reviewCount: 345 },
  { name: "Cup Noodles Masala", category: "Instant & Ready-to-Eat", price: "45", unit: "70g", image: "https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=400&q=80", stock: 250, discountPercent: 0, rating: 4.1, reviewCount: 1234 },
  { name: "Knorr Tomato Soup", category: "Instant & Ready-to-Eat", price: "55", unit: "pack", image: "https://images.unsplash.com/photo-1547592166-23ac45744acd?w=400&q=80", stock: 180, discountPercent: 10, rating: 4.3, reviewCount: 567 },
  { name: "Saffola Oats", category: "Instant & Ready-to-Eat", price: "130", unit: "500g", image: "https://images.unsplash.com/photo-1517673400267-0251440c45dc?w=400&q=80", stock: 120, discountPercent: 0, rating: 4.5, reviewCount: 876 },

  // ── Baby & Pet Care (4) ──
  { name: "Pampers Baby Diapers", category: "Baby & Pet Care", price: "599", unit: "46pcs", image: "https://images.unsplash.com/photo-1584839404210-0a4df2f0ee76?w=400&q=80", stock: 80, discountPercent: 15, rating: 4.6, reviewCount: 2345 },
  { name: "Johnson's Baby Shampoo", category: "Baby & Pet Care", price: "195", unit: "200ml", image: "https://images.unsplash.com/photo-1584839404210-0a4df2f0ee76?w=400&q=80", stock: 120, discountPercent: 0, rating: 4.5, reviewCount: 1234 },
  { name: "Cerelac Baby Food", category: "Baby & Pet Care", price: "280", unit: "300g", image: "https://images.unsplash.com/photo-1584839404210-0a4df2f0ee76?w=400&q=80", stock: 90, discountPercent: 10, rating: 4.4, reviewCount: 567 },
  { name: "Pedigree Dog Food", category: "Baby & Pet Care", price: "350", unit: "1.2kg", image: "https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=400&q=80", stock: 60, discountPercent: 0, rating: 4.3, reviewCount: 345 },
];

type SeedBody = {
  minPerCategory?: number;
  maxPerCategory?: number;
  perCategory?: number;
};

export async function POST(request: NextRequest) {
  try {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { message: "Seeding is disabled in production." },
        { status: 403 },
      );
    }

    await connectDB();
    const session = await auth();

    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId || !mongoose.Types.ObjectId.isValid(storeId)) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const storeObjectId = new mongoose.Types.ObjectId(storeId);

    // Check how many real items already exist for this store
    const existingCount = await Grocery.countDocuments({ store: storeObjectId });

    // Parse optional body (kept for backward compatibility)
    await request.json().catch(() => ({})) as SeedBody;

    // Build insert docs from real product data
    const insertDocs = SEED_PRODUCTS.map((product) => ({
      name: product.name,
      category: product.category,
      price: product.price,
      unit: product.unit,
      image: product.image,
      store: storeObjectId,
      stock: product.stock,
      discountPercent: product.discountPercent,
      rating: product.rating,
      reviewCount: product.reviewCount,
    }));

    if (insertDocs.length) {
      await Grocery.insertMany(insertDocs, { ordered: false });
    }

    const afterCount = await Grocery.countDocuments({ store: storeObjectId });

    // Build category summary
    const categoryCounts = await Grocery.aggregate<{ _id: string; count: number }>([
      { $match: { store: storeObjectId } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]);

    const summary = categoryCounts.map((row) => ({
      category: row._id,
      count: row.count,
    }));

    return NextResponse.json(
      {
        message: "Seeded grocery items successfully.",
        created: insertDocs.length,
        before: existingCount,
        after: afterCount,
        summary,
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json(
      { message: `seed groceries error ${error}` },
      { status: 500 },
    );
  }
}
