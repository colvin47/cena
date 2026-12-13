# Auditoria técnica comparativa do CENA

**Data:** 7 de dezembro de 2026  
**Finalidade:** auditoria externa, crítica e baseada em evidência do código e resultados de revisão fornecidos.  
**Escopo:** site Web (ouvinte/artista), app Expo (ouvinte/artista), backend, segurança, dados, mídia e comparação funcional com Spotify, Apple Music, Bandcamp, SoundCloud e YouTube Music.

> **Limite de método.** Este relatório consolida somente os resultados estruturados fornecidos nesta tarefa. Não houve nova pesquisa, execução adicional, inspeção de navegador, chamadas a serviços, teste E2E/dispositivo, pentest ou validação de produção. Referências de código são paths e linhas conforme os revisores; quando não foram fornecidas linhas específicas, isso é indicado. As fontes externas citadas são apenas as URLs já fornecidas pelos revisores. Não se infere uso real, disponibilidade de serviço ou sucesso ponta a ponta a partir de código estático.

## 1. Conclusão executiva

O CENA apresenta uma base de produto coerente com descoberta e circulação de música local: busca por faixas, artistas e eventos; contexto de cidade/gênero; perfis, agenda, player; publicação artística; e persistência de catálogo, créditos e eventos no backend. Há controles relevantes de ownership, validação de upload, filtros de publicação pública e estados de erro. Os achados, porém, mostram uma distância material entre funcionalidade presente na fonte, experiência coerente entre Web e Expo e prontidão operacional comprovada.

**Conclusão de auditoria:** a fonte contém segmentos substanciais implementados, mas o produto não pode ser considerado validado ponta a ponta nem pronto para lançamento funcional com base nesta evidência. Os bloqueadores prioritários são: (1) risco de sessão/JWT sobreviver a logout ou exclusão e recriar usuário; (2) prontidão não comprovada da origem/API Expo e identidade de ouvinte; (3) mistura de conteúdo-semente com biblioteca pessoal na Web; (4) inconsistências de consentimento e governança de direitos/IA; (5) operações de publicação, notificação, plays e mídia sem garantias completas de atomicidade, idempotência, revogação ou limpeza física.

Isso **não** equivale a afirmar que esses defeitos foram explorados em produção. São riscos comprovados pelo fluxo de código citado ou lacunas a validar. Os resultados de testes informados foram positivos dentro de escopos limitados: 17 arquivos/89 testes em uma execução com banco de integração que escreveu e limpou dados temporários; e 5 arquivos/39 testes unitários direcionados sem banco/storage real. Esses resultados não substituem validação E2E ou de release.

## 2. Prioridades e severidade

| Prioridade | Severidade | Tema | Base e critério de tratamento |
|---|---|---|---|
| P0 | Alta | Exclusão/logout e sessões JWT | Código indica JWT ainda aceito após logout/exclusão e possível recriação de usuário. Corrigir e provar com teste de regressão usando token antigo. |
| P0 | Alta | Prontidão de release/API mobile | Origem Expo está vazia no exemplo e rotas nativas publicadas não foram confirmadas; sem staging e jornada validada, não declarar app operacional. |
| P1 | Alta | Biblioteca Web e confiança | Conteúdo do catálogo substitui playlists pessoais vazias e atividade-semente permanece visível; separar dados reais, demonstração e vazio. |
| P1 | Alta | Direitos, aceite IA e integridade de publicação | Aceite de IA não persistido; publicação e efeitos laterais não são atômicos; exclusão física de mídia não comprovada. |
| P1 | Alta | Autenticação/identidade artista-banda e listener | Fluxos separados e dependentes de credenciais distintas, associação não demonstrada; documentar e testar ownership e retomada. |
| P2 | Média | Privacidade e GPS Expo | Política diz que GPS não é solicitado, mas há pedido opcional sob ação; alinhar texto, payload e retenção. |
| P2 | Média | Plays, métricas e consistência de fonte | Falta deduplicação/rate limit; validação de URL/source mais fraca em update; esclarecer escopo das métricas. |
| P2 | Média | Acessibilidade e paridade | Modais Web sem semântica/gestão de foco observável; controles e recursos diferem entre Web e Expo. |
| P3 | Baixa | Notificações locais, abertura em nova aba e UX menor | Interfaces avisam em parte que notificações não estão conectadas; completar avisos e controles mobile. |

## 3. Convenções de evidência

- **Comprovado (código/teste informado):** comportamento ou estrutura indicada diretamente nos trechos citados. Não implica execução em produção.
- **Hipótese/risco:** impacto plausível deduzido do desenho, ainda dependente de ambiente, teste ou configuração.
- **Não testado/não confirmado:** o escopo não permite concluir que a função opere, inexista ou seja segura em runtime.
- **Critério de pronto:** evidência verificável para considerar a correção concluída, sem presumir que já tenha sido implementada.

## 4. Site Web — ouvinte

### 4.1 Fluxo de entrada e cadastro

**Comprovado:** rotas de home, busca, agenda, biblioteca e perfil resolvem para o componente `Home` (`client/src/App.tsx:10-24`). A opção de criar acesso como ouvinte grava intenção pendente e inicia login externo; o botão “Continuar” chama `chooseRole` também no modo criar (`client/src/pages/Home.tsx:1128-1138; 1348`). Não há, nessa ramificação revisada, formulário de credenciais próprio para criação de conta de ouvinte.

**Impacto/risco:** a pessoa pode interpretar “criar” como cadastro novo, mas ser encaminhada a autenticação existente sem explicação suficiente, interrompendo a jornada ou causando confusão entre login e cadastro.

**Correção:** separar explicitamente entrar e criar conta; informar provedor externo, o que será criado/associado e como retomar a jornada depois do retorno. Não sugerir que existe fluxo próprio se a autenticação é externa.

**Pronto quando:** os caminhos novos e existentes forem distinguíveis em texto e navegação; o retorno do provedor preservar a intenção sem duplicar conta; testes cobrirem sucesso, cancelamento, erro e sessão já existente.

### 4.2 Biblioteca e dados-semente

