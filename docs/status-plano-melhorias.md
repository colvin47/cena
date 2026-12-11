# Status do plano de melhorias do CENA

Atualizado em 10 de dezembro de 2026, com base no repositório oficial local `/home/ubuntu/cena-official`, no `TODO.md`, no `plan.md` e na validação executada após os últimos patches.

## Resumo executivo

O MVP já cobre boa parte da experiência pública: OAuth Manus, escolha de papel, descoberta local, busca, player persistente, biblioteca básica, agenda, perfis públicos, uploads, moderação inicial e Centro do Criador. Também foram concluídos a cobertura nacional de municípios, a paginação da descoberta, os filtros de visibilidade pública e a integração inicial do Centro do Criador no Android.

O que ainda não está entregue como produto completo é principalmente o login próprio com senha, a confirmação de e-mail, a recuperação de conta, a sincronização completa entre site e Android, o histórico avançado com limiar de escuta, notificações configuráveis, múltiplos administradores por perfil, créditos detalhados, rotas de circulação, playlists colaborativas com autoria e a validação física do APK/EAS.

**Atualização de conformidade:** a Fase 0 do beta fechado foi formalizada em `docs/compliance/`, com escopo, matriz de responsabilidades, gates de entrada e procedimento de release/rollback. Foi adicionado o comando `pnpm security:audit` para verificar arquivos versionáveis em busca de segredos e credenciais expostas.

## 1. Identidade do produto

**Feito:** existe uma conta autenticada única com escolha de papel de ouvinte ou artista. A data de nascimento é tratada como dado privado, a maioridade é validada no servidor e a interface bloqueia a experiência até a conformidade 18+. OAuth continua funcionando.

**Parcial:** a separação entre conta, papel e perfil público existe no modelo atual, mas ainda precisa ser documentada e apresentada de forma mais explícita em todas as telas. O fluxo atual trabalha essencialmente com um perfil artístico por conta.

**Falta:** múltiplos perfis públicos por conta, proprietários e administradores de perfil, auditoria de troca de proprietário/retirada/exclusão lógica e documentação completa do modelo.

## 2. Onboarding de ouvintes e artistas

**Feito:** há escolha de papel no login, cadastro de cidade, gêneros, perfil artístico, tipos de criador, upload, agenda e estados vazios com ações. A cidade pode ser escolhida entre os municípios brasileiros.

**Parcial:** as trilhas de ouvinte e artista ainda não formam um onboarding curto com progresso, permissões de notificação, artistas iniciais e primeira ação orientada. O usuário pode navegar pelo produto, mas o onboarding não está completo como fluxo dedicado.

**Falta:** tela de progresso, onboarding de ouvinte e artista completo, retomada posterior, permissões explicadas e primeiro valor guiado.

## 3. Login próprio com e-mail e senha

**Feito:** Manus OAuth, sessão OAuth, SecureStore no Android e conformidade 18+ estão implementados.

**Preparado localmente:** o schema e a migration 0019 definem credenciais por conta, tokens de confirmação/recuperação/sessão e vínculo único com `users`. O módulo `server/_core/localAuth.ts` valida e-mails, exige senha de 12 a 128 caracteres, usa Argon2id e cria tokens opacos. Há testes unitários do núcleo.

**Falta:** ativar rotas de cadastro/login, confirmação por provedor transacional, recuperação, sessões/refresh tokens rotacionáveis, logout por dispositivo, vinculação OAuth, rate limit, CSRF, passkeys/MFA e testes de integração. A migration não foi aplicada.

A migração e as tabelas relacionadas não devem ser aplicadas ao banco compartilhado sem autorização específica.

## 4. Conta e privacidade

**Feito:** telas de conta/privacidade existem no site e no Android. O Android possui cidade local, biblioteca local e explicação sobre privacidade. A tela de conformidade 18+ não expõe a data de nascimento. O catálogo de municípios foi integrado.

**Parcial:** a conta ainda não está organizada em todas as áreas previstas: métodos de acesso, sessões e dispositivos, exportação de dados, exclusão lógica com resumo dos efeitos e preferências completas.

**Falta:** exportação de dados, exclusão lógica de conta, ocultação conforme política, confirmação de e-mail exibida e gestão de sessões/dispositivos.

## 5. Biblioteca sincronizada

**Feito:** site e Android possuem faixas salvas, playlists, follows e interesses em eventos. O Android mantém biblioteca local e a interface possui estados vazios.

**Atualizado nesta rodada:** o Android mantém favoritos locais para uso sem login e, quando autenticado, lê a biblioteca da conta e envia operações idempotentes de salvar/remover para `scene.setSavedTrack`. A autorização continua server-side por `userId`, e faixas de demonstração nunca são enviadas ao servidor.

**Atualizado nesta rodada:** o perfil público Android permite seguir/deixar de seguir um artista autenticado, e o detalhe de evento permite marcar/desmarcar interesse. Visitantes são encaminhados para a conta, sem criação de biblioteca ou dados anônimos. As operações usam os contratos protegidos existentes e preservam a conta única.

