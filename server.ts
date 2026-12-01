import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.causaltwin-data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const SESSION_COOKIE_NAME = 'causaltwin_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// Session signing key from env or ephemeral runtime CSPRNG
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface StoredAuditEntry {
  id: string;
  userId: string;
  timestamp: string;
  scenario: string;
  action: string;
  parameterChanges: string;
  beforeRisk: number;
  afterRisk: number;
  explanation: string;
}

interface StoreData {
  users: StoredUser[];
  audits: StoredAuditEntry[];
}

interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
}

function ensureStore(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    const empty: StoreData = { users: [], audits: [] };
    fs.writeFileSync(STORE_FILE, JSON.stringify(empty, null, 2), { mode: 0o600 });
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      audits: Array.isArray(parsed.audits) ? parsed.audits : [],
    };
  } catch {
    return { users: [], audits: [] };
  }
}

function saveStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const bufA = Buffer.from(providedSig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed.sub || !parsed.email || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] ?? null;
}

function isSameOriginMutation(req: Request): boolean {
  if (req.headers.authorization?.startsWith('Bearer ')) {
    return true;
  }
  if (req.headers['x-requested-with'] === 'CausalTwin') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) ?? req.headers.host;
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !isSameOriginMutation(req)) {
    res.status(403).json({ error: 'Origin verification failed.' });
    return;
  }
  req.authUser = payload;
  next();
}

function setSessionCookie(res: Response, token: string): void {
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    `Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}`,
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function clearSessionCookie(res: Response): void {
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    'Max-Age=0',
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function sanitizeEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Auth status / config capabilities (no secrets exposed)
  app.get('/api/auth/capabilities', (_req, res) => {
    const geminiKey = process.env.GEMINI_API_KEY;
    const hasGemini = Boolean(
      geminiKey && geminiKey.trim() !== '' && geminiKey !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      localAuthEnabled: true,
      geminiEnabled: hasGemini,
    });
  });

  // Register account
  app.post('/api/auth/register', (req, res) => {
    const email = sanitizeEmail(req.body?.email);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters and include both letters and numbers.',
      });
      return;
    }

    const store = ensureStore();
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      email,
      name,
      role: 'Reliability Engineer',
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: new Date().toISOString(),
    };

    store.users.push(newUser);
    saveStore(store);

    const payload: SessionPayload = {
      sub: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    const token = signSessionToken(payload);
    if (rememberMe) {
      setSessionCookie(res, token);
    }

    res.status(201).json({
      token,
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
        provider: 'email',
      },
    });
  });

  // Login with email & password
  app.post('/api/auth/login', (req, res) => {
    const email = sanitizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const store = ensureStore();
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const payload: SessionPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    const token = signSessionToken(payload);
    if (rememberMe) {
      setSessionCookie(res, token);
    } else {
      clearSessionCookie(res);
    }

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        provider: 'email',
      },
    });
  });

  // Current authenticated user
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const store = ensureStore();
    const stored = store.users.find((u) => u.id === authUser.sub);
    res.json({
      user: {
        id: authUser.sub,
        email: stored?.email ?? authUser.email,
        name: stored?.name ?? authUser.name,
        role: stored?.role ?? authUser.role,
        provider: 'email',
      },
    });
  });

  // Update authenticated user profile
  app.post('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim().slice(0, 60) : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }

    const store = ensureStore();
    const user = store.users.find((u) => u.id === authUser.sub);
    if (!user) {
      res.status(404).json({ error: 'User record not found.' });
      return;
    }

    user.name = name;
    if (role.length >= 2) user.role = role;
    saveStore(store);

    const nextPayload: SessionPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    const token = signSessionToken(nextPayload);
    if (parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME]) {
      setSessionCookie(res, token);
    }

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        provider: 'email',
      },
    });
  });

  // Change password for authenticated user
  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      res.status(400).json({
        error: 'New password must be at least 8 characters and include letters and numbers.',
      });
      return;
    }

    const store = ensureStore();
    const user = store.users.find((u) => u.id === authUser.sub);
    if (!user || !verifyPassword(currentPassword, user.salt, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextSalt = crypto.randomBytes(16).toString('hex');
    user.salt = nextSalt;
    user.passwordHash = hashPassword(newPassword, nextSalt);
    saveStore(store);
    res.json({ ok: true });
  });

  // Logout
  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Protected Intervention Audit History API
  app.get('/api/audit', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = ensureStore();
    const items = store.audits
      .filter((entry) => entry.userId === req.authUser!.sub)
      .slice(-50)
      .reverse();
    res.json({ items });
  });

  app.post('/api/audit', requireAuth, (req: AuthenticatedRequest, res) => {
    const scenario =
      typeof req.body?.scenario === 'string' ? req.body.scenario.slice(0, 80) : 'Custom';
    const action =
      typeof req.body?.action === 'string' ? req.body.action.slice(0, 120) : 'Intervention';
    const parameterChanges =
      typeof req.body?.parameterChanges === 'string'
        ? req.body.parameterChanges.slice(0, 240)
        : '';
    const explanation =
      typeof req.body?.explanation === 'string' ? req.body.explanation.slice(0, 500) : '';
    const beforeRisk = Number(req.body?.beforeRisk ?? 0);
    const afterRisk = Number(req.body?.afterRisk ?? 0);

    const store = ensureStore();
    const entry: StoredAuditEntry = {
      id: `AUD-${Date.now().toString(36).toUpperCase()}`,
      userId: req.authUser!.sub,
      timestamp: new Date().toISOString(),
      scenario,
      action,
      parameterChanges,
      beforeRisk: Number.isFinite(beforeRisk) ? beforeRisk : 0,
      afterRisk: Number.isFinite(afterRisk) ? afterRisk : 0,
      explanation,
    };

    store.audits.push(entry);
    if (store.audits.length > 500) {
      store.audits = store.audits.slice(-500);
    }
    saveStore(store);

    res.status(201).json({ entry });
  });

  app.delete('/api/audit', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = ensureStore();
    store.audits = store.audits.filter((entry) => entry.userId !== req.authUser!.sub);
    saveStore(store);
    res.json({ ok: true });
  });

  // Optional Gemini AI Natural-Language Assistant Proxy (falls back cleanly when unconfigured)
  app.post('/api/assistant', requireAuth, async (req: AuthenticatedRequest, res) => {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey || geminiKey.trim() === '' || geminiKey === 'MY_GEMINI_API_KEY') {
      res.json({ source: 'local-fallback' });
      return;
    }

    const question = typeof req.body?.question === 'string' ? req.body.question.slice(0, 600) : '';
    const context = typeof req.body?.context === 'string' ? req.body.context.slice(0, 2500) : '';
    if (!question.trim()) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are the CausalTwin AI Assistant for an industrial pump digital twin prototype (Industrial Pump A-101).
Use ONLY the live simulated context below to answer concisely in plain engineering language. Clearly note that values come from CausalTwin's illustrative simulation model, not real-world sensor guarantees.

SIMULATED CONTEXT:
${context}

USER QUESTION:
${question}`,
      });

      const text = response.text?.trim();
      if (!text) {
        res.json({ source: 'local-fallback' });
        return;
      }

      res.json({ source: 'gemini', answer: text });
    } catch {
      res.json({ source: 'local-fallback' });
    }
  });

  // Vite dev middleware or production static serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CausalTwin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
