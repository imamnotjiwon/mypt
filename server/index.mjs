import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'users.json');
const SEED_FILE = path.join(DATA_DIR, 'seed.json');
const PUBLIC_DIR = process.env.MYPT_PUBLIC_DIR
  ? path.resolve(process.env.MYPT_PUBLIC_DIR)
  : path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

const defaultMissions = [
  { id: 'water', title: '물 2L 마시기', current: 0, goal: 2, unit: 'L', done: false },
  { id: 'pushup', title: '푸쉬업 30회', current: 0, goal: 30, unit: '회', done: false },
  { id: 'cardio', title: '유산소 30분', current: 0, goal: 30, unit: '분', done: false },
];

function nicknameKey(value) {
  return String(value || '').trim().toLowerCase();
}

function nicknameTaken(db, nickname, exceptId) {
  const key = nicknameKey(nickname);
  if (!key) return false;
  return db.users.some((user) => user.id !== exceptId && nicknameKey(user.nickname) === key);
}

function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

function emptySurvey() {
  return {
    age: '',
    birthYear: '',
    birthMonth: '',
    birthDay: '',
    gender: null,
    height: '',
    weight: '',
    goalWeight: '',
    places: [],
    equipment: [],
    goal: null,
    frequency: null,
    workoutDays: [],
    focus: [],
    cautions: [],
    noCautions: false,
    experience: null,
  };
}

function emptyDb() {
  return { users: [], posts: [], friendRequests: [], chats: [] };
}

function normalizeDb(db) {
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.posts)) db.posts = [];
  if (!Array.isArray(db.friendRequests)) db.friendRequests = [];
  if (!Array.isArray(db.chats)) db.chats = [];
  for (const user of db.users) {
    if (!Array.isArray(user.friendIds)) user.friendIds = [];
  }
  for (const post of db.posts) {
    if (!Array.isArray(post.likedBy)) post.likedBy = [];
    if (!Array.isArray(post.commentItems)) post.commentItems = [];
    for (const item of post.commentItems) {
      if (!Array.isArray(item.likedBy)) item.likedBy = [];
    }
  }
  return db;
}

/** In-memory DB for exhibit hosting (disk may be read-only). */
let memoryDb = null;
let diskWritable = true;

function loadSeedDb() {
  try {
    const seeded = normalizeDb(JSON.parse(fs.readFileSync(SEED_FILE, 'utf8')));
    // Do not ship usable password hashes in the repo; assign opaque hashes at boot.
    // Operators set a password via the in-app flow (or a future locked reset).
    for (const user of seeded.users) {
      user.passwordHash = hashPassword(crypto.randomBytes(32).toString('hex'));
      user.token = null;
    }
    return seeded;
  } catch {
    return emptyDb();
  }
}

function canViewPost(db, post, me) {
  const visibility = post.visibility ?? 'public';
  if (visibility !== 'friends') return true;
  if (!me) return false;
  if (post.authorId === me.id) return true;
  const author = db.users.find((item) => item.id === post.authorId);
  if (!author) return false;
  return areFriends(me, author);
}

function loadDb() {
  if (memoryDb) return memoryDb;

  let db = null;
  try {
    db = normalizeDb(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
    if (db.users.length === 0) db = null;
  } catch {
    db = null;
  }

  if (!db) {
    const seeded = loadSeedDb();
    db = seeded.users.length ? seeded : emptyDb();
  }

  memoryDb = db;
  // Best-effort persist on writable disks (local laptop); hosted deploys stay ephemeral.
  saveDb(memoryDb);
  return memoryDb;
}

function safePublicPath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0] || '/');
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const resolved = path.normalize(path.join(PUBLIC_DIR, relative));
  if (!resolved.startsWith(PUBLIC_DIR)) return null;
  return resolved;
}

function tryServeStatic(req, res, urlPath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (!fs.existsSync(PUBLIC_DIR)) return false;

  let filePath = safePublicPath(urlPath);
  if (!filePath) return false;

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback for client routes
    filePath = path.join(PUBLIC_DIR, 'index.html');
    if (!fs.existsSync(filePath)) return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const body = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': body.length,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  if (req.method !== 'HEAD') res.end(body);
  else res.end();
  return true;
}

function friendPreview(user) {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    characterId: user.characterId,
    level: user.level,
    streakDays: user.streakDays ?? 0,
  };
}

function areFriends(a, b) {
  return (a.friendIds || []).includes(b.id) && (b.friendIds || []).includes(a.id);
}

