// A tiny stand-in for the Supabase client, backed by PGlite (real Postgres in memory).
// It supports the subset of the query builder that scripts/demo.mjs uses, so the demo
// data can be tested without a Supabase project.
import { randomUUID } from "node:crypto";

const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;

export function fakeSupabase(pg) {
  async function columnTypes(table) {
    const r = await pg.query("select column_name, data_type, udt_name from information_schema.columns where table_schema='public' and table_name=$1", [table]);
    return Object.fromEntries(r.rows.map((c) => [c.column_name, c.data_type === "ARRAY" ? `${c.udt_name.slice(1)}[]` : c.data_type === "jsonb" ? "jsonb" : null]));
  }
  const val = (v, type) => (type === "jsonb" ? JSON.stringify(v) : v);

  class Query {
    constructor(table) { Object.assign(this, { table, op: "select", cols: "*", where: [], params: [], orderBy: [], lim: null, rows: null, patch: null, mode: null, returning: false, conflict: null, count: null, head: false }); }
    select(cols = "*", opts = {}) { if (this.op === "select") this.cols = cols; else this.returning = cols || "*"; this.count = opts.count ?? null; this.head = !!opts.head; return this; }
    insert(rows) { this.op = "insert"; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
    upsert(rows, opts = {}) { this.op = "upsert"; this.rows = Array.isArray(rows) ? rows : [rows]; this.conflict = opts.onConflict ?? null; this.ignore = !!opts.ignoreDuplicates; return this; }
    update(patch) { this.op = "update"; this.patch = patch; return this; }
    delete() { this.op = "delete"; return this; }
    #w(sqlFn, v) { this.params.push(v); this.where.push(sqlFn(`$${this.params.length}`)); return this; }
    eq(c, v) { return this.#w((p) => `${ident(c)} = ${p}`, v); }
    neq(c, v) { return this.#w((p) => `${ident(c)} <> ${p}`, v); }
    lt(c, v) { return this.#w((p) => `${ident(c)} < ${p}`, v); }
    lte(c, v) { return this.#w((p) => `${ident(c)} <= ${p}`, v); }
    gte(c, v) { return this.#w((p) => `${ident(c)} >= ${p}`, v); }
    like(c, v) { return this.#w((p) => `${ident(c)} like ${p}`, v); }
    ilike(c, v) { return this.#w((p) => `${ident(c)} ilike ${p}`, v); }
    in(c, v) { return this.#w((p) => `${ident(c)} = any(${p})`, v); }
    is(c, v) { this.where.push(`${ident(c)} is ${v === null ? "null" : v}`); return this; }
    order(c, o = {}) { this.orderBy.push(`${ident(c)} ${o.ascending === false ? "desc" : "asc"}`); return this; }
    limit(n) { this.lim = n; return this; }
    maybeSingle() { this.mode = "maybe"; return this; }
    single() { this.mode = "one"; return this; }
    then(res, rej) { return this.run().then(res, rej); }
    async run() {
      try {
        const w = this.where.length ? ` where ${this.where.join(" and ")}` : "";
        let sql, params = [...this.params];
        if (this.op === "select") {
          if (/[()]/.test(this.cols)) throw new Error(`fake: joins not supported (${this.cols})`);
          const cols = this.cols === "*" ? "*" : this.cols.split(",").map((c) => ident(c.trim())).join(", ");
          sql = `select ${this.head ? "count(*)::int as n" : cols} from public.${ident(this.table)}${w}${this.orderBy.length ? ` order by ${this.orderBy.join(", ")}` : ""}${this.lim ? ` limit ${this.lim}` : ""}`;
        } else if (this.op === "insert" || this.op === "upsert") {
          const types = await columnTypes(this.table);
          const keys = [...new Set(this.rows.flatMap((r) => Object.keys(r).filter((k) => r[k] !== undefined)))];
          params = [];
          const values = this.rows.map((r) => `(${keys.map((k) => { if (r[k] === undefined) return "default"; params.push(val(r[k], types[k])); return `$${params.length}`; }).join(", ")})`);
          sql = `insert into public.${ident(this.table)} (${keys.map(ident).join(", ")}) values ${values.join(", ")}`;
          if (this.op === "upsert") {
            // Like PostgREST: without onConflict, the primary key is used.
            const pk = (await pg.query("select a.attname from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum = any(i.indkey) where i.indrelid = $1::regclass and i.indisprimary", [`public.${this.table}`])).rows.map((x) => x.attname);
            const conflict = this.conflict ? this.conflict.split(",").map((c) => c.trim()) : pk;
            const set = keys.filter((k) => !conflict.includes(k)).map((k) => `${ident(k)} = excluded.${ident(k)}`);
            sql += ` on conflict (${conflict.map(ident).join(", ")}) ${set.length && !this.ignore ? `do update set ${set.join(", ")}` : "do nothing"}`;
          }
          sql += ` returning ${this.returning ? "*" : "1"}`;
        } else if (this.op === "update") {
          const types = await columnTypes(this.table);
          const keys = Object.keys(this.patch);
          const sets = keys.map((k, i) => `${ident(k)} = $${this.params.length + i + 1}`);
          params = [...this.params, ...keys.map((k) => val(this.patch[k], types[k]))];
          sql = `update public.${ident(this.table)} set ${sets.join(", ")}${w} returning *`;
        } else {
          sql = `delete from public.${ident(this.table)}${w}`;
        }
        const r = await pg.query(sql, params);
        if (this.head) return { data: null, count: r.rows[0].n, error: null };
        let data = this.op === "delete" ? null : r.rows;
        if (this.mode === "one") { if (data.length !== 1) throw new Error(`expected 1 row, got ${data.length}`); data = data[0]; }
        if (this.mode === "maybe") data = data[0] ?? null;
        return { data, error: null };
      } catch (e) {
        return { data: null, error: { message: e.message } };
      }
    }
  }
  return {
    from: (t) => new Query(t),
    auth: {
      admin: {
        async listUsers() { const r = await pg.query("select id, email from auth.users"); return { data: { users: r.rows }, error: null }; },
        async createUser({ email, user_metadata }) {
          const id = randomUUID();
          await pg.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, email, JSON.stringify(user_metadata ?? {})]);
          return { data: { user: { id, email } }, error: null };
        },
        async updateUserById(id) { return { data: { user: { id } }, error: null }; },
      },
    },
  };
}
