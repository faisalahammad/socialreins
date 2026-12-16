import type { Metadata } from "next";
import { AdminDiagnostics } from "@/components/admin-diagnostics";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Check my setup: SocialReins admin" };

export default function AdminDiagnosticsPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Check my setup" />
      <AdminDiagnostics />
    </div>
  );
}
