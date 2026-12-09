# CENA — pacote de continuidade

Atualizado em 21/11/2026. Este documento foi preparado para retomar o desenvolvimento em outra conta Manus sem depender do histórico desta conversa.

## 1. Objetivo do produto

O CENA é um aplicativo Android instalável de streaming musical independente, com descoberta por município, agenda cultural local e apoio à circulação de artistas e divulgadores culturais. O site é a camada pública de apoio: catálogo, perfis, agenda, landing page, divulgação e prévia do Centro do Criador. O app Android é o produto principal.

Direção visual: editorial/mobile-first, fundo preto/escuro, coral/vermelho e acentos de identidade CENA. Não transformar a fase atual em marketplace: tickets, merchandise e apoio são informativos e apontam para serviços externos. O CENA não deve processar checkout, pagamento, reserva ou venda sem uma decisão específica do proprietário.

## 2. Repositórios e caminhos

- Repositório GitHub: `colvin47/cena`
- Branch principal: `main`
- Site local nesta sessão: `/home/ubuntu/cena`
- Android local nesta sessão: `/tmp/cena-build-work/mobile`
- Site publicado: `https://cena-zac4vh6b.manus.space`
- Projeto WebDev: `ZAc4vH6BxYjZwsjpwRe8Mq`
- Projeto Expo/EAS: conta `@colvindiegoss-team`, projeto `cena`, diretório-base `/mobile`

A pasta `/home/ubuntu/cena/docs/` estava não rastreada e foi preservada fora dos commits. Não apagar nem adicionar ao Git sem decisão explícita.

## 3. Últimos commits confirmados

### Site

- `ef3eab0` — `feat: implementar centro do criador`
- `8205782` — proteger capas quebradas no player
- `4fa175d` — endurecer métricas e interesses
- `a80d546` — ampliar player e detalhes públicos
- `eba4687` — ampliar localidades, perfis e métricas de público

### Android

- `e44f579` — `feat(mobile): permitir reordenar fila do player`
- `ac51691` — `feat(mobile): editar perfil agenda e merchandise`
- `1e6f7d0` — `feat(mobile): registrar plays após escuta real` (posterior à build EAS atual)
- `b0b96ab` — `feat: adicionar centro do criador no android`
- `bc7674f` — completar player e cidades no Android
- `7ad1d49` — player ampliado e letras opcionais
- `290b4d2` — alinhar dependências/configuração Expo SDK
- `be0f53d` — alinhar slug do app Expo
- `9ec21e3` — vincular app mobile ao projeto Expo existente

Ambos os repositórios estavam limpos no último checkpoint, exceto `/home/ubuntu/cena/docs/` não rastreado.

## 4. Estado funcional entregue

### Site

A rota `/criador` reúne perfil privado, catálogo musical, eventos, métricas agregadas, merchandise informativo, links de Pix/Apoia-se e prévia pública. O backend usa tRPC, Drizzle e filtros por proprietário (`ownerId`/`artistId`). O site também possui descoberta regional, perfis públicos, detalhes de faixa/evento, player persistente, letras, agenda, interesse em eventos, denúncias/moderação, catálogo nacional de municípios e links externos seguros.

### Android

O app Expo SDK 58 tem descoberta regional, busca, biblioteca local, agenda, perfis, detalhes de faixa/evento, player persistente e ampliado, anterior/próxima faixa, seek, fila com remoção/limpeza, letras opcionais, reprodução em segundo plano/tela bloqueada, upload de faixa com capa/declaração de direitos e Centro do Criador em Conta.

O Centro do Criador Android já lê perfil, métricas, faixas, eventos e merchandise; permite criar/remover merchandise; lista estados de faixa; mostra interesses de forma agregada; e abre apoio/merchandise externamente. Não há checkout interno.

O Android agora também permite editar o perfil público, criar/editar eventos básicos e editar merchandise existente, sempre por mutations protegidas e limitadas ao proprietário. A fila do player ganhou controles de subir/descer para as próximas faixas; a faixa atual fica fixa e não é interrompida.

