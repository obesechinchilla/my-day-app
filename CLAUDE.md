# App pessoal do dia a dia

App de uso pessoal (uma única pessoa) que reúne num só lugar metas e tarefas do dia, calorias, treino, notas e sono. É usado várias vezes por dia, muitas vezes no celular e com pressa: na academia, na cozinha, na rua.

Converse e escreva os textos da interface em português do Brasil. Código, nomes de arquivos e commits em inglês.

## Fase atual: base

Fazer agora:
- Estrutura do app, navegação entre módulos e tela inicial "Hoje"
- Armazenamento local, com exportar e importar os dados em JSON
- Versão mínima dos módulos abaixo
- Gamificação comum a todos os módulos: XP, níveis, sequência e conquistas

Não fazer ainda: login, servidor, sincronização entre aparelhos, notificações, IA dentro do app, gráficos avançados. Se algo disso parecer necessário, pergunte antes.

## Módulos

| Módulo | Pasta | Versão mínima |
|---|---|---|
| Metas | `planner` | Tarefas do dia, com horário opcional; adicionar para hoje, amanhã ou outro dia; ver as dos próximos dias; concluir; passar para amanhã. Metas de curto, médio e longo prazo com diário de avanços; a tarefa concluída conta como avanço da meta dela; até 3 em foco aparecem em "Hoje". Essentials: hábitos de todos os dias, com cartão próprio em "Hoje" para marcar e adicionar; um dia sem marcar não vira atraso, e até as 4h o cartão ainda marca o dia que está acabando |
| Calorias | `calories` | Registrar refeição (nome, kcal, horário), com vários alimentos em seguida; total do dia contra uma meta; repetir refeição recente; água numa garrafa que enche até a meta |
| Treino | `workout` | Fichas com exercícios, séries, repetições e carga; registrar treino vendo a carga anterior, com RIR opcional e descanso por exercício; registrar corrida e jiu-jitsu sem ficha |
| Notas Fugazes | `notes` | Captura rápida com o texto em foco, título, tags e imagens opcionais; tags com cor e ícone, para criar, editar e excluir; Markdown; busca; fixar; travar com senha; revisar em até 48 horas para levar ao Obsidian ou descartar |
| Sono | `sleep` | Registrar a noite à mão (hora de dormir e de acordar), uma por dia; gráfico de 7, 30 ou 90 dias com uma bolinha por noite, ligadas entre si; média do período, sem meta nem julgamento |

A tela "Hoje" mostra nível, XP e sequência, um resumo de cada módulo e um botão de captura rápida de nota.

Novos módulos virão. Ideias ainda não planejadas ficam em `docs/ideas.md`; não as implemente sem pedido.

## Gamificação

Todo módulo, atual ou futuro, participa do mesmo sistema:

- **XP e nível:** um único nível para o app inteiro, com o XP também somado por módulo.
- **Sequência:** dias seguidos com pelo menos uma ação que dá XP em qualquer módulo. Um dia perdido por semana não quebra a sequência.
- **Conquistas:** marcos por módulo e gerais (ex.: primeiro treino, 7 dias seguidos, 50 notas).

Regras:
- Premie o hábito, não o resultado. Em calorias, o XP vem de registrar, nunca de comer menos ou ficar abaixo da meta. No treino, vem de registrar o treino, nunca de treinar todo dia ou aumentar a carga.
- Nunca tire XP como punição nem use mensagens de culpa.
- Limite o XP diário por tipo de ação, para não valer a pena registrar coisas só para pontuar.
- Desfazer ou excluir uma ação remove o XP que ela gerou.
- A recompensa aparece sem bloquear a tela nem exigir toque extra. Respeite `prefers-reduced-motion`; sons ficam desligados por padrão.

## Princípios de produto

- **Rápido:** anotar uma ideia leva no máximo 2 toques a partir de qualquer tela. Só peça campos obrigatórios quando forem indispensáveis.
- **Celular primeiro:** desenhe para 375px de largura e depois adapte ao computador.
- **Offline:** tudo funciona sem internet.
- **Nada se perde:** salve rascunhos automaticamente, ofereça desfazer ao excluir e nunca mude o formato dos dados sem migração.
- **Acessível:** áreas de toque de pelo menos 44px, contraste WCAG AA, navegação por teclado e rótulos nos campos.

## Stack

- PWA com Vite, React e TypeScript em modo `strict`
- Tailwind CSS para estilos
- Dexie (IndexedDB) para os dados
- Vitest e Testing Library para testes

Pergunte antes de adicionar outra dependência de produção.

## Arquitetura

```
src/
  app/        navegação, tela "Hoje", registro de módulos
  modules/    uma pasta por módulo
  shared/     componentes, banco de dados, gamificação e utilitários comuns
docs/
  ideas.md    ideias para depois
```

- Um módulo nunca importa de outro. O que for comum vai para `shared/`.
- Cada módulo expõe no seu `index.ts` um único objeto com nome, ícone, rota, tela, resumo para "Hoje", ações que dão XP e conquistas. `app/` só conhece os módulos por esse objeto.
- O módulo apenas informa a `shared/gamification` que uma ação aconteceu ou foi desfeita, com o id do registro. Cálculo de XP, limites, níveis, sequência e conquistas fica só em `shared/gamification`.
- Guarde o histórico de eventos de XP e calcule totais e níveis a partir dele; não salve só o total. O mesmo registro nunca pontua duas vezes pela mesma ação.
- Adicionar um módulo deve exigir apenas criar a pasta, registrá-la em `app/` e declarar suas tabelas em `shared/db`.
- Componentes não acessam o Dexie diretamente; usam as funções de dados do próprio módulo.
- Datas de "dia" são strings `YYYY-MM-DD` no fuso local, nunca convertidas de UTC. Instantes são timestamps ISO.

## Trabalho com vários agentes

A sessão principal é a orquestradora: define contratos, divide o trabalho, integra e verifica.

1. Primeiro, a orquestradora termina `app/`, `shared/` e o contrato dos módulos, sem paralelizar.
2. Depois, delega um módulo por subagente. Cada um altera somente `src/modules/<módulo>/`.
3. Mudanças em `app/`, `shared/`, no esquema do banco ou nas dependências são feitas só pela orquestradora. O subagente que precisar de uma deve descrevê-la no relatório final.
4. Cada pedido a um subagente informa objetivo, pasta permitida, contrato a seguir e critério de pronto.
5. Ao final, a orquestradora integra os módulos e roda todas as verificações.

Não use subagentes para tarefas pequenas ou que mexam em um só módulo.

## Comandos

Crie estes scripts ao montar o projeto:

- `npm run dev`: servidor local
- `npm test`: testes
- `npm run typecheck`: tipos
- `npm run lint`: lint
- `npm run build`: build de produção

## Critério de pronto

- `typecheck`, `lint`, `test` e `build` passam
- Há testes para regras de negócio e dados (totais, datas, migrações, XP e sequência)
- O fluxo foi testado no navegador em largura de celular
- Os dados continuam lá depois de recarregar a página
