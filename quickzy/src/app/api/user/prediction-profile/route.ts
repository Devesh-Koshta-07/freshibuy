import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import connectDB from "@/lib/db";
import UserPredictionProfile from "@/models/userPredictionProfile.model";

// GET — fetch user's prediction profile
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();

    let profile = await UserPredictionProfile.findOne({
      userId: session.user.id,
    });

    if (!profile) {
      // Create default profile
      profile = await UserPredictionProfile.create({
        userId: session.user.id,
        onboardingCompleted: false,
      });
    }

    return NextResponse.json({ profile });
  } catch (error: unknown) {
    console.error("[Prediction Profile GET]", error);
    return NextResponse.json(
      { error: "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

// POST — update user's prediction profile (onboarding + conversation notes)
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      householdSize,
      dietaryPreferences,
      monthlyGroceryBudget,
      conversationNote,
    } = body;

    await connectDB();

    const updateData: Record<string, unknown> = {};

    if (householdSize !== undefined) updateData.householdSize = householdSize;
    if (dietaryPreferences !== undefined)
      updateData.dietaryPreferences = dietaryPreferences;
    if (monthlyGroceryBudget !== undefined)
      updateData.monthlyGroceryBudget = monthlyGroceryBudget;

    // Mark onboarding as completed if all three fields are provided
    if (householdSize && dietaryPreferences && monthlyGroceryBudget !== undefined) {
      updateData.onboardingCompleted = true;
    }

    const profile = await UserPredictionProfile.findOneAndUpdate(
      { userId: session.user.id },
      {
        $set: updateData,
        ...(conversationNote
          ? {
              $push: {
                conversationNotes: {
                  $each: [conversationNote],
                  $slice: -50, // Keep last 50 notes max
                },
              },
            }
          : {}),
      },
      { upsert: true, new: true }
    );

    return NextResponse.json({ profile });
  } catch (error: unknown) {
    console.error("[Prediction Profile POST]", error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