**Comprovado:** a biblioteca escolhe `library.playlists` somente quando há pelo menos uma playlist; caso contrário usa `content.playlists`. A seção de atividade percorre `content.activity`, e o componente recebe `library.data` sem estado de carregamento indicado (`client/src/pages/Home.tsx:495-501`).

**Impacto/risco:** conteúdo de demonstração pode ser apresentado como pessoal, inclusive para uma conta autenticada cuja biblioteca esteja vazia. A ausência de loading também pode ser confundida com vazio ou dados já carregados.

**Correção:** distinguir explicitamente demo, conteúdo público e biblioteca pessoal; nunca preencher coleção pessoal com catálogo por fallback silencioso. Adicionar skeleton/loading, vazio pessoal e erro separado.

**Pronto quando:** usuário sem playlists vê vazio pessoal (com ação adequada); dados de demo têm rótulo explícito e não aparecem como atividade pessoal; testes cobrem carregamento, conta vazia, indisponibilidade e conta com conteúdo.

### 4.3 Perfil e busca

**Comprovado:** o texto do perfil diz que ouvir não exige ficha, mas nome e telefone aparecem como campos obrigatórios (`client/src/pages/Home.tsx:568-570`). A busca cobre faixas, artistas e eventos, normaliza acentos e diferencia serviço indisponível com ação de tentar novamente (`client/src/pages/Home.tsx:466-474`). A revisão identifica ausência de estado dedicado de busca sem resultados.

**Impacto/risco:** dados pessoais obrigatórios sem necessidade explicada criam fricção e podem contrariar a promessa de escuta sem cadastro completo. Sem estado “nenhum resultado”, a pessoa pode não distinguir busca sem correspondência de catálogo vazio.

**Correção:** tornar nome/telefone opcionais ou explicar finalidade e requisito por recurso; exibir empty state de busca com opção de limpar termo/filtros, mantendo indisponibilidade distinta.

**Pronto quando:** requisito de cada campo for documentado na interface; busca sem correspondências tiver mensagem e ação; testes diferenciarem resultados vazios, catálogo indisponível e erro de serviço.

### 4.4 Descoberta, player, acessibilidade e notificações

**Comprovado:** home recomenda por cidade, gênero, follows e salvos; há estados distintos para indisponibilidade e catálogo/agenda sem conteúdo (`client/src/pages/Home.tsx:421-430, 452-461`). Player comunica loading/erro e retry para áudio direto, e oferece embed/link externo (`client/src/pages/Home.tsx:596-601, 1078-1099`). Ações de engajamento autenticadas usam atualização otimista com reversão e feedback em erro, segundo a revisão.

CSS contempla foco visível, skip-link, reduced-motion e adaptação mobile, mas oculta `.player-skip` em viewport pequeno (`client/src/index.css:156-166, 217-220, 233-252`). Modais de auth/playlist usam backdrop sem `role=dialog`, `aria-modal`, Escape ou gestão de foco visível; InviteConfirmation tem atributos que demonstram tratamento diferente (`client/src/pages/Home.tsx:1348-1349; 315`). Preferências de alerta são armazenadas localmente e avisam que entrega por categoria não está conectada (`client/src/pages/Home.tsx:281-295`). Links externos abrem nova aba sem aviso, embora usem `rel=noreferrer` (`client/src/pages/Home.tsx:392; 601`).

**Impacto/risco:** teclado/leitor de tela podem perder contexto nos modais; em mobile há menos controles de navegação entre faixas. Toggles locais podem parecer notificações efetivas se o aviso não for notado.

**Correção:** implementar diálogo acessível com foco inicial, contenção/retorno de foco e Escape; manter anterior/próxima acessíveis no mobile; rotular preferências como locais/protótipo; avisar abertura em nova aba.

**Pronto quando:** testes de teclado e leitor de tela confirmarem ciclo de foco/fechamento; controles mobile tiverem nome e operação acessível; preferências não forem apresentadas como entrega ativa; links anunciarem nova aba.

## 5. Site Web — artista/banda

### 5.1 Perfil e onboarding

**Comprovado:** perfil artístico persiste tipo, cidade, gênero, bio/manifesto e links de apoio; `ownerId` e `handle` são únicos (`drizzle/schema.ts:73-97`). A completude é centralizada e exigida para publicar faixas e criar/editar eventos (`server/artist-profile-completeness.ts:13-22; server/routers.ts:256-263, 353-410`). Criação/edição são persistentes e protegidas por tipo/owner; criação retorna perfil existente quando aplicável (`server/routers.ts:276-299; server/db.ts:180-197`).

O formulário de banda chama `registerBand/loginBand` e encaminha para perfil; a relação completa entre conta compartilhada e perfil artístico não foi demonstrada nos trechos (`client/src/components/BandAccountForm.tsx:16-33, 46-74`). Sessões band e remember-me aparecem no backend, mas o percurso completo de associação, recuperação e autorização não foi validado (`server/routers.ts:55-99; client/src/components/BandAccountForm.tsx:24-39, 58-64`).

**Impacto/risco:** cadastro de banda e ficha artística podem divergir; não está comprovado que a identidade autenticada terá perfil associado antes de operações artist-scoped.

**Correção:** unificar ou explicitar as etapas de conta e ficha, associar perfil pelo usuário autenticado de modo idempotente, mostrar estados pendente/completo e tratar retry.

**Pronto quando:** fluxo de artista individual e banda for demonstrado em staging com sessão nova, existente e expirada; cada mutação verificar ownership no servidor; tentativas repetidas não criarem perfil duplicado nem papel órfão.

### 5.2 Faixas, direitos, eventos e métricas

**Comprovado:** CRUD de faixa verifica ownership; créditos são deduplicados e atualizados em transação; exclusão informa que bytes de storage podem permanecer (`server/routers.ts:265-270, 309-327; server/db.ts:332-347, 482-510`). `createTrack` valida origem/link, prefixo de asset, completude, cidade, idempotência e `rightsDeclared=true` (`server/routers.ts:393-426; drizzle/schema.ts:148-179`). O aceite `aiPolicyAccepted` é exigido no input, mas removido antes da gravação e não há coluna correspondente identificada (`server/routers.ts:393, 420-421; drizzle/schema.ts:148-179`).

