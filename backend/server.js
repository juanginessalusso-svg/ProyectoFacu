let DatabaseSync;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch (err) {
  console.error('\n======================================================');
  console.error('❌ ERROR CRÍTICO AL INICIAR EL SERVIDOR');
  console.error('SQLite nativo requiere Node.js 22+ con la bandera:');
  console.error('   node --experimental-sqlite server.js');
  console.error('O ejecuta directamente:');
  console.error('   npm start');
  console.error('======================================================\n');
  process.exit(1);
}

const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 4800;

let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    console.error('❌ ERROR CRÍTICO: Falta la variable de entorno JWT_SECRET en producción.');
    process.exit(1);
  }
  JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('[Seguridad] JWT_SECRET no definido en .env; usando clave efímera para desarrollo.');
}

const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '';

// Carpetas de datos y subidas
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Inicialización de SQLite con modo WAL y timeout para concurrencia segura
const db = new DatabaseSync(path.join(DATA_DIR, 'insignia.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

// Crear tablas si no existen
db.exec(`
  CREATE TABLE IF NOT EXISTS config (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS lots (
    id INTEGER PRIMARY KEY,
    data TEXT
  );

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    data TEXT
  );

  CREATE TABLE IF NOT EXISTS gallery (
    id TEXT PRIMARY KEY,
    data TEXT
  );

  CREATE TABLE IF NOT EXISTS bids (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lot_id INTEGER,
    name TEXT,
    phone TEXT,
    email TEXT,
    dni TEXT,
    amount REAL,
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS accreditations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    dni TEXT,
    email TEXT,
    phone TEXT,
    auction_deadline TEXT,
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT,
    event_title TEXT,
    event_date TEXT,
    name TEXT,
    phone TEXT,
    email TEXT,
    guests INTEGER,
    notes TEXT,
    created_at TEXT
  );
`);

// Migración retrocompatible si la tabla bids o accreditations ya existían sin nuevas columnas
try {
  db.exec('ALTER TABLE bids ADD COLUMN dni TEXT;');
} catch (_) {}

try {
  db.exec('ALTER TABLE accreditations ADD COLUMN auction_deadline TEXT;');
} catch (_) {}

function getTokenVersion() {
  const row = db.prepare('SELECT value FROM config WHERE key = ?').get('token_version');
  return row ? String(row.value) : '1';
}

// Semilla inicial si la base de datos es nueva
function initSeed() {
  const getPass = db.prepare('SELECT value FROM config WHERE key = ?').get('admin_password');
  if (!getPass) {
    const initialPass = DEFAULT_ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
    console.log('[DB] Inicializando contraseña del Administrador...');
    if (!DEFAULT_ADMIN_PASSWORD) {
      console.warn(`[DB] ADMIN_PASSWORD no definida en .env. Contraseña temporal generada: ${initialPass}`);
    }
    const hashed = bcrypt.hashSync(initialPass, 10);
    db.prepare('INSERT INTO config (key, value) VALUES (?, ?)').run('admin_password', hashed);
  }

  const tvRow = db.prepare('SELECT value FROM config WHERE key = ?').get('token_version');
  if (!tvRow) {
    db.prepare('INSERT INTO config (key, value) VALUES (?, ?)').run('token_version', '1');
  }

  let defaults = null;
  const loadDefaults = () => {
    if (!defaults) {
      defaults = JSON.parse(fs.readFileSync(path.join(__dirname, 'defaults.json'), 'utf-8'));
    }
    return defaults;
  };

  const lotsCount = db.prepare('SELECT COUNT(*) as count FROM lots').get().count;
  if (lotsCount === 0) {
    console.log('[DB] Inicializando catálogo oficial...');
    try {
      const d = loadDefaults();
      const insertLot = db.prepare('INSERT INTO lots (id, data) VALUES (?, ?)');
      for (const lot of d.lots || []) {
        insertLot.run(lot.id, JSON.stringify(lot));
      }

      const galCount = db.prepare('SELECT COUNT(*) as count FROM gallery').get().count;
      if (galCount === 0) {
        const insertGal = db.prepare('INSERT INTO gallery (id, data) VALUES (?, ?)');
        for (const item of d.gallery || []) {
          insertGal.run(item.id, JSON.stringify(item));
        }
      }

      db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('deadline', d.deadline);
      console.log('[DB] Catálogo oficial cargado exitosamente.');
    } catch (err) {
      console.error('[DB] Error cargando defaults.json:', err);
    }
  }

  const eventsCount = db.prepare('SELECT COUNT(*) as count FROM events').get().count;
  if (eventsCount === 0) {
    try {
      const d = loadDefaults();
      const insertEv = db.prepare('INSERT INTO events (id, data) VALUES (?, ?)');
      for (const ev of d.events || []) {
        insertEv.run(String(ev.id), JSON.stringify(ev));
      }
      if ((d.events || []).length > 0) {
        console.log(`[DB] ${(d.events || []).length} eventos iniciales cargados.`);
      }
    } catch (err) {
      console.error('[DB] Error cargando eventos iniciales:', err);
    }
  }
}
initSeed();

// -------------------------------------------------------------
// CABECERAS DE SEGURIDAD Y MIDDLEWARES
// -------------------------------------------------------------
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Cabeceras HTTP de protección
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Configuración CORS segura
const defaultAllowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4800',
  'https://subastasinsignia.com.ar',
  'https://www.subastasinsignia.com.ar',
];
const configuredOrigins = CORS_ORIGIN
  ? CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : defaultAllowedOrigins;

if (configuredOrigins.length === 1 && configuredOrigins[0] === '*') {
  app.use(cors({
    origin: '*',
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));
} else {
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || configuredOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));
}

