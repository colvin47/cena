# CENA

O CENA é uma plataforma de streaming musical independente e agenda cultural local. O app Android é o produto principal instalável. O site é a camada de apoio para descoberta, catálogo público, agenda, divulgação e Centro do Criador.

O repositório oficial é [`colvin47/cena`](https://github.com/colvin47/cena). Ele usa um monorepo: o site fica na raiz e o app Expo fica em `mobile/`.

## Estrutura

- `client/`: interface React do site.
- `server/`: Express, tRPC, autenticação, autorização, storage e banco.
- `shared/`: tipos e dados compartilhados pelo site.
- `drizzle/`: schema, journal, snapshots e migrações.
- `mobile/`: app Android Expo Router, com dependências próprias.
- `scripts/`: inspeções e rotinas operacionais.
- `docs/`: arquitetura, operação e histórico preservado.
- `legacy/`: código de uma linha web antiga, fora do build atual.

Leia [`docs/README.md`](docs/README.md) para a documentação organizada e [`CONTRIBUTING.md`](CONTRIBUTING.md) antes de alterar o projeto.

## Site

Requisitos: Node.js compatível com o ambiente e pnpm 10.18.0.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Validação:

```bash
pnpm check
pnpm test
pnpm build
```

O build gera `dist/public/` e `dist/index.js`. O servidor usa `PORT` quando definido e assume `3000` por padrão.

## Android

O Android possui lockfile e workspace próprios. Não misture suas dependências com as do site.

```bash
cd mobile
pnpm install --frozen-lockfile
pnpm check
npx expo export --platform android
```

Para desenvolver com Expo, use `pnpm start`. Para gerar um APK de preview, use `eas build --profile preview --platform android` após autenticar no EAS. A entrega Android só é concluída com build `Succeeded`, APK disponível e QA em aparelho físico.

## Banco, privacidade e segurança

Migrações ficam versionadas em `drizzle/`, mas não são aplicadas automaticamente durante a validação. O banco compartilhado exige autorização específica para mudanças.

O CENA é exclusivo para maiores de 18 anos. A data de nascimento é privada. Métricas de ouvintes são agregadas e não expõem nomes, e-mails ou identificadores individuais. O produto não processa pagamentos, checkout ou reservas.

Nunca versione `.env`, credenciais, tokens, cookies ou artefatos de build. Não use force-push.
