# TODO — Cena

## Entregue no ciclo 1
- [x] Shell responsivo escura, navegação desktop/mobile, player persistente e PWA.
- [x] Login Manus OAuth com escolha de ouvinte ou artista/banda.
- [x] Descoberta regional, busca, filtros de cidade/gênero e estados de catálogo vazio/indisponível.
- [x] Player com play/pause, próxima, anterior, progresso e fila.
- [x] Perfil de artista, upload com declaração de direitos e agenda de eventos.
- [x] Playlists, follows, interesse em eventos, faixas salvas, notificações e métricas iniciais.
- [x] Banco gerenciado, storage de áudio/imagem, autorização server-side e manifest PWA/rotas.

## Ciclo 2 — Produto de cena underground

### Catálogo e descoberta contextual
- [x] O catálogo seed deve representar Campinas com punk, hardcore, rap, grime, post-hardcore, emo, beatmaker e DJ, além de demo, faixa ao vivo, split e compilação.
- [x] A descoberta deve comunicar por que uma faixa apareceu, oferecer filtros de subgênero/formato e apresentar rotas de circulação, compilações e atividade de coletivos.
- [x] A busca deve aceitar artista, banda, MC, produtor, beatmaker, selo, coletivo, faixa, gênero e cidade sem misturar cidades sem aviso.

### Perfis, coletivos e apoio direto
- [x] O perfil deve identificar se é banda, MC, produtor, DJ, coletivo ou selo e exibir manifesto, membros, créditos relacionados e agenda.
- [x] O artista/coletivo deve poder informar links de Pix, merch, Bandcamp, vaquinha e redes; o perfil público deve oferecer esses apoios sem anúncios.
- [ ] O modelo deve permitir associar membros e créditos de vocal, beat, produção, gravação, mixagem, masterização, arte, foto e vídeo.

### Upload, direitos e player
- [x] O upload deve aceitar e exibir formato single, demo, ao vivo, split ou compilação; a declaração de direitos continua obrigatória.
- [x] A duração deve ser obtida do metadata do áudio no upload e ser a mesma no card, player, histórico e métricas.
- [x] Ao trocar de cidade, o player deve explicar a permanência da fila anterior ou limpar a fila, sem sugerir mistura do catálogo regional.
- [x] Falhas de upload devem ter retry seguro, limpeza best-effort, estado de processamento e publicação idempotente: o envio tenta até 3 vezes com espera crescente, reutiliza o mesmo id de envio (mesmo objeto no storage, sem duplicar arquivo), mantém o estado na tela e limpa os arquivos já enviados quando a publicação falha.

### Agenda e circulação
- [x] O artista deve criar eventos do tipo show, batalha, cypher, roda cultural, festival DIY, ocupação, feira de zines, workshop, listening party ou lançamento.
- [x] O evento deve suportar entrada gratuita/contribuição, acessibilidade, espaço seguro, classificação e programação/participantes.
- [ ] A agenda deve oferecer rotas de circulação, casas/espaços, selos e coletivos relacionados, além de interesse, calendário e compartilhamento.
- [x] Exclusão deve ser substituída por cancelamento notificável aos interessados.

### Comunidade e segurança
- [x] Usuários devem poder denunciar faixa, perfil ou evento; o servidor deve registrar motivo, status e referência.
- [x] O sistema deve permitir bloquear conteúdo denunciado e comunicar retorno básico de moderação: painel admin com fila de reportes, ações revisar/arquivar/ocultar, nota de resolução, aviso para quem reportou e para o dono do conteúdo; faixa, perfil ou evento oculto sai da descoberta, do detalhe e da agenda.
- [ ] Playlists colaborativas devem exibir contribuição de cada usuário e compilações podem reunir faixas de vários artistas.
- [x] O produto deve comunicar regras contra assédio, racismo, LGBTfobia e violência e oferecer espaços seguros.

### Qualidade e validação
- [ ] Completar testes de autorização, isolamento por cidade, upload, duração, biblioteca, playlists, eventos, denúncias e cancelamentos.
- [x] Validar build, TypeScript, migração, health check, `manus-routes.json`, manifesto PWA e fluxo público depois do ciclo.
- [ ] Login autenticado no Chrome/My Browser ainda precisa ser validado com a sessão do navegador conectada; o Preview Sandbox continua deslogado por padrão.

