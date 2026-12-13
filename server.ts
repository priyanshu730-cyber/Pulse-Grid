import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { marketProvider } from './src/server/marketProvider.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addToWatchlist,
  createAlert,
  createJournalEntry,
  createSavedScan,
  deleteAlert,
  deleteJournalEntry,
  deleteSavedScan,
  getAlertsForUser,
  getJournalEntriesForUser,
  getNotificationsForUser,
  getOrCreateUser,
  getSavedScansForUser,
  getSubscriptionForUser,
  getWatchlistForUser,
  listAllUsersAdmin,
  markAllNotificationsRead,
  removeFromWatchlist,
  toggleAlertActive,
  updateSubscription,
  updateUserPreferences,
  updateUserRoleOrPlanAdmin,
} from './src/db/queries.ts';
import { DEFAULT_OB_CONFIG } from './src/engine/marketMath.ts';
import type { Exchange, OrderBlockConfig, Timeframe } from './src/engine/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_TIMEFRAMES = new Set<Timeframe>(['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1D']);
const PLAN_PRICING_INR: Record<string, { monthly: number; annual: number }> = {
  free: { monthly: 0, annual: 0 },
  basic: { monthly: 999, annual: 9590 },
  pro: { monthly: 2499, annual: 23990 },
  premium: { monthly: 4999, annual: 47990 },
};

