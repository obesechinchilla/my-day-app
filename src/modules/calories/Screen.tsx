import { Link } from '@/shared/lib/router'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { EmptyState, PageHeader } from '@/shared/ui'
import { DayScreen } from './DayScreen'
import { HistoryScreen } from './HistoryScreen'
import { RecipeEditor } from './RecipeEditor'
import { getRecipe } from './recipes'
import { RecipeScreen } from './RecipeScreen'
import { RecipesScreen } from './RecipesScreen'
import { ShoppingScreen } from './ShoppingScreen'

export function Screen({ path }: { path: string[] }) {
  const [section, id, action] = path
  if (section === 'compras') return <ShoppingScreen />
  if (section === 'historico') return <HistoryScreen />
  if (section === 'receitas' && !id) return <RecipesScreen />
  if (section === 'receitas' && id === 'nova') return <RecipeEditor key="nova" />
  if (section === 'receitas' && id) return <OpenRecipe key={id} id={id} editing={action === 'editar'} />
  return <DayScreen asked={section} />
}

function OpenRecipe({ id, editing }: { id: string; editing: boolean }) {
  const recipe = useLiveQuery(() => getRecipe(id), id)
  if (recipe === undefined) return null
  if (recipe) return editing ? <RecipeEditor recipe={recipe} /> : <RecipeScreen recipe={recipe} />
  return (
    <>
      <PageHeader title="Receitas" back="/calorias/receitas" />
      <EmptyState title="Esta receita não existe mais">
        <Link to="/calorias/receitas" className="inline-flex min-h-11 items-center font-bold underline">
          Ver receitas
        </Link>
      </EmptyState>
    </>
  )
}
