import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL?.trim();

/**
 * Realtime transport.
 *
 * The app ships as a frontend-only demo, so there is usually no socket server
 * to talk to. Without a configured URL, socket.io would fall back to the page
 * origin and retry forever, flooding the console with connection errors.
 *
 * When VITE_SOCKET_URL is empty we stay in local mode: the same emit/on API
 * works, events are delivered synchronously to in-app listeners, and nothing
 * hits the network. Point the env var at a real server and the identical calls
 * start going over the wire.
 */
export const isSocketEnabled = Boolean(SOCKET_URL);

const transportSocket = isSocketEnabled
  ? io(SOCKET_URL, {
      autoConnect: false,
      transports: ["websocket"],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    })
  : null;

const listeners = new Map();

const notifyLocal = (eventName, payload) => {
  const eventListeners = listeners.get(eventName);
  if (!eventListeners) return;
  // Copy before iterating: a handler may unsubscribe itself.
  [...eventListeners].forEach((callback) => {
    try {
      callback(payload);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error(`socket listener for "${eventName}" threw`, error);
      }
    }
  });
};

const socket = {
  isEnabled: isSocketEnabled,

  connect: () => {
    if (!transportSocket) return socket;
    transportSocket.connect();
    return socket;
  },

  disconnect: () => {
    if (!transportSocket) return socket;
    transportSocket.disconnect();
    return socket;
  },

  on: (eventName, callback) => {
    if (!listeners.has(eventName)) {
      listeners.set(eventName, new Set());
      // Mirror server-sent events into the same local fan-out.
      transportSocket?.on(eventName, (payload) =>
        notifyLocal(eventName, payload),
      );
    }
    listeners.get(eventName).add(callback);
    return socket;
  },

  off: (eventName, callback) => {
    const eventListeners = listeners.get(eventName);
    if (eventListeners) {
      eventListeners.delete(callback);
      if (eventListeners.size === 0) listeners.delete(eventName);
    }
    return socket;
  },

  emit: (eventName, payload) => {
    notifyLocal(eventName, payload);
    if (transportSocket?.connected) transportSocket.emit(eventName, payload);
    return socket;
  },
};

export default socket;
