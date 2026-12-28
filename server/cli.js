// Службові команди: node server/cli.js backup <файл> | reset-password <логін> | users
import { randomBytes } from 'node:crypto';
import { config } from './config.js';
import { openDb } from './db.js';
import { hashPassword } from './auth.js';

const [cmd, arg] = process.argv.slice(2), db = openDb(config(process.env).dataDir);
if (cmd === 'backup' && arg) { db.prepare('VACUUM INTO ?').run(arg); console.log(arg); }
else if (cmd === 'reset-password' && arg) {
  const u = db.prepare('SELECT id, login FROM users WHERE login_key = ?').get(arg.normalize('NFKC').trim().toLowerCase());
  if (!u) { console.error('Такого користувача немає'); process.exitCode = 1; } else {
    const p = randomBytes(9).toString('base64url'); db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(await hashPassword(p), u.id); db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    console.log(`Новий пароль для ${u.login}: ${p}`);
  }
} else if (cmd === 'users') for (const u of db.prepare('SELECT login, created_at, (SELECT count(*) FROM projects p WHERE p.user_id = users.id) AS n FROM users ORDER BY id').all()) console.log(`${u.login}\t${new Date(u.created_at).toISOString().slice(0, 10)}\tсхем: ${u.n}`);
else { console.error('Команди: backup <файл>, reset-password <логін>, users'); process.exitCode = 1; }
db.close();
