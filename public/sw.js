const CACHE_NAME = "tuiter-pwa-v2";
const PRECACHE_URLS = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/push-red.png",
  "/icons/push-gold.png",
  "/icons/push-blue.png",
  "/icons/push-purple.png",
  "/icons/push-badge.png",
];

// Mapa de chat activo por pestaña/ventana abierta para evitar notificaciones si ya está viendo ese chat
const activeChatByClientId = new Map();

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "TUITER_ACTIVE_CHAT") return;
  const senderId = event.source && "id" in event.source ? event.source.id : null;
  if (!senderId) return;

  if (typeof data.chatScope === "string" && data.chatScope.length > 0) {
    activeChatByClientId.set(senderId, data.chatScope);
  } else {
    activeChatByClientId.delete(senderId);
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(request).then(
          (cached) =>
            cached ||
            new Response("Sin conexión a internet.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
        )
      )
    );
    return;
  }

  const isPwaAsset =
    url.pathname === "/manifest.webmanifest" ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon" ||
    url.pathname === "/apple-icon";

  if (!isPwaAsset) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          void caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});

function isClientViewingChatScope(client, chatScope) {
  if (!chatScope || client.visibilityState !== "visible") {
    return false;
  }

  const tracked = activeChatByClientId.get(client.id);
  if (tracked) {
    return tracked === chatScope;
  }

  try {
    const clientUrl = new URL(client.url);
    if (clientUrl.pathname !== "/chat") return false;
    if (chatScope === "general") {
      return !clientUrl.searchParams.get("group") && clientUrl.searchParams.get("tab") !== "dm";
    }
    if (chatScope.startsWith("group:")) {
      const targetGroup = chatScope.slice("group:".length);
      return clientUrl.searchParams.get("group") === targetGroup;
    }
  } catch {
    return false;
  }

  return false;
}

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Tuiter", body: event.data.text() };
  }

  const title = typeof payload.title === "string" && payload.title ? payload.title : "Tuiter";
  const body = typeof payload.body === "string" ? payload.body : "";
  const icon =
    typeof payload.icon === "string" && payload.icon
      ? payload.icon
      : "/icons/push-red.png";
  const badge =
    typeof payload.badge === "string" && payload.badge
      ? payload.badge
      : "/icons/push-badge.png";
  const url = typeof payload.url === "string" && payload.url ? payload.url : "/";
  const tag = typeof payload.tag === "string" && payload.tag ? payload.tag : "tuiter-push";
  const chatScope =
    typeof payload.chatScope === "string" && payload.chatScope
      ? payload.chatScope
      : null;

  event.waitUntil(
    (async () => {
      if (chatScope) {
        const windowClients = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        const isOpenInForeground = windowClients.some((client) =>
          isClientViewingChatScope(client, chatScope)
        );
        if (isOpenInForeground) {
          return;
        }
      }

      await self.registration.showNotification(title, {
        body,
        icon,
        badge,
        tag,
        renotify: true,
        data: { url },
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/";
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if ("focus" in client) {
          try {
            if ("navigate" in client && typeof client.navigate === "function") {
              await client.navigate(targetUrl);
            }
            return await client.focus();
          } catch {
            // Intentar abrir una ventana nueva si navigate falla
          }
        }
      }

      if (self.clients.openWindow) {
        return await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
