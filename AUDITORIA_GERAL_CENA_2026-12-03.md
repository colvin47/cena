# Auditoria geral do site e app CENA

**Data:** 3 de dezembro de 2026  
**Escopo:** interface Web, API/servidor e modelo de dados, conta compartilhada de banda, upload e eventos, player, aplicativo Expo, testes/build e prontidão operacional.  
**Método:** inspeção estática do código atual em cinco frentes independentes. Não foram executados testes de navegador, dispositivo ou storage nesta auditoria, nem foram feitas novas alterações, migrations ou publicação durante a auditoria. A autenticação da banda e suas migrations foram implementadas/aplicadas em etapas anteriores desta conversa; a verificação E2E anterior está descrita abaixo.

## Resumo executivo

O CENA já possui uma base significativa: autenticação OAuth pessoal no Web, contas de banda por login/senha separado, controles server-side de ownership, validação de completude artística antes de publicar faixas/eventos, perfil privado do ouvinte no servidor, upload validado e áudio servido por URL assinada curta. A conta compartilhada de banda tem cadastro, login, bloqueio temporário, chave de recuperação de uso único, sessão revogável e opção de lembrar o login.

**O produto ainda não está completo para o que foi projetado**, especialmente no aplicativo Expo e na descoberta local/nacional. A cidade continua funcionando como filtro rígido para várias consultas; quando não há conteúdo, a Home e o app podem ficar vazios em vez de expandir para localidades próximas e preencher com opções nacionais úteis. O mobile é essencialmente um cliente público de leitura e não implementa cadastro, sessão, ficha de artista/banda nem publicação. Há também falhas de consistência na apresentação pública de eventos e no salvamento de dados do ouvinte.

### O que foi testado antes desta auditoria

Em etapa anterior desta conversa, uma conta temporária de banda foi criada no banco gerenciado e removida ao final. O teste verificou cadastro, chave de recuperação, login, rejeição de senha errada, contador de falhas, redefinição de senha, invalidação da chave antiga, revogação da sessão anterior, login lembrado e autenticação com a senha nova. Uma consulta confirmou zero contas de teste restantes. As migrations 0015, 0016 e 0017 também foram aplicadas e a existência das tabelas/colunas de conta e recuperação foi conferida. Isso não é um teste de navegador nem validação do storage, da publicação, de todos os fluxos ou da versão publicada.

## Achados prioritários

### 1. Descoberta local ainda pode restringir demais e deixar áreas vazias — alto para aderência ao produto

As consultas de faixa, artista e evento recebem `city` e filtram por prefixo textual do município. Não há ampliação comprovada da busca para 50 km, 100 km e círculos maiores, nem consulta estruturada por UF/região. A pesquisa por gênero pode acabar limitada pela cidade enviada junto. Com banco disponível e zero resultados locais, o servidor retorna listas vazias; a Home Web transforma erro/indisponibilidade em listas vazias e o app também pode mostrar vazio. No Expo, a tela de descoberta não consulta até que se informe uma cidade.

**Ajuste necessário:** separar contexto local da Home de filtros deliberados de busca; estruturar município/UF/região; manter gênero nacional; adicionar expansão geográfica progressiva e fallback com lançamentos/conteúdo popular/recomendações reais, sem inventar conteúdo e sem esconder a origem.

### 2. O app Expo ainda não oferece as jornadas centrais de conta e publicação — bloqueador de paridade mobile

O cliente Expo usa consultas públicas e armazenamento local; não há login de ouvinte, perfil privado, autenticação de artista/banda ou mutações de publicação. O upload e as mutations artísticas exigem sessão e perfil completo no servidor, mas o app não possui a jornada para chegar a elas. Também não há evidência de pipeline EAS/Gradle ou APK/AAB instalável no repositório auditado. A origem HTTPS da API mobile precisa ser configurada e validada no ambiente de destino.

**Ajuste necessário:** decidir se o app de lançamento será deliberadamente read-only. Se não, projetar e implementar sessão móvel segura, telas e contratos móveis para conta/perfil/publicação, e criar build instalável. Validar a API em dispositivo antes de afirmar paridade.

### 3. Eventos podem aparecer como ativos mesmo cancelados ou passados — alto para confiança

O endpoint público de detalhe de evento consulta por ID sem excluir eventos cancelados ou antigos. A consulta de detalhes do perfil público também inclui eventos sem filtro correspondente. Assim, um link direto pode devolver conteúdo que não representa corretamente a agenda atual, mesmo que a listagem principal aplique critérios mais restritos.

**Ajuste necessário:** definir política para eventos históricos e cancelados; filtrar ou rotular seus estados em todas as respostas públicas e omitir `cancelReason` interno quando não for apropriado expô-lo.

### 4. Ficha de ouvinte: salvar exige dados pessoais e um campo parece não persistir — médio

A interface apresenta a ficha como privada e permite ouvir sem completá-la, mas o formulário exige nome, telefone e cidade para salvar. Além disso, a API aceita `publicBio`, enquanto o caminho de persistência examinado não o grava; a interface pode dar a entender que esse dado foi salvo. A privacidade é coerente no desenho dos endpoints autenticados consultados, mas deve ser mantida em qualquer nova rota pública.

