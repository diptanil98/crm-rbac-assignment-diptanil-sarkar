import express from 'express';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { mongoAuthRepository } from './modules/auth/auth.repository.js';
import { env } from './config/env.js';
import { createPermissionService } from './modules/permissions/permission.service.js';
import { mongoPermissionRepository } from './modules/permissions/permission.repository.js';
import { createRbacRouter } from './modules/permissions/permission.routes.js';
import { mongoLeadRepository } from './modules/leads/lead.repository.js';
import { createLeadService } from './modules/leads/lead.service.js';
import { createLeadRouter } from './modules/leads/lead.routes.js';

export const app = express();

app.disable('x-powered-by');
app.use(express.json());

const authService = createAuthService(mongoAuthRepository, env.JWT_SECRET);
const permissionService = createPermissionService(mongoPermissionRepository);
app.use('/api/auth', createAuthRouter(authService, (context) => permissionService.loadPermissions(context)));
app.use('/api', createRbacRouter(permissionService, authService));
app.use('/api/leads', createLeadRouter(createLeadService(mongoLeadRepository), authService, (context) => permissionService.loadPermissions(context)));

app.get('/api/health', (_request, response) => {
  response.status(200).json({ success: true, data: { status: 'ok' } });
});

app.use(notFoundHandler);
app.use(errorHandler);
