import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import lit from 'eslint-plugin-lit';
import litA11y from 'eslint-plugin-lit-a11y';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['node_modules/', '.superpowers/'] },
  // A disable comment that no longer suppresses anything is an error, so none go stale.
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },

  // Everywhere: the base rules and sorted imports/exports.
  js.configs.recommended,
  {
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      // One import statement per module (plus a separate `import type` where
      // a side-effect import registers a card whose class is only a type).
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      // Markup from strings goes through renderMarkup (src/shared/markup.ts),
      // whose inert <template> parse is the one allowed innerHTML. Every other
      // way to turn a string into live DOM is banned as well.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'AssignmentExpression > MemberExpression.left:matches([property.name=/^(innerHTML|outerHTML)$/], [property.value=/^(innerHTML|outerHTML)$/])',
          message:
            'Do not assign innerHTML/outerHTML: render with Lit, or use renderMarkup() for markup strings.',
        },
        {
          selector:
            'CallExpression > MemberExpression.callee:matches([property.name=/^(insertAdjacentHTML|createContextualFragment|parseFromString|setHTMLUnsafe|parseHTMLUnsafe)$/], [property.value=/^(insertAdjacentHTML|createContextualFragment|parseFromString|setHTMLUnsafe|parseHTMLUnsafe)$/])',
          message: 'Do not parse strings into DOM: render with Lit, or use renderMarkup().',
        },
        {
          selector:
            "CallExpression > MemberExpression.callee[object.name='document']:matches([property.name=/^(write|writeln)$/], [property.value=/^(write|writeln)$/])",
          message: 'Do not use document.write: render with Lit.',
        },
      ],
      // Lit's escape hatches for unescaped markup.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^lit(-html)?/(directives/unsafe-(html|svg|mathml)|static-html)(\\.js)?$',
              message: 'Unescaped markup is banned: render with Lit, or use renderMarkup().',
            },
          ],
        },
      ],
    },
  },

  // TypeScript (source, tests, root configs): strict, type-aware rules.
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Options, not relaxations of intent: each keeps the rule on and only
      // accepts one idiom the code uses on purpose.
      // `(e) => this.open(e)` is how Lit binds events; braces would only add noise.
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      // Numbers read naturally in template literals (`${px}px`); every other
      // non-string type still needs an explicit String() (as in the strict preset).
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        {
          allowNumber: true,
          allowAny: false,
          allowBoolean: false,
          allowNullish: false,
          allowRegExp: false,
          allowNever: false,
        },
      ],
      // For strings `||` deliberately treats an empty value (a cleared editor field) as unset.
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        { ignorePrimitives: { string: true } },
      ],
      // `_name` marks a parameter that a default implementation ignores on purpose.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // The source: Lit template checks, accessibility, no stray console output.
  {
    files: ['src/**/*.ts'],
    extends: [lit.configs['flat/recommended'], litA11y.configs.recommended],
    rules: { 'no-console': 'error' },
  },

  // Tests: relax the few strict rules that fight test idioms (see CONTRIBUTING.md).
  {
    files: ['test/**/*.ts'],
    rules: {
      // Queries into a card's shadow root are known to match in a passing test;
      // `!` keeps the assertion readable and a miss fails the test anyway.
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  // Node scripts and plain-JS config files: no type information.
  {
    files: ['**/*.{js,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },

  prettier,
);