**Atualizado nesta rodada:** operações autenticadas de salvar/remover agora entram em fila persistente no Android, são reenviadas em ordem após falha de rede e reconciliadas com `scene.library` ao recuperar a sessão. A ausência de faixas, artistas ou eventos publicados continua sendo estado vazio esperado, não defeito.

**Concluído nesta rodada:** o estado de follows/interesses é reidratado ao abrir o perfil de artista ou o detalhe de evento. A atribuição `addedBy` das faixas de playlists existentes passou a ser retornada pelo backend, preservando a estrutura atual.

**Falta:** sincronização Mobile de playlists com telas de edição e colaboração completa.

## 6. Histórico e personalização

**Feito:** há registro inicial de plays, métricas privadas do artista e registro Web/Android após 30 segundos ou 50% da faixa, uma vez por sessão e faixa.

**Feito:** o servidor expõe histórico privado deduplicado por faixa com limite de consulta e limpeza integral. Web e Android permitem consultar e apagar o histórico privado.

**Decidido:** o usuário poderá apagar o histórico e controlar se ele será usado para recomendações. A primeira versão exibirá recomendações explicáveis, como gênero ouvido, cidade, artista seguido ou faixa salva por pessoas com interesses semelhantes.

**Atualizado nesta rodada:** a Home Web respeita a pausa local de personalização e substitui a vitrine por uma mensagem explícita de descoberta sem personalização. A preferência ainda é local ao dispositivo; persistência server-side e recomendações calculadas no servidor exigem migration/contrato adicional.

**Falta:** retenção limitada dos registros, mais ouvidas por período, retomada rápida, aplicar a pausa de personalização às regras de recomendação do servidor e identificador temporário para deduplicação de plays anônimos.

## 7. Descoberta local e agenda

**Feito:** municípios brasileiros, cidade com UF, descoberta por cidade/gênero/busca, paginação, estados vazio/indisponível, agenda com tipos culturais, acessibilidade, espaço seguro, classificação, programação, interesse, cancelamento e links externos.

**Preparado localmente:** o servidor expõe `scene.agenda` com cidade, tipo de evento e intervalo de datas. A tela ainda não conecta esses filtros a controles dedicados.

**Falta:** filtros de estado, gênero e distância, calendário pessoal completo, lembretes configuráveis, diferença entre interesse/lembrete/presença, eventos relacionados a artistas seguidos e rotas de circulação.

## 8. Perfis públicos e tipos de criador

**Feito:** perfis de artista, banda, MC, produtor, DJ, coletivo, selo e outros tipos; cidade, bio, manifesto, links externos, apoio, agenda, merchandise e prévia pública.

**Parcial:** pessoa, projeto artístico e organização ainda não são entidades plenamente separadas. A conta continua limitada ao modelo atual de um perfil artístico principal.

**Falta:** múltiplos perfis, administradores, ocultação temporária, recuperação após exclusão lógica e campos especializados por tipo de organização.

## 9. Catálogo, discografia e uploads

**Feito:** upload de áudio e capa, validação de tamanho/formato, duração por metadata, tipos single/EP/álbum/demo/live/split/compilação, edição de faixa, visibilidade, data de lançamento, créditos textuais, letras, retirada lógica, discografia derivada e autorização por proprietário.

**Parcial:** o fluxo de lançamentos usa agrupamento derivado por álbum/tipo, não uma entidade completa de release. A edição avançada existe principalmente no Web; o Android tem edição básica, mas não todas as telas de catálogo e lançamento.

A especificação de releases formais foi preservada sem aplicação ao banco compartilhado.

**Falta:** ordenar faixas dentro de lançamento, entidade de lançamento completa quando necessária, edição de lançamento no Android, rascunho/não listado, processamento durável, inspeção real de conteúdo, auditoria detalhada e retirada de lançamento completo.

## 10. Player

**Feito:** play, pausa, anterior, próxima, seek, fila, player expandido, capa, detalhes, letras, salvar, playlist, erros de reprodução e identidade visual preservada. O Android permite reordenar e remover faixas da fila.

**Feito:** o Web deixou de registrar play ao iniciar ou trocar de faixa. A contagem ocorre pelo progresso real do áudio após 30 segundos ou metade da duração, com deduplicação por faixa na sessão. O Android já seguia esse limiar.

**Parcial:** a experiência ainda não exibe claramente ao ouvinte quando uma escuta foi contabilizada.

**Falta:** preservar posição quando aplicável e telemetria completa de sessão no Web. Controles de tela bloqueada e notificações dependem de validação em aparelho Android físico.

## 11. Centro do Criador

**Feito:** rota privada `/criador` no Web, catálogo próprio, edição/retirada, perfil público, eventos, merchandise informativo, links de apoio, métricas de reproduções/ouvintes/seguidores/interesses e cidades agregadas com limiar mínimo. O Android possui acesso, métricas privadas, edição de perfil e criação/edição básica de eventos.

**Parcial:** o Centro do Criador ainda é um MVP. As métricas Android passaram a explicar o limiar de escuta, ouvintes únicos e anonimização. Faltam comparações por período, exportação de relatório, fontes de reprodução e proteção avançada contra inflação artificial.

