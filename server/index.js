import { env } from './config/env.js';
import { createApp } from './app.js';

const app = createApp({ config: env });

const server = app.listen(env.port, () => {
  console.log(
    `[AURA API] Running on http://localhost:${env.port} (${env.nodeEnv}) | Supabase configured: ${env.isSupabaseConfigured}`
  );
});

function shutdown(signal) {
  console.log(`[AURA API] Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
