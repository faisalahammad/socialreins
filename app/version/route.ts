import { connection } from "next/server";

// The deploy this server runs, for the installed app (components/pwa.tsx): a phone keeps the app open for days, so it asks
// now and then whether a newer version is out. Read at request time, never at build.
export async function GET() {
  await connection();
  // `version` is what it always was (the Railway commit, `dev` elsewhere): Cloud's deploy checks and the installed app read it. `commit` is
  // the build's commit wherever it came from (Railway, or GIT_COMMIT in a published image), and `release` the tag a release image was built
  // from (v0.4.1), null for any other build.
  const railway = process.env.RAILWAY_GIT_COMMIT_SHA;
  return Response.json(
    { version: railway ?? "dev", commit: railway ?? process.env.GIT_COMMIT ?? "dev", release: process.env.APP_VERSION || null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
