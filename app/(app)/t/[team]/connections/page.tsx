import type { Metadata } from "next";
import { Connections } from "@/components/connections";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins accounts" };

export default function Page() {
  return (
    <div className="grid max-w-6xl grid-cols-1 gap-6">
      <PageHeader title="Accounts" />
      <Connections />
    </div>
  );
}
