import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { demoLeads, type Lead } from "@signalroute/core";

const configured = process.env.SIGNALROUTE_DB || "./data/signalroute.db";
const dbPath = configured === ":memory:" ? ":memory:" : resolve(configured);
if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

const upsert = db.prepare(`
  INSERT INTO leads (id, payload, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at
`);
const selectAll = db.prepare("SELECT payload FROM leads ORDER BY updated_at DESC");
const selectOne = db.prepare("SELECT payload FROM leads WHERE id = ?");
const clear = db.prepare("DELETE FROM leads");

function rowToLead(row: unknown): Lead | undefined {
  if (!row || typeof row !== "object" || !("payload" in row)) return undefined;
  return JSON.parse(String((row as { payload: unknown }).payload)) as Lead;
}

export function saveLead(lead: Lead): Lead {
  upsert.run(lead.id, JSON.stringify(lead), new Date().toISOString());
  return lead;
}

export function getLead(id: string): Lead | undefined {
  return rowToLead(selectOne.get(id));
}

export function listLeads(): Lead[] {
  return selectAll.all().map(rowToLead).filter((lead): lead is Lead => Boolean(lead));
}

export function resetLeads(): Lead[] {
  clear.run();
  for (const lead of demoLeads) saveLead(structuredClone(lead));
  return listLeads();
}

if (listLeads().length === 0) resetLeads();

export const storageInfo = { engine: "SQLite", path: dbPath };
