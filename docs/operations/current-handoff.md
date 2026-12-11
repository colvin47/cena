# Estado operacional atual

O repositório oficial é `https://github.com/colvin47/cena`, na branch `main`. O monorepo contém o site na raiz e o app Android em `mobile/`.

O site é a camada pública de apoio, catálogo, agenda, divulgação e Centro do Criador. O Android é o produto principal instalável. Ambos usam a identidade visual atual em preto e vermelho/coral.

## Estado validado

- Site: `pnpm check`, testes Vitest e `pnpm build` aprovados na última integração; o build ainda emite apenas os avisos conhecidos de `config.js` sem `type="module"` e bundle principal acima de 500 kB.
- Android: `pnpm --dir mobile check` e `pnpm --dir mobile exec expo export --platform android` aprovados; perfil público permite seguir artista e detalhe de evento permite marcar interesse para contas autenticadas.
- Biblioteca Android: fila persistente de salvar/remover com retry após falha de rede e reconciliação contra `scene.library` implementada sem migration.
- Núcleo de login local preparado com Argon2id, tokens opacos e testes unitários; as rotas de cadastro, confirmação e recuperação ainda não foram ativadas.
- Migrações `drizzle/0018_confused_christian_walker.sql` e `drizzle/0019_local_auth_credentials.sql` preparadas, mas não aplicadas ao banco compartilhado.
- Build EAS e QA físico ainda são pendências para declarar o Android concluído.

## Regras de produto

O CENA é exclusivo para maiores de 18 anos. A data de nascimento é usada para validação e não aparece publicamente. O sistema não processa checkout, pagamento, reserva ou venda de merchandise e ingressos. Links externos podem ser exibidos para o artista ou divulgador.

Métricas de ouvintes e público são agregadas. O produto não deve expor nomes, e-mails ou identificadores individuais de ouvintes.

As decisões aprovadas para o produto estão em `docs/operations/product-decisions.md`. O lançamento será feito primeiro em beta fechado para convidados e depois em beta público controlado. As notificações serão internas ao site e ao aplicativo, sem push ou e-mail nesta fase. A pessoa poderá apagar o histórico e pausar seu uso em recomendações por meio de uma opção explícita.

## Próximo passo recomendado

Antes de novas funcionalidades, concluir retry/offline e reconciliação da biblioteca, persistir a hidratação visual de follows/interesses e validar OAuth/deep link em aparelho físico. Em seguida, implementar as decisões aprovadas de histórico, recomendação explicável, perfis múltiplos, discografia e beta fechado. A ausência de faixas, artistas ou eventos publicados é um estado vazio esperado. Não aplicar migrações sem autorização específica.

## Conformidade do beta

A Fase 0 foi formalizada em `docs/compliance/`. O escopo do beta fechado, a matriz de responsabilidades, os gates de entrada e o procedimento de release/rollback estão versionados. Os nomes dos responsáveis, ambientes de produção, backup, canal de suporte e evidências de QA ainda precisam ser preenchidos na operação autorizada.

O projeto agora possui `pnpm security:audit`, que verifica arquivos versionáveis em busca de chaves privadas, chaves AWS, atribuições de segredos, URLs MySQL com credenciais e arquivos `.env` indevidos. O comando não substitui revisão do provedor nem rotação de credenciais.

Nenhuma migration foi aplicada nesta etapa. Não houve alteração de produção nem publicação do site.
