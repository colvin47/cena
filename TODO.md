# CENA Web — status da entrega

**Atualizado em 04/12/2026.** Este resumo descreve a condição do código-fonte; o status de deploy é registrado separadamente ao final.

## Concluído nesta fonte

- [x] Contrato entre app Expo e API revisado localmente; adicionado procedimento público read-only de detalhe de artista por handle.
- [x] Consulta pública de perfil não depende da cidade ativa e filtra conteúdo público conforme o contrato atual.
- [x] Origem HTTPS da API no app configurada explicitamente, sem domínio fallback inventado.
- [x] `pnpm check` Web e Mobile, 55 testes Web aprovados (2 testes de integração de banco ignorados), build Web e export Metro Android aprovados localmente.
- [x] Pacote inclui código e assets necessários, manifests, migrations versionadas e lockfiles; exclui dependências, builds, segredos, logs e metadados internos.

## Ainda não concluído

- [ ] Confirmar e configurar origem pública funcional do Web e OAuth no ambiente de destino; a URL mobile está em branco até essa confirmação.
- [ ] Importar/configurar e publicar o Web; testar autenticação, catálogo, áudio, storage e fluxos críticos em staging/produção autorizada.
- [ ] Revisar/aplicar migrations somente no destino correto após revisão e backup; nenhuma migration foi executada nesta entrega.
- [ ] Importar o Mobile em projeto/destino separado, configurar EAS/identificadores/credenciais e gerar APK/AAB; testar instalação em aparelho.
- [ ] Executar validação ponta a ponta entre o app e uma API realmente publicada.

## Solicitação atual — exclusão de conta no CENA

- [x] Permitir que a pessoa exclua somente a própria conta autenticada após uma confirmação explícita com o texto `EXCLUIR`; apagar o registro e os dados vinculados no CENA, tentar remover arquivos enviados pela própria conta, encerrar a sessão e deixar claro que a identidade de login externa não será excluída. Não foi excluída nenhuma conta real e nenhuma migração foi aplicada.
- [x] A opção foi adicionada ao site responsivo. O app Expo atual não autentica nem cria contas, portanto não recebeu uma ação nativa de exclusão que não teria sessão para usar.
- [x] Validação local: `pnpm check`, `pnpm test` (57 testes passaram; a suíte incluiu dois testes MySQL com fixtures temporários, limpos pelo `afterAll`) e `pnpm build` concluídos; sem publicação.

## Limites das evidências

Na checagem read-only de 28/11/2026, um domínio curto conhecido respondeu HTTP 403 e o host longo documentado anteriormente respondeu HTTP 404; a configuração local não tinha `MANUS_OAUTH_API_URL`. São observações daquela checagem, não confirmação do estado externo atual. O export Metro Android não é APK/AAB. Não houve publicação, migration ou escrita no banco compartilhado nesta rodada.


## Solicitação atual — comparação seletiva com a entrega compartilhada (01/12/2026)

- [ ] Preservação e exibição do perfil artístico: ao editar, campo `avatarUrl`/`coverUrl` omitido preserva o valor atual, URL válida substitui só o respectivo campo e `null` explícito remove só esse campo; a capa disponível deve ser incluída no detalhe público e mostrada no perfil público, mantendo avatar, fallback e demais informações já existentes.
- [ ] Estúdio do artista: o dono autenticado deve consultar todas as próprias faixas necessárias para gerenciamento, incluindo privadas, rascunhos em revisão e itens retirados/moderados com visibilidade e status explícitos; essas faixas e seus áudios não podem aparecer ou ser reproduzidos pelas rotas públicas, que permanecem restritas a publicadas, públicas, não removidas e com data de lançamento atingida.
- [ ] Créditos por faixa: manter `creditsNote` como legado; permitir que o proprietário edite até 30 créditos estruturados (nome/função e vínculo opcional validado), persistir atomicamente sob autorização por ownership, mostrar créditos somente junto a faixas públicas elegíveis e exibi-los no detalhe público do site e do app.
- [ ] Alinhamento mobile seguro: conservar o app Expo read-only e a origem HTTPS configurável sem domínio fallback; acrescentar apenas campos e apresentação sustentados por contratos públicos existentes. Não importar OAuth mobile, upload, mutações autenticadas, lotes PIX ou catálogo de merchandise sem endpoints e requisitos validados; continuar usando os links externos existentes de ingresso/merchandise.
- [ ] Não regredir identidade e fluxos existentes: preservar preto/vermelho, cadastro obrigatório de artista, edição/exclusão de conta, apoio discreto na Home, navegação móvel superior, player minimizado inferior, filtros, uploads com validação de conteúdo/quota/idempotência e proteções de áudio privado; não trocar domínio, IDs do projeto ou configurações do pacote de referência.
- [ ] Não aplicar a migration de referência 0015 nesta integração: ela introduz data de nascimento/flags de compliance e tabelas que não são necessárias para os contratos existentes. Manter lotes e catálogo transacional fora desta entrega; documentar esse limite sem alegar que o banco remoto foi alterado.
- [ ] Validação e entrega: executar verificações Web e Mobile aplicáveis, testes, build/export, `git diff --check`, health/manifesto/rotas; remover os ZIPs/diretório de auditoria do repositório; integrar com `origin/main` sem sobrescrever trabalho remoto, salvar checkpoint em `main` e publicar explicitamente o projeto atual após a validação. Confirmar publicação pelo recibo; APK/AAB não é produzido por uma publicação Web.