// Lightweight per-IP rate limiter for API routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMin = 180) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    bucket.count++;
    if (bucket.count > maxPerMin) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment.' });
      return;
    }
    next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Safe security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', rateLimit(240));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  interface ClientMeta {
    ws: WebSocket;
    exchange: Exchange;
    alive: boolean;
  }
  const clients = new Set<ClientMeta>();

  marketProvider.start();

  wss.on('connection', (ws) => {
    const meta: ClientMeta = { ws, exchange: 'NSE', alive: true };
    clients.add(meta);

    ws.on('pong', () => {
      meta.alive = true;
    });

    // Send immediate initial full snapshot
    const initial = marketProvider.getSnapshot(meta.exchange, clients.size);
    ws.send(JSON.stringify({ type: 'snapshot', payload: initial }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        } else if (msg?.type === 'subscribe' && (msg.exchange === 'NSE' || msg.exchange === 'BSE')) {
          meta.exchange = msg.exchange;
          ws.send(
            JSON.stringify({
              type: 'snapshot',
              payload: marketProvider.getSnapshot(meta.exchange, clients.size),
            }),
          );
        } else if (msg?.type === 'pause') {
          marketProvider.setPaused(Boolean(msg.paused));
          const updated = marketProvider.getSnapshot(meta.exchange, clients.size);
          for (const c of clients) {
            if (c.ws.readyState === WebSocket.OPEN) {
              c.ws.send(JSON.stringify({ type: 'snapshot', payload: updated, paused: marketProvider.isPaused() }));
            }
          }
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
    });
  });

  // WebSocket heartbeat monitor
  const heartbeatInterval = setInterval(() => {
    for (const c of clients) {
      if (!c.alive) {
        c.ws.terminate();
        clients.delete(c);
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }, 25000);

  // Broadcast real-time ticks from provider to all connected WebSocket clients
  marketProvider.subscribe(() => {
    if (clients.size === 0) return;
    const nsePayload = JSON.stringify({
      type: 'tick',
      payload: marketProvider.getSnapshot('NSE', clients.size),
      paused: marketProvider.isPaused(),
    });
    let bsePayload: string | null = null;
    for (const c of clients) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      if (c.exchange === 'BSE') {
        if (!bsePayload) {
          bsePayload = JSON.stringify({
            type: 'tick',
            payload: marketProvider.getSnapshot('BSE', clients.size),
            paused: marketProvider.isPaused(),
          });
        }
        c.ws.send(bsePayload);
      } else {
        c.ws.send(nsePayload);
      }
    }
  });

  // =========================================================================
  // MARKET DATA API ROUTES (Publicly readable DEMO/DELAYED feed)
  // =========================================================================

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, feed: marketProvider.getHealth(clients.size) });
  });

  app.get('/api/market/snapshot', (req, res) => {
    const exchange: Exchange = req.query.exchange === 'BSE' ? 'BSE' : 'NSE';
    res.json(marketProvider.getSnapshot(exchange, clients.size));
  });

  app.get('/api/market/stock/:symbol', (req, res) => {
    const tfRaw = String(req.query.timeframe || '15m') as Timeframe;
    const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfRaw) ? tfRaw : '15m';
    const minDisp = Number(req.query.minDisplacementRatio);
    const minVol = Number(req.query.minVolumeRatio);
    const lookback = Number(req.query.swingLookback);
    const obConfig: OrderBlockConfig = {
      minDisplacementRatio: Number.isFinite(minDisp) && minDisp >= 1 ? minDisp : DEFAULT_OB_CONFIG.minDisplacementRatio,
      minVolumeRatio: Number.isFinite(minVol) && minVol >= 0.5 ? minVol : DEFAULT_OB_CONFIG.minVolumeRatio,
      swingLookback: Number.isFinite(lookback) && lookback >= 2 && lookback <= 8 ? lookback : DEFAULT_OB_CONFIG.swingLookback,
    };

    const detail = marketProvider.getStockDetail(req.params.symbol, timeframe, obConfig);
    if (!detail) {
      res.status(404).json({ error: 'Symbol not found in active universe' });
      return;
    }
    res.json(detail);
  });

  app.get('/api/market/order-blocks', (req, res) => {
    const tfRaw = String(req.query.timeframe || '15m') as Timeframe;
    const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfRaw) ? tfRaw : '15m';
    const minDisp = Number(req.query.minDisplacementRatio);
    const minVol = Number(req.query.minVolumeRatio);
    const lookback = Number(req.query.swingLookback);
    const obConfig: OrderBlockConfig = {
      minDisplacementRatio: Number.isFinite(minDisp) && minDisp >= 1 ? minDisp : DEFAULT_OB_CONFIG.minDisplacementRatio,
      minVolumeRatio: Number.isFinite(minVol) && minVol >= 0.5 ? minVol : DEFAULT_OB_CONFIG.minVolumeRatio,
      swingLookback: Number.isFinite(lookback) && lookback >= 2 && lookback <= 8 ? lookback : DEFAULT_OB_CONFIG.swingLookback,
    };

    const zones = marketProvider.getAllOrderBlocks(timeframe, obConfig);
    res.json({
      timeframe,
      config: obConfig,
      disclaimer:
        'Rule-based algorithmic price-action zone detection from OHLCV candles. Detected order blocks do not confirm institutional orderflow or guarantee future price movement.',
      zones,
    });
  });

  app.get('/api/market/liquidity', (req, res) => {
    const symbol = typeof req.query.symbol === 'string' && req.query.symbol.trim() ? req.query.symbol.trim() : undefined;
    const zones = marketProvider.getAllLiquidity(symbol);
    res.json({
      symbol: symbol ?? 'ALL',
      disclaimer:
        'Liquidity levels and stop-cluster estimates are calculated analytically from swing highs, swing lows, and wick sweeps—not directly supplied by exchange order books.',
      zones,
    });
  });

  app.post('/api/market/feed-control', (req, res) => {
    const paused = Boolean(req.body?.paused);
    marketProvider.setPaused(paused);
    res.json({ paused: marketProvider.isPaused(), health: marketProvider.getHealth(clients.size) });
  });

  // =========================================================================
  // AUTHENTICATED USER PERSISTENCE ROUTES (Cloud SQL PostgreSQL + Firebase Auth)
  // =========================================================================

  app.get('/api/user/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const user = await getOrCreateUser(uid, email, name);
      const [watchlist, userAlerts, journal, scans, sub, notifs] = await Promise.all([
        getWatchlistForUser(user.id),
        getAlertsForUser(user.id),
        getJournalEntriesForUser(user.id),
        getSavedScansForUser(user.id),
        getSubscriptionForUser(user.id),
        getNotificationsForUser(user.id),
      ]);
      res.json({ user, watchlist, alerts: userAlerts, journal, savedScans: scans, subscription: sub, notifications: notifs });
    } catch (error) {
      console.error('GET /api/user/me failed:', error);
      res.status(500).json({ error: 'Unable to load account data' });
    }
  });

  app.put('/api/user/preferences', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;
      const prefs = req.body?.preferences && typeof req.body.preferences === 'object' ? JSON.stringify(req.body.preferences) : user.preferencesJson;
      const updated = await updateUserPreferences(user.id, displayName, prefs);
      res.json({ user: updated });
    } catch (error) {
      console.error('PUT /api/user/preferences failed:', error);
      res.status(500).json({ error: 'Unable to update preferences' });
    }
  });

  app.post('/api/user/watchlist', requireAuth, async (req: AuthRequest, res) => {
    try {
      const symbol = String(req.body?.symbol ?? '').trim().toUpperCase();
      if (!symbol || symbol.length > 24) {
        res.status(400).json({ error: 'Valid stock symbol is required' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const item = await addToWatchlist(user.id, symbol, String(req.body?.exchange || 'NSE'), String(req.body?.notes || ''));
      res.status(201).json({ item });
    } catch (error) {
      console.error('POST /api/user/watchlist failed:', error);
      res.status(500).json({ error: 'Unable to save watchlist item' });
    }
  });

  app.delete('/api/user/watchlist/:symbol', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      await removeFromWatchlist(user.id, req.params.symbol);
      res.json({ removed: req.params.symbol.toUpperCase() });
    } catch (error) {
      console.error('DELETE /api/user/watchlist failed:', error);
      res.status(500).json({ error: 'Unable to remove watchlist item' });
    }
  });

  app.post('/api/user/alerts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const symbol = String(req.body?.symbol ?? '').trim().toUpperCase();
      const conditionType = String(req.body?.conditionType ?? 'PRICE_ABOVE');
      const threshold = Number(req.body?.threshold);
      if (!symbol || !Number.isFinite(threshold)) {
        res.status(400).json({ error: 'Symbol and numeric threshold are required' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const created = await createAlert(user.id, {
        symbol,
        conditionType,
        threshold,
        timeframe: String(req.body?.timeframe || '15m'),
        channel: String(req.body?.channel || 'IN_APP'),
        note: String(req.body?.note || ''),
      });
      res.status(201).json({ alert: created });
    } catch (error) {
      console.error('POST /api/user/alerts failed:', error);
      res.status(500).json({ error: 'Unable to create alert' });
    }
  });

  app.patch('/api/user/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid alert ID' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const updated = await toggleAlertActive(user.id, id, Boolean(req.body?.active));
      res.json({ alert: updated });
    } catch (error) {
      console.error('PATCH /api/user/alerts failed:', error);
      res.status(500).json({ error: 'Unable to update alert' });
    }
  });

  app.delete('/api/user/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid alert ID' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      await deleteAlert(user.id, id);
      res.json({ deleted: id });
    } catch (error) {
      console.error('DELETE /api/user/alerts failed:', error);
      res.status(500).json({ error: 'Unable to delete alert' });
    }
  });

  app.post('/api/user/journal', requireAuth, async (req: AuthRequest, res) => {
    try {
      const symbol = String(req.body?.symbol ?? '').trim().toUpperCase();
      const direction = req.body?.direction === 'SHORT' ? 'SHORT' : 'LONG';
      const entryPrice = Number(req.body?.entryPrice);
      const exitPriceRaw = req.body?.exitPrice;
      const exitPrice = exitPriceRaw === null || exitPriceRaw === '' || exitPriceRaw === undefined ? null : Number(exitPriceRaw);
      const stopLoss = Number(req.body?.stopLoss);
      const targetPrice = Number(req.body?.targetPrice);
      const quantity = Number(req.body?.quantity);
      if (
        !symbol ||
        !Number.isFinite(entryPrice) ||
        entryPrice <= 0 ||
        !Number.isFinite(stopLoss) ||
        !Number.isFinite(targetPrice) ||
        !Number.isInteger(quantity) ||
        quantity <= 0
      ) {
        res.status(400).json({ error: 'Valid symbol, entry, stop loss, target, and positive integer quantity are required' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const entry = await createJournalEntry(user.id, {
        symbol,
        direction,
        entryPrice,
        exitPrice: exitPrice !== null && Number.isFinite(exitPrice) ? exitPrice : null,
        stopLoss,
        targetPrice,
        quantity,
        strategy: String(req.body?.strategy || 'Order Block Retest'),
        notes: String(req.body?.notes || ''),
        status: exitPrice !== null ? 'CLOSED' : 'OPEN',
        tradeDate: String(req.body?.tradeDate || new Date().toISOString().slice(0, 10)),
      });
      res.status(201).json({ entry });
    } catch (error) {
      console.error('POST /api/user/journal failed:', error);
      res.status(500).json({ error: 'Unable to save journal entry' });
    }
  });

  app.delete('/api/user/journal/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid journal ID' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      await deleteJournalEntry(user.id, id);
      res.json({ deleted: id });
    } catch (error) {
      console.error('DELETE /api/user/journal failed:', error);
      res.status(500).json({ error: 'Unable to delete journal entry' });
    }
  });

  app.post('/api/user/saved-scans', requireAuth, async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const scannerType = String(req.body?.scannerType ?? 'bullish-scanner');
      if (!name) {
        res.status(400).json({ error: 'Scan name is required' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const scan = await createSavedScan(user.id, name, scannerType, JSON.stringify(req.body?.filters ?? {}));
      res.status(201).json({ scan });
    } catch (error) {
      console.error('POST /api/user/saved-scans failed:', error);
      res.status(500).json({ error: 'Unable to save scan' });
    }
  });

  app.delete('/api/user/saved-scans/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid scan ID' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      await deleteSavedScan(user.id, id);
      res.json({ deleted: id });
    } catch (error) {
      console.error('DELETE /api/user/saved-scans failed:', error);
      res.status(500).json({ error: 'Unable to delete scan' });
    }
  });

  app.post('/api/user/subscription', requireAuth, async (req: AuthRequest, res) => {
    try {
      const plan = String(req.body?.plan ?? 'free').toLowerCase();
      const billingCycle = req.body?.billingCycle === 'annual' ? 'annual' : 'monthly';
      if (!PLAN_PRICING_INR[plan]) {
        res.status(400).json({ error: 'Invalid subscription plan' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const amountInr = PLAN_PRICING_INR[plan][billingCycle];
      const subscription = await updateSubscription(user.id, plan, billingCycle, amountInr);
      res.json({ subscription });
    } catch (error) {
      console.error('POST /api/user/subscription failed:', error);
      res.status(500).json({ error: 'Unable to update subscription' });
    }
  });

  app.post('/api/user/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      await markAllNotificationsRead(user.id);
      res.json({ ok: true });
    } catch (error) {
      console.error('POST /api/user/notifications/read-all failed:', error);
      res.status(500).json({ error: 'Unable to mark notifications read' });
    }
  });

  // =========================================================================
  // ADMIN ROUTES (Role-based authorization)
  // =========================================================================

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const usersList = await listAllUsersAdmin();
      res.json({
        users: usersList,
        feed: marketProvider.getHealth(clients.size),
        serverUptimeSec: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      });
    } catch (error) {
      console.error('GET /api/admin/overview failed:', error);
      res.status(500).json({ error: 'Unable to load admin metrics' });
    }
  });

  app.patch('/api/admin/users/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid user ID' });
        return;
      }
      const updated = await updateUserRoleOrPlanAdmin(id, req.body?.role, req.body?.plan);
      res.json({ user: updated });
    } catch (error) {
      console.error('PATCH /api/admin/users failed:', error);
      res.status(500).json({ error: 'Unable to update user record' });
    }
  });

  // =========================================================================
  // VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD)
  // =========================================================================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PULSEGRID server listening on http://0.0.0.0:${PORT} (WebSocket /ws active)`);
  });

  process.on('SIGTERM', () => {
    clearInterval(heartbeatInterval);
    marketProvider.stop();
    server.close();
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
