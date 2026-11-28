function writeValue(value: unknown, path: string, ancestors: Set<object>): string {
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new TypeError('Expected an integer at ' + path);
    }
    return JSON.stringify(value);
  }

  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }

  if (typeof value !== 'object') {
    throw new TypeError('Expected JSON data at ' + path);
  }
  if (ancestors.has(value)) {
    throw new TypeError('Circular event data at ' + path);
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      const items: string[] = [];
      for (let index = 0; index < value.length; index++) {
        items.push(writeValue(value[index], path + '[' + index + ']', ancestors));
      }
      return '[' + items.join(',') + ']';
    }

    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Expected a JSON object at ' + path);
    }

    const record = value as Record<string, unknown>;
    // Emit the keys directly so JSON's integer-index ordering cannot reorder them.
    const keys = Object.keys(record).sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
    const entries = keys.map((key) => {
      const quoted = JSON.stringify(key);
      const childPath = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key)
        ? path + '.' + key
        : path + '[' + quoted + ']';
      return quoted + ':' + writeValue(record[key], childPath, ancestors);
    });
    return '{' + entries.join(',') + '}';
  } finally {
    ancestors.delete(value);
  }
}

/** Serialize JSON event data with sorted keys, validating every numeric value. */
export function canonicalize(event: unknown): string {
  return writeValue(event, '$', new Set());
}
