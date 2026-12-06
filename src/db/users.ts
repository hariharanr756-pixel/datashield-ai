import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateFirebaseUser(
  uid: string,
  email: string,
  displayName?: string
) {
  try {
    const safeName = displayName?.trim() || email.split('@')[0] || 'Researcher';
    const result = await db
      .insert(users)
      .values({
        uid,
        email: email.toLowerCase(),
        displayName: safeName,
        role: 'researcher',
        organization: 'AI Security Research Lab',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email.toLowerCase(),
          displayName: safeName,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Failed to sync Firebase user:', error);
    throw new Error('Unable to synchronize user profile.', { cause: error });
  }
}

export async function findUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to find user by email:', error);
    throw new Error('Unable to query user account.', { cause: error });
  }
}

export async function findUserByUid(uid: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to find user by uid:', error);
    throw new Error('Unable to query user account.', { cause: error });
  }
}

export async function createLocalUser(params: {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  organization: string;
}) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email.toLowerCase(),
        displayName: params.displayName,
        passwordHash: params.passwordHash,
        organization: params.organization,
        role: 'researcher',
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to create local user:', error);
    throw new Error('Unable to create user account.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  updates: { displayName?: string; organization?: string }
) {
  try {
    const result = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('Failed to update user profile:', error);
    throw new Error('Unable to update user profile.', { cause: error });
  }
}
