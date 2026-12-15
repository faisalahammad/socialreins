import type { Metadata } from "next";
import { AdminMonitoring } from "@/components/admin-monitoring";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Error tracking and updates: SocialReins admin" };

export default function AdminMonitoringPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Error tracking and updates" />
      <AdminMonitoring />
    </div>
  );
}
