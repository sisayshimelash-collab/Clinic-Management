import { io } from 'socket.io-client';
import { loadAuth } from '../../lib/storage.js';

let socket = null;
let onUnauthorized = null;

// AuthProvider registers its logout here. (The socket client cannot import the auth context:
// the context calls disconnectSocket() on logout, which would make the two files import each other.)
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// One shared connection for the whole app.
export function getSocket() {
  if (socket) return socket;

  socket = io(import.meta.env.VITE_API_URL, {
    // A function, so every (re)connection uses the token that is stored right now.
    auth: (send) => send({ token: loadAuth()?.token }),
    reconnection: true,
  });

  socket.on('connect_error', (err) => {
    // The server refuses a missing, invalid or expired token with "unauthorized": sign the user out.
    if (err?.message === 'unauthorized') onUnauthorized?.();
  });

  return socket;
}

export function disconnectSocket() {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
}