## Solicitação atual — identidade de ouvinte e publicação artística (02/12/2026)

- [ ] Ouvir sem barreira artística: toda conta pode ouvir conteúdo público. Um artista individual ouve na mesma conta em que administra seu perfil artístico. A banda possui um cadastro CENA próprio, com um único login e senha compartilhados entre os integrantes; ações são identificadas como da banda. Não criar contas pessoais vinculadas, convites, grants ou alternância de contas.
- [ ] Cadastro de ouvinte: capturar e-mail, telefone, nome completo, cidade de residência, interesses privados para descoberta e sexo/gênero somente opcional, privado e com finalidade explicada. Nenhum desses dados ou atividade pessoal pode ser exposto em perfil ou rota pública. Não exigir conclusão do cadastro pessoal para ouvir o catálogo.
- [ ] Fluxo de artista: perfil do artista/banda deve exigir nome público, handle, tipo, cidade/localidade, estilo/gênero, bio e os campos de contato necessários definidos no formulário; a completude deve ser verificada também no servidor. Só liberar upload/publicação/eventos quando o perfil artístico obrigatório estiver válido; manter acesso à escuta pública.
- [x] Conta compartilhada de banda: cadastro CENA próprio com login e senha comuns; senha com hash scrypt, sessão persistida/revogável, bloqueio temporário, chave única de recuperação armazenada como hash e opção de lembrar apenas o e-mail neste dispositivo. Não criar alternância, vínculo, convites ou grants entre contas pessoais e de banda. Teste E2E limitado realizado com conta temporária, depois removida.
- [ ] Home e descoberta: usar a cidade de residência como contexto inicial para música e eventos locais, sem restringir o catálogo. Se não houver conteúdo na cidade, buscar progressivamente em localidades a 50 km, depois 100 km e círculos maiores, preservando visível cidade/UF; se a região não tiver conteúdo, preencher com lançamentos recentes, mais ouvidos recentemente e recomendações por interesses. Não mostrar áreas vazias, não inventar resultados patrocinados e não criar controle “Minha cena/Brasil”.
- [ ] Pesquisa única: aceitar uma busca por município, estado/UF, região ou estilo musical; uma busca geográfica filtra pelo local digitado e uma busca por estilo procura nacionalmente. A distância à cidade da pessoa pode ordenar resultados quando houver contexto, mas nunca excluir resultados nacionais do estilo procurado. A implementação deve usar localidades georreferenciadas e dados estruturados, não simples comparação de strings.
- [ ] Mobile local: não presumir Campinas. Se a leitura da cidade salva falhar, não permitir sobrescrever uma preferência desconhecida antes de releitura; erros de biblioteca e de gravação devem ser distintos, permitir retry e nunca substituir o snapshot local por lista incompleta ou vazia.
- [ ] Limites operacionais: referências oficiais Spotify for Artists e Bandcamp em `/home/ubuntu/.mcp/tool-results/cena_account_patterns_2026-12-02.md`; referências de Home, lançamentos e rankings em `/home/ubuntu/.mcp/tool-results/cena_home_discovery_research_2026-12-02.md`. OAuth continua para contas pessoais; banda usa autenticação própria. A localização usa municípios IBGE com código e coordenadas aproximadas, mas a descoberta progressiva ainda precisa ser completada. As migrations 0015–0017 foram aplicadas após autorização explícita em 03/12/2026.
- [ ] Prévia estável: o watcher não deve percorrer diretórios do sistema nem caminhos fora do projeto, evitando `ELOOP`/`ENOSPC`; reiniciar somente pelo comando gerenciado WebDev e confirmar health e manifesto/rotas após startup.
- [x] Validações locais desta rodada: `pnpm check`, `pnpm --dir mobile check`, build Web, `git diff --check` e teste unitário `server/municipality-index.test.ts` (5/5). Não repetir migrations já aplicadas. Testes amplos de DB/storage e dispositivo real permanecem pendentes.

