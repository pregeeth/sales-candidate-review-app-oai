import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { initializeAdmin } from './auth.ts'
import { defaultDbPath } from './store.ts'

async function readPassword() {
  if (!process.stdin.isTTY) {
    let pass = ''
    for await (const chunk of process.stdin.setEncoding('utf8')) pass += chunk
    return pass.replace(/\r?\n$/, '')
  }
  const silent = new Writable({
    write(_chunk, _encoding, complete) {
      complete()
    },
  })
  const input = createInterface({ input: process.stdin, output: silent, terminal: true })
  input.on('SIGINT', () => input.close())
  try {
    process.stderr.write('New administrator password (hidden)\n')
    const password = await input.question('')
    process.stderr.write('Repeat password (hidden)\n')
    if (password !== (await input.question(''))) throw new Error('Passwords do not match.')
    return password
  } finally {
    input.close()
  }
}

process.umask(0o077)
const [, , username, flag, ...extra] = process.argv
try {
  if (!username || username.startsWith('--') || (flag && flag !== '--reset-password') || extra.length) {
    throw new Error('Usage: npm run admin -- <username> [--reset-password]')
  }
  await initializeAdmin(defaultDbPath, username, await readPassword(), flag === '--reset-password')
  console.log(flag ? 'Password reset. Existing sessions revoked.' : 'Administrator created.')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Account update failed.')
  process.exitCode = 1
}