app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

// Servir archivos estáticos subidos con cabeceras defensivas
const staticUploadOptions = {
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  },
};
app.use('/uploads', express.static(UPLOADS_DIR, staticUploadOptions));
app.use('/api/uploads', express.static(UPLOADS_DIR, staticUploadOptions));

// Validación real de firma binaria (magic bytes) para imágenes subidas
function isValidImageBuffer(buf) {
  if (!buf || buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true;
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return true;
  }
  return false;
}

// Configuración de Multer para subida segura de fotos (sin SVG por prevención XSS)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = /^\.(jpe?g|png|webp)$/.test(ext) ? ext : '.jpg';
    const safeName = `obra-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // Max 15MB
  fileFilter: (req, file, cb) => {
    const allowedExt = /^(jpeg|jpg|png|webp)$/;
    const allowedMime = /^image\/(jpeg|jpg|png|webp)$/;
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    const mime = (file.mimetype || '').toLowerCase();
    if (allowedExt.test(ext) && allowedMime.test(mime)) {
      return cb(null, true);
    }
    cb(new Error('Solo se permiten imágenes válidas (.jpg, .jpeg, .png, .webp)'));
  }
});

// Middleware de autenticación JWT para rutas protegidas
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No autorizado: Token no proporcionado' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (String(decoded.tv || '') !== getTokenVersion()) {
      return res.status(401).json({ error: 'Sesión expirada por cambio de contraseña' });
    }
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

// -------------------------------------------------------------
// CONTROL DE RATE LIMITING (EN MEMORIA)
// -------------------------------------------------------------
const loginAttempts = new Map();
const bidAttempts = new Map();
const accreditationAttempts = new Map();
const accreditationCheckAttempts = new Map();
const reservationAttempts = new Map();

function getClientIp(req) {
  return req.ip || req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.connection?.remoteAddress || '127.0.0.1';
}

// Helper para limpiar periódicamente mapas de memoria cada 30 minutos
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of loginAttempts.entries()) {
    if (val.lockUntil < now && now - val.lastAttempt > 3600000) loginAttempts.delete(key);
  }
  for (const map of [bidAttempts, accreditationAttempts, accreditationCheckAttempts, reservationAttempts]) {
    for (const [key, val] of map.entries()) {
      if (now - val.firstAttempt > 60000) map.delete(key);
    }
  }
}, 30 * 60 * 1000);

// -------------------------------------------------------------
// RUTAS DE AUTENTICACIÓN
// -------------------------------------------------------------
app.post('/api/auth/login', (req, res) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const attempt = loginAttempts.get(ip) || { count: 0, lockUntil: 0, lastAttempt: now };
  attempt.lastAttempt = now;

  if (attempt.lockUntil > now) {
    const remainingMin = Math.ceil((attempt.lockUntil - now) / 60000);
    return res.status(429).json({
      error: `Demasiados intentos fallidos. Acceso bloqueado por ${remainingMin} minuto(s).`
    });
  }

  const { password, pin } = req.body;
  const inputPass = password || pin;

  if (!inputPass) {
    return res.status(400).json({ error: 'Debes proporcionar la contraseña o PIN de acceso' });
  }

  const row = db.prepare('SELECT value FROM config WHERE key = ?').get('admin_password');
  if (!row) {
    return res.status(500).json({ error: 'Error interno en la configuración de seguridad' });
  }

  const isValid = bcrypt.compareSync(String(inputPass).trim(), row.value);

  if (!isValid) {
    attempt.count += 1;
    if (attempt.count >= 5) {
      attempt.lockUntil = now + 15 * 60 * 1000; // Bloqueo de 15 minutos
      loginAttempts.set(ip, attempt);
      return res.status(429).json({
        error: 'Has superado el límite de 5 intentos. Acceso bloqueado temporalmente por 15 minutos.'
      });
    }
    loginAttempts.set(ip, attempt);
    return res.status(401).json({
      error: 'Contraseña o PIN incorrecto',
      attemptsLeft: 5 - attempt.count
    });
  }

  // Éxito: reinicia intentos y emite JWT firmado por 7 días
  loginAttempts.delete(ip);
  const token = jwt.sign({ role: 'admin', tv: getTokenVersion() }, JWT_SECRET, { expiresIn: '7d' });

  res.json({
    success: true,
    token,
    role: 'admin',
    message: 'Acceso autorizado correctamente'
  });
});

app.get('/api/auth/verify', requireAuth, (req, res) => {
  res.json({ valid: true, user: req.user });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Debes proporcionar la contraseña actual y la nueva' });
  }

  if (String(newPassword).trim().length < 8) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres' });
  }

  const row = db.prepare('SELECT value FROM config WHERE key = ?').get('admin_password');
  if (!bcrypt.compareSync(String(currentPassword).trim(), row.value)) {
    return res.status(400).json({ error: 'La contraseña actual no es correcta' });
  }

  const hashedNew = bcrypt.hashSync(String(newPassword).trim(), 10);
  const nextVersion = String((parseInt(getTokenVersion(), 10) || 1) + 1);
  db.prepare('UPDATE config SET value = ? WHERE key = ?').run(hashedNew, 'admin_password');
  db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('token_version', nextVersion);

  const newToken = jwt.sign({ role: 'admin', tv: nextVersion }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ success: true, token: newToken, message: 'Contraseña actualizada exitosamente' });
});

// -------------------------------------------------------------
// RUTAS DE DATOS PÚBLICAS Y PROTEGIDAS
// -------------------------------------------------------------

// Verificación de estado del servidor (Health Check)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Obtener todos los datos del sitio (Público)
app.get('/api/data', (req, res) => {
  try {
    const lotRows = db.prepare('SELECT data FROM lots ORDER BY id ASC').all();
    const lots = lotRows.map(r => JSON.parse(r.data));

    const eventRows = db.prepare('SELECT data FROM events').all();
    const events = eventRows.map(r => JSON.parse(r.data));

    const galRows = db.prepare('SELECT data FROM gallery').all();
    const gallery = galRows.map(r => JSON.parse(r.data));

    const deadlineRow = db.prepare('SELECT value FROM config WHERE key = ?').get('deadline');
    const deadline = deadlineRow ? deadlineRow.value : '2026-12-02T00:00';

    const galleryIntroRow = db.prepare('SELECT value FROM config WHERE key = ?').get('galleryIntro');
    let galleryIntro = null;
    if (galleryIntroRow) {
      try { galleryIntro = JSON.parse(galleryIntroRow.value); } catch (_) { galleryIntro = null; }
    }

    const homeRow = db.prepare('SELECT value FROM config WHERE key = ?').get('home');
    let home = null;
    if (homeRow) {
      try { home = JSON.parse(homeRow.value); } catch (_) { home = null; }
    }

    const nosotrosRow = db.prepare('SELECT value FROM config WHERE key = ?').get('nosotros');
    let nosotros = null;
    if (nosotrosRow) {
      try { nosotros = JSON.parse(nosotrosRow.value); } catch (_) { nosotros = null; }
    }

    const artistsRow = db.prepare('SELECT value FROM config WHERE key = ?').get('artists');
    let artists = null;
    if (artistsRow) {
      try { artists = JSON.parse(artistsRow.value); } catch (_) { artists = null; }
    }

    const preofertaGuideRow = db.prepare('SELECT value FROM config WHERE key = ?').get('preofertaGuide');
    let preofertaGuide = null;
    if (preofertaGuideRow) {
      try { preofertaGuide = JSON.parse(preofertaGuideRow.value); } catch (_) { preofertaGuide = null; }
    }

    res.json({ lots, events, gallery, deadline, galleryIntro, home, nosotros, artists, preofertaGuide });
  } catch (err) {
    console.error('Error al consultar datos:', err);
    res.status(500).json({ error: 'Error al obtener datos' });
  }
});

// Guardar Lotes (Protegido)
app.put('/api/lots', requireAuth, (req, res) => {
  const lots = req.body;
  if (!Array.isArray(lots)) {
    return res.status(400).json({ error: 'Formato inválido: se esperaba un array de lotes' });
  }

  let inTx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    inTx = true;
    db.exec('DELETE FROM lots');
    const insert = db.prepare('INSERT INTO lots (id, data) VALUES (?, ?)');
    for (const lot of lots) {
      insert.run(lot.id, JSON.stringify(lot));
    }
    db.exec('COMMIT');
    inTx = false;
    res.json({ success: true, count: lots.length });
  } catch (err) {
    if (inTx) try { db.exec('ROLLBACK'); } catch (_) {}
    console.error('Error guardando lotes:', err);
    res.status(500).json({ error: 'Error guardando lotes en la base de datos' });
  }
});

// Guardar Eventos (Protegido)
app.put('/api/events', requireAuth, (req, res) => {
  const events = req.body;
  if (!Array.isArray(events)) {
    return res.status(400).json({ error: 'Formato inválido: se esperaba un array de eventos' });
  }

  let inTx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    inTx = true;
    db.exec('DELETE FROM events');
    const insert = db.prepare('INSERT INTO events (id, data) VALUES (?, ?)');
    for (const ev of events) {
      insert.run(String(ev.id), JSON.stringify(ev));
    }
    db.exec('COMMIT');
    inTx = false;
    res.json({ success: true, count: events.length });
  } catch (err) {
    if (inTx) try { db.exec('ROLLBACK'); } catch (_) {}
    console.error('Error guardando eventos:', err);
    res.status(500).json({ error: 'Error guardando eventos' });
  }
});

// Guardar Galería (Protegido)
app.put('/api/gallery', requireAuth, (req, res) => {
  const gallery = req.body;
  if (!Array.isArray(gallery)) {
    return res.status(400).json({ error: 'Formato inválido: se esperaba un array de fotos' });
  }

  let inTx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    inTx = true;
    db.exec('DELETE FROM gallery');
    const insert = db.prepare('INSERT INTO gallery (id, data) VALUES (?, ?)');
    for (const item of gallery) {
      insert.run(String(item.id), JSON.stringify(item));
    }
    db.exec('COMMIT');
    inTx = false;
    res.json({ success: true, count: gallery.length });
  } catch (err) {
    if (inTx) try { db.exec('ROLLBACK'); } catch (_) {}
    console.error('Error guardando galería:', err);
    res.status(500).json({ error: 'Error guardando galería' });
  }
});

// Guardar Fecha límite (Protegido)
app.put('/api/deadline', requireAuth, (req, res) => {
  const { deadline } = req.body;
  if (!deadline) {
    return res.status(400).json({ error: 'Fecha requerida' });
  }
  try {
    db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('deadline', deadline);
    res.json({ success: true, deadline });
  } catch (err) {
    res.status(500).json({ error: 'Error guardando fecha límite' });
  }
});

// Guardar texto introductorio y foto de portada de la Galería (Protegido)
app.put('/api/gallery-intro', requireAuth, (req, res) => {
  const { title, text, image } = req.body || {};
  const intro = {
    title: String(title || '').slice(0, 200),
    text: String(text || '').slice(0, 5000),
    image: String(image || '').slice(0, 5000000),
  };
  try {
    db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('galleryIntro', JSON.stringify(intro));
    res.json({ success: true, galleryIntro: intro });
  } catch (err) {
    res.status(500).json({ error: 'Error guardando texto de la galería' });
  }
});

// Subida de archivos / imágenes (Protegido + verificación de firma binaria)
app.post('/api/upload', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No se subió ningún archivo' });
  }
  try {
    const fd = fs.openSync(req.file.path, 'r');
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
    if (!isValidImageBuffer(header)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'El archivo no es una imagen JPG, PNG o WebP válida.' });
    }
  } catch (err) {
    try { fs.unlinkSync(req.file.path); } catch (_) {}
    return res.status(400).json({ error: 'No se pudo validar el archivo subido.' });
  }
  const fileUrl = `/uploads/${req.file.filename}`;
  res.json({ success: true, url: fileUrl, filename: req.file.filename });
});

// -------------------------------------------------------------
// SISTEMA DE PREOFERTAS (BIDS)
// -------------------------------------------------------------

// Registrar Preoferta en tiempo real (Público con protección anti-spam)
app.post('/api/bids', (req, res) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const bidInfo = bidAttempts.get(ip) || { count: 0, firstAttempt: now };

  if (now - bidInfo.firstAttempt > 60000) {
    bidInfo.count = 1;
    bidInfo.firstAttempt = now;
  } else {
    bidInfo.count += 1;
    if (bidInfo.count > 10) {
      return res.status(429).json({
        error: 'Demasiadas solicitudes de preoferta. Por favor espera un minuto antes de intentar nuevamente.'
      });
    }
  }
  bidAttempts.set(ip, bidInfo);

  const { lotId, name, phone, email, dni, amount } = req.body;

  const lotIdNum = parseInt(lotId, 10);
  const amountNum = Number(amount);

  if (!Number.isInteger(lotIdNum) || !Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 100000000) {
    return res.status(400).json({ error: 'Monto u obra inválida' });
  }

  // Verificar que el plazo oficial de preofertas no haya cerrado (siempre en hora Argentina UTC-3)
  const deadlineRow = db.prepare('SELECT value FROM config WHERE key = ?').get('deadline');
  if (deadlineRow && deadlineRow.value) {
    const rawDl = String(deadlineRow.value).trim();
    const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawDl);
    const dlDate = new Date(hasTz ? rawDl : `${rawDl}-03:00`);
    if (!isNaN(dlDate.getTime()) && Date.now() >= dlDate.getTime()) {
      return res.status(400).json({
        error: 'El plazo de preofertas ha finalizado. Ya no se reciben nuevas posturas.'
      });
    }
  }

  // Sanitización de datos
  const safeName = String(name || '').trim().slice(0, 100);
  const safePhone = String(phone || '').trim().slice(0, 50);
  const safeEmail = String(email || '').trim().slice(0, 120);
  const safeDni = String(dni || '').trim().slice(0, 30);

  if (!safeName || !safePhone || !safeEmail || !safeDni) {
    return res.status(400).json({ error: 'Todos los datos de contacto y DNI son obligatorios para garantizar la seriedad de la preoferta.' });
  }

  // Validar formato básico de email
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(safeEmail)) {
    return res.status(400).json({ error: 'El correo electrónico ingresado no tiene un formato válido.' });
  }

  let inTx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    inTx = true;

    const lotRow = db.prepare('SELECT data FROM lots WHERE id = ?').get(lotIdNum);
    if (!lotRow) {
      db.exec('ROLLBACK');
      inTx = false;
      return res.status(404).json({ error: 'Lote no encontrado' });
    }

    const lot = JSON.parse(lotRow.data);
    // El precio vigente sale del mayor entre precio base y las pujas registradas
    const maxBidRow = db.prepare('SELECT MAX(amount) AS maxAmount, COUNT(*) AS cnt FROM bids WHERE lot_id = ?').get(lotIdNum);
    const basePrice = Number(lot.priceValue) || 0;
    const hasPreviousBids = Boolean(maxBidRow && maxBidRow.cnt > 0 && Number(maxBidRow.maxAmount) > 0);
    const currentPrice = hasPreviousBids ? Math.max(basePrice, Number(maxBidRow.maxAmount)) : basePrice;
    const BID_INCREMENT = 50; // Escalón obligatorio de +$USD 50 (la primera puja nunca puede igualar la base)
    const minRequired = currentPrice + BID_INCREMENT;

    if (amountNum <= basePrice || amountNum < minRequired) {
      db.exec('ROLLBACK');
      inTx = false;
      const errMsg = !hasPreviousBids
        ? `La primera preoferta debe superar el precio base en al menos $USD ${BID_INCREMENT} (mínimo requerido: $USD ${minRequired.toLocaleString('es-AR')}). No se permiten ofertas iguales o inferiores al precio base.`
        : `La preoferta mínima requerida es de $USD ${minRequired.toLocaleString('es-AR')} (las posturas aumentan en escalones de $USD ${BID_INCREMENT}).`;
      return res.status(400).json({ error: errMsg });
    }

    // Registrar oferta en base de datos SQLite de forma atómica
    const createdAt = new Date().toISOString();
    db.prepare(`
      INSERT INTO bids (lot_id, name, phone, email, dni, amount, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      lotIdNum,
      safeName,
      safePhone,
      safeEmail,
      safeDni,
      amountNum,
      createdAt
    );

    // Actualizar precio actual y contador de ofertas en el lote
    lot.currentPrice = amountNum;
    lot.bidsCount = (maxBidRow?.cnt || 0) + 1;
    db.prepare('UPDATE lots SET data = ? WHERE id = ?').run(JSON.stringify(lot), lotIdNum);

    db.exec('COMMIT');
    inTx = false;

    res.json({
      success: true,
      updatedLot: lot,
      bid: {
        lotId: lotIdNum,
        amount: amountNum,
        createdAt
      }
    });
  } catch (err) {
    if (inTx) try { db.exec('ROLLBACK'); } catch (_) {}
    console.error('Error registrando oferta:', err);
    res.status(500).json({ error: 'Error interno al procesar la preoferta' });
  }
});

