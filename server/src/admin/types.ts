import type { Router } from 'express';

/**
 * Un módulo del panel de súper administrador. Cada módulo vive en su propio
 * archivo dentro de admin/modules, expone su router y se registra en admin/index.ts.
 * Se pueden habilitar sólo algunos con ADMIN_MODULES=overview,organizations,...
 */
export interface AdminModule {
  id: string;
  name: string;
  description: string;
  /** Nombre del icono lucide-react que usará el frontend. */
  icon: string;
  router: Router;
}
