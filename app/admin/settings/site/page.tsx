import type { Metadata } from "next";
import { AdminSite } from "@/components/admin-site";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Spam protection and contact: SocialReins admin" };

export default function AdminSitePage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Spam protection and contact" />
      <AdminSite />
    </div>
  );
}