Requisitos de privacidade já aplicados: não exibir nomes/e-mails/identificadores de ouvintes; cidades de audiência só aparecem com pelo menos cinco ouvintes; operações privadas filtram pelo artista autenticado; faixas removidas deixam de ser públicas.

## 5. Build Android pendente

Build EAS iniciada pelo painel Expo:

- Build ID: `e877a9c8-e43a-4c82-8524-3a32052c8dd8`
- Plataforma: Android
- Perfil: `preview`
- Ambiente: `preview`
- Distribuição: APK / internal distribution
- Commit usado: `b0b96ab`
- Há um commit posterior, `1e6f7d0`, com o registro de play por escuta real; a build em andamento não contém esse ajuste e deverá ser gerada novamente após o QA/validação do código.
- Envio automático para lojas: desmarcado
- Último snapshot verificado: `Build in progress`, na etapa Gradle/`Run gradlew`, sem erro confirmado

Não declarar o Android concluído até o painel mostrar `Succeeded` e fornecer o artefato APK. Ao concluir, registrar o link do APK no handoff e instalar em aparelho físico.

## 6. Comandos para retomar

```bash
# clonar o repositório em uma nova máquina
 git clone https://github.com/colvin47/cena.git
 cd cena
 git checkout main

# site
 cd /caminho/para/cena
 pnpm install
 pnpm check
 pnpm test
 pnpm build
 git diff --check

# Android
 cd /caminho/para/cena/mobile
 pnpm install
 pnpm check
 npx expo-doctor

# localizar a build no Expo
 npx eas-cli build:list --platform android --limit 10

# nova build APK somente depois de corrigir problemas confirmados
 npx eas-cli build --platform android --profile preview
```

Se o Android não estiver disponível após o clone, confirmar no GitHub se a pasta `mobile/` está presente na branch `main`. Nesta sessão o diretório de trabalho usado para a build foi `/tmp/cena-build-work/mobile`; o commit remoto é a fonte de verdade.

## 7. Arquivos importantes

### Site

- `client/src/pages/Home.tsx` — shell, descoberta, player web e `CreatorCenterView`
- `client/src/index.css` — tokens e estilos editoriais
- `server/db.ts` — consultas/mutações, métricas, autorização e isolamento
- `server/routers.ts` — contratos tRPC públicos/protegidos
- `drizzle/schema.ts` — schema
- `client/public/manus-routes.json` — manifesto de rotas públicas
- `plan.md` e `TODO.md` — plano e pendências

### Android

- `mobile/app/(tabs)/index.tsx` — descoberta
- `mobile/app/account.tsx` — Conta, upload e Centro do Criador
- `mobile/app/player.tsx` — player ampliado
- `mobile/components/MiniPlayer.tsx` — player persistente
- `mobile/components/TrackCard.tsx` — card e ações de faixa
- `mobile/hooks/CenaAudio.tsx` — fila, reprodução, lock screen e estado do áudio
- `mobile/app/track/[id].tsx` — detalhes/letras
- `mobile/app/event/[id].tsx` — detalhe de evento/lotes externos
- `mobile/lib/cena-api.ts` — chamadas HTTP/tRPC com Bearer
- `mobile/lib/types.ts` — contratos do cliente
- `mobile/eas.json` — perfis EAS

## 8. Validações já executadas

- `pnpm check` no site: passou
- `pnpm test` no site: passou, 6 testes
- `pnpm build` no site: passou
- `pnpm check` no Android: passou
- `git diff --check`: passou
- `npx expo-doctor`: 18/20; as duas ocorrências eram timeout da API Expo e avisos de metadados/compatibilidade de `@react-native-masked-view/masked-view`/`expo-modules-core`, sem impedir o início da build

## 9. Próxima ordem de trabalho recomendada

### P0 — concluir distribuição e QA real

1. Consultar a build `e877a9c8` no Expo.
2. Se `Succeeded`, baixar o APK e instalar em Android físico.
3. Validar login, descoberta, seleção de município, upload, reprodução, anterior/próxima, seek, detalhes/letras, biblioteca, links externos, Centro do Criador, reprodução em background, tela bloqueada e interrupções por ligação/notificação.
4. Registrar falhas com aparelho, versão Android, passos para reproduzir e log; corrigir apenas falhas reproduzidas.

