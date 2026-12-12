// The entry Vercel runs: one Express app, built once per function instance.
import { fromEnv } from './from-env.ts';

export default fromEnv().app;
