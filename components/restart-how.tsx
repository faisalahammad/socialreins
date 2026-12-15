// How to restart the API server on the hosts we document, said once for every admin page that needs a restart.
export const RESTART_COMMAND = "docker compose restart brain";

export function RestartHow() {
  return (
    <>
      To restart: with Docker Compose, run <span className="font-mono">{RESTART_COMMAND}</span>; on Railway, open the brain service and choose Redeploy.
    </>
  );
}
