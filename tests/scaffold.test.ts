import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';

test('the test runner can load Node built-ins', () => {
  expect(createHash('sha256').digest()).toHaveLength(32);
});
