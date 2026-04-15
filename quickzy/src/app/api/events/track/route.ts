import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import connectDB from "@/lib/db";
import UserEvent from "@/models/userEvent.model";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      // Still return 200 — don't block anonymous users, just skip tracking
      return NextResponse.json({ status: "skipped", reason: "not authenticated" });
    }

    const userId = session.user.id;

    const body = await req.json();
    const { events } = body;

    if (!events || !Array.isArray(events) || events.length === 0) {
      return NextResponse.json(
        { error: "events array is required" },
        { status: 400 }
      );
    }

    // Cap batch size to prevent abuse
    const cappedEvents = events.slice(0, 50);

    await connectDB();

    const documents = cappedEvents.map(
      (event: {
        eventType: string;
        productId?: string;
        sessionId: string;
        metadata?: Record<string, unknown>;
      }) => ({
        userId,
        eventType: event.eventType,
        productId: event.productId || undefined,
        sessionId: event.sessionId,
        metadata: event.metadata || {},
      })
    );

    await UserEvent.insertMany(documents, { ordered: false });

    return NextResponse.json({ status: "ok", tracked: documents.length });
  } catch (error: unknown) {
    console.error("[Event Tracking]", error);
    // Always return 200 to not break the main site
    return NextResponse.json({ status: "error", tracked: 0 });
  }
}
