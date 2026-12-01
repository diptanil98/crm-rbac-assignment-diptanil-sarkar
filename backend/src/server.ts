import 'dotenv/config';
import { app } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';

async function startServer(): Promise<void> {
  await connectDatabase();
  app.listen(env.PORT, () => {
    console.info(`CRM API listening on port ${env.PORT}`);
  });
}

startServer().catch((error: unknown) => {
  console.error('Failed to start CRM API', error);
  process.exitCode = 1;
});
