import { redirect } from "next/navigation";

// Pricing lives as a section on the landing page; /pricing is an anchor jump.
export default function PricingPage() {
  redirect("/#pricing");
}
