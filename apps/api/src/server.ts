import { createApp } from './app.ts';
import { neonStore } from './neon-store.ts';
import { memoryStore } from './store.ts';

const url = process.env.DATABASE_URL;
const store = url ? neonStore(url) : memoryStore();
if (!url) console.warn('DATABASE_URL is not set: using memory. Teams vanish when the API stops.');

const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:3002').split(',').map((s) => s.trim()).filter(Boolean);
const port = Number(process.env.PORT) || 4000;
createApp(store, { origins }).listen(port, () => {
  console.log(`Flow team API on http://localhost:${port} (${store.kind}); allowed origins: ${origins.join(', ')}`);
});
