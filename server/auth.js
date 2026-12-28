import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb), OPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_MS = 30 * 24 * 3600 * 1000;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `s1$${salt.toString('base64url')}$${(await scrypt(password.normalize('NFKC'), salt, 32, OPT)).toString('base64url')}`;
}
export async function checkPassword(password, stored) {
  const [, salt, hash] = stored.split('$'), want = Buffer.from(hash, 'base64url');
  return timingSafeEqual(want, await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64url'), 32, OPT));
}
export const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = t => createHash('sha256').update(t).digest('hex');
export const shareId = () => randomBytes(9).toString('base64url');

// Лічильник спроб у пам'яті: ковзне вікно на ключ
export class Limiter {
  constructor(max, windowMs) { this.max = max; this.ms = windowMs; this.hits = new Map(); }
  take(key, now = Date.now()) {
    if (this.hits.size > 10000) for (const [k, h] of this.hits) if (h.until <= now) this.hits.delete(k);
    const h = this.hits.get(key);
    if (!h || h.until <= now) { this.hits.set(key, { n: 1, until: now + this.ms }); return true; }
    return ++h.n <= this.max;
  }
}