### P1 — telemetria de streaming correta

O backend já possui `scene.recordPlay` e deduplicação de play autenticado em 30 segundos. O cliente Android agora registra uma faixa real somente após 30 segundos ou 50% da duração, uma vez por sessão, e ignora demos. Ainda falta um identificador temporário com política de retenção para deduplicar plays anônimos antes de contar ouvintes únicos.

### P1 — Centro do Criador Android

Validar em aparelho físico os formulários recém-entregues. O formulário já aceita tipo de perfil, município atual, gêneros/estilo personalizado, bio, manifesto, Pix, apoio, merchandise e redes; eventos básicos usam data/hora ISO e links externos.

### P1 — experiência de streaming

Validar em aparelho físico a reordenação explícita da fila, histórico visual de reprodução, estados de buffering/retry mais claros, persistência segura da última fila quando apropriado e testes de áudio em background. Manter o player imediato: tocar não deve navegar para outra tela.

### P2 — dados e cena

Associar créditos de vocal, beat, produção, gravação, mix, master, arte, foto e vídeo. Adicionar rotas de circulação, casas/espaços, selos e coletivos relacionados. Completar playlists colaborativas com contribuição de cada usuário.

### P2 — operação de lançamento

Revisar textos legais/contato, substituir o canal de suporte de piloto pelo e-mail oficial, definir política de moderação e preparar pacote de publicação da Play Store somente depois do QA físico.

## 10. Comparação técnica com referências do segmento

O CENA não precisa copiar o Spotify. Deve combinar: descoberta e continuidade de reprodução de serviços de streaming; contexto/localidade e agenda de plataformas de cena; autonomia e apoio direto de plataformas de artistas; e moderação/segurança de comunidades. Os diferenciais prioritários são município, cena independente, agenda e relação transparente com artistas.

O mínimo competitivo de streaming é: reprodução confiável, fila, anterior/próxima, seek, lock screen/background, biblioteca, detalhes/letras, busca e feedback de erro. O CENA já cobre grande parte disso. O próximo diferencial técnico não é adicionar anúncios ou checkout: é medir plays sem inflar métricas, dar controle de catálogo ao criador, preservar privacidade e oferecer descoberta regional realmente útil.

## 11. Segurança e limites

Nunca copiar tokens, cookies, senhas ou credenciais para outro documento. Refazer autenticação no novo ambiente. Não executar pagamento, checkout, reserva, publicação em loja ou ação destrutiva sem confirmação específica. Não revelar público individual de artista/evento. Não declarar build concluída antes do `Succeeded`.

## 12. Prompt pronto para a nova conta Manus

Copie o texto abaixo como primeira mensagem:

> Quero continuar o desenvolvimento do CENA a partir do repositório GitHub `https://github.com/colvin47/cena`, branch `main`. O produto principal é o app Android instalável; o site é apoio, catálogo público, landing page e divulgação. Clone o repositório, leia `HANDOFF_CENA_2026-11-21.md`, `plan.md` e `TODO.md`, preserve a estética editorial mobile-first em preto e coral/vermelho, e não altere nem apague `docs/` sem autorização. Primeiro verifique a build EAS `e877a9c8-e43a-4c82-8524-3a32052c8dd8` na conta Expo `@colvindiegoss-team`; só considere o Android concluído se o status for `Succeeded` e houver APK. Os commits Android `1e6f7d0`, `ac51691` e `e44f579` adicionaram plays por escuta real, edição do criador e reordenação da fila; valide esses fluxos em aparelho físico. Depois priorize: (1) deduplicação anônima com política de retenção; (2) testes de background, lock screen, interrupções e autorização; (3) campos avançados de evento e créditos. Rode `pnpm check`, testes, build e `git diff --check` antes de qualquer commit. Não faça checkout, pagamentos, reservas ou publicação em loja sem minha autorização.

## 13. Critério de pronto para o próximo ciclo

