import { fromEnv } from './from-env.ts';

const { app, store, origins } = fromEnv();
if (store.kind === 'memory') console.warn('DATABASE_URL is not set: using memory. Teams vanish when the API stops.');
const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
  console.log(`Flow team API on http://localhost:${port} (${store.kind}); allowed origins: ${origins.join(', ')}`);
});
