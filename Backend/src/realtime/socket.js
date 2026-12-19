import { Server } from 'socket.io';
import { env } from '../utils/env.js';
import { readUserFromToken } from '../utils/token.js';

const ALL_STAFF = ['role:reception', 'role:doctor'];

// Which rooms receive each event. Add new events here and nowhere else.
// Payloads never contain medical data.
export const EVENT_AUDIENCE = {
  'visit:created': ALL_STAFF,
  'visit:called': ALL_STAFF,
  'visit:notified': ALL_STAFF,
  'visit:updated': ALL_STAFF,
};

const MAX_TIMER_MS = 2 ** 31 - 1;

let io = null;

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN },
    // Clients never send data in version 1, so keep messages tiny.
    maxHttpBufferSize: 1e4,
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || token === '') throw new Error('no token');
      const { id, role, name, exp } = readUserFromToken(token);
      socket.data.user = { id, role, name };
      socket.data.exp = exp;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`role:${socket.data.user.role}`);

    // A session cannot outlive its token.
    const msLeft = Math.max(0, socket.data.exp * 1000 - Date.now());
    const timer = setTimeout(() => socket.disconnect(true), Math.min(msLeft, MAX_TIMER_MS));
    socket.on('disconnect', () => clearTimeout(timer));
    // No handlers for client events: anything a client sends is ignored.
  });

  return io;
}

// Called by controllers after the service has committed. Does nothing when sockets are not started (tests).
export function emitEvent(name, payload) {
  const rooms = EVENT_AUDIENCE[name];
  if (!rooms) throw new Error(`Unknown event: ${name}`);
  if (!io) return;
  rooms.forEach((room) => io.to(room).emit(name, payload));
}

export function closeSocket() {
  const current = io;
  io = null;
  return current ? current.close() : Promise.resolve();
}