Estado ao atualizar: implementações mobile para cidade/biblioteca e ajuste inicial do watcher estão pendentes de validação. Nenhum checkpoint ou deploy desta rodada foi feito.


- [ ] Plano e implementação conforme `/home/ubuntu/cenaweb/plan.md`: manter busca única para localidades e estilos; completar a Home local com expansão por distância e fallback recente/popular; perfis pessoais privados; publicação só com perfil artístico completo; conta de banda com login/senha compartilhados sem contas vinculadas ou troca de identidades. Migrations 0015–0017 já aplicadas após autorização explícita.

## Atualização da conversa referenciada — 02–03/12/2026

- [x] O servidor não confia na cidade enviada pela tela ao publicar uma faixa: consulta a cidade do perfil artístico dono e usa esse valor no registro/auditoria. Faixas de projeto sem cidade não são publicadas.
- [x] A mutation do perfil de ouvinte foi alinhada ao armazenamento privado expandido e normaliza cidade por município/UF; permanece compatibilidade temporária com os campos antigos do formulário.
- [x] O gate server-side de publicação de faixa usa `assessArtistProfile`; o gate cobre nome, handle, tipo, município IBGE, estilo, bio e proposta/público.
- [x] UI mobile de ficha privada do ouvinte adicionada em 04/12: e-mail read-only, nome, telefone, município, interesses e sexo/gênero opcional são carregados/salvos por rota protegida e não criam perfil público. O uso contra a API atualizada e o aparelho ainda depende de publicação e validação.
- [x] Conta compartilhada de banda implementada na fonte: cadastro/login por e-mail e senha de 12+ caracteres, hash scrypt, sessão HttpOnly persistida e revogável, bloqueio temporário após 8 falhas, senha redefinida com chave aleatória de uso único armazenada apenas como hash; o reset invalida a chave e todas as sessões. Cadastro retorna a chave uma única vez; migration aditiva 0016/0017 aplicada e tabelas/colunas conferidas por leitura. OAuth pessoal permanece separado.
- [ ] Auditar cobertura do gate artístico nas rotas de mutação restantes; criação/edição de eventos e criação/publicação de faixas verificam a completude server-side. `updateEvent` recebeu gate e teste regressivo nesta continuação.
- [ ] Conectar índice IBGE à pesquisa/Home web e mobile, com pesquisa nacional por estilo e fallback geográfico 50/100 km e conteúdo recente quando a área estiver vazia.
- [x] Validação desta continuação: `pnpm check`, `pnpm --dir mobile check`, `pnpm build`, `git diff --check` e teste unitário isolado `server/municipality-index.test.ts` (5/5); não executei a suíte integral por conter testes MySQL.
- [x] Migrations 0015, 0016 e 0017 foram aplicadas ao banco gerenciado para habilitar os dados privados do ouvinte e autenticação/chave de recuperação da banda; DDL somente aditiva. Não criei conta de teste nem gravei dados de teste no banco compartilhado. Nenhuma publicação/checkpoint foi executado.
- [x] Teste E2E limitado de cadastro, login, senha incorreta, reset por chave, uso único/invalidação da chave, revogação de sessão e login lembrado concluído com conta temporária; a conta foi removida e consulta posterior confirmou zero contas de teste. Ainda falta jornada completa no navegador e validação de concorrência/antiabuso.

## Entrega desta solicitação — 03/12/2026

- Publicação explicitamente autorizada pelo usuário nesta conversa; `publishing.auto_publish` estava desligado, portanto será disparada publicação manual após salvar o checkpoint.
- O relatório técnico `AUDITORIA_GERAL_CENA_2026-12-03.md` é artefato de auditoria e não integra o bundle nem o checkpoint do produto.
- Build Web concluído com avisos conhecidos: script `/api/platform/config.js` sem `type="module"` e chunk principal acima de 500 kB. TypeScript Web/Mobile passou e os 5 testes unitários do índice municipal passaram.


## Continuação mobile — 04/12/2026