## Pré-lançamento

- [x] Rotas públicas de termos de uso, privacidade, regras da comunidade, direitos autorais e contato/suporte foram adicionadas ao app.
- [x] O documento único `HANDOFF_CENA.md` registra checkpoint, arquitetura, comandos, validações, pendências e roteiro do primeiro piloto.
- [ ] Substituir o texto de canal de contato do piloto pelo e-mail oficial e revisar os documentos com a pessoa responsável pelo projeto antes da abertura pública.
- [x] Administradores podem criar notificações personalizadas com título, mensagem e link opcional; o aviso é persistido para todas as contas e aparece no centro de notificações.

## Ciclo 3 — cobertura nacional

- [x] Descoberta e formulários usam busca de municípios brasileiros via API oficial do IBGE, aceitando cidade com UF como `Porto Alegre, RS` e sem restringir o app a São Paulo.
- [x] A cidade escolhida é reaproveitada no filtro regional, cadastro de ouvinte, perfil de artista, upload e criação de eventos; cidades sem catálogo mostram estado vazio sem misturar seed de Campinas.
- [ ] Login autenticado no Chrome/My Browser ainda precisa ser validado com a sessão do navegador conectada; o Preview Sandbox continua deslogado por padrão.
- [x] Fluxo de moderação validado no banco real com `scripts/test-moderation.ts` (reporte → ocultar → notificações → limpeza).

## Auditoria CENA — estado do ciclo atual

- [x] Paridade principal do player web/app: player ampliado, anterior/próxima, seek, detalhes, letras e fila Android com remoção/limpeza.
- [x] Detalhes públicos de faixa/evento com metadados, letras e contagem agregada de interesse, sem expor identidades individuais.
- [x] Hardening server-side: plays apenas de faixas publicadas/artistas visíveis, deduplicação imediata para usuários autenticados, interesses apenas em eventos válidos e métricas sem faixas removidas.
- [x] Cobertura de municípios no app Android com catálogo local pesquisável dos 5.570 municípios brasileiros.
- [x] Validação técnica atual: `pnpm check` web/mobile, `pnpm test` web (6 testes) e `pnpm build` web concluídos com sucesso.
- [ ] Medir play por limiar de escuta (30 segundos ou 50%) e deduplicar plays anônimos com identificador temporário.
- [x] Integrar no Android o registro público de play após 30 segundos ou 50% da faixa, uma vez por sessão; deduplicação anônima e interesse ainda pendentes.
- [x] Integrar no Android a leitura privada de métricas do artista no Centro do Criador.
- [x] Permitir reordenação explícita da fila Android; a faixa atual permanece fixa e as próximas podem subir/descer ou ser removidas.
- [ ] Validar visualmente Preview web e executar build EAS Android `preview`; a versão Android só será considerada concluída após status `Succeeded`.

## Ciclo 4 — Centro do Criador

- [x] Disponibilizar uma área privada `/criador` para artistas e divulgadores culturais, reunindo catálogo de músicas, agenda, merchandise informativo, links Pix/Apoia-se, métricas agregadas e prévia do perfil público.
- [x] No catálogo privado, mostrar formato, duração, data e estado atual de cada faixa; a retirada deve ocultar a faixa publicamente sem apagar o registro e sem expor dados individuais de ouvintes.
- [x] Permitir cadastrar, editar e remover merchandise com título, descrição, preço, estoque e URL externa, sem checkout, reserva ou pagamento dentro do CENA.
- [x] Exibir reproduções, ouvintes únicos, seguidores, interesses em eventos e cidades agregadas somente quando houver pelo menos cinco ouvintes; não mostrar nomes, e-mails ou identificadores individuais.
- [x] Preparar contratos privados equivalentes para o Android e criar o acesso ao Centro do Criador na área Conta; a build Android continua pendente até EAS retornar `Succeeded`.
- [x] Adicionar no Android edição do perfil público e criação/edição básica de eventos, mantendo mutations protegidas por proprietário.

