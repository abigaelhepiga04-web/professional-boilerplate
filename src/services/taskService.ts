import { AppDataSource } from '../config/data-source';
import { Task, TaskPriority, TaskStatus } from '../entities/Task';
import { User, UserRole } from '../entities/User';
import { createLogger } from '../utils/logger';
import { UnauthorizedError } from '../utils/errors';

const logger = createLogger('TaskService');
const taskRepository = AppDataSource.getRepository(Task);
const userRepository = AppDataSource.getRepository(User);

const VALID_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];
const VALID_STATUSES: TaskStatus[] = ['pending', 'done'];

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  dueDate?: string | null;
  assigneeId?: number | null;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  dueDate?: string | null;
  userId?: number | null;
  isDisabled?: boolean;
}

export interface ListTasksQuery {
  status?: string;
  priority?: string;
  userId?: string | number;
  search?: string;
  accountState?: string;
}

export class TaskService {
  static async listTasks(
    actor: { userId: number; role: UserRole },
    query: ListTasksQuery
  ) {
    const qb = taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.user', 'user')
      .select([
        'task.id',
        'task.title',
        'task.description',
        'task.priority',
        'task.status',
        'task.isDisabled',
        'task.dueDate',
        'task.userId',
        'task.createdAt',
        'task.updatedAt',
        'user.id',
        'user.name',
        'user.email',
        'user.role',
        'user.isActive',
      ])
      .orderBy('task.createdAt', 'DESC');

    if (actor.role !== 'ADMIN') {
      qb.where('task.userId = :ownerId', { ownerId: actor.userId });
    } else {
      if (query.userId && String(query.userId) !== 'all') {
        qb.andWhere('task.userId = :filterUserId', {
          filterUserId: Number(query.userId),
        });
      }

      if (query.accountState === 'active') {
        qb.andWhere('user.isActive = :isActive', { isActive: true });
      } else if (query.accountState === 'disabled') {
        qb.andWhere('user.isActive = :isActive', { isActive: false });
      }
    }

    if (query.status && query.status !== 'all') {
      if (query.status === 'disabled') {
        qb.andWhere('task.isDisabled = :isDisabled', { isDisabled: true });
      } else if (VALID_STATUSES.includes(query.status as TaskStatus)) {
        qb.andWhere('task.status = :status', { status: query.status });
      }
    }

    if (query.priority && query.priority !== 'all') {
      qb.andWhere('task.priority = :priority', { priority: query.priority });
    }

    if (query.search && query.search.trim()) {
      const term = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(task.title) LIKE :term OR LOWER(COALESCE(task.description, '')) LIKE :term)",
        { term }
      );
    }

    return qb.getMany();
  }

  static async createTask(
    actor: { userId: number; role: UserRole },
    input: CreateTaskInput
  ) {
    const title = input.title?.trim();
    if (!title) {
      throw new Error('Task title is required');
    }

    const priority: TaskPriority =
      input.priority && VALID_PRIORITIES.includes(input.priority)
        ? input.priority
        : 'medium';

    const status: TaskStatus =
      input.status && VALID_STATUSES.includes(input.status)
        ? input.status
        : 'pending';

    let ownerId = actor.userId;
    if (input.assigneeId !== undefined && input.assigneeId !== null) {
      if (actor.role !== 'ADMIN') {
        throw new UnauthorizedError('Only admins can assign tasks to other users');
      }

      const targetUser = await userRepository.findOne({
        where: { id: Number(input.assigneeId) },
      });
      if (!targetUser) {
        throw new Error('Assigned user not found');
      }
      ownerId = targetUser.id;
    }

    const task = taskRepository.create({
      title,
      description: input.description?.trim() ? input.description.trim() : null,
      priority,
      status,
      isDisabled: false,
      dueDate: input.dueDate || null,
      userId: ownerId,
    });

    const saved = await taskRepository.save(task);
    logger.info('Task created', { taskId: saved.id, userId: saved.userId });

    return taskRepository.findOne({
      where: { id: saved.id },
      relations: { user: true },
    });
  }

  static async updateTask(
    actor: { userId: number; role: UserRole },
    taskId: number,
    input: UpdateTaskInput
  ) {
    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: { user: true },
    });

    if (!task) {
      throw new Error('Task not found');
    }

    const isOwner = task.userId === actor.userId;
    const isAdmin = actor.role === 'ADMIN';

    if (!isOwner && !isAdmin) {
      throw new UnauthorizedError('You are not allowed to update this task');
    }

    if (task.isDisabled && !isAdmin) {
      throw new UnauthorizedError('This task has been disabled by an administrator');
    }

    if (input.title !== undefined) {
      const trimmed = input.title.trim();
      if (!trimmed) {
        throw new Error('Task title cannot be empty');
      }
      task.title = trimmed;
    }

    if (input.description !== undefined) {
      task.description = input.description?.trim()
        ? input.description.trim()
        : null;
    }

    if (input.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(input.priority)) {
        throw new Error('Invalid priority value');
      }
      task.priority = input.priority;
    }

    if (input.status !== undefined) {
      if (!VALID_STATUSES.includes(input.status)) {
        throw new Error('Invalid status value');
      }
      task.status = input.status;
    }

    if (input.dueDate !== undefined) {
      task.dueDate = input.dueDate || null;
    }

    if (input.userId !== undefined) {
      if (!isAdmin) {
        throw new UnauthorizedError('Only admins can reassign tasks to another user');
      }
      if (input.userId === null) {
        throw new Error('Assigned user is required');
      }

      const targetUser = await userRepository.findOne({
        where: { id: Number(input.userId) },
      });
      if (!targetUser) {
        throw new Error('Assigned user not found');
      }

      task.userId = targetUser.id;
      task.user = targetUser;
    }

    if (input.isDisabled !== undefined) {
      if (!isAdmin) {
        throw new UnauthorizedError('Only admins can disable or enable tasks');
      }
      task.isDisabled = Boolean(input.isDisabled);
    }

    await taskRepository.save(task);
    logger.info('Task updated', { taskId: task.id, updatedBy: actor.userId });

    return taskRepository.findOne({
      where: { id: task.id },
      relations: { user: true },
    });
  }
}