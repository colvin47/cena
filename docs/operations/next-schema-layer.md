# Próxima camada de dados do CENA

Esta camada está especificada, mas não foi aplicada ao banco compartilhado.

## Perfis múltiplos e permissões

Manter `artists` como perfil público compatível com os dados atuais e remover a unicidade de `ownerId` por migration. Adicionar uma tabela de associação entre contas e perfis, com `profileId`, `userId`, papel (`owner`, `admin`, `editor`), data de convite, data de aceitação, revogação e quem concedeu o acesso.

As mutações de catálogo, agenda, merchandise e perfil devem autorizar pelo vínculo ativo, não apenas pelo proprietário original. O proprietário deve ser único por perfil. Convites precisam ser tokens opacos com expiração e uso único.

## Lançamentos

Adicionar `releases` com perfil, título, tipo, capa, data, descrição, visibilidade, estado de moderação e datas de criação/atualização. Adicionar `releaseTracks` com lançamento, faixa, posição e data de associação. A posição deve ser única dentro do lançamento.

Faixas atuais devem continuar funcionando como singles quando não possuírem associação. A migração deve preservar álbum, tipo e data existentes, criando agrupamentos iniciais apenas quando houver dados suficientes.

## Notificações e personalização

Adicionar preferências por conta e categoria para notificações internas. O padrão deve ser ativo. A ausência de preferência não pode impedir notificações essenciais de moderação.

Adicionar uma preferência de personalização separada das preferências de notificação. Ela controla o uso do histórico em recomendações e não apaga histórico por si só. A exclusão de histórico continua sendo uma ação explícita.

## Colaborações e playlists

A tabela atual já registra `addedBy` em faixas de playlists. A próxima camada deve expor esse dado em consultas autorizadas e registrar alterações de contribuição. O proprietário continua podendo remover faixas e encerrar a colaboração.

## Ordem segura de aplicação

1. Backup e revisão do schema gerado.
2. Aplicar tabelas novas sem remover campos antigos.
3. Migrar vínculos e agrupamentos em tarefa idempotente.
4. Validar autorização e leitura pública.
5. Só então remover a unicidade antiga de proprietário e ativar as telas novas.
6. Manter rollback documentado antes de abrir o beta público.