function pendingRequest(db, fromId, toId) {
  return db.friendRequests.find((item) => item.fromId === fromId && item.toId === toId) ?? null;
}

function chatPair(a, b) {
  return a < b ? [a, b] : [b, a];
}

function findChat(db, a, b) {
  const [userA, userB] = chatPair(a, b);
  return db.chats.find((item) => item.userA === userA && item.userB === userB) ?? null;
}

function ensureChat(db, a, b) {
  let chat = findChat(db, a, b);
  if (chat) return chat;
  const [userA, userB] = chatPair(a, b);
  chat = { id: crypto.randomUUID(), userA, userB, messages: [] };
  db.chats.push(chat);
  return chat;
}

function saveDb(db) {
  memoryDb = db;
  if (!diskWritable) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
  } catch (err) {
    diskWritable = false;
    console.warn(
      'mypt: data directory is not writable — using in-memory store for this process (exhibit/demo OK; resets on restart).',
      err && err.message ? err.message : err,
    );
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored || '').split(':');
    if (!salt || !hash) return false;
    const next = crypto.scryptSync(password, salt, 32).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(next, 'hex'));
  } catch {
    return false;
  }
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    coins: user.coins,
    level: user.level,
    xp: user.xp,
    streakDays: user.streakDays,
    characterId: user.characterId,
    onboarded: user.onboarded,
    firstLoginRewarded: user.firstLoginRewarded,
    survey: user.survey,
    missions: user.missions,
    missionsDate: user.missionsDate ?? '',
    ownedItems: user.ownedItems,
    workoutLogs: user.workoutLogs ?? [],
    streakDate: user.streakDate ?? '',
    equippedItem: typeof user.equippedItem === 'string' ? user.equippedItem : '',
    weeklyBonusWeek: user.weeklyBonusWeek || '',
    nicknameChanges: user.nicknameChanges ?? 0,
    outfitVersion: typeof user.outfitVersion === 'number' ? user.outfitVersion : 1,
  };
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  });
  res.end(json);
}

const MAX_BODY_BYTES = 1_500_000;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

function findUserByToken(db, req) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  return db.users.find((user) => user.token === token) ?? null;
}

function ensurePostSocial(post) {
  if (!Array.isArray(post.likedBy)) post.likedBy = [];
  if (!Array.isArray(post.commentItems)) post.commentItems = [];
  for (const item of post.commentItems) {
    if (!Array.isArray(item.likedBy)) item.likedBy = [];
  }
  return post;
}

