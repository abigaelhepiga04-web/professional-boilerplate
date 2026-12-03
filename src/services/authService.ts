import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { AppDataSource } from '../config/data-source';
import { User, UserRole } from '../entities/User';
import { UnauthorizedError } from '../utils/errors';
import { config } from '../config/env';
import { createLogger } from '../utils/logger';
import { ConflictError } from '../utils/errors';

const logger = createLogger('AuthService');
const userRepository = AppDataSource.getRepository(User);

interface LoginInput {
  email: string;
  password: string;
}

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  age?: number | null;
}

interface TokenPayload {
  userId: number;
  email: string;
  role: UserRole;
}

interface AuthResponse {
  token: string;
  user: {
    id: number;
    email: string;
    name: string;
    role: UserRole;
    age: number | null;
    createdAt: Date;
  };
}

export class AuthService {
  /**
   * First registered account becomes ADMIN; subsequent accounts become USER
   */
  static async resolveRegistrationRole(): Promise<UserRole> {
    const adminExists = await userRepository.exists({
      where: { role: 'ADMIN' },
    });
    return adminExists ? 'USER' : 'ADMIN';
  }

  static async register(input: RegisterInput) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const hashedPassword = await bcrypt.hash(input.password, 10);

    const saved = await AppDataSource.transaction(async (manager) => {
      const txUserRepo = manager.getRepository(User);

      const existing = await txUserRepo.findOne({
        where: { email: normalizedEmail },
      });
      if (existing) {
        throw new ConflictError('A user with this email already exists');
      }

      const adminExists = await txUserRepo.exists({
        where: { role: 'ADMIN' },
      });
      const role: UserRole = adminExists ? 'USER' : 'ADMIN';

      const user = txUserRepo.create({
        name: input.name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role,
        isActive: true,
        age: input.age ?? null,
      });

      return txUserRepo.save(user);
    });

    logger.info('User registered', { userId: saved.id, role: saved.role });

    return {
      id: saved.id,
      email: saved.email,
      name: saved.name,
      role: saved.role,
      age: saved.age,
      createdAt: saved.createdAt,
    };
  }

  static async login(input: LoginInput): Promise<AuthResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const { password } = input;

    const user = await userRepository.findOne({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        age: true,
        password: true,
        isActive: true,
        isVerified: true,
        createdAt: true,
      },
    });

    if (!user) {
      logger.warn('Login attempt with non-existent email', { email: normalizedEmail });
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isVerified) {
      logger.warn('Login attempt for unverified account', { email: normalizedEmail });
      throw new UnauthorizedError(
        'Please verify your email address before logging in. Check your inbox for the verification link.'
      );
    }

    if (!user.isActive) {
      logger.warn('Login attempt for inactive account', { email: normalizedEmail });
      throw new UnauthorizedError('Account is deactivated');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      logger.warn('Login attempt with wrong password', { email: normalizedEmail });
      throw new UnauthorizedError('Invalid email or password');
    }

    const tokenPayload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const token = jwt.sign(tokenPayload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    });

    logger.info('User logged in successfully', {
      userId: user.id,
      email: normalizedEmail,
      role: user.role,
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        age: user.age ?? null,
        createdAt: user.createdAt,
      },
    };
  }

  static async verifyToken(token: string): Promise<TokenPayload> {
    try {
      const decoded = jwt.verify(token, config.jwt.secret) as TokenPayload;
      return decoded;
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'TokenExpiredError') {
          throw new UnauthorizedError('Token has expired');
        }
        if (error.name === 'JsonWebTokenError') {
          throw new UnauthorizedError('Invalid token');
        }
      }
      throw new UnauthorizedError('Authentication failed');
    }
  }

  static async getUserFromToken(token: string): Promise<User> {
    const decoded = await this.verifyToken(token);

    const user = await userRepository.findOne({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        age: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('Account is deactivated');
    }

    return user;
  }
}