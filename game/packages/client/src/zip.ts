/** JSON, gzipped, and back: for what goes to a friend (land-share.ts) or into a file (save-file.ts). */
export async function zipped(v: unknown): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
/** Throws when it isn't one, or unpacks past `cap` bytes: it may come from a stranger. */
export async function unzipped(b: Uint8Array, cap: number): Promise<unknown> {
  const reader = new Blob([b] as BlobPart[]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(), parts: Uint8Array[] = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > cap) { void reader.cancel(); throw new Error('too large'); }
    parts.push(value);
  }
  return JSON.parse(await new Blob(parts as BlobPart[]).text());
}