// Reiniciar las preofertas de un lote: borra sus pujas y vuelve al precio base (Protegido)
app.delete('/api/bids/lot/:lotId', requireAuth, (req, res) => {
  const lotIdNum = parseInt(req.params.lotId, 10);
  if (!Number.isInteger(lotIdNum)) {
    return res.status(400).json({ error: 'Lote inválido' });
  }
  try {
    const info = db.prepare('DELETE FROM bids WHERE lot_id = ?').run(lotIdNum);
    const lotRow = db.prepare('SELECT data FROM lots WHERE id = ?').get(lotIdNum);
    if (lotRow) {
      const lot = JSON.parse(lotRow.data);
      delete lot.currentPrice;
      lot.bidsCount = 0;
      db.prepare('UPDATE lots SET data = ? WHERE id = ?').run(JSON.stringify(lot), lotIdNum);
    }
    res.json({ success: true, deleted: info.changes });
  } catch (err) {
    console.error('Error al reiniciar preofertas:', err);
    res.status(500).json({ error: 'Error al reiniciar las preofertas del lote' });
  }
});

// Obtener estado público resumido de preofertas (Público, sin exponer datos personales)
app.get('/api/bids/public', (req, res) => {
  try {
    const bids = db.prepare('SELECT lot_id, amount, created_at FROM bids ORDER BY id ASC').all();
    const summary = {};
    for (const b of bids) {
      if (!summary[b.lot_id] || b.amount > summary[b.lot_id].highestBid) {
        summary[b.lot_id] = {
          highestBid: b.amount,
          date: b.created_at,
          bidsCount: (summary[b.lot_id]?.bidsCount || 0) + 1
        };
      } else {
        summary[b.lot_id].bidsCount += 1;
      }
    }
    res.json({ preoffers: summary });
  } catch (err) {
    res.status(500).json({ error: 'Error al consultar preofertas públicas' });
  }
});

