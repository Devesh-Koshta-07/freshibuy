import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const body = await req.json();
    const { question, mode } = body;

    if (!question || typeof question !== "string") {
      return NextResponse.json(
        { error: "question is required" },
        { status: 400 }
      );
    }

    // Build request to ML service (includes RAG + MCP pipeline)
    const mlPayload = {
      user_id: session?.user?.id || "anonymous",
      question: question.slice(0, 1000), // Cap message length
      mode: mode || "normal",
    };

    const mlResponse = await fetch(`${ML_SERVICE_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mlPayload),
      signal: AbortSignal.timeout(30000), // 30s timeout
    });

    if (!mlResponse.ok) {
      throw new Error(`ML service returned ${mlResponse.status}`);
    }

    const data = await mlResponse.json();

    return NextResponse.json({
      answer: data.answer,
      mode: data.mode,
      confidence: data.confidence,
      // RAG metadata — tells frontend what data sources were used
      rag: {
        intent: data.rag_intent || null,
        sources: data.rag_sources || null,
        dataPointsUsed: data.data_points_used || 0,
      },
    });
  } catch (error: unknown) {
    console.error("[Chat API]", error);

    // Graceful fallback when ML service is unavailable
    return NextResponse.json({
      answer:
        "I'm sorry, the prediction service is currently unavailable. Please try again in a few moments. Make sure the ML service is running on port 8000.",
      mode: "normal",
      confidence: null,
      rag: null,
    });
  }
}
