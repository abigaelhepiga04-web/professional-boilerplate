import { AppDataSource } from '../config/data-source';
import { User, UserRole } from '../entities/User';
import { NotFoundError, ConflictError, UnauthorizedError } from '../utils/errors';
import bcrypt from 'bcrypt';
import { createLogger } from '../utils/logger';

const logger = createLogger('UserService');
const userRepository = AppDataSource.getRepository(User);

interface FindAllOptions {
  page: number;
  limit: number;
  sort: string;
  order: 'ASC' | 'DESC';
}

export class UserService {
  static async findAll(options: FindAllOptions): Promise<[User[], number]> {
    const { page, limit, sort, order } = options;
    const skip = (page - 1) * limit;

    return userRepository.findAndCount({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        isVerified: true,
        age: true,
        createdAt: true,
        updatedAt: true,
      },
      order: { [sort as keyof User]: order },
      skip,
      take: limit,
    });
  }

  static async findById(id: number): Promise<User> {
    const user = await userRepository.findOne({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        isVerified: true,
        age: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User', id);
    }

    return user;
  }

  static async create(data: {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
    age?: number;
  }): Promise<User> {
    const normalizedEmail = data.email.trim().toLowerCase();

    const existing = await userRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw new ConflictError('A user with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    const user = userRepository.create({
      name: data.name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: data.role ?? 'USER',
      age: data.age ?? null,
      isActive: true,
      isVerified: true,
      verificationToken: null,
      verificationTokenExpiry: null,
    });

    const savedUser = await userRepository.save(user);
    delete (savedUser as { password?: string }).password;

    return savedUser;
  }

  static async update(id: number, data: Partial<User>): Promise<User> {
    const user = await userRepository.findOne({ where: { id } });

    if (!user) {
      throw new NotFoundError('User', id);
    }

    if (data.email && data.email !== user.email) {
      const normalizedEmail = data.email.trim().toLowerCase();
      const existing = await userRepository.findOne({
        where: { email: normalizedEmail },
      });

      if (existing) {
        throw new ConflictError('A user with this email already exists');
      }

      data.email = normalizedEmail;
    }

    Object.assign(user, data);

    return userRepository.save(user);
  }

  static async delete(id: number): Promise<void> {
    const user = await userRepository.findOne({ where: { id } });

    if (!user) {
      throw new NotFoundError('User', id);
    }

    await userRepository.remove(user);
  }
}

export class AdminUserExtensionService {
  static async updateRole(
    actorUserId: number,
    targetUserId: number,
    nextRole: UserRole
  ) {
    if (nextRole !== 'USER' && nextRole !== 'ADMIN') {
      throw new Error('Invalid role specified');
    }

    if (actorUserId === targetUserId) {
      throw new UnauthorizedError('You cannot change your own role');
    }

    const user = await userRepository.findOne({ where: { id: targetUserId } });
    if (!user) {
      throw new NotFoundError('User', targetUserId);
    }

    user.role = nextRole;
    await userRepository.save(user);

    logger.info('Updated user role', {
      targetUserId,
      nextRole,
      actorUserId,
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      isVerified: user.isVerified,
      age: user.age,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  static async updateStatus(
    actorUserId: number,
    targetUserId: number,
    isActive: boolean
  ) {
    if (actorUserId === targetUserId) {
      throw new UnauthorizedError('You cannot disable your own account');
    }

    const user = await userRepository.findOne({ where: { id: targetUserId } });
    if (!user) {
      throw new NotFoundError('User', targetUserId);
    }

    if (!isActive && user.role === 'ADMIN') {
      throw new UnauthorizedError(
        'Protected admin account. Demote to User before disabling.'
      );
    }

    // Only updates user.isActive; tasks remain untouched
    user.isActive = Boolean(isActive);
    await userRepository.save(user);

    logger.info('Updated user active status', {
      targetUserId,
      isActive: user.isActive,
      actorUserId,
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      isVerified: user.isVerified,
      age: user.age,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}