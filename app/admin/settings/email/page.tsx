import type { Metadata } from "next";
import { AdminEmail } from "@/components/admin-email";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Email: SocialReins admin" };

export default function AdminEmailPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Email" />
      <AdminEmail />
    </div>
  );
}
