"use client";

import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { RestartHow } from "@/components/restart-how";
import { testStorage } from "@/lib/admin";

export function AdminStorage() {
  return (
    <AdminSettingsGroup
      group="storage"
      intro={
        <>
          Pictures and videos you upload for your posts are kept here until the posts that use them are published. By default they go on the
          server&apos;s own disk, and that works only if the disk is kept between restarts and upgrades (with docker compose, the{" "}
          <span className="font-mono">media</span> volume; on Railway, a volume on the brain service). If it is lost, a post that names an
          uploaded file fails with a 404 when it goes out. A bucket (Cloudflare R2, Amazon S3 or any S3-compatible service) has no such
          risk.
        </>
      }
      badge={(g) => (g.provider === "bucket" ? { text: "Using a bucket", on: true } : { text: "Using the server's disk", on: false })}
      steps={[
        <>
          Make a bucket at Cloudflare R2 (<span className="font-mono">R2, Create bucket</span>), Amazon S3 or any S3-compatible service.
        </>,
        <>Create an access key that can read and write that bucket, and copy its Access Key ID and Secret Access Key.</>,
        <>Paste the bucket name, its address (endpoint) and the two keys below. Press Save, then restart the server. <RestartHow /></>,
        <>Press Test storage to check the keys work.</>,
      ]}
      placeholders={{
        "storage.s3_bucket": "my-media",
        "storage.s3_endpoint": "https://<account id>.r2.cloudflarestorage.com",
        "storage.s3_region": "auto",
      }}
      overrides={{
        invalid_value:
          "Check what you typed. The address must start with https://, the names and keys take no spaces, and the region is letters, numbers and dashes.",
        storage_incomplete: "A bucket needs all of its address, Access Key ID and Secret Access Key. Fill the missing boxes, or empty the bucket name to use the disk.",
        storage_failed: "The storage did not take a test file. Check the bucket name, the address and the keys, and that the key can write to the bucket.",
      }}
      test={{
        title: "Test storage",
        button: "Test storage",
        working: "Testing...",
        run: testStorage,
        done: (r) => (r.provider === "bucket" ? "The bucket works: a test file was written, read and deleted." : "The server's disk works: a test file was written, read and deleted."),
      }}
    />
  );
}