// Ver historial completo de preofertas con datos de contacto (Protegido para el Admin)
app.get('/api/bids', requireAuth, (req, res) => {
  try {
    const bids = db.prepare('SELECT * FROM bids ORDER BY id DESC').all();
    res.json({ bids });
  } catch (err) {
    res.status(500).json({ error: 'Error al consultar ofertas' });
  }
});

// Guardar contenido editable de la página de Inicio (Protegido)
app.put('/api/home', requireAuth, (req, res) => {
  const b = req.body || {};
  const str = (v, max) => String(v == null ? '' : v).slice(0, max);
  const home = {
    heroTitle: str(b.heroTitle, 300),
    heroSlides: Array.isArray(b.heroSlides)
      ? b.heroSlides.slice(0, 12).map((x) => str(x, 500)).filter(Boolean)
      : [],
    artistsTitle: str(b.artistsTitle, 200),
    artistsIntro: str(b.artistsIntro, 2000),
    servicesTitle: str(b.servicesTitle, 200),
    services: Array.isArray(b.services)
      ? b.services.slice(0, 12).map((x) => ({
          title: str(x && x.title, 120),
          text: str(x && x.text, 600),
          image: str(x && x.image, 500),
        }))
      : [],
  };
  try {
    db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('home', JSON.stringify(home));
    res.json({ success: true, home });
  } catch (err) {
    console.error('Error guardando Inicio:', err);
    res.status(500).json({ error: 'Error guardando el contenido de Inicio' });
  }
});

