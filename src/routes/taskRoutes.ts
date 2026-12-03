import { Router } from 'express';
import { TaskController } from '../controllers/taskController';
import { authMiddleware } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createTaskSchema,
  listTasksQuerySchema,
  taskIdParamSchema,
  updateTaskSchema,
} from '../dto/task.dto';

export const taskRoutes = Router();

taskRoutes.use(authMiddleware);
taskRoutes.get(
  '/',
  validate(listTasksQuerySchema, 'query'),
  TaskController.list
);

taskRoutes.post(
  '/',
  validate(createTaskSchema, 'body'),
  TaskController.create
);

taskRoutes.patch(
  '/:id',
  validate(taskIdParamSchema, 'params'),
  validate(updateTaskSchema, 'body'),
  TaskController.update
);