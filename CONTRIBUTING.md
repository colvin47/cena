# Contribuindo com o CENA

## Antes de editar

Leia `README.md`, `docs/architecture/repository-structure.md`, `docs/operations/current-handoff.md`, `plan.md` e `TODO.md`. Confirme se a mudança pertence ao site, ao backend, ao contrato compartilhado ou ao Android.

## Organização das mudanças

Mantenha o site na raiz e o Android em `mobile/`. Não mova migrações Drizzle, lockfiles ou configurações Expo sem revisar seus consumidores. Não use documentos em `docs/archive/` como especificação atual.

Cada commit deve representar uma mudança coerente. Preserve a identidade visual preto/vermelho e evite introduzir checkout, pagamentos, reservas ou exposição de dados individuais sem decisão explícita do produto.

## Validação mínima

Para o site:

```bash
pnpm check
pnpm test
pnpm build
```

Para o Android:

```bash
cd mobile
pnpm check
npx expo export --platform android
```

Antes do commit, execute `git diff --check`, confira os arquivos staged e verifique que nenhum `.env`, segredo ou artefato gerado foi incluído.
