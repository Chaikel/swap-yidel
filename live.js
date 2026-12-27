const { WebSocketServer, WebSocket } = require('ws');
const { randomUUID } = require('node:crypto');
const { sessionKey } = require('./auth');

function attachLive(server, db) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const session = db.prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?');
  const userFor = key => session.get(key, Date.now())?.user_id;

  server.on('upgrade', (req, socket, head) => {
    const origin = (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host;
    if (req.url !== '/live' || req.headers.origin !== origin) {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    }
    const key = sessionKey(req);
    const user = userFor(key);
    if (!user) return socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    sockets.handleUpgrade(req, socket, head, ws => {
      ws.key = key;
      ws.user = user;
      ws.id = randomUUID();
      ws.alive = true;
      ws.on('pong', () => { ws.alive = true; });
      ws.on('error', () => ws.terminate());
      ws.on('message', () => ws.close(1008, 'Read only'));
      ws.send(JSON.stringify({ type: 'ready', id: ws.id }));
    });
  });

  function active(ws) {
    if (ws.readyState !== WebSocket.OPEN) return false;
    if (userFor(ws.key) === ws.user) return true;
    ws.close(4001, 'Session ended');
    return false;
  }

  const timer = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate();
      else if (active(ws)) {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 25000);
  timer.unref();
  server.on('close', () => clearInterval(timer));

  return (users, event, sender) => {
    for (const ws of sockets.clients) {
      if (ws.id !== sender && users.has(ws.user) && active(ws)) ws.send(JSON.stringify(event));
    }
  };
}

// The owner and accepted members of a board.
function boardAudience(db, board) {
  return new Set(db.prepare(`
    SELECT owner_id AS user_id FROM boards WHERE id = ?
    UNION SELECT user_id FROM board_members WHERE board_id = ? AND accepted = 1
  `).all(board, board).map(row => row.user_id));
}

// Send only change signals. The browser fetches data through the normal permission checks.
function watchChanges(req, res, next) {
  const publish = req.app.locals.publish;
  if (!publish || !['POST', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const db = req.app.locals.db;
  const [, first, second, third, fourth] = req.path.split('/');
  const invitation = first === 'invitations';
  const board = invitation
    ? db.prepare('SELECT board_id FROM board_members WHERE id = ? AND user_id = ?')
      .get(second, req.user.id)?.board_id
    : Number(first);
  const membership = invitation || second === 'members';
  const previous = board && !second ? boardAudience(db, board) : [];
  const pending = board && !second && req.method === 'DELETE'
    ? db.prepare('SELECT user_id FROM board_members WHERE board_id = ? AND accepted = 0').all(board) : [];
  const removed = second === 'members' && third
    ? db.prepare('SELECT user_id FROM board_members WHERE board_id = ? AND id = ?').get(board, third)
    : null;

  res.once('finish', () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return;
    const sender = req.get('X-Tack-Connection');
    if (pending.length) publish(new Set(pending.map(row => row.user_id)), { type: 'inbox' }, sender);
    const users = new Set([req.user.id]);
    if (board) {
      for (const id of [...previous, ...boardAudience(db, board)]) users.add(id);
    }
    if (removed) publish(new Set([removed.user_id]), { type: 'removed', board }, sender);
    if (second === 'members' && req.method === 'POST') {
      const person = db.prepare('SELECT id FROM users WHERE email = ?').get(req.body.email.trim().toLowerCase());
      if (person) publish(new Set([person.id]), { type: 'inbox' }, sender);
    }
    const type = membership ? 'membership' : second === 'cards' && fourth === 'attachments' ? 'attachments'
      : second === 'cards' && fourth === 'comments' ? 'comments' : second ? 'content' : 'board';
    publish(users, { type, board, card: ['comments', 'attachments'].includes(type) ? Number(third) : undefined }, sender);
  });
  next();
}

module.exports = { attachLive, watchChanges, boardAudience };
