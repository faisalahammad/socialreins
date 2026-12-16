import type { Metadata } from "next";
import { AdminServer } from "@/components/admin-server";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Server: SocialReins admin" };

export default function AdminServerPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Server" />
      <AdminServer />
    </div>
  );
}
