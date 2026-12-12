import { createApp } from './app.ts';
import { neonStore } from './neon-store.ts';
import { memoryStore, type Store } from './store.ts';

/** The API as configured by the environment: Neon when DATABASE_URL is set, memory otherwise. */
export function fromEnv(env: NodeJS.ProcessEnv = process.env) {
  const url = env.DATABASE_URL;
  // A hosted function runs as many short-lived copies; teams kept in memory would vanish
  // between requests and look like random sign-outs. Refuse rather than pretend.
  if (!url && env.VERCEL) throw new Error('DATABASE_URL is required when the API is hosted.');
  const store: Store = url ? neonStore(url) : memoryStore();
  const origins = (env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:3002')
    .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  return { app: createApp(store, { origins }), store, origins };
}
