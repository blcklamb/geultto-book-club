import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const db = new PGlite();
const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const pending = "00000000-0000-0000-0000-000000000003";
await db.exec(`
  create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated;
  create type public.user_role as enum ('pending', 'member', 'admin');
  create table public.users (id uuid primary key references auth.users(id), role public.user_role not null, is_deactivated boolean not null default false);
  grant select on public.users to authenticated;
`);
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612110000_year_in_review.sql", "utf8"));
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612110100_year_in_review_service_role_grants.sql", "utf8"));
await db.exec(`
  insert into auth.users values ('${owner}'), ('${other}'), ('${pending}');
  insert into public.users values ('${owner}', 'member', false), ('${other}', 'member', false), ('${pending}', 'pending', false);
  insert into public.reading_log_books (user_id, title, finished_on) values ('${owner}', '책', '2026-12-01');
  insert into public.year_in_review_recommendations (user_id, year, recommendations, source_hash, model) values ('${owner}', 2026, '[]', 'hash', 'model');
`);

async function asUser(userId, sql) {
  await db.exec(`select set_config('request.jwt.claim.sub', '${userId}', false); set role authenticated;`);
  try { return await db.query(sql); }
  finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
}
function check(condition, message) { if (!condition) throw new Error(message); }
check((await asUser(other, "select * from public.reading_log_books")).rows.length === 1, "approved member should read another member's book");
check((await asUser(pending, "select * from public.reading_log_books")).rows.length === 0, "pending member must not read books");
check((await asUser(other, `update public.reading_log_books set title = 'changed' where user_id = '${owner}' returning id`)).rows.length === 0, "member must not edit another member's book");
check((await asUser(other, "select * from public.year_in_review_recommendations")).rows.length === 1, "approved member should read recommendations");
let writeDenied = false;
try { await asUser(other, `insert into public.year_in_review_recommendations (user_id, year, recommendations, source_hash, model) values ('${other}', 2026, '[]', 'hash', 'model')`); }
catch { writeDenied = true; }
check(writeDenied, "client must not write recommendations");
writeDenied = false;
try { await asUser(other, `insert into public.year_in_review_generation_claims (user_id, year, token) values ('${other}', 2026, '${other}')`); }
catch { writeDenied = true; }
check(writeDenied, "client must not claim recommendation generation");
await db.exec("set role service_role;");
try {
  check((await db.query("select id from public.reading_log_books")).rows.length === 1, "service role should read books");
  check((await db.query("select user_id from public.year_in_review_recommendations")).rows.length === 1, "service role should read recommendations");
  await db.query(`insert into public.year_in_review_generation_claims (user_id, year, token) values ('${owner}', 2026, '${owner}')`);
  check((await db.query("select token from public.year_in_review_generation_claims")).rows.length === 1, "service role should create a claim");
  await db.query(`delete from public.year_in_review_generation_claims where user_id = '${owner}'`);
} finally { await db.exec("reset role;"); }
console.log("PASS: year review RLS, membership, ownership, recommendation write protection");
await db.close();