O próximo ciclo só deve ser considerado pronto quando o APK instalar em aparelho físico, login e áudio funcionarem, plays forem contados por escuta real, o criador conseguir administrar seus dados principais pelo Android, a fila for previsível e todas as alterações passarem por check/test/build/diff check e commit rastreável.

## 14. Atualização de conformidade — 21/11/2026

- Commit do site: `d3025a7` — bloqueio de maioridade e privacidade; enviado para `main`.
- Commit Android: `10985bb` — tela de conformidade; enviado para `main` no GitHub.
- Site e Android solicitam data de nascimento no primeiro acesso autenticado. A data é privada e não aparece em perfis públicos. A idade é validada no servidor; datas inválidas ou menores de 18 são rejeitadas.
- O e-mail retornado pelo OAuth é atributo da identidade nesta fase. **Ainda não existe confirmação independente por link**, pois não há provedor transacional configurado.
- Migração oficial: `drizzle/0007_young_maelstrom.sql`, com snapshot/journal correspondente.
- Validações: site `pnpm check`, `pnpm test` (6 testes), `pnpm build` e `git diff --check`; Android `pnpm check` e `git diff --check` — todos passaram.
- A build EAS `e877a9c8-e43a-4c82-8524-3a32052c8dd8` é anterior a este bloco. O CLI EAS não está disponível nesta sessão; conferir pelo painel Expo antes da próxima build.

### Próximas pendências obrigatórias

1. Configurar provedor transacional e implementar confirmação real por token único, expirável, de uso único, limitado e sem logs.
2. Aplicar bloqueio server-side global nas operações autenticadas, com exceção dos endpoints de conformidade.
3. Criar testes de menoridade, data inválida, isolamento da data, usuário sem e-mail e mutação sem conformidade.
4. Revisar Termos, Privacidade e aviso 18+ antes do lançamento público.
5. Gerar nova build EAS após `10985bb`, declarar Android concluído apenas com `Succeeded`, APK e QA físico.

## 15. Bloqueio server-side — 21/11/2026

O commit `9540d9a` aplica conformidade no middleware global: operações `protectedProcedure` e `adminProcedure` exigem maioridade e e-mail de identidade verificados. Os endpoints `auth.compliance` e `auth.completeCompliance` são as exceções necessárias para consultar e concluir o fluxo. A validação de data também rejeita dias inexistentes, como 30/02. Foram adicionados testes unitários de maioridade, menoridade, datas inválidas e datas futuras; o conjunto passou com 9 testes. Nenhuma nova build EAS foi iniciada.

## 16. Plano final compartilhado anexado — 22/11/2026

O plano final da conversa compartilhada foi anexado em `docs/PLANO_FINAL_COMPARTILHADO_2026-11-22.md`. Ele recomenda como próximo ciclo local o carregamento incremental da Home com testes de concorrência, deduplicação e descarte de respostas antigas. O plano foi anexado como documentação; nenhuma migração, publicação, build EAS ou alteração de código foi executada nesta etapa.


## 17. Ciclo 35 implementado — 22/11/2026
O site agora suporta carregamento incremental da Home. `scene.discovery` recebe `page`/`pageSize` seguros, pagina tracks/artistas/eventos em banco e fallback seed, e devolve `hasMore` junto do contexto solicitado. A Home mantém um acumulador separado, reseta ao trocar cidade, gênero ou termo, rejeita respostas de contexto obsoleto, concatena por `id` sem duplicar itens e oferece retry quando uma página adicional falha. A interface ganhou atalhos para Faixas, Artistas, Shows e Biblioteca e um botão explícito de carregamento adicional, mantendo player, fila e navegação inferior. Foram adicionados `client/src/lib/home-pagination.ts` e seu teste unitário; Vitest passou com 11 testes. `pnpm check`, `pnpm test`, `pnpm build` e `git diff --check` passaram. O build registrou apenas o aviso já existente do script `/api/platform/config.js` sem `type="module"` e o aviso de chunk grande do Vite; nenhum deles bloqueou a compilação. Não foi iniciada nova build EAS.