Eventos têm CRUD, cancelamento persistido com motivo e notificação de interessados; leitura pública filtra futuro/não cancelado em um caminho (`server/routers.ts:353-390; server/db.ts:557-586, 513-516`). Métricas são consultadas no banco, mas plays/top tracks filtram por artista sem filtro visível de estado de publicação/remoção (`server/db.ts:200-211`). Página Legal oferece orientação sobre direitos e contato por e-mail, mas é informativa, não um fluxo transacional de consentimento/contato (`client/src/pages/Legal.tsx:38-57, 87-93`).

**Impacto/risco:** aceite de IA não é auditável; declaração de direitos não prova licença; estatísticas podem misturar conteúdo não público/removido; operações de publicação podem ter efeitos laterais incompletos, detalhados na seção backend.

**Correção:** persistir consentimentos versionados; aplicar filtros coerentes ou nomear métricas históricas; documentar direitos e distinção entre upload e embed; testar cancelamento e visibilidade em todos os endpoints.

**Pronto quando:** auditor consegue recuperar ator, versão, faixa e timestamp de cada aceite; dados agregados têm definição explícita e filtros testados; todos os caminhos públicos excluem cancelados/não elegíveis; não se afirma pagamento ou licenciamento que não exista.

## 6. App Expo — ouvinte

### 6.1 Descoberta, localização e privacidade

**Comprovado:** tab bar oferece Descobrir, Agenda, Salvos, Conta e Privacidade (`mobile/app/(tabs)/_layout.tsx:4-20`). Descoberta permite uso público sem perfil, busca e filtros com cidade opcional (`mobile/app/(tabs)/index.tsx:98-139`). GPS é solicitado somente após ação, com permissão foreground e reverse geocoding; cidade é salva em AsyncStorage, e o texto da tela diz que coordenadas não são salvas/enviadas (`mobile/app/(tabs)/index.tsx:66-95; mobile/hooks/LocalCity.tsx:4-48`).

**Divergência comprovada:** Privacidade diz que o app não solicita GPS, contradizendo o fluxo opcional de Descobrir (`mobile/app/(tabs)/privacy.tsx:7-15; mobile/app/(tabs)/index.tsx:66-120`). A busca envia cidade, gênero e termo sem token por padrão (`mobile/lib/cena-api.ts:151-162, 193-200`). Não se confirma só pelo cliente o que o servidor registra ou retém.

**Correção:** alinhar aviso de privacidade ao comportamento real; explicar finalidade, momento do pedido, cidade derivada, armazenamento local e dados enviados; verificar logs/retensão no servidor antes de afirmar “não enviado”.

**Pronto quando:** texto e fluxo forem consistentes; testes cobrirem permitir/negar/retirar permissão e fallback manual; inspeção do payload e logs confirmar a declaração de privacidade.

### 6.2 Conta, biblioteca e player

OAuth de ouvinte usa `cena://oauth/callback` e token separado de sessão de banda em SecureStore (`mobile/lib/cena-api.ts:38-69`). Contudo, o perfil privado é carregado/salvo com `auth=true`, que usa token de banda; `loadSession` associa a consulta a `getMobileBandUser` (`mobile/app/(tabs)/account.tsx:33-43, 105-117; mobile/lib/cena-api.ts:156`). Isso cria divergência de identidade: a existência de OAuth de ouvinte não demonstra que seu perfil privado use essa credencial.

Salvos são locais em AsyncStorage com validação e proteção contra sobrescrita após erro de leitura (`mobile/hooks/LocalLibrary.tsx:37-60, 64-96`). O player global oferece background/lock screen, anterior/próxima e autoavanço, mas fila não tem gestão visual; mini-player não oferece seek interativo nem abertura de fila (`mobile/hooks/CenaAudio.tsx:30-67, 69-101, 103-147; mobile/components/MiniPlayer.tsx:21-40`). Acessibilidade é parcial e a timeline é apenas informativa em trecho revisado (`mobile/components/TrackCard.tsx:24-35; mobile/components/MiniPlayer.tsx:22-40`).

**Correção:** decidir e implementar qual sessão é proprietária do perfil listener; distinguir favoritos locais de biblioteca sincronizada; adicionar controles acessíveis apenas conforme escopo e comunicar as diferenças de paridade.

**Pronto quando:** OAuth de ouvinte sozinho carrega/salva o perfil esperado (ou a UI explica requisito alternativo); salvos sobrevivem a reinício sem perda; leitor de tela identifica controles e operações; fila e seek são declarados como existentes somente se testados.

### 6.3 Prontidão operacional

**Comprovado:** `EXPO_PUBLIC_CENA_API_BASE_URL` está vazia no exemplo e README declara rotas nativas ainda não confirmadas na API publicada; Preview Web não valida SecureStore nativo (`mobile/README.md:7-11, 18-25; mobile/.env.example`). `pnpm check` passou conforme resultado do revisor, mas não houve jornada em dispositivo nem APK/AAB (`mobile/README.md:11, 29-31; mobile/TODO.md:13-21`).

**Não testado:** OAuth/deep link em iOS/Android, storage nativo, áudio com bloqueio/interrupções, upload e API publicada. Build/TypeScript não comprova essas jornadas.

**Correção:** configurar staging HTTPS autorizado e testar callback, sessão, logout, expiração, áudio, permissões, links e falhas de rede em Android/iOS aplicável; gerar instaladores antes de declarar release.

**Pronto quando:** origem e versão de API identificadas; smoke e E2E com resultados registrados; artefato instalável testado em aparelho/emulador; não há segredo em variável `EXPO_PUBLIC_*`.

## 7. App Expo — artista/banda

### 7.1 Conta e estúdio

