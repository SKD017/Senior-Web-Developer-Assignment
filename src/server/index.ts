import { createApp } from './app.js';
import { config } from './config.js';
import { createDatabase } from './db/connection.js';
import { seedIfEmpty } from './db/seed.js';

const db = createDatabase();
seedIfEmpty(db);

const app = createApp(db);

app.listen(config.port, () => {
  console.log(`School ERP API listening on http://localhost:${config.port}`);
  console.log(`Swagger UI available at http://localhost:${config.port}/api-docs`);
});
