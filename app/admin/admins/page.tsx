import type { Metadata } from "next";
import { AdminAdmins } from "@/components/admin-admins";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Admins: SocialReins admin" };

export default function AdminAdminsPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Admins" />
      <AdminAdmins />
    </div>
  );
}