**Comprovado:** conta de banda usa SecureStore nativo; Preview Web bloqueia fluxo seguro; e-mail lembrado pode ficar em AsyncStorage, sem evidência de persistência da senha (`mobile/lib/cena-api.ts:38-49, 74-93, 104-109`). Cadastro/login/recuperação chamam rotas distintas; a UI diz que chave de recuperação é de uso único, mas servidor não foi validado independentemente (`mobile/app/(tabs)/account.tsx:62-95, 143, 158-170; mobile/lib/cena-api.ts:74-102`). API remota usa `/api/trpc`, timeout e tratamento de erro; origem HTTPS é obrigatória (`mobile/lib/cena-api.ts:8-31, 151-181`).

Completude local usa checagens superficiais, inclusive `city.includes(',')`, e readiness final depende do servidor (`mobile/app/studio.tsx:84-114`). A tela pode promover papel para artista antes de salvar perfil; não há bloqueio local completo antes da mutação (`mobile/app/studio.tsx:118-143, 299-300`).

### 7.2 Publicação e mídia

**Comprovado:** tela exige flags de direitos e IA antes de habilitar publicação, com limites locais de 50 MB áudio e 10 MB imagem, Bearer e timeout de upload de 120s (`mobile/app/studio.tsx:81-82, 162-204; mobile/lib/cena-api.ts:111-149`). O payload envia declarações como literais; isso não prova enforcement server-side nem trilha persistente. Edição de faixa e créditos são duas mutações sequenciais, sem rollback cliente visível (`mobile/app/studio.tsx:212-227`). Exclusão e takedown são distintos, e a UI avisa que bytes podem permanecer (`mobile/app/studio.tsx:229-247, 345-351`). Eventos aceitam data textual e convertem para ISO UTC (`mobile/app/studio.tsx:25-35, 145-154, 257-267, 307`).

**Riscos/hipóteses:** falha na segunda mutação pode deixar atualização parcial; parsing de data/fuso pode surpreender; cliente não comprova validação de conteúdo real, autorização, limites ou remoção física.

**Correção:** tornar edição e créditos atômicos no servidor; validar novamente no servidor MIME/magic bytes, URL, ownership e limites; usar seletor de data/hora com fuso explícito; documentar exclusão lógica versus física.

**Pronto quando:** testes de falha parcial demonstram atomicidade ou compensação; upload inválido é rejeitado no servidor; datas próximas a mudanças de fuso têm resultado esperado; política de bytes persistentes é exibida e operacionalmente confirmada.

### 7.3 Conta, acesso e acessibilidade

**Não confirmado:** não se identificou nas telas/camada cliente examinadas fluxo de excluir conta, rebaixar papel, múltiplos integrantes ou gestão completa de equipe. Isso não prova inexistência de endpoint externo.

**Correção:** documentar capacidades e limitações; auditar rotas implantadas para autorização e revogação; avaliar controles de leitor de tela, teclado, formulários longos e upload interrompido em aparelho.

**Pronto quando:** fluxo de conta/papel estiver documentado e testado ou explicitamente fora de escopo; cada operação tiver teste de ownership e sessão expirada; checklist de acessibilidade e rede lenta estiver registrado.

## 8. Backend, segurança, dados e mídia

### 8.1 Sessões, exclusão e CSRF

**Achado de maior severidade — comprovado por fluxo estático:** exclusão apaga linha de `users`; logout limpa cookie, sem revogação geral de JWT. SDK aceita JWT ainda válido e pode sincronizar/upsert um usuário ausente, permitindo potencial recriação da conta excluída. Sessão nativa pode durar 30 dias; JWT web tem duração padrão que pode chegar a um ano segundo a revisão (`server/db.ts:90-94; server/_core/sdk.ts:168-198, 267-315; server/routers.ts:60-65, 112-138`).

**Impacto:** exclusão pode não significar encerramento de todas as sessões ou impossibilidade de reanimação. Isso é risco alto, não prova de incidente real.

**Correção:** revogação server-side de tokens/sessões em logout, reset e exclusão; checar estado de exclusão antes de upsert; cobrir JWT antigo de web e Native.

**Pronto quando:** token anterior falha após logout/exclusão em todos os clientes; usuário não é recriado por user-info; teste de regressão integrado passa.

**CSRF — hipótese condicionada:** não foi observada validação explícita Origin/Referer nem token CSRF no recorte tRPC; cookies web usam `SameSite=None`. Impacto depende de CORS, navegador e deployment não inspecionados (`server/_core/index.ts:118-125; server/_core/trpc.ts:10-28; server/_core/cookies.ts:3-5`).

**Correção/pronto:** validar configuração real de CORS, allowlist Origin/Referer e defesa CSRF apropriada ao fluxo; teste cross-origin no staging comprova bloqueio de mutações não autorizadas. Não declarar exploit antes dessa validação.

### 8.2 Autenticação de banda e tickets OAuth

**Comprovado:** OAuth compara nonce, restringe callback por allowlist e tickets Native são hash-only, expiram em dois minutos e são resgatados condicionalmente uma vez (`server/_core/oauth.ts:16-29, 65-89, 105-118; server/db.ts:945-961`). Banda usa scrypt, token aleatório armazenado como hash e expiração/revogação (`server/band-auth.ts:13-30, 35-53, 56-74, 106-119`). Operações de faixa/evento são owner-scoped (`server/db.ts:470-510, 557-574`).

**Riscos a validar:** ticket em query string pode aparecer em histórico/telemetria se URLs não forem redigidas; não foi encontrada limitação de tentativas por IP para login/reset/registro/redeem. Há lockout por conta após oito falhas, com bloqueio de 15 minutos, que pode permitir bloqueio provocado (`server/band-auth.ts:8-10, 56-65, 86-96`).

**Correção:** redigir tokens em logs, reduzir exposição do ticket, limitar tentativas por identidade/IP e revisar lockout para mitigar DoS direcionado.

**Pronto quando:** testes de concorrência comprovam uso único; telemetria/logs não contêm segredo; rate limits são demonstrados por teste e monitoramento.

### 8.3 PII, publicação e integridade de efeitos laterais