function toggleId(list, id) {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

function publicComment(item, me) {
  const likedBy = Array.isArray(item.likedBy) ? item.likedBy : [];
  return {
    id: item.id,
    authorId: item.authorId,
    nickname: item.nickname,
    characterId: item.characterId,
    level: item.level,
    text: item.text,
    createdAt: item.createdAt,
    likes: likedBy.length,
    liked: me ? likedBy.includes(me.id) : false,
  };
}

function publicPost(post, me) {
  ensurePostSocial(post);
  return {
    id: post.id,
    authorId: post.authorId,
    nickname: post.nickname,
    characterId: post.characterId,
    level: post.level,
    title: post.title,
    body: post.body,
    photos: post.photos ?? [],
    tab: post.tab,
    visibility: post.visibility ?? 'public',
    likes: post.likedBy.length,
    comments: post.commentItems.length,
    liked: me ? post.likedBy.includes(me.id) : false,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

function clampPhotos(list) {
  return (Array.isArray(list) ? list : [])
    .filter((item) => typeof item === 'string' && item.startsWith('data:image/'))
    .slice(0, 5)
    .filter((item) => item.length < 900000);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return send(res, 200, { ok: true, static: fs.existsSync(PUBLIC_DIR) });
    }

    // Same-origin web bundle: serve Expo export for non-API routes
    if (!url.pathname.startsWith('/api') && tryServeStatic(req, res, url.pathname)) {
      return;
    }

    if (req.method === 'GET' && url.pathname === '/') {
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/signup') {
      const body = await readBody(req);
      const username = normalizeUsername(body.username);
      const password = String(body.password || '');
      const nickname = String(body.nickname || '').trim();
      if (!/^[a-z0-9]{4,20}$/.test(username)) {
        return send(res, 400, { error: '아이디는 영문/숫자 4~20자로 입력해 주세요.' });
      }
      if (password.length < 4) {
        return send(res, 400, { error: '비밀번호는 4자 이상으로 입력해 주세요.' });
      }
      if (!nickname || nickname.length > 12) {
        return send(res, 400, { error: '닉네임은 1~12자로 입력해 주세요.' });
      }
      const db = loadDb();
      if (db.users.length >= 200) {
        return send(res, 503, { error: '지금은 새 계정을 만들 수 없어요.' });
      }
      if (db.users.some((user) => user.username === username)) {
        return send(res, 409, { error: '이미 사용 중인 아이디예요.' });
      }
      if (nicknameTaken(db, nickname)) {
        return send(res, 409, { error: '이미 사용 중인 닉네임이에요.' });
      }
      db.users.push({
        id: crypto.randomUUID(),
        username,
        passwordHash: hashPassword(password),
        nickname,
        nicknameChanges: 0,
        coins: 0,
        level: 1,
        xp: 0,
        streakDays: 0,
        streakDate: '',
        characterId: 'otter',
        onboarded: false,
        firstLoginRewarded: false,
        survey: emptySurvey(),
        missions: defaultMissions,
        missionsDate: '',
        ownedItems: [],
        equippedItem: '',
        outfitVersion: 2,
        friendIds: [],
        token: null,
      });
      saveDb(db);
      return send(res, 201, { ok: true, username });
    }

    if (req.method === 'POST' && url.pathname === '/api/login') {
      const body = await readBody(req);
      const username = normalizeUsername(body.username);
      const password = String(body.password || '');
      const db = loadDb();
      const user = db.users.find((item) => item.username === username);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return send(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않아요.' });
      }
      if (!user.firstLoginRewarded) {
        user.coins = 5000;
        user.firstLoginRewarded = true;
      }
      user.token = crypto.randomBytes(24).toString('hex');
      saveDb(db);
      return send(res, 200, { token: user.token, user: publicUser(user) });
    }

    if (req.method === 'POST' && url.pathname === '/api/password/reset') {
      const body = await readBody(req);
      const username = normalizeUsername(body.username);
      const nickname = String(body.nickname || '').trim();
      const password = String(body.password || '');
      if (password.length < 4) {
        return send(res, 400, { error: '새 비밀번호는 4자 이상으로 입력해 주세요.' });
      }
      const db = loadDb();
      const user = db.users.find((item) => item.username === username && item.nickname === nickname);
      if (!user) {
        return send(res, 404, { error: '아이디와 닉네임이 일치하는 계정이 없어요.' });
      }
      user.passwordHash = hashPassword(password);
      user.token = null;
      saveDb(db);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/api/me') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      return send(res, 200, { user: publicUser(user) });
    }

    if (req.method === 'PUT' && url.pathname === '/api/me') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const body = await readBody(req);
      const fields = ['coins', 'level', 'xp', 'streakDays', 'characterId', 'onboarded', 'survey', 'missions', 'missionsDate', 'ownedItems', 'workoutLogs', 'streakDate', 'equippedItem', 'weeklyBonusWeek', 'outfitVersion'];
      for (const key of fields) {
        if (body[key] !== undefined) user[key] = body[key];
      }
      saveDb(db);
      return send(res, 200, { user: publicUser(user) });
    }

    if (req.method === 'POST' && url.pathname === '/api/profile') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const body = await readBody(req);
      const nickname = String(body.nickname || '').trim();
      if (!nickname || nickname.length > 12) {
        return send(res, 400, { error: '닉네임은 1~12자로 입력해 주세요.' });
      }
      let nicknameCost = 0;
      if (nicknameKey(nickname) !== nicknameKey(user.nickname)) {
        if (nicknameTaken(db, nickname, user.id)) {
          return send(res, 409, { error: '이미 사용 중인 닉네임이에요.' });
        }
        const changes = user.nicknameChanges ?? 0;
        if (changes > 0) {
          if ((user.coins ?? 0) < 3000) {
            return send(res, 400, { error: '닉네임 변경에 3,000코인이 필요해요.' });
          }
          user.coins -= 3000;
          nicknameCost = 3000;
        }
        user.nickname = nickname;
        user.nicknameChanges = changes + 1;
      }
      if (body.survey && typeof body.survey === 'object') {
        user.survey = { ...emptySurvey(), ...(user.survey || {}), ...body.survey };
      }
      saveDb(db);
      return send(res, 200, { user: publicUser(user), nicknameCost });
    }

    if (req.method === 'GET' && url.pathname === '/api/posts') {
      const db = loadDb();
      const me = findUserByToken(db, req);
      const tab = url.searchParams.get('tab');
      const posts = db.posts
        .filter((post) => (tab ? post.tab === tab : true))
        .filter((post) => canViewPost(db, post, me))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((post) => publicPost(post, me));
      return send(res, 200, { posts });
    }

    if (req.method === 'POST' && url.pathname === '/api/posts') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const body = await readBody(req);
      const tab = body.tab === 'diet' ? 'diet' : 'workout';
      const title = String(body.title || '').trim().slice(0, 30);
      const text = String(body.body || '').trim().slice(0, 1000);
      if (!title && !text) return send(res, 400, { error: '제목이나 내용을 입력해 주세요.' });
      const now = Date.now();
      const post = {
        id: crypto.randomUUID(),
        authorId: user.id,
        nickname: user.nickname,
        characterId: user.characterId,
        level: user.level,
        title: title || (tab === 'diet' ? '식단 공유' : '운동 인증'),
        body: text,
        photos: clampPhotos(body.photos),
        tab,
        visibility: body.visibility === 'friends' ? 'friends' : 'public',
        likedBy: [],
        commentItems: [],
        createdAt: now,
        updatedAt: now,
      };
      db.posts.unshift(post);
      saveDb(db);
      return send(res, 201, { post: publicPost(post, user) });
    }

    const postMatch = url.pathname.match(/^\/api\/posts\/([^/]+)$/);
    if (postMatch && (req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE')) {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const post = db.posts.find((item) => item.id === postMatch[1]);
      if (!post) return send(res, 404, { error: '게시물을 찾을 수 없어요.' });
      if (post.authorId !== user.id) return send(res, 403, { error: '내 게시물만 바꿀 수 있어요.' });
      if (req.method === 'DELETE') {
        db.posts = db.posts.filter((item) => item.id !== post.id);
        saveDb(db);
        return send(res, 200, { ok: true });
      }
      const body = await readBody(req);
      if (body.title !== undefined) post.title = String(body.title || '').trim().slice(0, 30) || post.title;
      if (body.body !== undefined) post.body = String(body.body || '').trim().slice(0, 1000);
      if (body.photos !== undefined) post.photos = clampPhotos(body.photos);
      if (body.visibility === 'friends' || body.visibility === 'public') post.visibility = body.visibility;
      post.nickname = user.nickname;
      post.characterId = user.characterId;
      post.level = user.level;
      post.updatedAt = Date.now();
      saveDb(db);
      return send(res, 200, { post: publicPost(post, user) });
    }

    const postLikeMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/like$/);
    if (postLikeMatch && req.method === 'POST') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const post = db.posts.find((item) => item.id === postLikeMatch[1]);
      if (!post || !canViewPost(db, post, user)) return send(res, 404, { error: '게시물을 찾을 수 없어요.' });
      ensurePostSocial(post);
      post.likedBy = toggleId(post.likedBy, user.id);
      post.updatedAt = Date.now();
      saveDb(db);
      return send(res, 200, { likes: post.likedBy.length, liked: post.likedBy.includes(user.id) });
    }

    const commentsMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/comments$/);
    if (commentsMatch && (req.method === 'GET' || req.method === 'POST')) {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const post = db.posts.find((item) => item.id === commentsMatch[1]);
      if (!post || !canViewPost(db, post, user)) return send(res, 404, { error: '게시물을 찾을 수 없어요.' });
      ensurePostSocial(post);
      if (req.method === 'GET') {
        return send(res, 200, { comments: post.commentItems.map((item) => publicComment(item, user)) });
      }
      const body = await readBody(req);
      const text = String(body.text || '').trim().slice(0, 500);
      if (!text) return send(res, 400, { error: '댓글을 입력해 주세요.' });
      const item = {
        id: crypto.randomUUID(),
        authorId: user.id,
        nickname: user.nickname,
        characterId: user.characterId,
        level: user.level,
        text,
        createdAt: Date.now(),
        likedBy: [],
      };
      post.commentItems.push(item);
      post.updatedAt = Date.now();
      saveDb(db);
      return send(res, 201, {
        comment: publicComment(item, user),
        comments: post.commentItems.length,
      });
    }

    const commentLikeMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/comments\/([^/]+)\/like$/);
    if (commentLikeMatch && req.method === 'POST') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const post = db.posts.find((item) => item.id === commentLikeMatch[1]);
      if (!post || !canViewPost(db, post, user)) return send(res, 404, { error: '게시물을 찾을 수 없어요.' });
      ensurePostSocial(post);
      const item = post.commentItems.find((row) => row.id === commentLikeMatch[2]);
      if (!item) return send(res, 404, { error: '댓글을 찾을 수 없어요.' });
      item.likedBy = toggleId(item.likedBy, user.id);
      saveDb(db);
      return send(res, 200, { likes: item.likedBy.length, liked: item.likedBy.includes(user.id) });
    }

    if (req.method === 'GET' && url.pathname === '/api/friends') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const friends = (user.friendIds || [])
        .map((id) => db.users.find((item) => item.id === id))
        .filter(Boolean)
        .map(friendPreview);
      return send(res, 200, { friends });
    }

    if (req.method === 'GET' && url.pathname === '/api/friends/requests') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const incoming = db.friendRequests
        .filter((item) => item.toId === user.id)
        .map((item) => {
          const from = db.users.find((u) => u.id === item.fromId);
          return from ? { id: item.id, createdAt: item.createdAt, user: friendPreview(from) } : null;
        })
        .filter(Boolean);
      const outgoing = db.friendRequests
        .filter((item) => item.fromId === user.id)
        .map((item) => {
          const to = db.users.find((u) => u.id === item.toId);
          return to ? { id: item.id, createdAt: item.createdAt, user: friendPreview(to) } : null;
        })
        .filter(Boolean);
      return send(res, 200, { incoming, outgoing });
    }

    if (req.method === 'GET' && url.pathname === '/api/friends/suggest') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const friendIds = new Set(user.friendIds || []);
      const results = db.users
        .filter((item) => item.id !== user.id && !friendIds.has(item.id))
        .sort((a, b) => (b.streakDays || 0) - (a.streakDays || 0) || (b.level || 0) - (a.level || 0))
        .slice(0, 12)
        .map((item) => {
          const incoming = pendingRequest(db, item.id, user.id);
          const outgoing = pendingRequest(db, user.id, item.id);
          let relation = 'none';
          if (incoming) relation = 'incoming';
          else if (outgoing) relation = 'outgoing';
          return { ...friendPreview(item), relation, requestId: incoming?.id || outgoing?.id || null };
        });
      return send(res, 200, { users: results });
    }

    if (req.method === 'GET' && url.pathname === '/api/friends/search') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      if (!q) return send(res, 400, { error: '닉네임이나 아이디를 입력해 주세요.' });
      const results = db.users
        .filter((item) => item.id !== user.id)
        .filter((item) => item.nickname.toLowerCase().includes(q) || item.username.includes(q))
        .slice(0, 20)
        .map((item) => {
          const incoming = pendingRequest(db, item.id, user.id);
          const outgoing = pendingRequest(db, user.id, item.id);
          let relation = 'none';
          if (areFriends(user, item)) relation = 'friends';
          else if (incoming) relation = 'incoming';
          else if (outgoing) relation = 'outgoing';
          return { ...friendPreview(item), relation, requestId: incoming?.id || outgoing?.id || null };
        });
      return send(res, 200, { users: results });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/request') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const body = await readBody(req);
      const targetId = String(body.userId || '').trim();
      const query = String(body.query || '').trim().toLowerCase();
      const target = targetId
        ? db.users.find((item) => item.id === targetId)
        : db.users.find((item) => item.username === query || item.nickname.toLowerCase() === query);
      if (!target || target.id === user.id) {
        return send(res, 404, { error: '사용자를 찾을 수 없어요.' });
      }
      if (areFriends(user, target)) {
        return send(res, 409, { error: '이미 친구예요.' });
      }
      const reverse = pendingRequest(db, target.id, user.id);
      if (reverse) {
        user.friendIds = Array.from(new Set([...(user.friendIds || []), target.id]));
        target.friendIds = Array.from(new Set([...(target.friendIds || []), user.id]));
        db.friendRequests = db.friendRequests.filter((item) => item.id !== reverse.id);
        saveDb(db);
        return send(res, 200, { ok: true, accepted: true });
      }
      if (pendingRequest(db, user.id, target.id)) {
        return send(res, 409, { error: '이미 친구 요청을 보냈어요.' });
      }
      db.friendRequests.push({
        id: crypto.randomUUID(),
        fromId: user.id,
        toId: target.id,
        createdAt: Date.now(),
      });
      saveDb(db);
      return send(res, 201, { ok: true, accepted: false });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/accept') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const body = await readBody(req);
      const request = db.friendRequests.find((item) => item.id === String(body.requestId || '') && item.toId === user.id);
      if (!request) return send(res, 404, { error: '친구 요청을 찾을 수 없어요.' });
      const from = db.users.find((item) => item.id === request.fromId);
      if (!from) {
        db.friendRequests = db.friendRequests.filter((item) => item.id !== request.id);
        saveDb(db);
        return send(res, 404, { error: '상대 계정을 찾을 수 없어요.' });
      }
      user.friendIds = Array.from(new Set([...(user.friendIds || []), from.id]));
      from.friendIds = Array.from(new Set([...(from.friendIds || []), user.id]));
      db.friendRequests = db.friendRequests.filter(
        (item) =>
          item.id !== request.id &&
          !((item.fromId === user.id && item.toId === from.id) || (item.fromId === from.id && item.toId === user.id)),
      );
      saveDb(db);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/decline') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const body = await readBody(req);
      const requestId = String(body.requestId || '');
      const request = db.friendRequests.find((item) => item.id === requestId);
      if (!request || (request.toId !== user.id && request.fromId !== user.id)) {
        return send(res, 404, { error: '친구 요청을 찾을 수 없어요.' });
      }
      db.friendRequests = db.friendRequests.filter((item) => item.id !== request.id);
      saveDb(db);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/api/chats') {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const threads = db.chats
        .filter((chat) => chat.userA === user.id || chat.userB === user.id)
        .map((chat) => {
          const peerId = chat.userA === user.id ? chat.userB : chat.userA;
          const peer = db.users.find((item) => item.id === peerId);
          const last = chat.messages[chat.messages.length - 1] ?? null;
          return {
            peer: peer ? friendPreview(peer) : null,
            lastMessage: last
              ? { id: last.id, fromId: last.fromId, text: last.text, createdAt: last.createdAt, mine: last.fromId === user.id }
              : null,
          };
        })
        .filter((row) => row.peer)
        .sort((a, b) => (b.lastMessage?.createdAt ?? 0) - (a.lastMessage?.createdAt ?? 0));
      const friendRows = (user.friendIds || [])
        .map((id) => db.users.find((item) => item.id === id))
        .filter(Boolean)
        .filter((friend) => !threads.some((row) => row.peer.id === friend.id))
        .map((friend) => ({ peer: friendPreview(friend), lastMessage: null }));
      return send(res, 200, { chats: [...threads, ...friendRows] });
    }

    const chatMatch = url.pathname.match(/^\/api\/chats\/([^/]+)$/);
    if (chatMatch && (req.method === 'GET' || req.method === 'POST')) {
      const db = loadDb();
      const user = findUserByToken(db, req);
      if (!user) return send(res, 401, { error: '로그인이 필요해요.' });
      const peer = db.users.find((item) => item.id === decodeURIComponent(chatMatch[1]));
      if (!peer) return send(res, 404, { error: '상대를 찾을 수 없어요.' });
      if (!areFriends(user, peer)) return send(res, 403, { error: '친구가 된 뒤에 채팅할 수 있어요.' });
      if (req.method === 'GET') {
        const chat = findChat(db, user.id, peer.id);
        return send(res, 200, {
          peer: friendPreview(peer),
          messages: (chat?.messages ?? []).map((item) => ({
            id: item.id,
            fromId: item.fromId,
            text: item.text,
            createdAt: item.createdAt,
            mine: item.fromId === user.id,
          })),
        });
      }
      const body = await readBody(req);
      const text = String(body.text || '').trim();
      if (!text) return send(res, 400, { error: '메시지를 입력해 주세요.' });
      const chat = ensureChat(db, user.id, peer.id);
      const message = { id: crypto.randomUUID(), fromId: user.id, text: text.slice(0, 1000), createdAt: Date.now() };
      chat.messages.push(message);
      saveDb(db);
      return send(res, 201, {
        message: { id: message.id, fromId: message.fromId, text: message.text, createdAt: message.createdAt, mine: true },
      });
    }

    send(res, 404, { error: '없는 요청이에요.' });
  } catch (err) {
    console.error(err);
    send(res, 500, { error: '서버 오류가 났어요.' });
  }
});

// Ensure exhibit demo accounts exist before accepting traffic
loadDb();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`mypt server http://localhost:${PORT}`);
  console.log(`phone / LAN   http://0.0.0.0:${PORT}`);
  console.log(`data store    ${diskWritable ? DATA_FILE : 'in-memory (ephemeral)'}`);
  if (fs.existsSync(PUBLIC_DIR)) {
    console.log(`web static    ${PUBLIC_DIR}`);
  } else {
    console.log('web static    (missing — run npm run build)');
  }
});
