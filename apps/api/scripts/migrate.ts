// Applies src/schema.sql to DATABASE_URL. Every statement is "if not exists", so
// running it again is safe.
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL (apps/api/.env) first.');
const sql = neon(url);
const text = readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
const statements = text.split(';').map((s) => s.trim()).filter(Boolean);
for (const s of statements) await sql.query(s);
const tables = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`;
console.log(`Applied ${statements.length} statements. Tables: ${tables.map((t) => t.table_name).join(', ')}`);
