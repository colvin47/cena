# Desenvolvimento e validação

## Preparar o site

Na raiz do repositório:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Validação do site:

```bash
pnpm check
pnpm test
pnpm build
```

O servidor local usa `PORT` quando definido e assume `3000` por padrão. `pnpm build` gera `dist/public/` e `dist/index.js`.

## Preparar o Android

Dentro de `mobile/`:

```bash
pnpm install --frozen-lockfile
pnpm check
npx expo export --platform android
```

Para desenvolvimento interativo, use `pnpm start`. Para gerar um APK de preview, o EAS precisa estar autenticado:

```bash
eas build --profile preview --platform android
```

O Android só é considerado concluído depois de uma build EAS com status `Succeeded`, APK disponível e teste em aparelho físico.

## Banco e segredos

Não commite `.env`, tokens, cookies, chaves ou URLs privadas. Não aplique migrações no banco compartilhado como parte de uma revisão comum. Use os scripts de banco somente com ambiente autorizado e após revisar o impacto.

## Fluxo de contribuição

Trabalhe a partir de `origin/main`, faça mudanças pequenas e relacionadas, rode as validações afetadas e revise `git diff --check`. Nunca use force-push. O commit deve explicar a mudança em uma linha e preservar o histórico existente.
