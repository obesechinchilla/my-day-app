# Como escrever um módulo

Leia junto com `CLAUDE.md`. O contrato está em `src/shared/module.ts`; o resto do que um módulo pode usar está em `src/shared/`.

## Arquivos

```
src/modules/<modulo>/
  index.ts          objeto AppModule (única coisa que app/ importa)
  actions.ts        ações que dão XP
  data.ts           único arquivo que acessa o banco
  data.test.ts      regras e dados
  Screen.tsx        tela; `path` traz os segmentos depois da rota
  TodaySummary.tsx  conteúdo do cartão em "Hoje"
  *.test.tsx        fluxo principal com Testing Library
```

## Dados

- Só `data.ts` importa `db` de `@/shared/db` (o lint verifica). Componentes podem importar os tipos com `import type`.
- Leia com `useLiveQuery(() => fn(arg), arg)`: atualiza sozinho quando a tabela muda e devolve `undefined` enquanto carrega. O segundo argumento é uma string com tudo de que a consulta depende.
- Ids com `newId()`, instantes com `nowIso()`, dias com `today()` ou `useToday()`. Contas de dia só com `addDays`.
- Quem grava valida e normaliza (`trim`, números finitos). O formato das linhas está em `shared/db/tables.ts`.

## XP

Na mesma transação que grava o registro, com `db.xpEvents` na lista:

```ts
await db.transaction('rw', db.notes, db.xpEvents, async () => {
  await db.notes.add(note)
  await recordAction(CREATE_NOTE, note.id)
})
```

- `recordAction(ação, id)`: aconteceu. Repetir não pontua de novo.
- `undoAction(ação, id)`: foi desfeita.
- `removeRecordEvents(id)`: o registro foi excluído. Devolve os eventos; passe-os a `restoreEvents` no desfazer.
- O módulo não calcula nem mostra XP: a recompensa aparece sozinha.

## Excluir

Sem pedir confirmação: exclui na hora e oferece desfazer. A função de dados devolve a função que restaura registro e eventos numa transação:

```ts
const undo = await deleteNote(id)
showToast('Nota excluída', { undo })
```

## Interface

- Use os componentes de `@/shared/ui` e as cores do tema (`bg-surface`, `text-muted`, `TONES[tone]`), que já têm contraste conferido nos dois temas. Não crie cores.
- Desenhe para 375px, com alvos de 44px ou mais. A área útil tem 343px; um cartão "half" em Hoje tem uns 134px úteis.
- O botão flutuante de nota cobre 56px no canto inferior direito; o `main` já tem espaço no fim.
- Campos com rótulo (`TextField`, `TextArea`), `inputMode="numeric"` ou `"decimal"` em números, `enterKeyHint` quando ajudar. Decimais aceitam vírgula com `parseDecimal`.
- Formulários são `<form>` de verdade: Enter envia. Rascunho com `useDraft`, limpo depois de salvar.
- Painel com `{open && <Sheet ...>}`; o campo que recebe foco leva `data-autofocus`.
- Em `TodaySummary`, o cartão inteiro já é um link. Botões dentro dele precisam de `relative z-10`.
- Textos curtos, em português do Brasil, sem culpa nem julgamento e sem travessão.
