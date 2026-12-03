import { Router } from 'express';
import type { AppDeps } from '../../app';
import { requireAuth, requireRole } from '../../middleware/auth';
import { createAdminBranchesRouter } from './branches';
import { createAdminCouponsRouter } from './coupons';
import { createAdminGenresRouter } from './genres';
import { createAdminHallsRouter } from './halls';
import { createAdminMoviesRouter } from './movies';
import { createAdminReportsRouter } from './reports';
import { createAdminScansRouter } from './scans';
import { createAdminSettingsRouter } from './settings';
import { createAdminShowtimesRouter } from './showtimes';
import { createAdminStaffRouter } from './staff';
import { createAdminUploadsRouter } from './uploads';

/** Everything under /v1/admin: authenticated admins only. */
export function createAdminRouter(deps: AppDeps): Router {
  const r = Router();
  r.use(requireAuth(deps), requireRole('admin'));
  r.use(createAdminBranchesRouter(deps));
  r.use(createAdminCouponsRouter(deps));
  r.use(createAdminGenresRouter(deps));
  r.use(createAdminHallsRouter(deps));
  r.use(createAdminMoviesRouter(deps));
  r.use(createAdminShowtimesRouter(deps));
  r.use(createAdminStaffRouter(deps));
  r.use(createAdminReportsRouter(deps));
  r.use(createAdminScansRouter(deps));
  r.use(createAdminSettingsRouter(deps));
  r.use(createAdminUploadsRouter(deps));
  return r;
}
