/** Reads zip archives with nothing but DecompressionStream, a web standard in Deno and Node. */
const END_OF_ARCHIVE = 0x06054b50, DIRECTORY_ENTRY = 0x02014b50, LOCAL_HEADER = 0x04034b50;
const END_BYTES = 22, LONGEST_COMMENT = 65_535, ENTRY_BYTES = 46, LOCAL_BYTES = 30;
const STORED = 0, DEFLATED = 8;

type Entry = { name: string; method: number; compressed: number; offset: number };

/** From the central directory, so an archive whose sizes follow the data works too. */
function entriesOf(bytes: Uint8Array): Entry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - END_BYTES; i >= Math.max(0, bytes.length - END_BYTES - LONGEST_COMMENT); i--) {
    if (view.getUint32(i, true) === END_OF_ARCHIVE) { end = i; break; }
  }
  if (end === -1) throw new Error("not a zip archive");
  const entries: Entry[] = [];
  let at = view.getUint32(end + 16, true);
  // By the entries' own marks, not the count at the end, which some writers leave at zero.
  while (at + ENTRY_BYTES <= end && view.getUint32(at, true) === DIRECTORY_ENTRY) {
    const [name, extra, comment] = [28, 30, 32].map((field) => view.getUint16(at + field, true));
    entries.push({ name: new TextDecoder().decode(bytes.subarray(at + ENTRY_BYTES, at + ENTRY_BYTES + name)), method: view.getUint16(at + 10, true), compressed: view.getUint32(at + 20, true), offset: view.getUint32(at + 42, true) });
    at += ENTRY_BYTES + name + extra + comment;
  }
  if (entries.length === 0) throw new Error("zip central directory not found");
  return entries;
}

async function textOf(bytes: Uint8Array, { method, compressed, offset }: Entry): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(offset, true) !== LOCAL_HEADER) throw new Error("zip local header not found");
  const start = offset + LOCAL_BYTES + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
  const data = bytes.subarray(start, start + compressed);
  if (method === STORED) return new TextDecoder().decode(data);
  if (method !== DEFLATED) throw new Error(`unsupported zip compression ${method}`);
  // BufferSource, not Uint8Array: TS 5.9 types DecompressionStream's input that way and
  // rejected the Uint8Array stream (Dependabot PR #2). Valid under 5.8 too.
  const source = new ReadableStream<BufferSource>({ start(controller) { controller.enqueue(data.slice()); controller.close(); } });
  return await new Response(source.pipeThrough(new DecompressionStream("deflate-raw"))).text();
}

/** The first file in a zip archive, as text. */
export async function unzipFirstFile(bytes: Uint8Array): Promise<string> {
  return await textOf(bytes, entriesOf(bytes)[0]);
}

/** One file of an archive by its name, as text. The others are not unpacked. */
export async function unzipFile(bytes: Uint8Array, name: string): Promise<string> {
  const entry = entriesOf(bytes).find((e) => e.name === name);
  if (!entry) throw new Error(`${name} is not in the zip archive`);
  return await textOf(bytes, entry);
}
