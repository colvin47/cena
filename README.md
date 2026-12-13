# CENA Web

Site do CENA, independente do aplicativo mobile. Stack: React/Vite/TypeScript, Express, tRPC, Drizzle ORM e MySQL. Requer Node.js 22 e pnpm 10.18.0.

## Estado da Web — 29/11/2026

O checkpoint Web `40a358b34805e74d28754a31f82d4dc20d601972` está implantado em `https://cenaweb-yk7wg6ps.manus.space`. A auto-publicação foi desligada; o merge do app móvel descrito abaixo não foi publicado. As 14 migrações pendentes do journal foram aplicadas ao banco compartilhado após autorização; ainda falta retestar o cadastro/OAuth de ponta a ponta depois da migração. Na validação atual, `pnpm check`, `pnpm test` (57 aprovados; nenhum ignorado) e `pnpm build` passaram. O build emite dois avisos não bloqueantes (script de configuração externa e chunk JavaScript acima de 500 kB). No app Mobile importado, `pnpm install --frozen-lockfile` e `pnpm check` passaram. Não há APK/AAB.

## Instalação e execução

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm start
```

O serviço atende na porta 3000 por padrão e respeita `PORT`. Para desenvolvimento, use `pnpm dev`. O Dockerfile incluído descreve a execução em container.

## Aplicativo nativo incluído

O código Expo/React Native está em `mobile/`, como pacote separado com `pnpm-lock.yaml` próprio; não faz parte do build nem do deploy Web. Para trabalhar nele, entre nessa pasta e rode `pnpm install --frozen-lockfile`, `pnpm check` e `pnpm start`. `EXPO_PUBLIC_CENA_API_BASE_URL` permanece sem valor no exemplo até a acessibilidade pública da API ser validada. A origem Web publicada foi confirmada, mas o acesso da API e o OAuth nativo ainda não foram testados ponta a ponta.

## Configuração

Configure segredos pelo mecanismo seguro do ambiente de destino. O runtime usa `DATABASE_URL`, `MANUS_PROJECT_ID`, `MANUS_JWT_SECRET` e `MANUS_OAUTH_API_URL`; integrações Manus podem usar `MANUS_API_URL` e `MANUS_API_KEY`; `OWNER_OPEN_ID` pode ser aplicável ao ambiente. Não inclua valores reais em `.env.example`, frontend, ZIP ou commits.

`drizzle.config.ts` exige `DATABASE_URL`. Revise destino, schema e backup antes de qualquer comando de migration. Os comandos `pnpm db:push`, `pnpm db:migrate` e `pnpm db:reconcile` alteram estado e não fazem parte da importação automática.

## Escopo

Este diretório contém código-fonte, assets, manifests, Dockerfile, schema/migrations versionadas e lockfile. Não inclui dependências instaladas, build, `.env` real, logs ou dados de produção.
