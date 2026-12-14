// A static host cannot configure the headers needed by WebAssembly threads.
// Leave all other requests (including the large toolchain assets) untouched.
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.mode !== 'navigate' && request.destination !== 'worker') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).then(response => {
    if (!response.ok) return response;
    const headers = new Headers(response.headers);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }));
});
