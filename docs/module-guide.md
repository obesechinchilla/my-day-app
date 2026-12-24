# Como escrever um módulo

Leia junto com `CLAUDE.md`. O contrato está em `src/shared/module.ts`; o resto do que um módulo pode usar está em `src/shared/`.

## Arquivos

```
src/modules/<modulo>/
  index.ts          objeto AppModule (única coisa que app/ importa)
  actions.ts        ações que dão XP
  data.ts           acessa o banco (se crescer, um arquivo `.ts` por assunto)
  data.test.ts      regras e dados
  Screen.tsx        tela; `path` traz os segmentos depois da rota
  TodaySummary.tsx  conteúdo do cartão em "Hoje"
  TodayPrompt.tsx   opcional: linha acima dos cartões, para algo que tem hora no dia
  index.ts          `extraCards` é opcional: outros cartões do módulo em "Hoje", como o Essentials de Metas
  *.test.tsx        fluxo principal com Testing Library
```

## Dados

- Só os arquivos de dados (`data.ts` e os `.ts` por assunto) importam `db` de `@/shared/db`; o lint barra em `.tsx`. Componentes podem importar os tipos com `import type`.
- Leia com `useLiveQuery(() => fn(arg), arg)`: atualiza sozinho quando a tabela muda e devolve `undefined` enquanto carrega. O segundo argumento é uma string com tudo de que a consulta depende.
- Ids com `newId()`, instantes com `nowIso()`, dias com `today()` ou `useToday()`. Contas de dia só com `addDays`.
- Quem grava valida e normaliza (`trim`, números finitos). O formato das linhas está em `shared/db/tables.ts`.

## Mudar o formato dos dados

Só na sessão principal: tipo e validação em `shared/db/tables.ts`, tabela em `database.ts` e uma versão nova em `migrations.ts`. Nunca edite uma versão já publicada. Teste a migração do banco e a de uma cópia antiga, inclusive pulando versões.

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

Se um segundo toque não encontra mais nada para excluir, a função devolve `null` e nenhum aviso aparece: senão, o novo aviso tomaria o lugar do desfazer que funciona. Desfaça só o que a ação mudou, nunca restaure uma tabela inteira.

Um desfazer que mexe em rascunho recebe uma função, `setDraft((agora) => ...)`: a tela pode ter sido fechada, reaberta e editada nesse meio-tempo. Com um painel aberto, o desfazer espera ele fechar e só então conta o tempo. `showToast` aceita ainda `waits` (o mesmo, para um aviso sem desfazer) e `group` (troca o aviso anterior do mesmo grupo, para toques repetidos como os de água).

## Quando salvar falha

O armazenamento pode encher ou o celular pode fechar o banco. Uma gravação que falha sem `catch` já mostra "Não foi possível salvar", no painel aberto ou como aviso. O módulo só precisa:

- limpar o campo e o rascunho **depois** de salvar, ou devolver o texto no `catch` (sem apagar o que foi digitado enquanto isso);
- liberar o botão num `finally`;
- chamar `showFailedSave()` se tratar o erro por conta própria.

## Interface

- Use os componentes de `@/shared/ui` e as cores do tema (`bg-surface`, `text-muted`, `TONES[tone]`), que já têm contraste conferido nos dois temas. Não crie cores.
- Desenhe para 375px, com alvos de 44px ou mais. A área útil tem 343px; um cartão "half" em Hoje tem uns 134px úteis.
- No celular, o botão de nota fica dentro da barra de baixo e não cobre a tela. O `main` já tem espaço no fim.
- Campos com rótulo (`TextField`, `TextArea`), `inputMode="numeric"` ou `"decimal"` em números, `enterKeyHint` quando ajudar. Decimais aceitam vírgula com `parseDecimal`.
- Formulários são `<form>` de verdade: Enter envia. Rascunho com `useDraft`, limpo depois de salvar.
- Ao editar um registro com rascunho antigo, mostre `UnsavedEdits`: sem o aviso, a edição abandonada parece o valor salvo.
- Botão que cria algo com um toque usa `isRepeatTap(ação)` contra o toque duplo. Não use onde tocar várias vezes é normal, como na água.
- Em lista onde a linha marcada sai do lugar, use `isTapOnNextRow`: sem isso, o toque duplo marca também a de baixo.
- Campo com `inputMode` numérico já seleciona o valor ao receber foco, então digitar substitui.
- Tela que deve reabrir onde parou, vinda de qualquer lugar: `keepPlace(rota, true)`, e `false` quando deixar de valer.
- Tela usada com as mãos ocupadas: `useScreenOn(true)` não deixa o celular apagar.
- Painel com `{open && <Sheet ...>}`; o campo que recebe foco leva `data-autofocus`.
- Em `TodaySummary`, o cartão inteiro já é um link. Botões dentro dele precisam de `relative z-10`.
- Textos curtos, em português do Brasil, sem culpa nem julgamento e sem travessão.
