import { app } from './app.js';
import { env } from './config/env.js';
import { connectDatabase } from './config/database.js';

try {
  await connectDatabase();
  app.listen(env.PORT, () => console.info(`POS API listening on port ${env.PORT}`));
} catch (error) {
  console.error('Could not start the POS API:', error.message);
  process.exit(1);
}
