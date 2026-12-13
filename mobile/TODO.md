# CENA Mobile — status da entrega

**Revisado em 29/11/2026.** Estado do fonte incluído, não status de publicação.

## Fonte incluída e verificada

- [x] App Expo/React Native com identidade preta/vermelha, navegação, player nativo e acesso a catálogo/detalhes públicos.
- [x] Endpoints de evento e merchandise inexistentes removidos do contrato; links públicos existentes são usados sem inventar preços, lotes ou estoque.
- [x] Detalhe público de artista previsto pelo contrato do backend local; requer que essa versão seja publicada e acessível para integração real.
- [x] Origem da API configurável por `EXPO_PUBLIC_CENA_API_BASE_URL`; sem fallback a domínio não confirmado.
- [x] `pnpm check` e export Metro Android passaram nesta revisão local.

## Pendente para lançamento/teste real

- [ ] Confirmar acesso HTTPS público aos endpoints do CENA Web e validar o contrato de API correspondente.
- [ ] Importar o Mobile em ambiente/projeto dedicado e configurar builds/identificadores/credenciais EAS.
- [ ] Gerar APK/AAB instalável e validar em aparelho Android.
- [ ] Testar catálogo, áudio, perfis, eventos e links ponta a ponta contra backend autorizado.
- [x] Definir autenticação nativa segura antes de adicionar ações que escrevem dados ou upload; o app usa SecureStore, ticket OAuth de uso único e sessão Bearer curta/renovável pelo servidor.

Não foi gerado APK/AAB. O pacote Mobile não aplica migrations nem grava dados no banco. As migrações do schema Web foram aplicadas separadamente após autorização; a validação da API móvel em produção continua pendente.


## Solicitação atual — paridade com a comparação compartilhada (01/12/2026)

- [ ] Preservar o app Expo como cliente público read-only, sem fallback de origem não confirmado, login nativo ou upload; manter links externos atuais de apoio, ingresso e merchandise.
- [ ] Consumir e exibir créditos estruturados somente quando retornados pelo detalhe público do site; manter o texto legado de créditos como fallback e não mostrar conteúdo privado/moderado.
- [ ] Exibir dados de capa, álbum e tipo de lançamento apenas quando o backend público já os fornecer, sem substituir navegação, player, localização, biblioteca ou estados de erro existentes.
- [ ] Validar TypeScript e export Android/Metro; uma atualização do código-fonte/checkpoint não equivale à geração ou distribuição de APK/AAB nem a um teste em dispositivo.

## Prioridades médias 6–10 — revisão atual

- [x] Busca da Web com sugestões ancoradas ao campo, sem seletor nativo de tela inteira no Android.
- [x] Estúdio Android conectado a perfil, catálogo, agenda, upload com retomada, edição e exclusão protegida.
- [x] OAuth nativo preparado com `cena://oauth/callback`, callback HTTPS intermediário e ticket de uso único; a validação final ainda depende de API pública e provedor configurado.
- [x] Favoritos mobile sincronizam quando há sessão autenticada e continuam disponíveis localmente quando offline ou sem login.
- [ ] Paginação de catálogo em múltiplas páginas ainda depende de publicar o contrato paginado da API; os limites atuais permanecem protegidos enquanto essa etapa não é validada em produção.

## Prioridades 11–14 — validação antes da beta

- [ ] Testes de integração com banco descartável: não executados porque `CENA_TEST_DATABASE_URL` não está configurada; o guard impede reutilizar o banco de produção.
- [x] Export Android/Metro e validação TypeScript concluídos; teste em aparelho físico ainda requer um Android conectado ou APK/AAB instalado.
- [x] Rotas públicas verificadas no Preview: `/`, `/buscar`, `/agenda`, `/biblioteca`, `/perfil`, `/privacidade` e `/termos` retornaram HTTP 200; `/api/health`, `/api/ready` e `/manus-routes.json` também retornaram 200.
- [x] Versão visual melhorada disponível no Preview oficial do CENA e validada após o build.


## Atualização — cadastro de banda (13/12/2026)

- [x] Cadastro web e ficha mobile exigem nome da banda, integrantes, e-mail de contato, cidade/UF, autorização de divulgação/distribuição e declaração de autoria.
- [x] @, estilo, bio/público, Instagram/redes, link de apoio, Bandcamp e merch são opcionais; PIX e Apoia.se não bloqueiam o cadastro.
- [x] Migration 0022 aplicada no banco configurado; `pnpm db:check` sem SQL fora do journal.
- [x] `pnpm check`, `pnpm build`, `pnpm test` e export Android validados nesta revisão.
- [ ] Validar o novo fluxo em aparelho Android com a API pública e compartilhar o APK atualizado.
