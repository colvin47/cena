# Procedimento de release e rollback

## Antes da publicação

1. Confirmar a branch e a versão que serão publicadas.
2. Conferir que não existem `.env`, senhas, tokens, chaves ou URLs privadas no artefato.
3. Rodar `pnpm check`, `pnpm test`, `pnpm build`, `pnpm --dir mobile check`, export Android e `git diff --check`.
4. Validar migrations e schema no ambiente de homologação quando houver alteração de banco.
5. Registrar o backup disponível e o responsável pela recuperação.
6. Executar smoke tests de login, descoberta, player, biblioteca, agenda, upload, moderação e notificações internas.
7. Registrar versão, horário, responsável e resultado.

## Publicação

A publicação só ocorre com o gate correspondente aprovado e com autorização para o ambiente escolhido. O banco compartilhado não recebe alteração automática durante um deploy de aplicação.

## Smoke test posterior

- Abrir a Home sem sessão.
- Fazer login OAuth.
- Confirmar conformidade 18+.
- Reproduzir e salvar uma faixa.
- Abrir agenda e evento.
- Testar seguir artista e interesse em evento.
- Abrir biblioteca e histórico privado.
- Testar fluxo de upload em conta autorizada.
- Abrir notificações internas.

## Rollback

1. Interromper novas publicações.
2. Registrar erro, horário e versão afetada.
3. Restaurar a última versão aprovada da aplicação.
4. Reverter migration apenas pelo procedimento documentado para o ambiente.
5. Restaurar backup somente quando a integridade dos dados exigir.
6. Repetir smoke tests.
7. Registrar causa, impacto, decisão e ação corretiva.

Nenhum rollback deve apagar dados de produção sem autorização específica e registro do impacto.
