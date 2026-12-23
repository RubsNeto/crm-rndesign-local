import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const api = "http://127.0.0.1:57421";
const db = "supabase_db_rn-crm-local";
const email = "admin@example.com";
if (execFileSync("docker", ["ps", "-q", "--filter", "name=^/supabase_kong_rn-crm-local$"], { encoding: "utf8" }).trim() === "") {
  console.log("Iniciando o Supabase local…");
  execFileSync("supabase", ["start", "--network-id", "rn-crm-local", "-x",
    "studio,postgres-meta,mailpit,imgproxy,logflare,vector,supavisor"], { stdio: ["ignore", "ignore", "inherit"] });
}
const local = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));
assert.equal(local.API_URL, api);
assert(local.ANON_KEY && local.SERVICE_ROLE_KEY);
function sql(statement) {
  return execFileSync("docker", ["exec", "-i", db, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq"], {
    input: statement, encoding: "utf8",
  }).trim();
}
async function request(path, body, token = local.SERVICE_ROLE_KEY) {
  const response = await fetch(api + path, {
    method: "POST",
    headers: { apikey: local.ANON_KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) {
    const reason = await response.json().catch(() => ({}));
    throw new Error(path + " HTTP " + response.status + " " + (reason.error_code ?? reason.code ?? ""));
  }
  return response.json();
}
if (sql("select count(*) from auth.users") === "0") {
  await request("/auth/v1/admin/users", {
    email, password: randomUUID(), email_confirm: true, user_metadata: { full_name: "Admin Local" },
  });
}
if (sql("select count(*) from public.user_roles where role='admin'") === "0") {
  sql(`begin;
    update auth.users set encrypted_password=extensions.crypt('admin',extensions.gen_salt('bf'))
      where email='${email}';
    select public.criar_dono(id,'Admin Local') from auth.users where email='${email}';
    update public.organizations set name='RN Design', setup_completed=true, setup_completed_at=now();
    select public.ensure_auth_trigger();
    commit;`);
}
assert.equal(sql("select count(*) from public.user_roles where role='admin'"), "1");
const session = await request("/auth/v1/token?grant_type=password", { email, password: "admin" }, local.ANON_KEY);
assert(session.access_token);
console.log("Login local confirmado.");
if (sql("select count(*) from public.contacts") === "0") {
  await request("/functions/v1/demo-data", { action: "seed" }, session.access_token)
    .then(() => {
      sql(`begin;
        with exemplos as (
          select id, row_number() over (order by id) as posicao from public.contacts where is_demo
        )
        update public.contacts c set created_at = now() - make_interval(days =>
          (array[9,8,8,7,6,5,5,5,4,4,3,2,1,1,0])[e.posicao])
          from exemplos e where c.id=e.id and e.posicao <= 15;
        update public.deals d set created_at = least(now(), c.created_at + interval '12 hours')
          from public.contacts c where d.is_demo and d.contact_id=c.id and c.is_demo;
        update public.conversations set created_at = last_message_at - interval '30 minutes'
          where is_demo and last_message_at is not null;
        update public.contacts c set created_at = v.created_at
          from public.conversations v where v.is_demo and c.is_demo and v.contact_id=c.id and c.created_at>v.created_at;
        update public.deals set closed_at = least(now(), created_at + interval '2 days')
          where is_demo and status in ('won','lost');
        commit;`);
      console.log("Demonstração pronta.");
    })
    .catch((error) => console.error(error.message));
}
const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5188", "--strictPort"], {
  stdio: "inherit",
  env: {
    ...process.env, FLOWCRM_SELF_HOSTED: "true", VITE_FLOWCRM_SELF_HOSTED: "true",
    SUPABASE_URL: api, SUPABASE_PUBLIC_URL: api, VITE_SUPABASE_URL: api,
    VITE_SUPABASE_PROJECT_ID: "rncrmlocal0000000000", VITE_SUPABASE_PUBLISHABLE_KEY: local.ANON_KEY,
  },
});
vite.on("exit", code => process.exit(code ?? 1));
