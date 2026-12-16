// Where a sign-in link goes on a server with no email set up (/auth/providers says `mail: false`): brain writes it to its log. Said once,
// for the check-your-email page and the confirm-it's-you dialog.
export const LOG_COMMAND =
  "docker compose logs brain | grep -o 'http[^ \"\\]*auth/magic/[A-Za-z0-9_-]*' | tail -n 1";

const code = "rounded bg-ink/10 px-1 font-mono text-sm [overflow-wrap:anywhere]";

export function LogLinkWhere() {
  return (
    <>
      With Docker Compose, run <code className={code}>{LOG_COMMAND}</code>. On Railway, open the brain service&apos;s deploy logs and look for a line with{" "}
      <code className={code}>/auth/magic</code>. Anywhere else, it is the same line in brain&apos;s log.
    </>
  );
}
