import { isRestaurantOnlyTenant } from "@/lib/deployment/cafe-cook-demo";

/** Safe `next=` target after login (blocks bogus nested routes). */
export function sanitizeDashboardNextPath(
  next: string | null | undefined
): string | null {
  if (!next) return null;
  const raw = next.trim();
  if (!raw.startsWith("/dashboard") || raw.includes("://") || raw.length >= 256) {
    return null;
  }
  const path = raw.split(/[\s\\]/)[0];
  if (
    path === "/dashboard/restaurant/dashboard" ||
    path.startsWith("/dashboard/restaurant/dashboard/")
  ) {
    return "/dashboard/restaurant/pos";
  }
  if (path === "/dashboard/restaurant" || path === "/dashboard/restaurant/") {
    return "/dashboard/restaurant/pos";
  }
  return path;
}

export function defaultPostLoginDashboardPath(opts?: {
  cashier?: boolean;
}): string {
  if (isRestaurantOnlyTenant()) {
    return opts?.cashier
      ? "/dashboard/restaurant/billing-desk"
      : "/dashboard/restaurant/pos";
  }
  return "/dashboard";
}