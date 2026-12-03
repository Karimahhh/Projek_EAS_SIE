import { neon } from '@neondatabase/serverless'
import { randomBytes, scryptSync } from 'node:crypto'

export type DatabaseRow = Record<string, unknown>
export type SqlStatement = { text: string; values?: unknown[] }

type NeonClient = ReturnType<typeof neon>

const globalDatabase = globalThis as typeof globalThis & {
  neonClient?: NeonClient
  databaseReady?: Promise<void>
}

function getClient() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL belum dikonfigurasi.')
  globalDatabase.neonClient ??= neon(connectionString)
  return globalDatabase.neonClient
}

function postgresPlaceholders(text: string) {
  let index = 0
  return text.replace(/\?/g, () => `$${++index}`)
}

async function initialize() {
  const client = getClient()
  await client`CREATE TABLE IF NOT EXISTS rides (
    ride_id BIGSERIAL PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE,
    booking_date TEXT NOT NULL,
    booking_time TEXT,
    booking_status TEXT NOT NULL,
    customer_id TEXT,
    vehicle_type TEXT,
    pickup_location TEXT,
    drop_location TEXT,
    avg_vtat DOUBLE PRECISION,
    avg_ctat DOUBLE PRECISION,
    cancelled_by_customer INTEGER,
    cancel_customer_reason TEXT,
    cancelled_by_driver INTEGER,
    cancel_driver_reason TEXT,
    incomplete_rides INTEGER,
    incomplete_reason TEXT,
    booking_value DOUBLE PRECISION,
    ride_distance DOUBLE PRECISION,
    driver_rating DOUBLE PRECISION,
    customer_rating DOUBLE PRECISION,
    payment_method TEXT
  )`
  await client`CREATE INDEX IF NOT EXISTS rides_date_idx ON rides (booking_date)`
  await client`CREATE INDEX IF NOT EXISTS rides_customer_idx ON rides (customer_id)`
  await client`CREATE INDEX IF NOT EXISTS rides_dimensions_idx ON rides (booking_status, vehicle_type, payment_method)`
  await client`CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL
  )`
  await client`CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)`
  await client`CREATE TABLE IF NOT EXISTS dataset_imports (
    id BIGSERIAL PRIMARY KEY,
    source TEXT NOT NULL,
    row_count INTEGER NOT NULL,
    checksum TEXT NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`
  await client`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`

  const username = process.env.ADMIN_USERNAME || (process.env.NODE_ENV === 'production' ? '' : 'admin')
  const password = process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : 'admin123')
  if (!username || !password) {
    throw new Error('ADMIN_USERNAME dan ADMIN_PASSWORD wajib dikonfigurasi di production.')
  }
  const salt = randomBytes(16).toString('hex')
  const passwordHash = scryptSync(password, salt, 64).toString('hex')
  await client`
    INSERT INTO admins (id, username, salt, password_hash)
    VALUES (1, ${username}, ${salt}, ${passwordHash})
    ON CONFLICT (id) DO UPDATE SET
      username = EXCLUDED.username,
      salt = EXCLUDED.salt,
      password_hash = EXCLUDED.password_hash
  `
}

export function initializeDatabase() {
  globalDatabase.databaseReady ??= initialize().catch(error => {
    globalDatabase.databaseReady = undefined
    throw error
  })
  return globalDatabase.databaseReady
}

export async function query<T extends DatabaseRow = DatabaseRow>(text: string, values: unknown[] = []) {
  await initializeDatabase()
  return getClient().query(postgresPlaceholders(text), values) as Promise<T[]>
}

export async function transaction(statements: SqlStatement[]) {
  await initializeDatabase()
  const client = getClient()
  return client.transaction(
    statements.map(statement =>
      client.query(postgresPlaceholders(statement.text), statement.values ?? []),
    ),
  )
}