// Guardar contenido de Nosotros (Protegido)
app.put('/api/nosotros', requireAuth, (req, res) => {
  const nosotros = req.body || {};
  try {
    db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('nosotros', JSON.stringify(nosotros));
    res.json({ success: true, nosotros });
  } catch (err) {
    console.error('Error guardando Nosotros:', err);
    res.status(500).json({ error: 'Error guardando el contenido de Nosotros' });
  }
});

// Guardar Artistas de Colección (Protegido)
app.put('/api/artists', requireAuth, (req, res) => {
  const artists = req.body || [];
  try {
    db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('artists', JSON.stringify(artists));
    res.json({ success: true, artists });
  } catch (err) {
    console.error('Error guardando Artistas:', err);
    res.status(500).json({ error: 'Error guardando Artistas' });
  }
});

// Guardar Instructivo de Preofertas (Protegido)
app.put('/api/preoferta-guide', requireAuth, (req, res) => {
  const guide = req.body || {};
  try {
    db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run('preofertaGuide', JSON.stringify(guide));
    res.json({ success: true, guide });
  } catch (err) {
    console.error('Error guardando Instructivo de Preofertas:', err);
    res.status(500).json({ error: 'Error guardando Instructivo de Preofertas' });
  }
});

// Registrar solicitud de reserva de asistencia a un evento (Público)
app.post('/api/reservations', (req, res) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const info = reservationAttempts.get(ip) || { count: 0, firstAttempt: now };
  if (now - info.firstAttempt > 60000) {
    info.count = 1;
    info.firstAttempt = now;
  } else {
    info.count += 1;
    if (info.count > 8) {
      return res.status(429).json({ error: 'Demasiadas solicitudes. Esperá un minuto antes de reintentar.' });
    }
  }
  reservationAttempts.set(ip, info);

  try {
    const { eventId, eventTitle, eventDate, name, phone, email, guests, notes } = req.body || {};
    const safeName = String(name || '').trim().slice(0, 100);
    const safePhone = String(phone || '').trim().slice(0, 50);
    const safeEmail = String(email || '').trim().slice(0, 120);
    if (!safeName || !safePhone) {
      return res.status(400).json({ error: 'Nombre y teléfono son obligatorios' });
    }
    if (safeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail)) {
      return res.status(400).json({ error: 'El correo electrónico no tiene un formato válido' });
    }
    let safeGuests = parseInt(guests, 10);
    if (isNaN(safeGuests) || safeGuests < 1) safeGuests = 1;
    if (safeGuests > 20) safeGuests = 20;

    db.prepare(`
      INSERT INTO reservations (event_id, event_title, event_date, name, phone, email, guests, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(eventId || '').slice(0, 80),
      String(eventTitle || '').slice(0, 200),
      String(eventDate || '').slice(0, 80),
      safeName,
      safePhone,
      safeEmail,
      safeGuests,
      String(notes || '').trim().slice(0, 500),
      new Date().toISOString()
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Error al registrar reserva:', err);
    res.status(500).json({ error: 'Error al registrar la reserva' });
  }
});

// Ver solicitudes de reserva (Protegido para el Admin)
app.get('/api/reservations', requireAuth, (req, res) => {
  try {
    const reservations = db.prepare('SELECT * FROM reservations ORDER BY id DESC').all();
    res.json({ reservations });
  } catch (err) {
    console.error('Error al listar reservas:', err);
    res.status(500).json({ error: 'Error al obtener reservas' });
  }
});

// Eliminar una solicitud de reserva (Protegido para el Admin)
app.delete('/api/reservations/:id', requireAuth, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID inválido' });
    const r = db.prepare('DELETE FROM reservations WHERE id = ?').run(id);
    if (r.changes === 0) return res.status(404).json({ error: 'Reserva no encontrada' });
    res.json({ success: true });
  } catch (err) {
    console.error('Error al eliminar reserva:', err);
    res.status(500).json({ error: 'Error al eliminar la reserva' });
  }
});

// Registrar acreditación de visitante para el catálogo de subastas
app.post('/api/accreditations', (req, res) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const accInfo = accreditationAttempts.get(ip) || { count: 0, firstAttempt: now };

  if (now - accInfo.firstAttempt > 60000) {
    accInfo.count = 1;
    accInfo.firstAttempt = now;
  } else {
    accInfo.count += 1;
    if (accInfo.count > 10) {
      return res.status(429).json({
        error: 'Demasiadas solicitudes de acreditación. Por favor espera un minuto antes de reintentar.'
      });
    }
  }
  accreditationAttempts.set(ip, accInfo);

  try {
    const { name, dni, email, phone, auctionDeadline } = req.body;
    if (!name || !dni || !email || !phone) {
      return res.status(400).json({ error: 'Nombre, DNI, correo electrónico y teléfono son obligatorios' });
    }
    const safeName = String(name).trim().slice(0, 100);
    const safeDni = String(dni).trim().slice(0, 30);
    const safeEmail = String(email).trim().slice(0, 120);
    const safePhone = String(phone).trim().slice(0, 50);
    const safeAuctionDeadline = auctionDeadline ? String(auctionDeadline).trim().slice(0, 50) : null;

    if (!safeName || !safeDni || !safeEmail || !safePhone) {
      return res.status(400).json({ error: 'Todos los campos de acreditación son obligatorios' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(safeEmail)) {
      return res.status(400).json({ error: 'El correo electrónico ingresado no tiene un formato válido' });
    }

    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO accreditations (name, dni, email, phone, auction_deadline, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(safeName, safeDni, safeEmail, safePhone, safeAuctionDeadline, createdAt);

    res.json({ success: true, message: 'Acreditación registrada exitosamente' });
  } catch (err) {
    console.error('Error al registrar acreditación:', err);
    res.status(500).json({ error: 'Error al registrar acreditación' });
  }
});

// Ver lista de acreditaciones enriquecida con las pujas del usuario (Protegido para el Admin)
app.get('/api/accreditations', requireAuth, (req, res) => {
  try {
    const accreditations = db.prepare('SELECT * FROM accreditations ORDER BY id DESC').all();
    const allBids = db.prepare('SELECT * FROM bids ORDER BY id DESC').all();
    const lotsRows = db.prepare('SELECT id, data FROM lots').all();
    const lotsMap = {};
    for (const r of lotsRows) {
      try {
        lotsMap[r.id] = JSON.parse(r.data);
      } catch {}
    }

    const enhanced = accreditations.map((acc) => {
      const cleanAccDni = String(acc.dni || '').trim().toLowerCase();
      const cleanAccEmail = String(acc.email || '').trim().toLowerCase();

      // Buscar pujas del usuario por DNI o Email
      const userBids = allBids.filter((b) => {
        const bDni = String(b.dni || '').trim().toLowerCase();
        const bEmail = String(b.email || '').trim().toLowerCase();
        return (cleanAccDni && bDni === cleanAccDni) || (cleanAccEmail && bEmail === cleanAccEmail);
      });

      // Agrupar por lote para mostrar la postura más alta por obra
      const lotBidsMap = new Map();
      for (const b of userBids) {
        const current = lotBidsMap.get(b.lot_id);
        if (!current || b.amount > current.amount) {
          lotBidsMap.set(b.lot_id, b);
        }
      }

      const bidsList = Array.from(lotBidsMap.values()).map((b) => {
        const lotInfo = lotsMap[b.lot_id] || {};
        return {
          lotId: b.lot_id,
          lotNumber: lotInfo.lote || `Lote #${String(b.lot_id).padStart(2, '0')}`,
          title: lotInfo.title || 'Obra en subasta',
          artist: lotInfo.artist || '',
          amount: b.amount,
          date: b.created_at,
        };
      });

      return {
        ...acc,
        bids: bidsList,
      };
    });

    res.json({ accreditations: enhanced });
  } catch (err) {
    console.error('Error al consultar acreditaciones:', err);
    res.status(500).json({ error: 'Error al consultar acreditaciones' });
  }
});

