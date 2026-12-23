import { expect, it } from 'vitest'
import { ALL_ACHIEVEMENTS, MODULES } from './modules'

const unique = (values: string[]) => new Set(values).size === values.length

it('has no conflicts between modules', () => {
  expect(unique(MODULES.map((m) => m.id))).toBe(true)
  expect(unique(MODULES.map((m) => m.route))).toBe(true)
  expect(unique(MODULES.flatMap((m) => m.xpActions.map((a) => a.id)))).toBe(true)
  expect(unique(ALL_ACHIEVEMENTS.map((a) => a.id))).toBe(true)
})
it.each(MODULES)('$id follows the contract', (m) => {
  expect(m.route).toMatch(/^\/[a-z-]+$/)
  expect(['/progresso', '/ajustes']).not.toContain(m.route)
  expect(m.shortName.length).toBeLessThanOrEqual(9)
  expect(m.xpActions.length).toBeGreaterThan(0)
  for (const a of m.xpActions) {
    expect(a.moduleId).toBe(m.id)
    expect(a.id.startsWith(`${m.id}.`)).toBe(true)
    expect(a.xp).toBeGreaterThanOrEqual(0)
    expect(a.dailyLimit).toBeGreaterThan(0)
  }
  const actions = m.xpActions.map((a) => a.id)
  for (const a of m.achievements) if (a.metric.type === 'actionCount') expect(actions).toContain(a.metric.action)
})
