import type { User } from '@/types';

/** Where each role starts after signing in. */
export function roleHome(user: Pick<User, 'role'>): string {
  switch (user.role) {
    case 'admin':
      return '/admin';
    case 'staff':
      return '/staff';
    case 'teacher':
      return '/teacher';
    default:
      return '/opportunities';
  }
}
