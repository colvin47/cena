# Estado operacional atual

O repositório oficial é `https://github.com/colvin47/cena`, na branch `main`. O monorepo contém o site na raiz e o app Android em `mobile/`.

O site é a camada pública de apoio, catálogo, agenda, divulgação e Centro do Criador. O Android é o produto principal instalável. Ambos usam a identidade visual atual em preto e vermelho/coral.

## Estado validado

- Site: `pnpm check`, testes Vitest e `pnpm build` aprovados na última integração.
- Android: `mobile/pnpm check` e `npx expo export --platform android` aprovados.
- Migração `drizzle/0018_confused_christian_walker.sql` preparada, mas não aplicada ao banco compartilhado.
- Build EAS e QA físico ainda são pendências para declarar o Android concluído.

## Regras de produto

O CENA é exclusivo para maiores de 18 anos. A data de nascimento é usada para validação e não aparece publicamente. O sistema não processa checkout, pagamento, reserva ou venda de merchandise e ingressos. Links externos podem ser exibidos para o artista ou divulgador.

Métricas de ouvintes e público são agregadas. O produto não deve expor nomes, e-mails ou identificadores individuais de ouvintes.

## Próximo passo recomendado

Antes de novas funcionalidades, corrigir o erro conhecido de `scene.discovery` no deployment público, unificar a origem da API usada pelo Android e concluir a build EAS com teste físico. Não aplicar migrações sem autorização específica.
