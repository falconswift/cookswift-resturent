import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, enforceApiRbacOnAccess } from "@/lib/auth/apiAuth";
import {
  closeRestaurantShift,
  fetchOpenRegisterSession,
  openRestaurantShift,
} from "@/lib/restaurant-register-shift";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const shopId = auth.ctx.shopId;
  if (!shopId) {
    return NextResponse.json({ error: "No shop context" }, { status: 400 });
  }
  try {
    const session = await fetchOpenRegisterSession(auth.ctx.supabase, shopId);
    return NextResponse.json({ session });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load shift";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const timestamp = new Date().toISOString();
  const auth = await requireApiUser();
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: "Unauthorized", timestamp },
      { status: 401 },
    );
  }
  const rbacBlock = enforceApiRbacOnAccess(
    auth.ctx,
    new URL(req.url).pathname,
    req.method,
  );
  if (rbacBlock) return rbacBlock;

  const shopId = auth.ctx.shopId;
  if (!shopId) {
    return NextResponse.json(
      { success: false, error: "No shop context", timestamp },
      { status: 400 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON", timestamp },
      { status: 400 },
    );
  }

  const supabase = auth.ctx.supabase;
  const action = String(body.action || "");

  try {
    if (action === "open") {
      const session = await openRestaurantShift(supabase, {
        shopId,
        userId: auth.ctx.user.id,
        openingFloat: Number(body.openingFloat) || 0,
        shiftLabel:
          typeof body.shiftLabel === "string" ? body.shiftLabel : undefined,
      });
      return NextResponse.json({ success: true, session, timestamp });
    }

    if (action === "close") {
      const sessionId = String(body.sessionId || "");
      if (!sessionId) {
        return NextResponse.json(
          { success: false, error: "sessionId required", timestamp },
          { status: 400 },
        );
      }
      await closeRestaurantShift(supabase, {
        sessionId,
        closingBalance: Number(body.closingBalance) || 0,
        expectedClosingBalance:
          body.expectedClosingBalance != null
            ? Number(body.expectedClosingBalance)
            : undefined,
      });
      return NextResponse.json({ success: true, timestamp });
    }

    return NextResponse.json(
      { success: false, error: "Unknown action", timestamp },
      { status: 400 },
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "Shift action failed";
    return NextResponse.json(
      { success: false, error: message, timestamp },
      { status: 500 },
    );
  }
}