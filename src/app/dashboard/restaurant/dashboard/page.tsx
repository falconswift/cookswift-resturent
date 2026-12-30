import { redirect } from "next/navigation";

/** Legacy / mistaken URL — overview lives at /dashboard, POS at /dashboard/restaurant/pos. */
export default function RestaurantDashboardAliasPage() {
  redirect("/dashboard/restaurant/pos");
}