import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { BackupError, createBackup, db, parseBackup, restoreBackup } from '.'
import { AppDatabase } from './database'
import { BASE_INDEXES, migrateDump, MIGRATIONS, type Migration } from './migrations'
import { TABLES } from './tables'

const at = '2026-12-22T12:00:00.000Z'
const oldNote = { id: 'n1', body: 'Oi', title: '', tags: ['casa'], createdAt: at, updatedAt: at }
const note = { ...oldNote, pinned: false, reviewedAt: null, secret: null }

describe('backup', () => {
  it('exports and imports everything unchanged', async () => {
    await db.notes.add(note)
    await db.tasks.add({ id: 't1', title: 'Pagar conta', day: '2026-12-22', time: null, completedAt: null, repeatId: null, goalId: null, createdAt: at })
    const text = JSON.stringify(await createBackup())
    await db.notes.clear()
    await db.tasks.update('t1', { title: 'Outra' })
    await restoreBackup(parseBackup(text))
    expect(await db.notes.toArray()).toEqual([note])
    expect((await db.tasks.get('t1'))!.title).toBe('Pagar conta')
  })
  it('replaces data that is not in the backup', async () => {
    const empty = JSON.stringify(await createBackup())
    await db.notes.add(note)
    await restoreBackup(parseBackup(empty))
    expect(await db.notes.count()).toBe(0)
  })
  it.each([
    ['not JSON', 'nope'],
    ['null', 'null'],
    ['another file', '{"a":1}'],
    ['a newer version', JSON.stringify({ format: 'daily-app-backup', schemaVersion: 999, tables: {} })],
    ['a bad row', JSON.stringify({ format: 'daily-app-backup', schemaVersion: 1, tables: { notes: [{ ...note, tags: 'x' }] } })],
    ['a bad day', JSON.stringify({ format: 'daily-app-backup', schemaVersion: 1, tables: { tasks: [{ id: 't', title: '', day: '2026-02-30', time: null, completedAt: null, repeatId: null, createdAt: at }] } })],
    ['a non-list', JSON.stringify({ format: 'daily-app-backup', schemaVersion: 1, tables: { notes: {} } })],
  ])('rejects %s', (_, text) => expect(() => parseBackup(text)).toThrow(BackupError))
})

