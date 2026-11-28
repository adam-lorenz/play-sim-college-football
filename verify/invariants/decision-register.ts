import { readFileSync } from 'node:fs';

export default {
  id: 'I-001',
  description: 'The decision register exists and contains its title',
  check() {
    const register = readFileSync(
      new URL('../../docs/plan/01-decisions.md', import.meta.url),
      'utf8',
    );
    if (!register.includes('Decision Register')) {
      throw new Error('docs/plan/01-decisions.md is missing the text "Decision Register"');
    }
  },
};
