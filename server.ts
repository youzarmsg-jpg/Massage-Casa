import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), '.data');
const CREDENTIALS_PATH = path.join(DATA_DIR, 'admin-auth.json');

// Session signing secret in memory fallback (never exposed in .env.example or client)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

interface StoredCredential {
  salt: string;
  hash: string;
  createdAt: string;
}

interface RateLimitEntry {
  attempts: number;
  resetAt: number;
}

const loginAttempts = new Map<string, RateLimitEntry>();

function isStrongPassword(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return { valid: false, reason: 'Le mot de passe doit contenir entre 12 et 128 caractères.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Le mot de passe doit contenir au moins une lettre majuscule.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Le mot de passe doit contenir au moins une lettre minuscule.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: 'Le mot de passe doit contenir au moins un chiffre.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: 'Le mot de passe doit contenir au moins un caractère spécial (!@#$%...).' };
  }
  return { valid: true };
}

function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function safeCompareHex(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function safeCompareUtf8(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function readStoredCredential(): StoredCredential | null {
  try {
    if (!fs.existsSync(CREDENTIALS_PATH)) return null;
    const raw = fs.readFileSync(CREDENTIALS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredCredential;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredCredential(cred: StoredCredential): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  fs.writeFileSync(CREDENTIALS_PATH, JSON.stringify(cred, null, 2), { mode: 0o600 });
}

function getEnvPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function signAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: expiresAt })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeCompareUtf8(sig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { role?: string; exp?: number };
    if (decoded.role !== 'admin' || typeof decoded.exp !== 'number') return false;
    return Date.now() < decoded.exp;
  } catch {
    return false;
  }
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterMinutes?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return { allowed: true };
  }
  if (entry.attempts >= 6) {
    return { allowed: false, retryAfterMinutes: Math.ceil((entry.resetAt - now) / 60000) };
  }
  return { allowed: true };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { attempts: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.attempts += 1;
  }
}

function clearAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // SEO: robots.txt and sitemap.xml
  app.get('/robots.txt', (_req, res) => {
    const baseUrl = (process.env.APP_URL || 'https://massage-casa.vercel.app').replace(/\/$/, '');
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const baseUrl = (process.env.APP_URL || 'https://massage-casa.vercel.app').replace(/\/$/, '');
    const lastmod = new Date().toISOString().split('T')[0];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`);
  });

  // Admin gate status
  app.get('/api/admin/status', (req, res) => {
    const envConfigured = getEnvPassword().length > 0;
    const stored = readStoredCredential();
    const needsSetup = !envConfigured && !stored;
    const authenticated = verifyAdminToken(req.headers.authorization);
    res.json({
      needsSetup,
      envManaged: envConfigured,
      authenticated,
    });
  });

  // One-time strong password setup when ADMIN_PASSWORD env is not set
  app.post('/api/admin/bootstrap', (req, res) => {
    if (getEnvPassword().length > 0 || readStoredCredential() !== null) {
      res.status(409).json({ error: 'Le mot de passe administrateur est déjà configuré.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const check = isStrongPassword(password);
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }
    const { salt, hash } = hashPassword(password);
    writeStoredCredential({ salt, hash, createdAt: new Date().toISOString() });
    const session = signAdminToken();
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      message: 'Mot de passe fort enregistré avec succès.',
    });
  });

  // Strong password login
  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Trop de tentatives. Réessayez dans ${limit.retryAfterMinutes || 15} minute(s).`,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Veuillez saisir le mot de passe administrateur.' });
      return;
    }

    const envPass = getEnvPassword();
    let valid = false;

    if (envPass.length > 0) {
      valid = safeCompareUtf8(password, envPass);
    } else {
      const stored = readStoredCredential();
      if (!stored) {
        res.status(400).json({ error: 'Aucun mot de passe configuré. Veuillez initialiser votre mot de passe fort.' });
        return;
      }
      const attempt = hashPassword(password, stored.salt);
      valid = safeCompareHex(attempt.hash, stored.hash);
    }

    if (!valid) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Mot de passe incorrect.' });
      return;
    }

    clearAttempts(ip);
    const session = signAdminToken();
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  // Change password (requires valid current session + old password, unless env-managed)
  app.post('/api/admin/change-password', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Session administrateur requise.' });
      return;
    }
    if (getEnvPassword().length > 0) {
      res.status(403).json({
        error: 'Le mot de passe est géré via la variable secrète ADMIN_PASSWORD de votre environnement.',
      });
      return;
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const stored = readStoredCredential();
    if (!stored) {
      res.status(400).json({ error: 'Configuration introuvable.' });
      return;
    }

    const checkCurrent = hashPassword(currentPassword, stored.salt);
    if (!safeCompareHex(checkCurrent.hash, stored.hash)) {
      res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
      return;
    }

    const strength = isStrongPassword(newPassword);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    const updated = hashPassword(newPassword);
    writeStoredCredential({ salt: updated.salt, hash: updated.hash, createdAt: new Date().toISOString() });
    res.json({ message: 'Mot de passe administrateur mis à jour avec succès.' });
  });

  if (!isProduction) {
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
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
