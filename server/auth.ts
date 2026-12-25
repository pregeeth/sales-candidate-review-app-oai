import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './store.ts'

const lifetime = 8 * 60 * 60 * 1000
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 ** 2 }, (err, key) => {
      if (err) reject(err)
      else resolve(key)
    })
  })
}

export async function initializeAdmin(dbPath: string, name: string, password: string, reset = false) {
  const username = name.trim().toLowerCase()
  if (!/^[a-z0-9._@+-]{1,100}$/.test(username)) {
    throw new Error('Use a username of up to 100 letters, digits or . _ @ + - characters.')
  }
  if (password.trim().length < 12 || password.length > 256) {
    throw new Error('Choose a password of 12 to 256 characters.')
  }
  const salt = randomBytes(16).toString('hex')
  const hash = 'scrypt-v1$' + salt + '$' + (await derive(password, salt)).toString('hex')
  const db = openDatabase(dbPath)
  try {
    db.exec('BEGIN IMMEDIATE')
    const exists = !!db.prepare('SELECT 1 FROM admins WHERE username = ?').get(username)
    if (exists && !reset) throw new Error('Username exists. Pass --reset-password to replace it.')
    if (!exists && reset) throw new Error('No such administrator.')
    if (reset) {
      db.prepare('UPDATE admins SET passwordHash = ? WHERE username = ?').run(hash, username)
      db.prepare('DELETE FROM sessions WHERE username = ?').run(username)
    } else {
      db.prepare('INSERT INTO admins (username, passwordHash) VALUES (?, ?)').run(username, hash)
    }
    db.exec('COMMIT')
  } finally {
    db.close()
  }
}

export async function login(db: DatabaseSync, name: string, password: string) {
  const username = name.trim().toLowerCase()
  const admin = db.prepare('SELECT passwordHash FROM admins WHERE username = ?').get(username)
  const [, salt, hash] = String(admin?.passwordHash || '').split('$')
  // Unknown accounts run the same expensive verification path.
  const key = await derive(password, salt || '0'.repeat(32))
  if (!timingSafeEqual(key, Buffer.from(hash || '0'.repeat(128), 'hex')) || !admin) return

  const token = randomBytes(32).toString('hex')
  db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
  // Password resets can race the asynchronous scrypt check.
  const result = db
    .prepare(
      `
    INSERT INTO sessions(digest, username, expires)
    SELECT ?, username, ? FROM admins WHERE username = ? AND passwordHash = ?
  `,
    )
    .run(digest(token), Date.now() + lifetime, username, String(admin.passwordHash))
  if (result.changes === 1) return { username, token, lifetime }
}

export function currentUser(db: DatabaseSync, token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null
  const row = db
    .prepare('SELECT username FROM sessions WHERE digest = ? AND expires > ?')
    .get(digest(token), Date.now())
  return row ? String(row.username) : null
}

export function endSession(db: DatabaseSync, token: string) {
  if (token) db.prepare('DELETE FROM sessions WHERE digest = ?').run(digest(token))
}
