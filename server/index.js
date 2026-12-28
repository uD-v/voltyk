import { config } from './config.js';
import { openDb } from './db.js';
import { createApp } from './app.js';

const cfg = config(process.env), db = openDb(cfg.dataDir), server = createApp({ db, cfg });
server.listen(cfg.port, cfg.host, () => console.log(`Вольтик слухає http://${cfg.host}:${cfg.port}`));
let closing = false;
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => {
  if (closing) return; closing = true;
  server.close(() => { db.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 8000).unref();
});
