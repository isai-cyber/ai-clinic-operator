import 'dotenv/config';
import { pool } from './pool.js';

/** Uso: npm run superadmin -- correo@dominio.com */
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error('Uso: npm run superadmin -- correo@dominio.com');
    process.exit(1);
  }
  const result = await pool.query('UPDATE users SET is_superadmin = true WHERE lower(email) = $1 RETURNING email', [email]);
  console.log(result.rows[0] ? `${result.rows[0].email} ahora es súper administrador.` : `No existe un usuario con ${email}. Regístralo primero.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
