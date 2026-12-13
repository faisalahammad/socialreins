import type { Metadata } from "next";
import { AdminStorage } from "@/components/admin-storage";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Media storage: SocialReins admin" };

export default function AdminStoragePage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Media storage" />
      <AdminStorage />
    </div>
  );
}
