import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Trader'),
  role: text('role').notNull().default('user'), // 'user' | 'admin'
  plan: text('plan').notNull().default('pro'), // 'free' | 'basic' | 'pro' | 'premium'
  preferencesJson: text('preferences_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const watchlists = pgTable(
  'watchlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('watchlists_user_symbol_idx').on(table.userId, table.symbol),
  ],
);

export const alerts = pgTable(
  'alerts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    conditionType: text('condition_type').notNull(), // PRICE_ABOVE | PRICE_BELOW | PCT_MOVE | VOLUME_SPIKE | ORDER_BLOCK | LIQUIDITY_SWEEP | OI_CHANGE
    threshold: doublePrecision('threshold').notNull(),
    timeframe: text('timeframe').notNull().default('15m'),
    channel: text('channel').notNull().default('IN_APP'),
    active: boolean('active').notNull().default(true),
    note: text('note').notNull().default(''),
    triggeredAt: timestamp('triggered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('alerts_user_idx').on(table.userId)],
);

export const tradingJournals = pgTable(
  'trading_journals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    direction: text('direction').notNull(), // LONG | SHORT
    entryPrice: doublePrecision('entry_price').notNull(),
    exitPrice: doublePrecision('exit_price'),
    stopLoss: doublePrecision('stop_loss').notNull(),
    targetPrice: doublePrecision('target_price').notNull(),
    quantity: integer('quantity').notNull(),
    strategy: text('strategy').notNull().default('Order Block Retest'),
    notes: text('notes').notNull().default(''),
    pnl: doublePrecision('pnl').notNull().default(0),
    status: text('status').notNull().default('CLOSED'), // OPEN | CLOSED
    tradeDate: text('trade_date').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('journals_user_idx').on(table.userId)],
);

export const savedScans = pgTable(
  'saved_scans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    scannerType: text('scanner_type').notNull(),
    filtersJson: text('filters_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('saved_scans_user_idx').on(table.userId)],
);

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  plan: text('plan').notNull().default('free'), // free | basic | pro | premium
  billingCycle: text('billing_cycle').notNull().default('monthly'), // monthly | annual
  status: text('status').notNull().default('active'), // active | sandbox_trial | canceled
  amountInr: integer('amount_inr').notNull().default(0),
  renewalDate: text('renewal_date').notNull().default('2027-01-12'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    severity: text('severity').notNull().default('info'), // info | bullish | bearish | warning
    symbol: text('symbol'),
    read: boolean('read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)],
);

export const usersRelations = relations(users, ({ many, one }) => ({
  watchlists: many(watchlists),
  alerts: many(alerts),
  tradingJournals: many(tradingJournals),
  savedScans: many(savedScans),
  subscription: one(subscriptions),
  notifications: many(notifications),
}));

export const watchlistsRelations = relations(watchlists, ({ one }) => ({
  user: one(users, { fields: [watchlists.userId], references: [users.id] }),
}));

export const alertsRelations = relations(alerts, ({ one }) => ({
  user: one(users, { fields: [alerts.userId], references: [users.id] }),
}));

export const tradingJournalsRelations = relations(tradingJournals, ({ one }) => ({
  user: one(users, { fields: [tradingJournals.userId], references: [users.id] }),
}));

export const savedScansRelations = relations(savedScans, ({ one }) => ({
  user: one(users, { fields: [savedScans.userId], references: [users.id] }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(users, { fields: [subscriptions.userId], references: [users.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));