Perfil listener inclui e-mail, cidade, nome, telefone, gênero e interesses; consulta exige identidade autenticada do titular no trecho analisado (`server/db.ts:149-169; server/routers.ts:219-225`). Exige-se política de retenção e acesso; não há evidência aqui de exposição pública.

Publicação insere faixa, depois notificações e audit log, sem transação/outbox; retry idempotente pode retornar duplicado antes de reparar efeitos laterais (`server/routers.ts:413-426`). Releases futuros não parecem ter scheduler neste caminho: notificação só se data de lançamento já chegou (`server/routers.ts:421-425; server/db.ts:448-467`).

**Correção:** transação para entidade e outbox idempotente para efeitos externos; worker/reconciliação e agendamento para releases futuras. Definir retenção/minimização de PII e auditar acessos.

**Pronto quando:** falha injetada após inserção não perde notificações/audit; retry repara efeitos pendentes; release futuro notifica no momento devido; política de PII e retenção é aprovada e verificável.

### 8.4 Plays, fontes e métricas

`recordTrackPlay` faz SELECT e INSERT sem janela/deduplicação; regra `isTrackRecordable` não checa `removedAt` (`server/db.ts:815-821; server/_core/track-play.ts:8-13`). A revisão aponta risco de inflação por repetição/chamadas concorrentes e plays em takedown conhecido, mesmo que outras consultas públicas filtrem mais estritamente.

`createTrack` valida links/provedor e prefixo, mas não impõe exclusividade entre URL externa e upload; `updateTrack` persiste campos de fonte/URL sem repetir validação equivalente (`server/routers.ts:393-400; server/db.ts:482-500`). Stats do artista não filtram estados em todas as consultas (`server/db.ts:200-211`).

**Correção:** definir fonte mutuamente exclusiva; revalidar nos updates e verificar existência/ownership do asset; deduplicar/rate-limit plays e aplicar mesmos filtros públicos, inclusive remoção; nomear métricas e escopo.

**Pronto quando:** testes paralelos/repetidos não inflam plays fora da regra definida; URL externa e asset conflitantes são rejeitados; atualização não contorna validações de criação; métricas reconciliam com estados elegíveis.

### 8.5 Upload, storage, exclusão e migrations

**Comprovado:** endpoint autenticado `/api/upload` valida conteúdo, tamanho e faz probe antes do PUT; limites informados: 50 MiB áudio e 10 MiB imagem. Prefixo por usuário é validado nos fluxos examinados. `requestUpload` direto está desativado; cleanup retorna `deletionAvailable:false/orphanPossible:true` (`server/_core/index.ts:65-103; shared/upload-validation.ts:15-33, 118-129; server/routers.ts:331-339`). Deleção de faixa remove registro/ref, não comprova remoção de bytes (`server/db.ts:470-510; server/routers.ts:322-327`). Quota mede tentativas horárias e bytes aceitos por dia, não ocupação total (`server/db.ts:916-942`).

**Impacto:** objetos órfãos podem permanecer; a semântica de quota não limita necessariamente o storage total. Não afirmar exclusão física.

**Correção:** implementar coleta segura de órfãos/remoção, documentar limites de quota e retenção, adicionar reconciliação de objetos e status observável.

**Pronto quando:** testes em storage descartável comprovam remoção ou identificam explicitamente retenção; objetos órfãos expiram por processo auditável; quota corresponde ao que é prometido ao usuário.

**Migrations:** conforme o histórico confirmado do projeto, as migrations 0015–0018 já foram aplicadas ao banco gerenciado; não as reaplique como correção. A fonte tem journal até 0018, enquanto snapshots disponíveis foram observados somente até 0014 (`drizzle/meta/`). Essa diferença merece revisão antes de gerar futuras migrations, mas não prova falha do schema remoto.

**Correção/pronto:** reconciliar o journal e snapshots em branch/cópia segura, comparando com schema remoto de leitura, preservar as migrations já aplicadas e documentar sequência. Qualquer nova migration exige revisão, backup e autorização compatível; não executar `db:push`/migrate como forma de corrigir snapshots.

### 8.6 Testes informados

- **Comprovado:** `pnpm test -- --reporter=dot`: 17 arquivos e 89 testes passaram. `DATABASE_URL` estava presente; testes de integração gravaram e removeram dados temporários no teardown. Nenhuma migration foi executada.
- **Comprovado:** conjunto direcionado de 5 arquivos/39 testes passou para upload, plays, município e rotas/detalhe público, sem conexão/escrita em DB ou storage real.
- **Não testado:** exclusão com JWT ativo/recriação, revogação nativa, CSRF em ambiente, lockout/rate limit, concorrência de efeitos laterais, validação de storage, deleção física e compatibilidade completa Web/Expo.

**Correção:** separar ambientes de teste, adicionar casos de regressão, integração isolada e E2E em staging; jamais usar banco compartilhado inadvertidamente.

**Pronto quando:** pipeline registra ambiente/commit, executa casos críticos e demonstra limpeza; não há alegação de cobertura de runtime além dos testes realmente rodados.

## 9. Divergências entre UI e API / fonte e runtime

