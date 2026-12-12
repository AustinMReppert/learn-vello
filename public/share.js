// Store a compressed UTF-8 snapshot in the fragment. Bound both the URL and
// the expanded bytes because anyone can construct a link.
const maxBytes = 64 * 1024;
const invalid = 'This scene link is incomplete or invalid. Ask for a new link or choose an example.';

export async function sceneLink(code) {
  const bytes = new TextEncoder().encode(code);
  if (bytes.length > maxBytes) throw new Error('This scene exceeds 64 KiB. Use Download to share the Rust file.');
  const compressed = new Response(bytes).body.pipeThrough(new CompressionStream('gzip'));
  const data = new Uint8Array(await new Response(compressed).arrayBuffer());
  const base64 = btoa(Array.from(data, b => String.fromCharCode(b)).join(''));
  const payload = base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return new URL('/#code=' + payload, location.href).href;
}

export async function readScene(hash) {
  try {
    if (hash.length > 90000 || !/^#code=[A-Za-z0-9_-]+$/.test(hash)) throw new Error();
    const base64 = hash.slice(6).replaceAll('-', '+').replaceAll('_', '/');
    const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const reader = new Response(data).body.pipeThrough(new DecompressionStream('gzip')).getReader();
    const bytes = new Uint8Array(maxBytes);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        await reader.cancel();
        throw new Error();
      }
      bytes.set(value, size);
      size += value.length;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size));
  } catch {
    throw new Error(invalid);
  }
}

export function enableSharing(editor) {
  const dialog = document.querySelector('#share-dialog');
  const field = dialog.querySelector('#share-url');
  const copy = dialog.querySelector('#copy-link');
  const note = dialog.querySelector('#share-note');
  const description = note.textContent;

  document.querySelector('#share').onclick = async () => {
    note.textContent = description;
    copy.textContent = 'Copy link';
    field.parentElement.hidden = false;
    try {
      field.value = await sceneLink(editor.getValue());
    } catch (error) {
      field.parentElement.hidden = true;
      note.textContent = error.message;
    }
    dialog.showModal();
    if (!field.parentElement.hidden) field.select();
  };
  field.onclick = () => field.select();
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      copy.textContent = 'Copied!';
    } catch {
      field.focus();
      field.select();
      note.textContent = 'Copy the selected link using your browser’s Copy command.';
    }
  };
}
