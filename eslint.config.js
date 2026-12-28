import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'App/backend/db/generated/**'] },
  ...tseslint.configs.recommended,
);
