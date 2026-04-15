import connectDB from "@/lib/db";
import SiteSetting from "@/models/siteSetting.model";

// GET /api/site-settings?key=backgroundImageUrl
export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const key = searchParams.get("key");

        if (!key) {
            return Response.json({ error: "Key is required" }, { status: 400 });
        }

        await connectDB();
        const setting = await SiteSetting.findOne({ key });

        return Response.json({ value: setting?.value ?? null });
    } catch (error) {
        console.error("GET site-settings error:", error);
        return Response.json({ error: "Failed to fetch setting" }, { status: 500 });
    }
}
