import { createApp } from "./app.mjs";
import { checkConfig, loadConfig } from "./config.mjs";
import { openStore } from "./store.mjs";

const cfg = loadConfig();
const missing = checkConfig(cfg);
if (missing.length) {
  console.error(`[portal] missing configuration: ${missing.join(", ")}`);
  process.exit(1);
}
const store = openStore(cfg);
const app = createApp({ cfg, store });
const server = app.listen(cfg.port, () => console.log(`[portal] listening on :${cfg.port} (store: ${store.kind})`));
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => server.close(() => process.exit(0)));
