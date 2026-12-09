# CENA — música independente local

CENA é mantido em um monorepo com o site na raiz e o aplicativo Android em `mobile/`.
O site serve como apoio e divulgação. O app Android é o produto principal instalável.

## Site

React / Express / tRPC / Drizzle, adaptado do template Sandbox web-db-user.

- `pnpm dev`: development server; honors `PORT` (default 3000).
- `pnpm build` / `pnpm start`: build and serve `dist/index.js` and `dist/public/`.
- `pnpm db:migrate`: apply checked-in migrations. `pnpm db:push`: generate and apply new schema changes.
- `pnpm check` / `pnpm test`: types and application tests.

## Android

O app Expo Router tem dependências e lockfile próprios para evitar que o ciclo de release móvel altere o build web.

- `cd mobile && pnpm install --frozen-lockfile`: instalar dependências do app.
- `cd mobile && pnpm check`: validar TypeScript do Android.
- `cd mobile && npx expo export --platform android`: validar a exportação Android.
- `cd mobile && eas build --profile preview --platform android`: gerar o APK de preview quando o EAS estiver autenticado.

As alterações de contrato entre site, API e app devem ser revisadas no mesmo commit. Migrações do banco ficam versionadas em `drizzle/`, mas não são aplicadas automaticamente durante a validação.

Start with the Webdev skill's default-template guide. Platform login, storage, payments and service contracts live in its shared references; read the relevant capability before extending its helper.

`server/_core/publicConfig.ts` exposes only named public runtime values. Private keys stay server-side. The platform serves managed `/manus-storage/` assets; the application does not register a second proxy.

Platform configuration is readable and editable through `webdev.config`. Default settings are initial values, not enforced constraints. The agent may modify the files, commands and configuration or follow the flexible guide for another stack.
