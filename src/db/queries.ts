import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  alerts,
  notifications,
  savedScans,
  subscriptions,
  tradingJournals,
  users,
  watchlists,
} from './schema.ts';
import { ADMIN_EMAILS } from '../middleware/auth.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error (${context}):`, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const normalizedEmail = email.toLowerCase();
    const role = ADMIN_EMAILS.has(normalizedEmail) ? 'admin' : 'user';
    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName || normalizedEmail.split('@')[0] || 'Trader',
        role,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          role,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = result[0];
    // Ensure a subscription record exists for this user
    await db
      .insert(subscriptions)
      .values({
        userId: user.id,
        plan: role === 'admin' ? 'premium' : 'free',
        billingCycle: 'monthly',
        status: 'active',
        amountInr: role === 'admin' ? 4999 : 0,
      })
      .onConflictDoNothing({ target: subscriptions.userId });

    return user;
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function updateUserPreferences(userId: number, displayName: string | undefined, preferencesJson: string) {
  try {
    const patch: Partial<typeof users.$inferInsert> = {
      preferencesJson,
      updatedAt: new Date(),
    };
    if (displayName && displayName.trim().length > 0) {
      patch.displayName = displayName.trim().slice(0, 80);
    }
    const result = await db.update(users).set(patch).where(eq(users.id, userId)).returning();
    return result[0];
  } catch (error) {
    wrapDbError('updateUserPreferences', error);
  }
}

export async function getWatchlistForUser(userId: number) {
  try {
    return await db
      .select()
      .from(watchlists)
      .where(eq(watchlists.userId, userId))
      .orderBy(desc(watchlists.createdAt));
  } catch (error) {
    wrapDbError('getWatchlistForUser', error);
  }
}

export async function addToWatchlist(userId: number, symbol: string, exchange = 'NSE', notes = '') {
  try {
    const cleanSymbol = symbol.trim().toUpperCase().slice(0, 24);
    const result = await db
      .insert(watchlists)
      .values({ userId, symbol: cleanSymbol, exchange: exchange.slice(0, 8), notes: notes.slice(0, 200) })
      .onConflictDoUpdate({
        target: [watchlists.userId, watchlists.symbol],
        set: { exchange: exchange.slice(0, 8), notes: notes.slice(0, 200) },
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('addToWatchlist', error);
  }
}

export async function removeFromWatchlist(userId: number, symbol: string) {
  try {
    const cleanSymbol = symbol.trim().toUpperCase();
    await db
      .delete(watchlists)
      .where(and(eq(watchlists.userId, userId), eq(watchlists.symbol, cleanSymbol)));
  } catch (error) {
    wrapDbError('removeFromWatchlist', error);
  }
}

export async function getAlertsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(alerts)
      .where(eq(alerts.userId, userId))
      .orderBy(desc(alerts.createdAt));
  } catch (error) {
    wrapDbError('getAlertsForUser', error);
  }
}