## Conformidade 18+ — estado em 21/11/2026

- [x] Solicitar data de nascimento no Android e no site.
- [x] Validar maioridade no servidor e rejeitar datas inválidas/menores de 18.
- [x] Não expor data de nascimento em perfis públicos.
- [x] Bloquear a experiência cliente até a conclusão da conformidade.
- [x] Documentar que o e-mail OAuth não equivale a confirmação independente por link.
- [ ] Configurar provedor transacional e implementar confirmação real por token.
- [x] Aplicar bloqueio server-side global nas operações autenticadas, preservando exceções explícitas para os endpoints de conformidade.
- [ ] Criar testes de menoridade, data inválida, perfil sem data, usuário sem e-mail e mutação bloqueada.
- [ ] Revisar aviso 18+, Termos e Privacidade.
- [ ] Gerar nova build EAS e validar em aparelho físico.


## Ciclo 35 — Home incremental e navegação rápida — 22/11/2026
- [x] O endpoint `scene.discovery` aceita `page` e `pageSize`, limita o tamanho da página e retorna `hasMore` junto com cidade, gênero, termo e página solicitados.
- [x] A Home acumula páginas por contexto, deduplica faixas/artistas/eventos por `id`, ignora respostas de cidade/gênero/termo incompatíveis e permite retry de uma página adicional com falha.
- [x] A Home oferece atalhos diretos para Faixas, Artistas, Shows e Biblioteca, além do botão de carregamento incremental, preservando player, fila e navegação inferior.
- [x] Foram adicionados testes unitários do merge deduplicado; `pnpm check`, `pnpm test`, `pnpm build` e `git diff --check` passaram.
- [ ] Validar visualmente no Preview e testar a Home em dispositivo móvel real; o build EAS Android continua deliberadamente fora deste ciclo.

## Ciclo 36 — visibilidade pública, autorização e ciclo de vida
- [x] Perfis excluídos logicamente deixam de ser retornados por `getArtistByOwnerId`; a criação posterior é bloqueada explicitamente e a edição não acessa o perfil excluído.
- [x] Detalhes e listagens públicas de eventos filtram artistas excluídos e eventos cancelados; faixas públicas filtram artistas excluídos, estado de moderação, visibilidade e data de lançamento.
- [x] Plays e salvamentos só são aceitos para faixas públicas, publicadas, já liberadas e pertencentes a artistas ativos; inclusão em playlists aplica o mesmo guard server-side.
- [x] O proxy de storage bloqueia mídia CENA conhecida quando a faixa é privada, futura, pendente, retirada ou pertence a artista excluído; paths ainda não associados preservam o fluxo de upload.
- [x] Adicionados testes puros para visibilidade de faixas/eventos, paths de storage e presença da migração 0018 no snapshot/journal.
- [ ] A migração `drizzle/0018_confused_christian_walker.sql` foi preparada localmente, mas não foi aplicada ao banco compartilhado.
- [ ] Assinatura/autorização de mídia privada autenticada, rate limit distribuído, inspeção real de conteúdo e testes de integração MySQL/storage continuam pendentes de infraestrutura autorizada.

## Ciclo 37 — contratos de catálogo e ciclo de vida artístico
- [x] Adicionada edição server-side de metadados da faixa com ownership, validação de capa e suporte a visibilidade/data de lançamento.
- [x] Adicionada exclusão lógica do perfil artístico: ocultação pública, preservação do histórico e rebaixamento da conta para ouvinte.
- [x] Adicionada consulta privada de releases derivados e agrupamento por tipo + álbum, sem criar uma entidade independente de releases.
- [x] Suporte a EP incluído no contrato de upload e nos tipos de lançamento.
- [x] Testes unitários do agrupamento de discografia e validação técnica do servidor concluídos.
- [x] Integração web e Android de edição/retirada/exclusão lógica e discografia concluída; contratos tipados e chamadas específicas atualizados.
- [ ] Nova build EAS de preview e QA físico em aparelho Android.
- [ ] Migração `drizzle/0018_confused_christian_walker.sql` segue preparada localmente e não aplicada ao banco compartilhado.