| Divergência | Evidência | Consequência | Tratamento e pronto |
|---|---|---|---|
| Criar ouvinte vs login externo | `Home.tsx:1128-1138, 1348` | expectativa de cadastro não corresponde ao fluxo visível | distinguir entrar/criar; teste de retorno e intenção preservada. |
| Biblioteca pessoal vs fallback catálogo/seed | `Home.tsx:495-501` | pode parecer que conteúdo não pessoal pertence à conta | vazios e demo separados; testes para conta sem dados. |
| Perfil diz escuta sem ficha, mas exige nome/telefone | `Home.tsx:568-570` | fricção e contradição de requisito | tornar opcional ou justificar finalidade; interface coerente. |
| Privacidade Expo nega GPS vs GPS opt-in implementado | `privacy.tsx:7-15; index.tsx:66-120` | aviso potencialmente inexato | alinhar texto e confirmar payload/logs. |
| OAuth listener separado vs perfil consultado com sessão band | `account.tsx:33-43, 51-60, 105-117; cena-api.ts:156` | conta pode autenticar sem conseguir carregar perfil pretendido | escolher credencial proprietária e testar sessão listener isolada. |
| API Expo não confirmada vs UI de conta/estúdio implementada | `mobile/README.md:7-25; .env.example` | código de cliente não prova serviço implantado | staging HTTPS e contrato de API publicados; E2E. |
| Consentimento IA solicitado vs não persistido | `routers.ts:393, 420-421; schema.ts:148-179` | ausência de trilha auditável | persistência versionada; consultar por faixa/ator. |
| Upload UI/POST vs fluxo de presign desativado e limpeza indisponível | `Home.tsx:1227-1260; routers.ts:331-339` | expectativa de limpeza e retry pode exceder garantia real | validar rota runtime e storage; teste de falha/órfão. |
| API de plays vs filtro público | `track-play.ts:8-13; db.ts:815-821` | métricas podem aceitar faixa removida/repetições | unificar elegibilidade e deduplicar; teste de concorrência. |
| Fonte validada na criação vs update mais fraco | `routers.ts:393-400; db.ts:482-500` | atualização pode introduzir estado inconsistente | validar invariantes em mutação e no banco. |
| Release futura vs notificação imediata | `routers.ts:421-425` | seguidores podem não ser avisados quando data chega | scheduler/outbox testado. |
| Documentação mobile read-only vs código de artista/upload | `mobile/README.md` e `TODO.md` conforme inventário | status documental não é fonte confiável isolada | matriz de versão/commit/API e atualização sincronizada. |

## 10. Benchmarking individual

Os benchmarks são referências de capacidade e modelo operacional, não requisitos de paridade. O CENA é um projeto local independente; não se recomenda copiar UI proprietária, catálogo licenciado, recursos que dependam de escala, infraestrutura ou contratos que o projeto não possui. Abaixo, afirmações externas apontadas pelos revisores são acompanhadas de hyperlinks. As diferenças do CENA são baseadas nos caminhos de código já fornecidos e não em execução live.

### 10.1 Spotify

**Capacidades documentadas:** descoberta personalizada combina sinais de escuta com playlists editoriais e de outras pessoas; inclui Discover Weekly, Release Radar e Daily Mixes. A biblioteca permite salvar itens, seguir artistas e organizar playlists; Blend mistura hábitos de participantes e atualiza diariamente. Spotify for Artists documenta métricas de streams/saves, audiência, playlists, segmentos e cidades.

**CENA observado:** descoberta por cidade/gênero, follows, salvos e histórico; busca, biblioteca/playlists e player/fila; painel de artista com plays, seguidores, interesse em shows e top tracks (`client/src/pages/Home.tsx`, componentes HomeView/SearchView/Player e estado principal; `server/_core/artist-catalog.ts`; `drizzle/schema.ts`). Não há equivalência demonstrada com escala, segmentação de audiência, licenciamento ou distribuição por parceiros.

**Avaliação:** benchmark útil para medir jornadas de descoberta → escuta → salvar/seguir → evento e para definições transparentes de métricas. Manter a vantagem de contexto local e não apresentar analytics simples como equivalente a Spotify for Artists.

