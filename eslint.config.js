import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

const MODULES = ['planner', 'calories', 'workout', 'notes']

/** Architecture rules from CLAUDE.md, enforced by lint. */
const restrict = (files, patterns, ignores = []) => ({
  files,
  ignores,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
})

export default tseslint.config(
  { ignores: ['dist', '.tools', 'node_modules', 'dev-dist'] },
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  restrict(
    ['src/shared/**'],
    [{ group: ['@/app/*', '@/modules/*', '**/app/*', '**/modules/*'], message: 'shared/ não conhece app/ nem módulos.' }],
  ),
  restrict(
    ['src/app/**'],
    [{ group: ['@/modules/*/*', '**/modules/*/*'], message: 'app/ só conhece o index.ts de cada módulo.' }],
  ),
  ...MODULES.flatMap((name) => {
    const isolation = {
      group: ['@/app/*', '@/modules/*', '**/app/*', ...MODULES.filter((m) => m !== name).map((m) => `**/${m}/**`)],
      message: 'Um módulo não importa de app/ nem de outro módulo.',
    }
    return [
      restrict([`src/modules/${name}/**`], [isolation]),
      restrict(
        [`src/modules/${name}/**/*.tsx`],
        [isolation, { group: ['dexie', '@/shared/db'], allowTypeImports: true, message: 'Componentes usam as funções de dados do módulo.' }],
        ['**/*.test.tsx'],
      ),
    ]
  }),
)
