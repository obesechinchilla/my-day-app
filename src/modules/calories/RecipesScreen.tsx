import { useState } from 'react'
import { Link, navigate } from '@/shared/lib/router'
import { formatNumber, plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, ChevronRightIcon, EmptyState, PageHeader, PlusIcon, TextField } from '@/shared/ui'
import { BatchList } from './BatchList'
import { kcalByWeight } from './data'
import { listRecipes, portionOf, searchRecipes } from './recipes'
import { Tabs } from './Tabs'

/** With fewer recipes, everything already fits on the screen. */
const SEARCH_FROM = 6

export function RecipesScreen() {
  const today = useToday()
  const recipes = useLiveQuery(listRecipes)
  const [search, setSearch] = useState('')
  const found = searchRecipes(recipes ?? [], search)
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Receitas" />
      <Tabs current="recipes" />
      <Button icon={PlusIcon} className="w-full" onClick={() => navigate('/calorias/receitas/nova')}>
        Nova receita
      </Button>
      <BatchList day={today} />
      {recipes?.length === 0 && (
        <div className="mt-4">
          <EmptyState title="Monte sua primeira receita">
            Some os ingredientes, divida em porções e registre cada marmita com um toque.
          </EmptyState>
        </div>
      )}
      {!!recipes?.length && (
        <section aria-labelledby="recipes" className="mt-6">
          <h2 id="recipes" className="mb-2 text-lg font-bold">
            Suas receitas
          </h2>
          {recipes.length >= SEARCH_FROM && (
            <TextField
              type="search"
              enterKeyHint="search"
              label="Buscar receita ou ingrediente"
              hideLabel
              placeholder="Buscar receita ou ingrediente"
              className="mb-2"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}
          {found.length === 0 && <p className="text-muted">Nenhuma receita encontrada.</p>}
          <ul className="grid gap-2">
            {found.map((recipe) => (
              <li key={recipe.id}>
                <Link to={`/calorias/receitas/${recipe.id}`} className="bg-surface flex min-h-16 items-center gap-3 rounded-2xl px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{recipe.name}</span>
                    <span className="text-muted block text-sm tabular-nums">
                      {plural(recipe.servings, 'porção', 'porções')} de {formatNumber(kcalByWeight(portionOf(recipe)))} kcal
                    </span>
                  </span>
                  <ChevronRightIcon size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
