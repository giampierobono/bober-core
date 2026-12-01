import { defineConfig } from 'vitest/config';

/**
 * The whole suite again, compiled the way a consumer may compile the core:
 * `useDefineForClassFields: true` and no `experimentalDecorators` (e.g. from
 * `node_modules`, where the core's own tsconfig is not applied).
 * `test/field-semantics.test.ts` checks that these semantics are in effect.
 */
export default defineConfig({
  tsconfig: './tsconfig.define-fields.json',
  test: {
    environment: 'happy-dom',
    include: ['test/**/*.test.ts'],
    env: { BOBER_FIELDS: 'define' },
  },
});