export async function createAlert(
  userId: number,
  input: {
    symbol: string;
    conditionType: string;
    threshold: number;
    timeframe: string;
    channel: string;
    note?: string;
  },
) {
  try {
    const result = await db
      .insert(alerts)
      .values({
        userId,
        symbol: input.symbol.trim().toUpperCase().slice(0, 24),
        conditionType: input.conditionType.slice(0, 32),
        threshold: input.threshold,
        timeframe: input.timeframe.slice(0, 12),
        channel: input.channel.slice(0, 24),
        note: (input.note ?? '').slice(0, 200),
        active: true,
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('createAlert', error);
  }
}

export async function toggleAlertActive(userId: number, alertId: number, active: boolean) {
  try {
    const result = await db
      .update(alerts)
      .set({ active })
      .where(and(eq(alerts.id, alertId), eq(alerts.userId, userId)))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    wrapDbError('toggleAlertActive', error);
  }
}

export async function deleteAlert(userId: number, alertId: number) {
  try {
    await db.delete(alerts).where(and(eq(alerts.id, alertId), eq(alerts.userId, userId)));
  } catch (error) {
    wrapDbError('deleteAlert', error);
  }
}

export async function getJournalEntriesForUser(userId: number) {
  try {
    return await db
      .select()
      .from(tradingJournals)
      .where(eq(tradingJournals.userId, userId))
      .orderBy(desc(tradingJournals.createdAt));
  } catch (error) {
    wrapDbError('getJournalEntriesForUser', error);
  }
}

export async function createJournalEntry(
  userId: number,
  input: {
    symbol: string;
    direction: 'LONG' | 'SHORT';
    entryPrice: number;
    exitPrice: number | null;
    stopLoss: number;
    targetPrice: number;
    quantity: number;
    strategy: string;
    notes: string;
    status: 'OPEN' | 'CLOSED';
    tradeDate: string;
  },
) {
  try {
    const pnl =
      input.exitPrice !== null
        ? (input.direction === 'LONG'
            ? input.exitPrice - input.entryPrice
            : input.entryPrice - input.exitPrice) * input.quantity
        : 0;

    const result = await db
      .insert(tradingJournals)
      .values({
        userId,
        symbol: input.symbol.trim().toUpperCase().slice(0, 24),
        direction: input.direction,
        entryPrice: input.entryPrice,
        exitPrice: input.exitPrice,
        stopLoss: input.stopLoss,
        targetPrice: input.targetPrice,
        quantity: input.quantity,
        strategy: input.strategy.slice(0, 80),
        notes: input.notes.slice(0, 500),
        pnl: Number(pnl.toFixed(2)),
        status: input.status,
        tradeDate: input.tradeDate.slice(0, 20),
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('createJournalEntry', error);
  }
}

export async function deleteJournalEntry(userId: number, entryId: number) {
  try {
    await db
      .delete(tradingJournals)
      .where(and(eq(tradingJournals.id, entryId), eq(tradingJournals.userId, userId)));
  } catch (error) {
    wrapDbError('deleteJournalEntry', error);
  }
}

export async function getSavedScansForUser(userId: number) {
  try {
    return await db
      .select()
      .from(savedScans)
      .where(eq(savedScans.userId, userId))
      .orderBy(desc(savedScans.createdAt));
  } catch (error) {
    wrapDbError('getSavedScansForUser', error);
  }
}

export async function createSavedScan(
  userId: number,
  name: string,
  scannerType: string,
  filtersJson: string,
) {
  try {
    const result = await db
      .insert(savedScans)
      .values({
        userId,
        name: name.trim().slice(0, 80),
        scannerType: scannerType.slice(0, 40),
        filtersJson: filtersJson.slice(0, 2000),
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('createSavedScan', error);
  }
}

export async function deleteSavedScan(userId: number, scanId: number) {
  try {
    await db
      .delete(savedScans)
      .where(and(eq(savedScans.id, scanId), eq(savedScans.userId, userId)));
  } catch (error) {
    wrapDbError('deleteSavedScan', error);
  }
}

export async function getSubscriptionForUser(userId: number) {
  try {
    const rows = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('getSubscriptionForUser', error);
  }
}

export async function updateSubscription(
  userId: number,
  plan: string,
  billingCycle: string,
  amountInr: number,
) {
  try {
    const renewal = new Date();
    renewal.setDate(renewal.getDate() + (billingCycle === 'annual' ? 365 : 30));
    const renewalDate = renewal.toISOString().slice(0, 10);

    const result = await db
      .insert(subscriptions)
      .values({
        userId,
        plan,
        billingCycle,
        status: 'sandbox_trial',
        amountInr,
        renewalDate,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          plan,
          billingCycle,
          status: plan === 'free' ? 'active' : 'sandbox_trial',
          amountInr,
          renewalDate,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db.update(users).set({ plan, updatedAt: new Date() }).where(eq(users.id, userId));
    return result[0];
  } catch (error) {
    wrapDbError('updateSubscription', error);
  }
}

export async function getNotificationsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  } catch (error) {
    wrapDbError('getNotificationsForUser', error);
  }
}

export async function markAllNotificationsRead(userId: number) {
  try {
    await db.update(notifications).set({ read: true }).where(eq(notifications.userId, userId));
  } catch (error) {
    wrapDbError('markAllNotificationsRead', error);
  }
}

export async function listAllUsersAdmin() {
  try {
    return await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        plan: users.plan,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(100);
  } catch (error) {
    wrapDbError('listAllUsersAdmin', error);
  }
}

export async function updateUserRoleOrPlanAdmin(targetUserId: number, role?: string, plan?: string) {
  try {
    const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (role === 'user' || role === 'admin') patch.role = role;
    if (plan === 'free' || plan === 'basic' || plan === 'pro' || plan === 'premium') patch.plan = plan;
    const result = await db.update(users).set(patch).where(eq(users.id, targetUserId)).returning();
    return result[0] ?? null;
  } catch (error) {
    wrapDbError('updateUserRoleOrPlanAdmin', error);
  }
}
