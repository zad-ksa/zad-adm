/**
 * يقرأ حال RLS والمنوح على مخطط public — قراءةً فقط، ولا يكتب حرفاً.
 *
 * **ما يجيب عنه**: هل بقي جدول بلا RLS؟ وهل بقي لدور anon أو authenticated
 * منوح على شيء؟ وهما سؤالا تحذير «تسرّب البيانات» الذي يرسله سوبابيز: الجدول
 * في public مفتوحٌ على واجهة REST العامة، فإن لم يكن عليه RLS ولا سُحب منوحه
 * قرأه من يملك مفتاح anon كاملاً.
 *
 * يُشغَّل قبل `prisma/sql/rls-lockdown.sql` وبعده: الأول ليُعرف المدى، والثاني
 * ليُتحقَّق أن شيئاً لم يبقَ.
 *
 * التشغيل:
 *   node scripts/rls-status.js
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

function connectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(__dirname, "..", ".env");
  const m = /^\s*DATABASE_URL\s*=\s*["']?([^"'\r\n]+)/m.exec(fs.readFileSync(envPath, "utf8"));
  if (!m) throw new Error("DATABASE_URL not found");
  return m[1];
}

async function main() {
  const pool = new Pool({ connectionString: connectionString() });
  const client = await pool.connect();

  try {
    const { rows: tables } = await client.query(`
      SELECT c.relname AS name, c.relrowsecurity AS rls
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r'
       ORDER BY c.relname
    `);
    const off = tables.filter((t) => !t.rls);
    console.log(`الجداول في public: ${tables.length} — عليها RLS: ${tables.length - off.length}`);
    if (off.length > 0) {
      console.log(`\nبلا RLS (${off.length}):`);
      for (const t of off) console.log("  - " + t.name);
    }

    const { rows: grants } = await client.query(`
      SELECT grantee, COUNT(DISTINCT table_name)::int AS tables,
             string_agg(DISTINCT privilege_type, ', ' ORDER BY privilege_type) AS privs
        FROM information_schema.role_table_grants
       WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated', 'PUBLIC')
       GROUP BY grantee
       ORDER BY grantee
    `);
    console.log("\nمنوح الدورين العامين على جداول public:");
    if (grants.length === 0) console.log("  لا منوح — مسحوب.");
    for (const g of grants) console.log(`  - ${g.grantee}: ${g.tables} جدولاً (${g.privs})`);

    // السياسات: بلا سياسةٍ يعني منعاً تاماً لمن لا يتخطّى RLS، وهو المقصود هنا.
    // فإن ظهرت سياسةٌ يوماً فلتُقرأ: سياسةٌ واسعةٌ تفتح ما أغلقه هذا الملف.
    const { rows: policies } = await client.query(`
      SELECT tablename, policyname, roles::text AS roles, cmd
        FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname
    `);
    console.log(`\nالسياسات: ${policies.length}`);
    for (const p of policies) console.log(`  - ${p.tablename}.${p.policyname} (${p.cmd}) → ${p.roles}`);

    // دورُ الاتصال: إن كان يتخطّى RLS فالتطبيقُ لا يتأثّر بشيءٍ مما فوق.
    const { rows: me } = await client.query(`
      SELECT current_user AS role, r.rolbypassrls AS bypasses
        FROM pg_roles r WHERE r.rolname = current_user
    `);
    console.log(
      `\nدور الاتصال: ${me[0].role} — يتخطى RLS: ${me[0].bypasses ? "نعم (فالتطبيق لا يتأثر)" : "لا"}`
    );
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
