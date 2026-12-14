import assert from 'node:assert/strict';

// rustc 1.98.1 already expanded each dependency's procedural macros in the
// native build. Keep their original hashes, definitions and source maps so
// rustc can resolve spans in generated methods. Drop the host library loader.
// Layout: compiler/rustc_metadata/src/rmeta/{mod,decoder}.rs at 48a229cea.
export function macroMetadata(binary) {
  const tag = Buffer.from('rustc 1.98.1 (48a229cea 2026-09-01)');
  const header = Buffer.from('rust\0\0\0\n');
  let start = binary.indexOf(header);
  while (start >= 0 && (binary[start + 16] !== tag.length ||
    !binary.subarray(start + 17, start + 17 + tag.length).equals(tag))) {
    start = binary.indexOf(header, start + 1);
  }
  assert(start >= 0, 'Missing Rust metadata');
  const root = start + Number(binary.readBigUInt64LE(start + 8));
  const end = binary.indexOf('rust-end-file', root);
  assert(root > start && end > root && end - root < 4096, 'Invalid crate root');
  let pos = root;
  function read() {
    let value = 0;
    for (let shift = 0; shift < 32 && pos < end; shift += 7) {
      const byte = binary[pos++];
      value += (byte & 127) * 2 ** shift;
      if (byte < 128) return value;
    }
    throw new Error('Invalid ULEB128 in crate root');
  }
  function string() {
    const len = read();
    const value = binary.toString('utf8', pos, pos + len);
    pos += len;
    assert.equal(binary[pos++], 0xc1);
    return value;
  }
  // CrateHeader. We only ship metadata for the wasm target, no executable macro code.
  assert.equal(read(), 0);
  string(); // native target
  const targetEnd = pos;
  pos += 16; // crate hash
  assert.equal(read(), 0);
  const name = string();
  const flag = pos;
  assert.equal(read(), 1); // is_proc_macro_crate
  assert.equal(read(), 0); // is_stub
  const suffix = string();
  assert.match(name + suffix, /^\w+-[a-f0-9]{16}$/);
  pos += 8; // stable crate ID
  assert.equal(read(), 0); // required panic strategy
  assert.equal(read(), 0); // panic in drop
  read(); // edition
  for (let i = 0; i < 4; i++) assert.equal(read(), 0); // allocator and panic booleans
  let previous = false;
  for (let i = 0; i < 15; i++) {
    if (read()) { read(); previous = true; } // non-empty LazyArray has an offset
  }
  const macros = pos;
  assert.equal(read(), 1); // Some(ProcMacroData)
  read(); // declaration index
  assert.equal(read(), 0); // no stability field
  assert(read() > 0); // macro count
  const macroDistance = read();
  const tables = pos;
  read(); read(); // first table width and length
  const next = pos;
  // Lazy offsets run backwards from the root for the first entry, then forwards.
  // Skipping ProcMacroData merges two distances without moving any actual data.
  const distance = macroDistance + (previous ? read() : -read());
  assert(distance >= 0);
  const encoded = [];
  for (let n = distance; ; n >>>= 7) {
    encoded.push((n & 127) | (n >= 128 ? 128 : 0));
    if (n < 128) break;
  }
  const target = 'wasm32-unknown-unknown';
  const data = Buffer.concat([
    binary.subarray(start, root), Buffer.from([0, target.length]), Buffer.from(target),
    binary.subarray(targetEnd - 1, flag), Buffer.from([0]),
    binary.subarray(flag + 1, macros), Buffer.from([0]),
    binary.subarray(tables, next), Buffer.from(encoded), binary.subarray(pos, end + 13)
  ]);
  return { name: 'lib' + name + suffix + '.rmeta', data };
}
