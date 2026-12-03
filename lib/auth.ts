import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { query } from './database'

export const SESSION_COOKIE = 'ncr_admin_session'
const SESSION_TTL_SECONDS = 60 * 60 * 8

type AdminRow = Record<string, unknown> & {
  username?: unknown
  salt?: unknown
  password_hash?: unknown
}

type SettingRow = Record<string, unknown> & { value?: unknown }

export async function verifyAdmin(username: string, password: string) {
  const [admin] = await query<AdminRow>(
    'SELECT username, salt, password_hash FROM admins WHERE id = ?',
    [1],
  )
  if (
    !admin ||
    admin.username !== username ||
    typeof admin.salt !== 'string' ||
    typeof admin.password_hash !== 'string'
  ) return false
  const actual = scryptSync(password, admin.salt, 64)
  const expected = Buffer.from(admin.password_hash, 'hex')
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

async function sessionSecret(createIfMissing: boolean): Promise<string | null> {
  const [setting] = await query<SettingRow>(
    'SELECT value FROM settings WHERE key = ?',
    ['session_secret'],
  )
  if (typeof setting?.value === 'string' && setting.value.length > 0) return setting.value
  if (!createIfMissing) return null

  await query(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING',
    ['session_secret', randomBytes(32).toString('hex')],
  )
  const [createdSetting] = await query<SettingRow>(
    'SELECT value FROM settings WHERE key = ?',
    ['session_secret'],
  )
  return typeof createdSetting?.value === 'string' && createdSetting.value.length > 0
    ? createdSetting.value
    : null
}

export async function createSessionToken() {
  const secret = await sessionSecret(true)
  if (!secret) throw new Error('Admin session secret is not configured.')
  const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  const nonce = randomBytes(16).toString('hex')
  const payload = `admin:${expires}:${nonce}`
  const signature = createHmac('sha256', secret).update(payload).digest('hex')
  return { token: `${payload}:${signature}`, maxAge: SESSION_TTL_SECONDS }
}

export async function hasAdminSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return false
  const [role, expiresText, nonce, signature, ...rest] = token.split(':')
  const expires = Number(expiresText)
  if (role !== 'admin' || !nonce || !signature || rest.length || !Number.isSafeInteger(expires) || expires <= Date.now() / 1000) {
    return false
  }
  const secret = await sessionSecret(false)
  if (!secret) return false
  const payload = `${role}:${expiresText}:${nonce}`
  const expected = createHmac('sha256', secret).update(payload).digest()
  let received: Buffer
  try {
    received = Buffer.from(signature, 'hex')
  } catch {
    return false
  }
  return expected.length === received.length && timingSafeEqual(expected, received)
}
