# Estrutura do repositório

O CENA usa um monorepo com duas entregas relacionadas, mas com ciclos de dependência separados.

## Site e backend

A raiz contém o site React/Vite, o backend Express/tRPC e o schema Drizzle:

- `client/`: interface web, navegação, player e experiência pública/privada.
- `server/`: API tRPC, autenticação, autorização, storage e acesso ao banco.
- `shared/`: tipos e catálogo de apoio compartilhados pelo site.
- `public/`: arquivos públicos servidos pelo site.
- `drizzle/`: schema, journal, snapshots e migrações do banco.
- `scripts/`: inspeções e rotinas operacionais explicitamente nomeadas.

O `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `tsconfig.json` e `drizzle.config.ts` da raiz pertencem ao site.

## Aplicativo Android

`mobile/` é um projeto Expo Router independente. Ele possui `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, configuração EAS e TypeScript próprios. O app acessa a API HTTPS do site e não possui banco paralelo.

Não misture as dependências dos dois projetos. Instale e valide o site na raiz e o Android dentro de `mobile/`.

## Banco e migrações

O journal em `drizzle/meta/_journal.json` é a fonte para a sequência ativa. Há arquivos SQL de linhas históricas diferentes com prefixos repetidos. Eles permanecem no diretório de migrações até que sejam comparados com o banco e os snapshots. Não renomeie, aplique ou remova migrações durante uma reorganização documental.

A migração do banco compartilhado exige autorização específica. A validação normal usa `pnpm check`, `pnpm test` e `pnpm build` sem executar `db:migrate`, `db:push` ou `db:reconcile`.

## Área legada

`legacy/` preserva código de uma linha web anterior. Essa área não participa do TypeScript, Vitest ou build atuais. Use-a somente para consulta histórica; alterações novas devem entrar nas pastas ativas.
