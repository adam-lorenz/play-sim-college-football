import { createHash } from 'node:crypto';

/**
 * `JSON.parse` keeps only the last of two equal keys, so a pack with two entries
 * for one id would lose one silently. This scans already-valid JSON text and
 * returns every key that repeats inside one object, with its line number.
 */
export function findDuplicateKeys(text: string): string[] {
  const duplicates: string[] = [];
  const objects: Array<Set<string> | undefined> = [];
  let line = 1;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '\n') {
      line++;
    } else if (char === '{') {
      objects.push(new Set());
    } else if (char === '[') {
      objects.push(undefined);
    } else if (char === '}' || char === ']') {
      objects.pop();
    } else if (char === '"') {
      const start = index;
      index++;
      while (text[index] !== '"') {
        index += text[index] === '\\' ? 2 : 1;
      }
      let next = index + 1;
      while (/\s/.test(text[next] ?? '')) {
        next++;
      }
      const keys = objects[objects.length - 1];
      if (text[next] === ':' && keys) {
        const key = JSON.parse(text.slice(start, index + 1)) as string;
        if (keys.has(key)) {
          duplicates.push('line ' + line + ': duplicate key ' + JSON.stringify(key));
        }
        keys.add(key);
      }
    }
  }
  return duplicates;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return '[' + value.map(canonical).join(',') + ']';
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonical(record[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

/**
 * The checksum a manifest records: SHA-256 of the canonical JSON (sorted keys,
 * no whitespace) of `{ <file name>: <parsed content> }` for the pack's content
 * files. Whitespace and line endings (a Windows checkout) do not change it.
 */
export function packChecksum(content: Record<string, unknown>): string {
  return 'sha256:' + createHash('sha256').update(canonical(content)).digest('hex');
}
