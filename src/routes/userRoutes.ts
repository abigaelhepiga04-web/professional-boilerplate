import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { validate } from '../middleware/validate';
import {
  createUserSchema,
  updateUserSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  idParamSchema,
  paginationQuerySchema,
} from '../dto/user.dto';
import { asyncHandler } from '../utils/asyncHandler';
import { authMiddleware, adminMiddleware } from '../middleware/auth';

export const userRoutes = Router();

userRoutes.get(
  '/',
  authMiddleware,
  adminMiddleware,
  validate(paginationQuerySchema, 'query'),
  asyncHandler(UserController.getAll)
);

userRoutes.get(
  '/:id',
  authMiddleware,
  validate(idParamSchema, 'params'),
  asyncHandler(UserController.getById)
);

userRoutes.post(
  '/',
  validate(createUserSchema),
  asyncHandler(UserController.create)
);

userRoutes.put(
  '/:id',
  authMiddleware,
  validate(idParamSchema, 'params'),
  validate(updateUserSchema),
  asyncHandler(UserController.update)
);

userRoutes.patch(
  '/:id/role',
  authMiddleware,
  adminMiddleware,
  validate(idParamSchema, 'params'),
  validate(updateUserRoleSchema),
  asyncHandler(UserController.updateRole)
);

userRoutes.patch(
  '/:id/status',
  authMiddleware,
  adminMiddleware,
  validate(idParamSchema, 'params'),
  validate(updateUserStatusSchema),
  asyncHandler(UserController.updateStatus)
);

userRoutes.delete(
  '/:id',
  authMiddleware,
  adminMiddleware,
  validate(idParamSchema, 'params'),
  asyncHandler(UserController.delete)
);