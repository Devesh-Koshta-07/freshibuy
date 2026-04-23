import { auth } from "@/auth";
import { isAdminOrAbove } from "@/lib/rbac";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json(
        { message: "Unauthorized access" },
        { status: 403 }
      );
    }

    if (!session?.user?.id) {
      return NextResponse.json(
        { message: "Unauthenticated" },
        { status: 401 },
      );
    }

    return NextResponse.json(
      {
        message:
          "Direct product publishing is disabled. Submit the item through /admin/listings so it can be reviewed by a moderator or super admin first.",
        nextStep: "/admin/listings",
      },
      { status: 409 },
    );
  } catch (error) {
    return NextResponse.json(
      { message: `approval-only listing error ${error}` },
      { status: 500 }
    );
  }
}
