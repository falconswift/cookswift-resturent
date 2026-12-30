import { NextRequest, NextResponse } from "next/server";
import { isNeonSupabaseBridge } from "@/lib/config";
import {
  decodeNeonAccessToken,
  neonAuthSignIn,
} from "@/lib/neon/auth";
import {
  callNeonQuery,
  gotrueTokenResponse,
  parsePostgrestSearchParams,
} from "@/lib/supabase/neon-proxy";

export const runtime = "nodejs";

function bridgeDisabled() {
  return NextResponse.json(
    { message: "Neon Supabase bridge is not enabled." },
    { status: 404 }
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!isNeonSupabaseBridge()) return bridgeDisabled();
  const { path: segments } = await context.params;
  const path = segments.join("/");
  const requestUrl = request.url;

  if (path === "auth/v1/health") {
    return NextResponse.json({ version: "neon-bridge", name: "GoTrue" });
  }

  if (path === "auth/v1/user") {
    const authHeader = request.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const user = decodeNeonAccessToken(token);
    if (!user) {
      return NextResponse.json({ message: "invalid JWT" }, { status: 401 });
    }
    return NextResponse.json({
      id: user.id,
      aud: "authenticated",
      role: "authenticated",
      email: user.email,
      email_confirmed_at: new Date().toISOString(),
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  if (path.startsWith("rest/v1/")) {
    const restPath = path.slice("rest/v1/".length);
    const table = restPath.split("/")[0];
    const parsed = parsePostgrestSearchParams(request.nextUrl.searchParams);

    if (request.headers.get("Accept") === "application/vnd.pgrst.object+json") {
      parsed.single = true;
    }

    const out = await callNeonQuery(requestUrl, {
      operation: "select",
      table,
      filters: parsed.filters,
      order: parsed.order,
      limit: parsed.limit,
      offset: parsed.offset,
      single: parsed.single,
      maybeSingle: parsed.maybeSingle,
      countOnly: parsed.countOnly || request.method === "HEAD",
    });

    if (out.error?.message) {
      return NextResponse.json(
        { message: out.error.message, code: "PGRST000" },
        { status: 400 }
      );
    }

    if (parsed.countOnly) {
      return new NextResponse(null, {
        status: 200,
        headers: {
          "Content-Range": `0-${Math.max(0, (out.count ?? 0) - 1)}/${out.count ?? 0}`,
        },
      });
    }

    const payload = parsed.single || parsed.maybeSingle ? out.data : out.data ?? [];
    return NextResponse.json(payload);
  }

  return NextResponse.json({ message: `Not found: ${path}` }, { status: 404 });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!isNeonSupabaseBridge()) return bridgeDisabled();
  const { path: segments } = await context.params;
  const path = segments.join("/");
  const origin = request.nextUrl.origin;

  if (path === "auth/v1/token") {
    const grant = request.nextUrl.searchParams.get("grant_type");
    if (grant !== "password") {
      return NextResponse.json(
        { error: "unsupported_grant_type", error_description: grant || "missing" },
        { status: 400 }
      );
    }
    const body = (await request.json()) as { email?: string; password?: string };
    try {
      const user = await neonAuthSignIn(
        String(body.email ?? ""),
        String(body.password ?? "")
      );
      if (!user) {
        return NextResponse.json(
          { error: "invalid_grant", msg: "Invalid login credentials" },
          { status: 400 }
        );
      }
      return NextResponse.json(gotrueTokenResponse(user));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Database error";
      console.error("[supabase/auth/token]", msg);
      return NextResponse.json(
        { error: "server_error", msg },
        { status: 500 }
      );
    }
  }

  if (path.startsWith("rest/v1/rpc/")) {
    const fn = path.slice("rest/v1/rpc/".length);
    const args = await request.json().catch(() => ({}));
    const out = await callNeonQuery(request.url, { operation: "rpc", fn, args });
    if (out.error?.message) {
      return NextResponse.json({ message: out.error.message }, { status: 400 });
    }
    return NextResponse.json(out.data);
  }

  if (path.startsWith("rest/v1/")) {
    const table = path.slice("rest/v1/".length).split("/")[0];
    const parsed = parsePostgrestSearchParams(request.nextUrl.searchParams);
    const payload = await request.json();
    const prefer = request.headers.get("Prefer") || "";
    const onConflict = request.headers.get("Prefer")?.match(/resolution=merge-duplicates/) 
      ? request.headers.get("resolution") 
      : undefined;

    let operation: string;
    if (prefer.includes("resolution=merge-duplicates")) {
      operation = "upsert";
    } else {
      operation = "insert";
    }

    const out = await callNeonQuery(request.url, {
      operation,
      table,
      payload,
      filters: parsed.filters,
      single: prefer.includes("return=representation") && !Array.isArray(payload),
      onConflict: request.headers.get("on_conflict") || "id",
    });

    if (out.error?.message) {
      return NextResponse.json({ message: out.error.message }, { status: 400 });
    }

    return NextResponse.json(out.data ?? []);
  }

  return NextResponse.json({ message: `Not found: ${path}` }, { status: 404 });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!isNeonSupabaseBridge()) return bridgeDisabled();
  const { path: segments } = await context.params;
  const path = segments.join("/");
  if (!path.startsWith("rest/v1/")) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }
  const table = path.slice("rest/v1/".length).split("/")[0];
  const parsed = parsePostgrestSearchParams(request.nextUrl.searchParams);
  const payload = await request.json();
  const origin = request.nextUrl.origin;

  const out = await callNeonQuery(request.url, {
    operation: "update",
    table,
    payload,
    filters: parsed.filters,
  });

  if (out.error?.message) {
    return NextResponse.json({ message: out.error.message }, { status: 400 });
  }
  return NextResponse.json(out.data ?? []);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!isNeonSupabaseBridge()) return bridgeDisabled();
  const { path: segments } = await context.params;
  const path = segments.join("/");
  if (!path.startsWith("rest/v1/")) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }
  const table = path.slice("rest/v1/".length).split("/")[0];
  const parsed = parsePostgrestSearchParams(request.nextUrl.searchParams);
  const origin = request.nextUrl.origin;

  const out = await callNeonQuery(request.url, {
    operation: "delete",
    table,
    filters: parsed.filters,
  });

  if (out.error?.message) {
    return NextResponse.json({ message: out.error.message }, { status: 400 });
  }
  return NextResponse.json(out.data ?? []);
}