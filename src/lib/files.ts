/** The files inside a chat: every code block of the answers, with a name, ready to download. */
export interface MadeFile { name: string; body: string }

const EXT: Record<string, string> = { javascript: 'js', js: 'js', jsx: 'jsx', typescript: 'ts', ts: 'ts', tsx: 'tsx', python: 'py', py: 'py', html: 'html', css: 'css', json: 'json', sql: 'sql', bash: 'sh', sh: 'sh', powershell: 'ps1', java: 'java', php: 'php', c: 'c', cpp: 'cpp', markdown: 'md', md: 'md', yaml: 'yml', xml: 'xml' };

export function filesIn(answers: string[]): MadeFile[] {
  const found = new Map<string, string>();
  let n = 0;
  for (const text of answers) {
    const block = /```([\w+-]*)[^\n]*\n([\s\S]*?)\n[ \t]*```/g;
    for (let m = block.exec(text); m; m = block.exec(text)) {
      // The name is on the line just above the block, when the answer gives one.
      const above = text.slice(0, m.index).trimEnd().split('\n').pop() ?? '';
      const named = /([\w][\w./-]*\.[A-Za-z0-9]{1,6})[*`)\]:\s]*$/.exec(above)?.[1];
      const name = named && !named.includes('..') ? named : `file-${++n}.${EXT[m[1].toLowerCase()] ?? 'txt'}`;
      found.set(name, `${m[2]}\n`); // a later version of a file replaces the earlier one
    }
  }
  return [...found].map(([name, body]) => ({ name, body }));
}

export function download(name: string, data: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** A plain ZIP (files stored, not squeezed), written by hand so the app needs no library. */
export function zip(files: MadeFile[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), out: number[] = [], index: number[] = [];
  const put = (to: number[], value: number, bytes: number) => { for (let i = 0; i < bytes; i++) to.push((value >>> (8 * i)) & 255); };
  for (const f of files) {
    const name = enc.encode(f.name), body = enc.encode(f.body), crc = crc32(body), at = out.length;
    // 0x0800 says names are UTF-8; 0x21 is 1 January 1980.
    const common = (to: number[]) => { put(to, 20, 2); put(to, 0x0800, 2); put(to, 0, 2); put(to, 0, 2); put(to, 0x21, 2); put(to, crc, 4); put(to, body.length, 4); put(to, body.length, 4); put(to, name.length, 2); put(to, 0, 2); };
    put(out, 0x04034b50, 4); common(out);
    for (const b of name) out.push(b);
    for (const b of body) out.push(b);
    put(index, 0x02014b50, 4); put(index, 20, 2); common(index); put(index, 0, 2); put(index, 0, 2); put(index, 0, 2); put(index, 0, 4); put(index, at, 4);
    for (const b of name) index.push(b);
  }
  const start = out.length;
  for (const b of index) out.push(b);
  put(out, 0x06054b50, 4); put(out, 0, 4); put(out, files.length, 2); put(out, files.length, 2); put(out, index.length, 4); put(out, start, 4); put(out, 0, 2);
  return new Uint8Array(out);
}
