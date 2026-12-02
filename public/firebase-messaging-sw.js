importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyA2u0hX8pK2wN6Q9zL3vE8rT4yF7cH1mJ0",
  authDomain: "gen-lang-client-0771186673.firebaseapp.com",
  projectId: "gen-lang-client-0771186673",
  storageBucket: "gen-lang-client-0771186673.firebasestorage.app",
  messagingSenderId: "1068208527138",
  appId: "1:1068208527138:web:571baa828bdce8cb92777b"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notificationTitle = payload?.notification?.title || payload?.data?.title || "Clube Pioneiros D'Alvorada";
  const notificationOptions = {
    body: payload?.notification?.body || payload?.data?.body || 'Nova notificação oficial do clube.',
    icon: '/assets/aistudio/logo.png',
    badge: '/assets/aistudio/logo.png',
    vibrate: [200, 100, 200],
    data: payload?.data || {},
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Ação de clique na notificação nativa do sistema operativo
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
    })
  );
});