**Decidido:** as métricas serão exibidas apenas dentro do site e do aplicativo, sem exportação nesta fase.

**Falta:** relatório agregado exportável, métricas temporais completas e documentação operacional de deduplicação. A build EAS e o QA físico continuam pendentes.

## 12. Notificações e relacionamento

**Feito:** notificações persistidas, centro de notificações e avisos administrativos personalizados. Eventos cancelados podem gerar comunicação aos interessados.

**Atualizado nesta rodada:** o Mobile possui contratos para consultar e marcar notificações como lidas, centro de notificações e ações sociais ligadas aos eventos/artistas que podem originar avisos. A tela Web explica a permissão de avisos no fluxo de upload.

As categorias persistidas continuam limitadas ao enum atual (`release`, `event`, `moderation`, `system`); categorias novas e preferências por categoria exigem migration.

**Decidido:** notificações ficarão apenas dentro do site e do aplicativo, com categorias de lançamentos, eventos, artistas seguidos, interesses e moderação.

**Falta:** preferências persistentes por categoria, notificações de upload e alterações críticas, silenciamento e categorias adicionais de artistas seguidos/interesses. Preferências persistentes e novos enums exigem modelagem/migration.

## 13. Navegação e experiência Web/Android

**Feito:** navegação Web responsiva, abas Android, stack de retorno, navegação inferior, player persistente, atalhos da Home, estados de carregamento/erro/vazio e identidade preta, coral e lima preservada.

**Parcial:** o fluxo principal está coberto e a agenda já possui filtros locais de cidade e período. Ainda falta validação visual sistemática no Preview e em aparelho real para rotação, retomada, rede lenta e tela bloqueada.

## 14. Backend, contratos e dados

**Feito:** origem da API Android centralizada e validada como HTTPS; contratos tRPC tipados; agenda filtrável; notificações Mobile; paginação; autorização server-side; filtros de visibilidade; proteção de mídia; limites de upload; deduplicação inicial; métricas agregadas; migrations preparadas sem aplicação.

**Parcial:** o erro conhecido de `scene.discovery` foi corrigido no código e a descoberta sem cidade foi ajustada. O estado sem publicações por cidade é esperado e não deve ser tratado como falha. A autorização de mídia privada, rate limit distribuído e testes reais MySQL/storage continuam pendentes. O code splitting e a eliminação segura do warning do script de runtime continuam pendentes; uma alteração ingênua para `type="module"` quebra o build Vite e foi revertida.

## 15. Testes

**Feito:** `pnpm check`, `pnpm test`, `pnpm build`, `pnpm --dir mobile check` e `git diff --check` passaram. A suíte agora cobre também o limiar puro de escuta Web. Há testes de OAuth Mobile, conformidade, visibilidade, releases, plataforma, cidades, paginação e núcleo de autenticação local.

**Falta:** cobertura de integração para login próprio, e-mail, recuperação, brute force, enumeração, sessões, biblioteca sincronizada, histórico no banco, playlists, upload interrompido, autorização completa, eventos, denúncias e cancelamentos.

Também falta QA no Android físico, instalação de APK e validação do fluxo OAuth por deep link.

## 16. Ordem recomendada e lançamento

**Concluído:** estabilidade técnica local, correções de descoberta, origem Android, cobertura nacional, catálogo inicial, Centro do Criador, contratos de agenda/notificações, hardening de visibilidade e validações TypeScript/test/build.

**Próximo marco:** preparar o beta fechado para convidados, validar os fluxos críticos e depois ampliar para beta público controlado. Login próprio permanece fora do primeiro lançamento.

**Bloqueios de lançamento:** build EAS Android com status `Succeeded`, instalação em aparelho físico, QA dos fluxos críticos, validação de OAuth/deep link, revisão de Termos/Privacidade/18+, definição do e-mail oficial de suporte e autorização explícita antes de aplicar qualquer migration compartilhada.

## Estado técnico final desta rodada

A última rodada também removeu o domínio fixo da API Mobile, eliminou Campinas como cidade presumida, restringiu fallback seed a ambiente não produtivo e atualizou os consumidores de OAuth, uploads, mídia e links públicos para usar a origem HTTPS validada.

Nesta rodada, a identidade visual e o modelo de conta única foram preservados. Web e Android ganharam histórico privado consultável e apagável. A Biblioteca Web ganhou controle local para pausar o uso do histórico em recomendações. O Mobile ganhou contratos de agenda filtrável e notificações, além de seguir artistas e marcar interesse em eventos por conta autenticada. O Centro do Criador passou a explicar as métricas agregadas e o limiar de escuta. A camada técnica de perfis múltiplos, lançamentos formais, permissões e preferências está especificada em `docs/operations/next-schema-layer.md`, sem aplicação ao banco compartilhado. O núcleo do login próprio continua preparado com Argon2id e tokens opacos, mas ainda não está exposto ao usuário.

Nenhuma migration foi aplicada. Não houve publicação nem push para o GitHub.
