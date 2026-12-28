import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['yard/vendor/', 'helm/vendor/', '.*/'] },
  js.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-var': 'error',
    },
  },
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs' } },
  { files: ['{yard,helm}/**/*.js'], languageOptions: { globals: globals.browser } },
];
