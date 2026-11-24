import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/', 'coverage/', '.tmp/', '.cache/', 'themes/', 'previews/', 'data/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      // Numeric code: index access is checked by noUncheckedIndexedAccess instead.
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
);
