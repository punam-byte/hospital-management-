import fs from 'node:fs';
import path from 'node:path';
import type { ActivityEvent, HospitalDatabase } from '../src/types';
import { createSeedDatabase } from './seedData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'hospital-db.json');
const TEMP_PATH = path.resolve(DATA_DIR, 'hospital-db.tmp.json');

let memoryDb: HospitalDatabase | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDatabase(): HospitalDatabase {
  if (memoryDb) {
    return memoryDb;
  }

  ensureDataDir();

  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as HospitalDatabase;
      if (
        Array.isArray(parsed.patients) &&
        Array.isArray(parsed.doctors) &&
        Array.isArray(parsed.appointments) &&
        Array.isArray(parsed.records) &&
        Array.isArray(parsed.invoices) &&
        Array.isArray(parsed.activities)
      ) {
        memoryDb = parsed;
        return memoryDb;
      }
    } catch (error) {
      console.error('Failed to read hospital database, re-seeding:', error);
    }
  }

  memoryDb = createSeedDatabase();
  saveDatabase(memoryDb);
  return memoryDb;
}

export function saveDatabase(db: HospitalDatabase): void {
  ensureDataDir();
  memoryDb = db;
  fs.writeFileSync(TEMP_PATH, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(TEMP_PATH, DB_PATH);
}

export function resetDatabase(): HospitalDatabase {
  const fresh = createSeedDatabase();
  saveDatabase(fresh);
  return fresh;
}

export function pushActivity(
  db: HospitalDatabase,
  type: ActivityEvent['type'],
  summary: string
): void {
  const entry: ActivityEvent = {
    id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type,
    summary: summary.slice(0, 220),
    timestamp: new Date().toISOString(),
  };
  db.activities.unshift(entry);
  if (db.activities.length > 40) {
    db.activities.length = 40;
  }
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