describe('migrations', () => {
  const sample: Migration[] = [
    {
      version: 2,
      indexes: { notes: 'id, updatedAt, pinned' },
      migrate: (dump) => ({ ...dump, notes: (dump.notes ?? []).map((n) => ({ ...(n as object), pinned: 0 })) }),
    },
  ]
  it('upgrades an existing database without losing data', async () => {
    const old = new AppDatabase('migration-test', [])
    await old.notes.add(note)
    old.close()
    const upgraded = new AppDatabase('migration-test', sample)
    expect(await upgraded.notes.toArray()).toEqual([{ ...note, pinned: 0 }])
    upgraded.close()
    await Dexie.delete('migration-test')
  })
  it('applies the same function to old backups, only for newer versions', () => {
    expect(migrateDump({ notes: [note] }, 1, sample)).toEqual({ notes: [{ ...note, pinned: 0 }] })
    expect(migrateDump({ notes: [note] }, 2, sample)).toEqual({ notes: [note] })
  })
  it('adds the water table to a version 1 database and accepts a version 1 backup', async () => {
    const old = new AppDatabase('migration-water', [])
    await old.table('notes').add(oldNote)
    old.close()
    const upgraded = new AppDatabase('migration-water')
    expect(await upgraded.notes.toArray()).toEqual([note])
    expect(await upgraded.water.count()).toBe(0)
    upgraded.close()
    await Dexie.delete('migration-water')

    const backup = parseBackup(JSON.stringify({ format: 'daily-app-backup', schemaVersion: 1, tables: { notes: [oldNote] } }))
    expect(backup.tables).toMatchObject({ notes: [note], water: [] })
  })
  it('keeps meals from version 2, without a weight', async () => {
    const meal = { id: 'm1', name: 'Almoço', kcal: 600, day: '2026-12-22', time: '12:00', createdAt: at }
    const old = new AppDatabase('migration-weight', MIGRATIONS.filter((m) => m.version <= 2))
    await old.table('meals').add(meal)
    old.close()
    const upgraded = new AppDatabase('migration-weight')
    expect(await upgraded.meals.toArray()).toEqual([{ ...meal, weight: null, batchId: null }])
    upgraded.close()
    await Dexie.delete('migration-weight')

    const backup = parseBackup(JSON.stringify({ format: 'daily-app-backup', schemaVersion: 2, tables: { meals: [meal] } }))
    expect(backup.tables.meals).toEqual([{ ...meal, weight: null, batchId: null }])
  })
  it('keeps tasks and meals from version 3 and adds the new tables', async () => {
    const task = { id: 't1', title: 'Pagar conta', day: '2026-12-22', time: '09:00', completedAt: at, createdAt: at }
    const meal = { id: 'm1', name: 'Arroz', kcal: 128, weight: null, day: '2026-12-22', time: '12:00', createdAt: at }
    const old = new AppDatabase('migration-4', MIGRATIONS.filter((m) => m.version <= 3))
    await old.table('tasks').add(task)
    await old.table('meals').add(meal)
    old.close()
    const upgraded = new AppDatabase('migration-4')
    expect(await upgraded.tasks.toArray()).toEqual([{ ...task, repeatId: null, goalId: null }])
    expect(await upgraded.meals.toArray()).toEqual([{ ...meal, batchId: null }])
    expect(await upgraded.recipes.count()).toBe(0)
    upgraded.close()
    await Dexie.delete('migration-4')

    const backup = parseBackup(JSON.stringify({ format: 'daily-app-backup', schemaVersion: 3, tables: { tasks: [task], meals: [meal] } }))
    expect(backup.tables).toMatchObject({ tasks: [{ repeatId: null }], meals: [{ batchId: null }], recipes: [], shoppingItems: [] })
  })
  it('keeps plans, workouts and notes from version 4, without the new values', async () => {
    const plan = { id: 'p1', name: 'A', exercises: [{ id: 'e1', name: 'Supino', sets: 3, reps: 10, load: 40 }], createdAt: at, updatedAt: at }
    const set = { reps: 10, load: 40, done: true }
    const session = { id: 's1', planId: 'p1', planName: 'A', day: '2026-12-22', startedAt: at, finishedAt: at, exercises: [{ exerciseId: 'e1', name: 'Supino', sets: [set] }] }
    const newPlan = { ...plan, exercises: [{ ...plan.exercises[0], restSeconds: null }] }
    const newSession = { ...session, exercises: [{ ...session.exercises[0], restSeconds: null, sets: [{ ...set, rir: null }] }] }
    const old = new AppDatabase('migration-5', MIGRATIONS.filter((m) => m.version <= 4))
    await old.table('workoutPlans').add(plan)
    await old.table('workoutSessions').add(session)
    await old.table('notes').add(oldNote)
    old.close()
    const upgraded = new AppDatabase('migration-5')
    expect(await upgraded.workoutPlans.toArray()).toEqual([newPlan])
    expect(await upgraded.workoutSessions.toArray()).toEqual([newSession])
    expect(await upgraded.notes.toArray()).toEqual([note])
    upgraded.close()
    await Dexie.delete('migration-5')

    const file = (tables: object) => JSON.stringify({ format: 'daily-app-backup', schemaVersion: 4, tables })
    expect(parseBackup(file({ workoutPlans: [plan], workoutSessions: [session], notes: [oldNote] })).tables).toMatchObject({
      workoutPlans: [newPlan],
      workoutSessions: [newSession],
      notes: [note],
    })
    expect(() => parseBackup(file({ workoutSessions: [null] }))).toThrow(BackupError)
    expect(() => parseBackup(file({ workoutPlans: [{ ...plan, exercises: 'x' }] }))).toThrow(BackupError)
  })
  it('keeps tasks from version 5, without a goal, and adds the goals', async () => {
    const task = { id: 't1', title: 'Ler', day: '2026-12-22', time: null, completedAt: at, repeatId: 'r1', createdAt: at }
    const repeat = { id: 'r1', title: 'Ler', time: null, weekdays: [1], startDay: '2026-12-22', endDay: null, skippedDays: [], createdAt: at }
    const old = new AppDatabase('migration-6', MIGRATIONS.filter((m) => m.version <= 5))
    await old.table('tasks').add(task)
    await old.table('taskRepeats').add(repeat)
    old.close()
    const upgraded = new AppDatabase('migration-6')
    expect(await upgraded.tasks.toArray()).toEqual([{ ...task, goalId: null }])
    expect(await upgraded.taskRepeats.toArray()).toEqual([{ ...repeat, goalId: null }])
    expect(await upgraded.goals.count()).toBe(0)
    upgraded.close()
    await Dexie.delete('migration-6')

    const file = (version: number, tables: object) => JSON.stringify({ format: 'daily-app-backup', schemaVersion: version, tables })
    expect(parseBackup(file(5, { tasks: [task], taskRepeats: [repeat] })).tables).toMatchObject({
      tasks: [{ goalId: null }],
      taskRepeats: [{ goalId: null }],
      goals: [],
      goalAdvances: [],
    })
    expect(() => parseBackup(file(6, { goals: [{ id: 'g', status: 'lost' }] }))).toThrow(BackupError)
  })
  it('adds the table of other workouts to version 6', async () => {
    const goal = { id: 'g1', name: 'Correr', horizon: 'short', targetDay: null, targetCount: null, parentId: null, focused: true, status: 'active', closedAt: null, createdAt: at }
    const old = new AppDatabase('migration-7', MIGRATIONS.filter((m) => m.version <= 6))
    await old.table('goals').add(goal)
    old.close()
    const upgraded = new AppDatabase('migration-7')
    expect(await upgraded.goals.toArray()).toEqual([goal])
    expect(await upgraded.activities.count()).toBe(0)
    upgraded.close()
    await Dexie.delete('migration-7')

    const backup = parseBackup(JSON.stringify({ format: 'daily-app-backup', schemaVersion: 6, tables: { goals: [goal] } }))
    expect(backup.tables).toMatchObject({ goals: [goal], activities: [] })
  })
  it('adds the table of nights to version 7', async () => {
    const run = { id: 'a1', kind: 'run', day: '2026-12-22', minutes: 30, km: 5, notes: '', createdAt: at }
    const old = new AppDatabase('migration-8', MIGRATIONS.filter((m) => m.version <= 7))
    await old.table('activities').add(run)
    old.close()
    const upgraded = new AppDatabase('migration-8')
    expect(await upgraded.activities.toArray()).toEqual([run])
    expect(await upgraded.nights.count()).toBe(0)
    upgraded.close()
    await Dexie.delete('migration-8')

    const file = (version: number, tables: object) => JSON.stringify({ format: 'daily-app-backup', schemaVersion: version, tables })
    expect(parseBackup(file(7, { activities: [run] })).tables).toMatchObject({ activities: [run], nights: [] })
    expect(() => parseBackup(file(8, { nights: [{ id: 'n', day: '2026-12-22', bedTime: '25:00', wakeTime: '07:00', createdAt: at }] }))).toThrow(BackupError)
  })
  it('adds the tables of daily habits to version 8', async () => {
    const night = { id: 'n1', day: '2026-12-22', bedTime: '23:00', wakeTime: '07:00', createdAt: at }
    const old = new AppDatabase('migration-9', MIGRATIONS.filter((m) => m.version <= 8))
    await old.table('nights').add(night)
    old.close()
    const upgraded = new AppDatabase('migration-9')
    expect(await upgraded.nights.toArray()).toEqual([night])
    expect(await upgraded.essentials.count()).toBe(0)
    upgraded.close()
    await Dexie.delete('migration-9')

    const file = (version: number, tables: object) => JSON.stringify({ format: 'daily-app-backup', schemaVersion: version, tables })
    expect(parseBackup(file(8, { nights: [night] })).tables).toMatchObject({ nights: [night], essentials: [], essentialChecks: [] })
    expect(() => parseBackup(file(9, { essentials: [{ id: 'e', createdAt: at }] }))).toThrow(BackupError)
  })
  it('adds the tables of tags and images to version 9', async () => {
    const note = { id: 'n1', body: 'a', title: '', tags: ['arte'], pinned: false, reviewedAt: null, secret: null, createdAt: at, updatedAt: at }
    const old = new AppDatabase('migration-10', MIGRATIONS.filter((m) => m.version <= 9))
    await old.table('notes').add(note)
    old.close()
    const upgraded = new AppDatabase('migration-10')
    expect(await upgraded.notes.toArray()).toEqual([note])
    expect([await upgraded.tags.count(), await upgraded.noteImages.count()]).toEqual([0, 0])
    upgraded.close()
    await Dexie.delete('migration-10')

    const file = (version: number, tables: object) => JSON.stringify({ format: 'daily-app-backup', schemaVersion: version, tables })
    expect(parseBackup(file(9, { notes: [note] })).tables).toMatchObject({ notes: [note], tags: [], noteImages: [] })
    const image = { id: 'i', noteId: 'n1', data: 'data:image/jpeg;base64,AA', secret: null, createdAt: at }
    expect(parseBackup(file(10, { noteImages: [image] })).tables.noteImages).toEqual([image])
    expect(() => parseBackup(file(10, { noteImages: [{ ...image, data: 'https://example.com/a.png' }] }))).toThrow(BackupError)
  })
  it('ends with the indexes declared in TABLES', () => {
    const final = MIGRATIONS.reduce<Record<string, string | null>>((acc, m) => ({ ...acc, ...m.indexes }), { ...BASE_INDEXES })
    const declared = Object.fromEntries(Object.entries(TABLES).map(([name, t]) => [name, t.indexes]))
    expect(Object.fromEntries(Object.entries(final).filter(([, v]) => v !== null))).toEqual(declared)
  })
})