**Ação/pronto:** definir eventos e métricas próprias, com privacidade e limites para grupos pequenos; documentar origem das recomendações. Pronto quando as métricas tiverem definições, filtros e testes reconciliáveis. Fontes: [Find playlists on Spotify](https://support.spotify.com/us/article/find-playlists/); [Your Library](https://support.spotify.com/us/article/your-library/); [Social recommendations in playlists](https://support.spotify.com/us/article/social-recommendations-in-playlists/); [Spotify for Artists — Analytics](https://artists.spotify.com/analytics); [Release Details/Audience Engagement](https://artists.spotify.com/blog/release-details-page-and-audience-engagement-analytics); [Get started](https://artists.spotify.com/get-started).

### 10.2 Apple Music

**Capacidades documentadas:** biblioteca, busca, fila, letras e recomendações no ecossistema de catálogo por assinatura; Apple Music for Artists apresenta Plays, ouvintes diários, Listening Now, Shazam, rádio, compras e views, com cortes geográficos/demográficos e insights de lançamentos. Recursos e catálogo variam por região.

**CENA observado:** descoberta local, busca, biblioteca/playlists, reprodução de upload/embed externo e gestão de releases; não foi localizado pacote analítico equivalente a audiência, rádio, Shazam ou comparativo da semana de lançamento. Upload/declaração de direitos não demonstra licença de catálogo Apple ou de terceiros.

**Avaliação:** comparação estratégica, não paridade de catálogo ou experiência. Priorizar métricas adequadas à comunidade local e distinguir stream próprio, embed externo e distribuição licenciada.

**Ação/pronto:** definir unidade de play, períodos, atraso e recortes de cidade com proteção de privacidade; validar fila/letras no produto executável antes de alegar equivalência. Fontes: [Apple Music User Guide](https://support.apple.com/guide/music/welcome/mac); [Understand your analytics](https://artists.apple.com/support/1105-understand-your-analytics); [New Release Insights](https://artists.apple.com/support/5558-new-release-insights); [Manage your artist content and profile](https://artists.apple.com/support/3391-artist-content-profile).

### 10.3 Bandcamp

**Capacidades documentadas:** loja e comunidade com apoio direto; a página institucional afirma que, em média, 82% da compra vai a artista/selo (declaração da plataforma, não garantia por transação). O guia afirma que recursos comunitários geram 30% das vendas mensais e descreve coleções, recomendações, feed, venda física, fulfillment/merch, mensagens, exportação de e-mails e estatísticas de origem. Códigos oferecem streaming/download e relatório de resgates.

**CENA observado:** descoberta por município/região e catálogo musical, links de apoio/Pix/merch no perfil, sem evidência fornecida de checkout, processamento de pagamento ou analytics de vendas. O plano registra expansão/fallback como parcial ou pendente.

**Avaliação:** ideias de comunidade e circulação podem informar prioridades, mas o CENA não deve sugerir loja ou transação inexistente, nem copiar modelo financeiro. A proposta própria é conectar música e cena local com alcance nacional.

**Ação/pronto:** esclarecer links externos versus transações CENA e estados de descoberta atuais versus planejados; pronto quando comunicação não prometer checkout, vendas ou conversão ausentes. Fontes: [About Bandcamp](https://bandcamp.com/about); [Bandcamp Artist Guide](https://bandcamp.com/guide); [Track/album code tutorial](https://bandcamp.com/help/codes_how_to).

### 10.4 SoundCloud

**Capacidades documentadas:** recomendações de faixas relacionadas via relações/interações; Insights com plays, likes, comments, reposts, downloads e recortes temporais, com métricas avançadas para Artist Pro; reactions/comentários podem se prender a ponto da faixa; documentação aborda identificação/denúncia de copyright e contestação com evidência.

**CENA observado:** upload autenticado com validação/probe, estados de publicação, plays, perfil e moderação/denúncia. Não foi demonstrada evidência de comentários temporizados, recomendação por grafo ou analytics granulares; ausência no trecho não prova inexistência global.

**Avaliação:** preservar descoberta local explicável; considerar interações temporizadas apenas se houver capacidade de moderação e segurança. Formalizar declaração de direitos, denúncia, notificação e contestação sem presumir que matching automático é necessário.

**Ação/pronto:** documentar fluxo de direitos e recurso; evoluir analytics agregadas por período/origem apenas com definições e salvaguardas. Pronto quando estados e comunicação forem auditáveis e métricas não dependerem de plays fáceis de falsificar. Fontes: [Copyright removal and disputes](https://help.soundcloud.com/hc/en-us/articles/4402637335579-My-track-was-removed-from-SoundCloud-for-copyright-infringement); [Related tracks](https://help.soundcloud.com/hc/en-us/articles/115003565888-Related-tracks); [Insights](https://help.soundcloud.com/hc/en-us/articles/115003564988-Insights-on-SoundCloud); [React to Tracks](https://help.soundcloud.com/hc/en-us/articles/31039497560731-React-to-Tracks); [Uploading FAQs](https://help.soundcloud.com/hc/en-us/articles/46022193845787-Uploading-FAQs).

### 10.5 YouTube Music / YouTube for Artists

**Capacidades documentadas:** busca filtrável, recomendações personalizadas, biblioteca, exploração e feedback negativo; YouTube for Artists documenta analytics de audiência, fontes de tráfego e desempenho por música/formato, inclusive conteúdo em canais diferentes, e Official Artist Channel personalizável.

**CENA observado:** catálogo e perfis com foco local, embeds/links de provedores, reprodução/fila e registros próprios de plays. Não há evidência de rádio algorítmica, audiência única/demográfica, fontes de tráfego ou analytics cross-platform no material revisado. CENA não é demonstrado como catálogo audiovisual universal.

**Avaliação:** diferença material se comparado como substituto de YouTube Music; menos relevante se o escopo for descoberta e circulação local. Não prometer cobertura completa ou analytics multi-plataforma.

**Ação/pronto:** rotular claramente reprodução externa e definir métricas próprias auditáveis; se houver recomendações, explicar seus critérios e começar por sinais locais consentidos. Pronto quando a UI e documentação distinguirem dados internos, externos e indisponíveis. Fontes: [Find music & podcasts](https://support.google.com/youtubemusic/answer/13401025?hl=en); [Customize your music & podcasts](https://support.google.com/youtubemusic/answer/6313542?hl=en); [Analytics for Artists](https://artists.youtube/resources/analytics-for-artists/); [How to Build Your Artist Channel](https://artists.youtube/resources/channel-optimization/).

## 11. Plano de ação priorizado

### P0 — antes de qualquer declaração de lançamento funcional

1. **Revogar sessões e impedir ressurreição de conta.** Implementar estado de revogação/versão de sessão para JWT web e Native; invalidar em logout, reset e exclusão; impedir SDK de recriar conta excluída por token antigo. **Pronto:** teste integrado demonstra que todos os tokens antigos falham e usuário não é recriado.
2. **Estabelecer contrato e staging mobile.** Definir API HTTPS e versão, rotas nativas, OAuth/callback, configuração e credenciais segregadas. **Pronto:** smoke/E2E do app instalado cobre login, sessão, descoberta e perfil; origem e commit registrados.
3. **Corrigir biblioteca pessoal e estados de dados.** Separar demo, conteúdo público e coleção pessoal; adicionar loading/vazio/erro. **Pronto:** testes provam que seed não aparece como dado pessoal.
4. **Persistir consentimento e direitos.** Guardar versão, ator, recurso e timestamp para políticas de IA e direitos, sem tratar checkbox como prova de licença. **Pronto:** trilha consultável e fluxo de denúncia/revisão documentado.

### P1 — integridade de dados e segurança operacional

5. **Publicação/outbox e agendamento.** Fazer publicação consistente e efeitos laterais recuperáveis; agendar notificação de lançamento futuro. **Pronto:** injeção de falha e retries não perdem eventos/auditoria/notificações.
6. **Uniformizar validação e play accounting.** Exclusividade upload-versus-link, validação em update, filtro de removedAt, idempotência/rate limit de plays. **Pronto:** testes negativos, concorrentes e de atualização cobrem invariantes.
7. **Governança de mídia.** Definir quota real, coleta de órfãos, remoção e retenção. **Pronto:** teste em storage descartável demonstra resultado; UI não promete exclusão física sem confirmação.
8. **Auditar CSRF/rate limit e segredos de ticket.** Validar CORS/origem no ambiente; limitar tentativas; redigir URLs. **Pronto:** evidência de configuração e teste cross-origin/rate-limit em staging.
9. **Validar migrations.** Revisar colisões de nomes e journal em cópia do banco, backup e rollback. **Pronto:** plano aprovado antes de qualquer execução em destino real.

### P2 — coerência de jornadas, acessibilidade e privacidade

10. Corrigir cadastro/login de ouvinte e perfil obrigatório; esclarecer conta banda versus listener e ownership.
11. Alinhar política de privacidade ao GPS opcional, payload e retenção; conferir logs.
12. Implementar semântica/foco/Escape nos modais Web e revisão VoiceOver/TalkBack, escala de fonte e controles Expo.
13. Alinhar UI e estado de alertas locais; avisos para links que abrem nova aba; melhorar empty state de busca.
14. Tornar editor de data/hora menos ambíguo e definir fuso explícito; tornar atualização de faixa/créditos atômica.

**Pronto para P2:** checklist de acessibilidade e privacidade revisado em navegador e aparelhos; testes de jornada publicados; mensagens e comportamentos correspondem às capacidades disponíveis.

### P3 — evolução compatível com a proposta independente

15. Melhorar métricas de artistas locais com definições, períodos e agregação segura, sem alegar equivalência a plataformas de grande escala.
16. Avaliar curadoria/recomendações locais explicáveis e interação comunitária somente se houver capacidade de moderação e consentimento.
17. Atualizar README/TODO para uma matriz única de fonte, API, ambiente, build e artefato. Adicionar E2E e pipeline de release; separar imagem de build/runtime e ampliar readiness/observabilidade com cuidado para não expor PII.

**Pronto para evolução:** cada item tem hipótese de valor, escopo, métrica e risco próprios; não há cópia de UI proprietária nem dependência de funções incompatíveis com um projeto local independente.

## 12. Referências

### Referências externas (URLs fornecidas nos resultados dos revisores)

- Spotify Support, [Find playlists on Spotify](https://support.spotify.com/us/article/find-playlists/).
- Spotify Support, [Your Library](https://support.spotify.com/us/article/your-library/).
- Spotify Support, [Social recommendations in playlists](https://support.spotify.com/us/article/social-recommendations-in-playlists/).
- Spotify for Artists, [Analytics](https://artists.spotify.com/analytics).
- Spotify for Artists, [Release Details and Audience Engagement Analytics](https://artists.spotify.com/blog/release-details-page-and-audience-engagement-analytics).
- Spotify for Artists, [Get started](https://artists.spotify.com/get-started).
- Apple, [Apple Music User Guide](https://support.apple.com/guide/music/welcome/mac).
- Apple Music for Artists, [Understand your analytics](https://artists.apple.com/support/1105-understand-your-analytics).
- Apple Music for Artists, [New Release Insights](https://artists.apple.com/support/5558-new-release-insights).
- Apple Music for Artists, [Manage your artist content and profile](https://artists.apple.com/support/3391-artist-content-profile).
- Bandcamp, [About Bandcamp](https://bandcamp.com/about).
- Bandcamp, [Artist Guide](https://bandcamp.com/guide).
- Bandcamp Help, [Track/album code tutorial](https://bandcamp.com/help/codes_how_to).
- SoundCloud Help, [Copyright removal and disputes](https://help.soundcloud.com/hc/en-us/articles/4402637335579-My-track-was-removed-from-SoundCloud-for-copyright-infringement).
- SoundCloud Help, [Related tracks](https://help.soundcloud.com/hc/en-us/articles/115003565888-Related-tracks).
- SoundCloud Help, [Insights](https://help.soundcloud.com/hc/en-us/articles/115003564988-Insights-on-SoundCloud).
- SoundCloud Help, [React to Tracks](https://help.soundcloud.com/hc/en-us/articles/31039497560731-React-to-Tracks).
- SoundCloud Help, [Uploading FAQs](https://help.soundcloud.com/hc/en-us/articles/46022193845787-Uploading-FAQs).
- YouTube Music Help, [Find music & podcasts in YouTube Music](https://support.google.com/youtubemusic/answer/13401025?hl=en).
- YouTube Music Help, [Customize your music & podcasts](https://support.google.com/youtubemusic/answer/6313542?hl=en).
- YouTube for Artists, [Analytics for Artists](https://artists.youtube/resources/analytics-for-artists/).
- YouTube for Artists, [How to Build Your Artist Channel](https://artists.youtube/resources/channel-optimization/).

### Evidência de código e documentação do repositório

As referências internas completas constam inline como `path:linha` em cada achado. Principais áreas citadas: `client/src/App.tsx`, `client/src/pages/Home.tsx`, `client/src/pages/Legal.tsx`, `client/src/index.css`, `client/src/components/BandAccountForm.tsx`, `client/src/components/AccountProfileView.tsx`, `mobile/app/(tabs)/*`, `mobile/app/studio.tsx`, `mobile/lib/cena-api.ts`, `mobile/hooks/*`, `server/routers.ts`, `server/db.ts`, `server/_core/*`, `server/band-auth.ts`, `server/artist-profile-completeness.ts`, `shared/upload-validation.ts`, `shared/track-source.ts`, `drizzle/schema.ts`, `drizzle/` e documentação `README.md`, `TODO.md`, `mobile/README.md`, `mobile/TODO.md`, `mobile/.env.example`, `plan.md`.

## 13. Limitações e declaração final

1. Este relatório não reexecutou pesquisa, testes, navegador, API, build, migration, dispositivo ou pentest.
2. Resultados negativos significam “não encontrado no recorte revisado”, salvo quando há caminho de código que comprova comportamento. Não se declara inexistência absoluta de módulos fora do escopo.
3. Nenhuma conclusão demonstra exploração em produção, dados reais comprometidos, entrega de notificações, playback E2E, exclusão física de mídia ou publicação de app.
4. As referências externas são as fornecidas no material estruturado; disponibilidade, conteúdo atualizado e variação regional não foram novamente verificados.
5. O código é descrito como fonte estática e, em certos módulos, paths/linhas são aproximados conforme os revisores. Confirmar contra commit/versão de auditoria antes de usar como evidência formal de certificação.

**Parecer:** tratar o estado como **parcialmente implementado e não validado para release funcional** até fechar os itens P0 e obter evidência de staging/E2E. Preservar o posicionamento do CENA como projeto independente de descoberta e comunidade musical local; benchmarking deve orientar resultados e critérios, não copiar interface, escala de catálogo, licenciamento, marketplace ou analytics que o projeto não possui.