// Eliminar una acreditación específica (Protegido para el Admin)
app.delete('/api/accreditations/:id', requireAuth, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID de acreditación inválido' });
    }
    const info = db.prepare('DELETE FROM accreditations WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Acreditación no encontrada' });
    }
    res.json({ success: true, message: 'Acreditación eliminada exitosamente' });
  } catch (err) {
    console.error('Error al eliminar acreditación:', err);
    res.status(500).json({ error: 'Error al eliminar acreditación' });
  }
});

// Reiniciar todas las acreditaciones para una nueva subasta (Protegido para el Admin)
app.post('/api/accreditations/reset', requireAuth, (req, res) => {
  try {
    db.prepare('DELETE FROM accreditations').run();
    db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run(
      'accreditations_reset_at',
      new Date().toISOString()
    );
    res.json({
      success: true,
      message: 'Todas las acreditaciones han sido reiniciadas. Los visitantes deberán acreditarse nuevamente.',
    });
  } catch (err) {
    console.error('Error al reiniciar acreditaciones:', err);
    res.status(500).json({ error: 'Error al reiniciar acreditaciones' });
  }
});

// Verificar si una acreditación sigue activa en la base de datos (Público con rate-limit)
app.get('/api/accreditations/check', (req, res) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const checkInfo = accreditationCheckAttempts.get(ip) || { count: 0, firstAttempt: now };
  if (now - checkInfo.firstAttempt > 60000) {
    checkInfo.count = 1;
    checkInfo.firstAttempt = now;
  } else {
    checkInfo.count += 1;
    if (checkInfo.count > 30) {
      return res.status(429).json({ error: 'Demasiadas consultas. Intentá nuevamente en un minuto.' });
    }
  }
  accreditationCheckAttempts.set(ip, checkInfo);

  try {
    const { dni, email } = req.query;
    if (!dni && !email) {
      return res.json({ valid: false });
    }
    const row = db.prepare(`
      SELECT id FROM accreditations 
      WHERE (LOWER(TRIM(dni)) = LOWER(?) AND TRIM(dni) != '')
         OR (LOWER(TRIM(email)) = LOWER(?) AND TRIM(email) != '')
      LIMIT 1
    `).get(String(dni || '').trim(), String(email || '').trim());

    res.json({ valid: Boolean(row) });
  } catch (err) {
    console.error('Error verificando acreditación:', err);
    res.status(500).json({ error: 'Error al verificar acreditación' });
  }
});

// Middleware global de manejo de errores (Multer, JSON malformado, etc.)
app.use((err, req, res, next) => {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'La imagen supera el límite máximo permitido de 15 MB.' });
    }
    return res.status(400).json({ error: `Error al subir archivo: ${err.message}` });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'El contenido enviado supera el tamaño máximo permitido.' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'JSON inválido en la solicitud.' });
  }
  return res.status(400).json({ error: err.message || 'Error en la solicitud.' });
});

// -------------------------------------------------------------
// INICIO DEL SERVIDOR
// -------------------------------------------------------------
app.listen(PORT, '0.0.0.0', () => {
  console.log(`================================================`);
  console.log(`🚀 Insignia Subastas Backend escuchando en puerto ${PORT}`);
  console.log(`🔒 Modo seguro activo con autenticación JWT, bcrypt y rate-limit`);
  console.log(`📁 Base de datos SQLite: ${path.join(DATA_DIR, 'insignia.db')}`);
  console.log(`================================================`);
});
