# Meu dia

App pessoal que reúne planejamento, calorias, academia e notas, com XP, níveis, sequência e conquistas. Funciona offline e guarda tudo no próprio aparelho.

- Regras do produto e da arquitetura: [CLAUDE.md](CLAUDE.md)
- Como escrever um módulo: [docs/module-guide.md](docs/module-guide.md)
- Ideias para depois: [docs/ideas.md](docs/ideas.md)

## Rodar

Precisa do Node 22.12 ou mais novo.

```
npm install
npm run dev
```

`npm test`, `npm run typecheck`, `npm run lint` e `npm run build` fazem as verificações.

## Usar no celular

O app é publicado pelo Cloudflare Workers, ligado ao repositório no GitHub e configurado em [wrangler.jsonc](wrangler.jsonc). Cada push na branch `main` publica uma versão nova, mas só se todas as verificações passarem. Configuração do projeto no Cloudflare:

| Campo | Valor |
|---|---|
| Project name | `my-day-app` |
| Build command | `npm run typecheck && npm run lint && npm test && npm run build` |
| Deploy command | `npx wrangler deploy` |
| Enable Preview builds | desligado |

A versão do Node vem do arquivo `.node-version`.

`npm run build` também gera a pasta `dist/`, que pode ir para qualquer hospedagem de arquivos estáticos. Para instalar na tela inicial e funcionar offline, o endereço precisa ser HTTPS.

Os dados pertencem ao endereço em que o app foi aberto. Ao trocar de endereço, exporte em Ajustes e importe no novo.
