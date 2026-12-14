export const root = '/vendor/rust/';

export async function download(file, store) {
  const url = root + file;
  const cached = await store?.match(url).catch(() => undefined);
  if (cached) return cached;
  let response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + file + ' (' + response.status + '). Run npm run build:compiler to prepare the static files.');
  // The Pages manifest uses .gz assets. The local server handles transport
  // compression itself, so its manifest keeps the original file extensions.
  if (file.endsWith('.gz')) {
    const body = response.body.pipeThrough(new DecompressionStream('gzip'));
    const type = file.endsWith('.wasm.gz') ? 'application/wasm' : 'application/octet-stream';
    response = new Response(body, { headers: { 'Content-Type': type } });
  }
  // Cache decoded bytes so repeat visits can skip decompression as well.
  // Continue compiling if the disk quota is full.
  store?.put(url, response.clone()).catch(() => {});
  return response;
}
