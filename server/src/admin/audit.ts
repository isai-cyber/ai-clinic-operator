import { pool } from '../db/pool.js';

export async function audit(adminId: string, action: string, targetType: string, targetId: string | null, details: object = {}) {
  await pool.query(
    'INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
    [adminId, action, targetType, targetId, JSON.stringify(details)]
  );
}
