import type { Metadata } from "next";
import { AdminApps } from "@/components/admin-apps";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Social apps: SocialReins admin" };

export default function AdminAppsPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Social apps" />
      <AdminApps />
    </div>
  );
}
