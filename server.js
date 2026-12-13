import { createGameServer } from "./server/index.mjs";

const port = Number(process.env.PORT || 3000);

createGameServer({ port, rootDir: process.cwd() })
  .then((instance) => {
    console.log(
      `DINO RUSH — EVOLUTION server listening on http://localhost:${instance.port} (ws://localhost:${instance.port}/ws, storage=${instance.store.kind})`
    );
    const shutdown = () => {
      void instance.close().finally(() => process.exit(0));
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  })
  .catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