**Ajuste necessário:** decidir se os campos da ficha podem ser salvos parcialmente e explicitar a finalidade dos dados obrigatórios; fazer a UI e persistência concordarem sobre bio. Confirmar com teste entre duas contas que telefone, e-mail, sexo/gênero, interesses e atividade não vazam em busca, perfil ou detalhe público.

### 5. Conta compartilhada de banda: funcional no núcleo testado, ainda precisa endurecimento concorrente

O núcleo de cadastro/login e recuperação com chave já foi testado com conta temporária. Senha e chave são guardadas como hashes; sessões são persistidas e revogáveis; falhas incrementam contador; o reset revoga sessões antigas. A chave é mostrada uma vez e não substitui senha no login: ela serve para redefini-la. A opção “Lembrar login” guarda apenas o e-mail localmente e estende a sessão; a senha não é salva.

**Riscos/ajustes:** incrementos de falha de login/reset e consumo da chave não são demonstravelmente atômicos sob concorrência; tentativas em paralelo podem disputar o contador ou validar a mesma chave antes de ser consumida. O limite observado é por conta, sem rate limit compartilhado por IP/dispositivo. O registro também não mostra limitação antiabuso própria. Testar o redirecionamento visual até a ficha de banda, salvar a ficha, publicação e logout em navegador. Implementar consumo transacional da chave e controles antiabuso antes de ampliar o uso público.

### 6. Storage e takedown: controle implementado, efeito no provedor ainda precisa ser validado

O endpoint de áudio consulta a elegibilidade da faixa antes de gerar URL assinada curta, o que impede novas entregas pelo caminho da aplicação após a faixa deixar de ser pública. Uma URL já emitida pode continuar válida até expirar, e o comportamento efetivo depende do storage. A remoção de registros pode deixar objetos físicos órfãos; o sistema não promete limpeza física garantida.

**Ajuste necessário:** em ambiente de teste, validar upload → playback → takedown → tentativa de novo acesso e expiração da URL já emitida; definir retenção/limpeza de órfãos com mecanismo suportado pelo storage.

### 7. Reprodução mobile de fontes externas precisa distinguir link de áudio

O app encaminha `audioUrl || externalUrl` ao player nativo. Um endereço de página do Spotify, YouTube, Bandcamp ou SoundCloud não equivale necessariamente a um arquivo de áudio reproduzível diretamente; isso pode falhar, embora o Web tenha caminho para embed ou link externo.

**Ajuste necessário:** discriminar fontes compatíveis com reprodução nativa e fontes externas; usar integração suportada/abrir o destino externo e validar por provedor em aparelho real.

## Outros ajustes relevantes

- **Busca Web:** a interface oferece município e gênero, mas não controles explícitos de UF/região. Acrescentar esses escopos sem criar alternância “Minha cena/Brasil”.
- **Acessibilidade:** alguns botões de navegação não expõem estado semântico equivalente a `aria-current`; o menu móvel não anuncia consistentemente `aria-expanded`/`aria-controls`. Fazer revisão com teclado e leitor de tela.
- **Service worker:** a estratégia offline pode usar a Home cacheada como resposta genérica para falhas de GET; separar fallback de navegação de assets e rotas de API.
- **URL de fontes externas no player:** provar comportamento por plataforma, sem tratar links de páginas como stream direto.
- **Testes:** evitar que testes de integração dependentes de MySQL sejam disparados inadvertidamente pelo comando genérico de testes; separar alvos e usar banco isolado para concorrência/ownership.
- **Ambiente publicado:** build local bem-sucedido não prova que a publicação contém esta versão, que OAuth, API, storage e configurações estejam corretos ou que o APK esteja distribuído.

## Estado confirmado e limites

- **Web TypeScript, build e `git diff --check`:** passaram em verificações recentes após as mudanças do login/chave/lembrete. A auditoria estática em si não repetiu toda a suíte.
- **Conta de banda:** E2E limitado ao serviço de autenticação e sessão no banco compartilhado, com conta temporária removida. Não valida navegador, todos os headers/cookies em dispositivo ou publicação.
- **Migrations:** 0015, 0016 e 0017 foram aplicadas anteriormente; tabelas/colunas foram conferidas. A auditoria não reaplicou migrations.
- **Mobile/API pública, storage e áudio:** não houve teste nesta auditoria em dispositivo nem com objetos de storage.
- **Deploy:** não houve publicação; não declarar que a versão publicada inclui as mudanças recentes.

## Sequência recomendada

1. Corrigir a descoberta para não limitar catálogo por contexto da Home e implementar filtros estruturados e fallback progressivo.
2. Corrigir exposição/rotulagem de eventos cancelados/passados e alinhar persistência da ficha de ouvinte ao formulário.
3. Tornar atômicos o consumo da chave e os controles de tentativas; incluir proteção antiabuso de cadastro/login/reset.
4. Fazer jornadas Web reais de cadastro/login de banda → ficha → publicação autorizada, em ambiente de teste controlado.
5. Testar áudio/storage e takedown com objetos não produtivos; definir limpeza de mídia órfã.
6. Decidir escopo do app Expo; configurar API e, se necessário, autenticação/publicação e APK/AAB, validando em aparelho.
7. Fazer revisão de acessibilidade, service worker/offline, testes de integração em DB isolado e configuração do ambiente publicado antes de decidir lançamento.
