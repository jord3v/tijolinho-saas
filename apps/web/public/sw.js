// Service worker do Tijolinho. Versão: 2026-12-21.2
//
// Estratégia conservadora de propósito: este SW NÃO guarda cache de
// HTML, JS, CSS nem API. Ele existe para receber push e abrir o app
// no destino certo. Sem cache, um deploy novo nunca fica preso numa
// versão velha do front — o navegador sempre busca da rede, como
// antes do PWA. Não adicione cache aqui sem pensar no deploy.
//
// Ao ativar, apaga qualquer Cache Storage que exista (versões
// antigas ou experimentos) para o app instalado nunca servir tela
// velha, e assume as janelas abertas na hora (clients.claim). A
// página detecta a troca de controlador e oferece "nova versão".

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        /* sem Cache Storage, nada a limpar */
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Tijolinho";
  const options = {
    body: data.body || "Você tem um aviso novo.",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.tag || "tijolinho-notification",
    data: { url: data.url || "/notificacoes" },
  };
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      try {
        if (typeof data.badgeCount === "number" && self.navigator && "setAppBadge" in self.navigator) {
          if (data.badgeCount > 0) await self.navigator.setAppBadge(data.badgeCount);
          else await self.navigator.clearAppBadge();
        }
      } catch {
        /* badge é enfeite: nunca derruba a notificação */
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/notificacoes";
  event.waitUntil(
    (async () => {
      const url = new URL(target, self.location.origin).href;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(url);
              return;
            } catch {
              /* segue para abrir janela nova */
            }
          } else {
            return;
          }
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});

// O navegador trocou a assinatura (expirou/rotacionou): assina de novo
// com a chave ATUAL do servidor e avisa o servidor, que remove a
// antiga. Se algo falhar aqui, a próxima abertura do app reconcilia.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const old = event.oldSubscription;
      let key = old && old.options ? old.options.applicationServerKey : null;
      try {
        const res = await fetch("/api/push/status", { credentials: "include" });
        if (res.ok) {
          const status = await res.json();
          if (status && status.publicKey) {
            const raw = atob(
              status.publicKey.replace(/-/g, "+").replace(/_/g, "/") +
                "=".repeat((4 - (status.publicKey.length % 4)) % 4),
            );
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
            key = bytes;
          }
        }
      } catch {
        /* mantém a chave antiga */
      }
      if (!key) return;
      const sub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      const json = sub.toJSON();
      await fetch("/api/push/subscriptions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          replacesEndpoint: old ? old.endpoint : undefined,
        }),
      });
    })().catch(() => undefined),
  );
});