- [x] Acesso nativo de banda implementado na fonte: cadastro/login, chave de recuperação exibida uma vez, logout com revogação, token somente em SecureStore e e-mail lembrado em AsyncStorage sem senha. Cadastro cria sessão junto à conta; “Lembrar login” solicita TTL de 30 dias; a jornada real ainda requer API atualizada e teste no aparelho.
- [x] Ficha privada de ouvinte implementada na tela Conta: e-mail somente leitura, nome, telefone, município, interesses e sexo/gênero opcional; consulta e gravação protegidas; ouvir sem preencher é preservado. Sem validação de dados reais.
- [x] Estúdio mobile implementado: cria/edita ficha de artista e mostra completude do servidor; os endpoints de evento e faixa continuam bloqueando publicação antes do perfil completo.
- [x] Estúdio consulta catálogo/eventos próprios, cria eventos, publica links suportados ou uploads autenticados; permite retirar faixa publicada e marcar evento cancelado. Edição/exclusão completa de itens já existentes não foi implementada.
- [x] Upload nativo implementado no código: seletor de áudio/capa, envio binário com Bearer, tamanho/tipo/nome e resposta do servidor. Áudio usa storage privado; a limpeza física de arquivo não é alegada.
- [x] O token Bearer é anexado somente às rotas protegidas; busca e detalhes públicos não recebem o token do SecureStore. Após login, perfil artístico inexistente ou incompleto direciona ao Estúdio.
- [ ] Validação desta etapa: `pnpm --dir mobile check`, `pnpm check`, 84 testes não integrados, `pnpm build`, export Metro Android e `git diff --check` passaram; o health local respondeu HTTP 200. A suíte integral não conectou ao MySQL no teste de integração (`ETIMEDOUT`). Não houve gravação em banco/storage compartilhado nem teste real de login/upload em aparelho. A API pública consultada não tem confirmação das novas rotas; não configure o app para depender da versão antiga. APK/AAB depende da ação de build no Dashboard. Nada foi publicado.

## Continuação solicitada — edição/exclusão, OAuth ouvinte e descoberta com reprodução

- [ ] Estúdio mobile: o proprietário consegue editar os metadados de suas próprias faixas, substituir mídia somente por upload autorizado, retirar e excluir itens; editar/cancelar e excluir seus eventos. Confirmar exclusões, distinguir retirada de publicação de exclusão do registro e não prometer remoção física de bytes sem API runtime de storage.
- [ ] OAuth nativo de ouvinte: usar Manus OAuth real no app Android/iOS, validar state/nonce no callback HTTPS e persistir a sessão do ouvinte separadamente da sessão compartilhada da banda; oferecer logout e não exigir preenchimento de perfil para ouvir. Não declarar fluxo funcional sem teste em aparelho e callback HTTPS permitido.
- [ ] Descoberta: busca por município/UF/estado/região deve consultar códigos do índice IBGE; busca por estilo/termo permanece nacional. Na Home sem busca, priorizar a cidade salva e, se vazia, ampliar progressivamente para 50/100/200/500 km; sem resultados, preencher com lançamentos reais recentes e mais ouvidos reais. Exibir escopo/fallback, não usar Campinas como cidade fixa nem substituir resultados por amostras não relacionadas.
- [ ] Reprodução: faixas de upload devem tocar no player nativo autorizado; links de Spotify, YouTube, Bandcamp ou SoundCloud devem abrir o destino externo validado, em vez de tentar reproduzir a página do provedor como arquivo de áudio. Erros devem ser visíveis e não trocar silenciosamente a faixa.
- [ ] Validação: TypeScript Web/Mobile, testes aplicáveis, build Web/export Metro e `git diff --check`; não escrever no DB/storage compartilhado nem aplicar migration nesta etapa sem autorização específica. Nenhuma publicação implícita.


## Melhoria aprovada — descoberta por localização opcional (07/12/2026)

- [x] Na Home do app, a pessoa pode escolher manualmente a cidade ou tocar em “Usar minha localização atual”. Só esse toque inicia a solicitação foreground; não pedir acesso ao entrar, não usar localização em segundo plano e não exigir permissão para ouvir áudio.
- [x] Com permissão, usar baixa precisão para identificar o município, salvar apenas o rótulo cidade/estado no aparelho e usá-lo como contexto de descoberta. Não persistir nem enviar coordenadas exatas à API CENA. Se a pessoa negar, não conseguir obter localização, ou geocodificar sem município, continuar com seleção manual e descoberta ampla; nunca travar a Home.
- [x] Configuração nativa declara finalidade de acesso à localização durante o uso no iOS e permite localização aproximada, bloqueando `ACCESS_FINE_LOCATION` no Android. `pnpm check`, `pnpm --dir mobile check`, Expo dependency check, configuração nativa, export Metro Android e `git diff --check` passaram. Teste do prompt e reverse geocoding em aparelhos Android/iOS reais ainda não realizado.
