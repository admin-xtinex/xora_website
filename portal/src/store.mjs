// Storage for the portal. Every item has a partition key `pk` and a sort key `sk`, like the engine's own tables
// (trading_bot v4 store/Db.js), so the `users` container keeps exactly the shape v4 reads (USER#<email> / PROFILE).
//
// Three tables:
//   users    — accounts (USER#<email> / PROFILE)                 read + write
//   billing  — plan and subscriptions (USER#<email> / PLAN, SUB#…) read + write
//   trades   — the engine's container (USER#<email> / TRADE#…)   READ ONLY: the portal never writes there
import { CosmosClient } from "@azure/cosmos";

/** Cosmos ids may not contain / \ ? # — exactly v4's Db.js encoding, so v4 can read what the portal writes. */
export const cosmosId = (sk) => String(sk).replace(/[%/\\?#]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);

const SYSTEM = new Set(["_rid", "_self", "_etag", "_attachments", "_ts", "_lsn"]);
/** Same as v4 CosmosDb.toDoc / fromDoc: an item's own `id` is kept as `__id`; Cosmos's id is the encoded sk. */
const toDoc = (item) => {
  const doc = {};
  for (const [k, v] of Object.entries(item)) if (v !== undefined) doc[k === "id" ? "__id" : k] = v;
  doc.id = cosmosId(item.sk);
  return doc;
};
const clean = (r) => {
  if (!r) return null;
  const item = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === "id" || SYSTEM.has(k)) continue;
    item[k === "__id" ? "id" : k] = v;
  }
  return item;
};

class CosmosTable {
  constructor(container, { readOnly = false } = {}) {
    this.c = container;
    this.readOnly = readOnly;
  }
  async get(pk, sk) {
    try {
      const { resource } = await this.c.item(cosmosId(sk), pk).read();
      return clean(resource);
    } catch (e) {
      if (e?.code === 404) return null;
      throw e;
    }
  }
  async put(item) {
    if (this.readOnly) throw new Error("This table is read-only for the portal.");
    await this.c.items.upsert(toDoc(item));
  }
  /** Create only if absent; false when it already exists (unique email on sign-up). */
  async create(item) {
    if (this.readOnly) throw new Error("This table is read-only for the portal.");
    try {
      await this.c.items.create(toDoc(item));
      return true;
    } catch (e) {
      if (e?.code === 409) return false;
      throw e;
    }
  }
  async delete(pk, sk) {
    if (this.readOnly) throw new Error("This table is read-only for the portal.");
    try {
      await this.c.item(cosmosId(sk), pk).delete();
    } catch (e) {
      if (e?.code !== 404) throw e;
    }
  }
  /** Items under pk whose sk starts with prefix (or is within between [lo, hi]); newest first with desc. */
  async query(pk, { prefix = "", between = null, desc = false, limit } = {}) {
    const where = ["c.pk = @pk"];
    const parameters = [{ name: "@pk", value: pk }];
    if (between) {
      where.push("c.sk >= @lo AND c.sk <= @hi");
      parameters.push({ name: "@lo", value: between[0] }, { name: "@hi", value: between[1] });
    } else if (prefix) {
      where.push("STARTSWITH(c.sk, @p)");
      parameters.push({ name: "@p", value: prefix });
    }
    const top = limit ? `TOP ${Number(limit)} ` : "";
    const spec = { query: `SELECT ${top}* FROM c WHERE ${where.join(" AND ")} ORDER BY c.sk ${desc ? "DESC" : "ASC"}`, parameters };
    const { resources } = await this.c.items.query(spec, { partitionKey: pk }).fetchAll();
    return resources.map(clean);
  }
}

/** In-memory table with the same interface (tests and local development). */
export class MemoryTable {
  constructor({ readOnly = false } = {}) {
    this.rows = new Map();
    this.readOnly = readOnly;
  }
  key(pk, sk) { return `${pk}\u0000${sk}`; }
  async get(pk, sk) { const r = this.rows.get(this.key(pk, sk)); return r ? structuredClone(r) : null; }
  async put(item) {
    if (this.readOnly) throw new Error("This table is read-only for the portal.");
    this.rows.set(this.key(item.pk, item.sk), structuredClone(item));
  }
  async create(item) {
    if (this.readOnly) throw new Error("This table is read-only for the portal.");
    if (this.rows.has(this.key(item.pk, item.sk))) return false;
    this.rows.set(this.key(item.pk, item.sk), structuredClone(item));
    return true;
  }
  async delete(pk, sk) { if (this.readOnly) throw new Error("This table is read-only for the portal."); this.rows.delete(this.key(pk, sk)); }
  async query(pk, { prefix = "", between = null, desc = false, limit } = {}) {
    let out = [...this.rows.values()].filter((r) => r.pk === pk);
    out = between ? out.filter((r) => r.sk >= between[0] && r.sk <= between[1]) : out.filter((r) => r.sk.startsWith(prefix));
    out.sort((a, b) => (a.sk < b.sk ? -1 : a.sk > b.sk ? 1 : 0));
    if (desc) out.reverse();
    return structuredClone(limit ? out.slice(0, limit) : out);
  }
  /** Test helper: seed rows even into a read-only table. */
  seed(item) { this.rows.set(this.key(item.pk, item.sk), structuredClone(item)); }
}

/**
 * Tables from config. COSMOS_ENDPOINT + COSMOS_KEY → Cosmos (fresh database for users / billing, the engine's
 * database for trades, opened read-only); otherwise in-memory (development).
 */
export function openStore(cfg) {
  if (!cfg.cosmos.endpoint || !cfg.cosmos.key) {
    return { kind: "memory", users: new MemoryTable(), billing: new MemoryTable(), trades: new MemoryTable({ readOnly: true }) };
  }
  const client = new CosmosClient({ endpoint: cfg.cosmos.endpoint, key: cfg.cosmos.key });
  const portal = client.database(cfg.cosmos.database);
  const engine = client.database(cfg.cosmos.engineDatabase);
  return {
    kind: "cosmos",
    users: new CosmosTable(portal.container(cfg.cosmos.usersContainer)),
    billing: new CosmosTable(portal.container(cfg.cosmos.billingContainer)),
    trades: new CosmosTable(engine.container(cfg.cosmos.engineContainer), { readOnly: true }),
  };
}
