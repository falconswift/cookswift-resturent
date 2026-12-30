import { redirect } from "next/navigation";

export default function RestaurantModuleHomePage() {
  redirect("/dashboard/restaurant/pos");
}