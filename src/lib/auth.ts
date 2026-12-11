import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextRequest } from 'next/server';
import { prisma } from './prisma';

const SALT_ROUNDS = 10;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(
  plainPassword: string,
  hashedPassword: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, hashedPassword);
}

const JWT_EXPIRES_IN = '7d';

// In production the secret must come from the environment; a known fallback there
// would let anyone forge tokens. Dev/test keeps a fallback so `npm run dev` works.
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set in production');
    }
    return 'dev-only-insecure-jwt-secret';
  }
  return secret;
}

export interface JwtPayload {
  id: string;
  email: string;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, getJwtSecret()) as JwtPayload;
  } catch (error) {
    return null;
  }
}

/**
 * Resolve the authenticated user from a Bearer header or httpOnly token cookie.
 * Returns null when the caller is not authenticated.
 */
export async function getAuthenticatedUser(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  let token: string | null = null;

  if (authorization && authorization.startsWith('Bearer ')) {
    token = authorization.split(' ')[1];
  } else {
    token = request.cookies.get('token')?.value || null;
  }

  if (!token) {
    return null;
  }

  const payload = verifyToken(token);
  if (!payload) {
    return null;
  }

  return prisma.user.findUnique({ where: { id: payload.id } });
}