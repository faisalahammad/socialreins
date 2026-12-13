import type { Metadata } from "next";
import { AdminBilling } from "@/components/admin-billing";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Billing: SocialReins admin" };

export default function AdminBillingPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Billing" />
      <AdminBilling />
    </div>
  );
}
