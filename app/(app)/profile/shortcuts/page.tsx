import type { Metadata } from "next";
import { ShortcutSettings } from "@/components/shortcut-settings";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Keyboard shortcuts" };

export default function Page() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Keyboard shortcuts" back={{ href: "/profile", label: "Profile" }} />
      <ShortcutSettings />
    </div>
  );
}
