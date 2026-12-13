import type { Metadata } from "next";
import { AdminAi } from "@/components/admin-ai";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "AI: SocialReins admin" };

export default function AdminAiPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="AI" />
      <AdminAi />
    </div>
  );
}
