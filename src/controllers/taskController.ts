import { Request, Response, NextFunction } from 'express';
import { TaskService } from '../services/taskService';
import { UnauthorizedError } from '../utils/errors';

export class TaskController {
  static async list(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const tasks = await TaskService.listTasks(req.user, {
        status: req.query.status as string | undefined,
        priority: req.query.priority as string | undefined,
        userId: req.query.userId as string | undefined,
        search: req.query.search as string | undefined,
        accountState: req.query.accountState as string | undefined,
      });

      res.json(tasks);
    } catch (error) {
      next(error);
    }
  }

  
  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const created = await TaskService.createTask(req.user, req.body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const taskId = Number(req.params.id);
      const updated = await TaskService.updateTask(req.user, taskId, req.body);
      res.json(updated);
    } catch (error) {
      next(error);
    }
  }
}