import type { Metadata } from "next";
import { PluginsDocs } from "@/components/dev-docs";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/docs/plugins");

export default function Page() {
  return <PluginsDocs />;
}
