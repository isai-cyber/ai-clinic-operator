import { Router } from 'express';
import { requireSuperAdmin } from '../middleware/auth.js';
import type { AdminModule } from './types.js';
import { overviewModule } from './modules/overview.js';
import { organizationsModule } from './modules/organizations.js';
import { usersModule } from './modules/users.js';
import { revenueModule } from './modules/revenue.js';
import { auditModule } from './modules/audit.js';

/**
 * Registro de módulos del panel de súper administrador.
 * Para agregar uno: crea admin/modules/<id>.ts exportando un AdminModule y añádelo aquí.
 * Con ADMIN_MODULES=overview,users (por ejemplo) se habilita sólo un subconjunto.
 */
const ALL_MODULES: AdminModule[] = [overviewModule, organizationsModule, usersModule, revenueModule, auditModule];

function enabledModules() {
  const allow = (process.env.ADMIN_MODULES || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return allow.length ? ALL_MODULES.filter((m) => allow.includes(m.id)) : ALL_MODULES;
}

export const adminRouter = Router();
adminRouter.use(requireSuperAdmin);

adminRouter.get('/modules', (_req, res) => {
  res.json(enabledModules().map(({ id, name, description, icon }) => ({ id, name, description, icon })));
});

for (const module of enabledModules()) {
  adminRouter.use(`/${module.id}`, module.router);
}
