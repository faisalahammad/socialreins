import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminFailedPosts } from "@/components/admin-failed-posts";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Failed posts: SocialReins admin" };

export default function AdminFailedPostsPage() {
  return (
    <div className="max-w-5xl">
      <PageHeader title="Failed posts" />
      <Suspense fallback={<p className="text-ink-soft">Loading failed posts...</p>}>
        <AdminFailedPosts />
      </Suspense>
    </div>
  );
}
