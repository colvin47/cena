# Plano de implementação — CENA: descoberta, identidades e publicação

## Objetivo

Consolidar a experiência de ouvinte, artista e banda sem bloquear o acesso ao catálogo; manter os dados pessoais privados; fazer a Home começar pela cidade da pessoa e continuar útil quando não houver conteúdo local; e deixar a pesquisa aberta a localidades, estados, regiões e estilos musicais. Implementar em etapas, mantendo o visual existente preto/vermelho, a autenticação real e as proteções atuais de upload.

## Estado atual — 03/12/2026

- Implementados: indexação de municípios do IBGE, perfil privado de ouvinte no servidor, validação de completude artística em operações de publicação e autenticação própria da banda com senha, sessão persistida, recuperação por chave de uso único e opção de lembrar login.
- As migrations 0015–0017 foram aplicadas ao banco gerenciado após autorização explícita; o teste E2E anterior da autenticação de banda foi concluído com conta temporária posteriormente removida.
- Parcial/pendente: expansão real da descoberta local para municípios próximos e fallback de Home, busca nacional por estilo em todas as superfícies, fluxo visual completo de cadastro/publicação de banda, armazenamento/áudio em dispositivo e testes em ambiente publicado.
- Mobile Expo permanece read-only por decisão de arquitetura até haver contratos de autenticação e publicação mobile; as alterações atuais tratam descoberta local e biblioteca, não geram APK/AAB.

## Decisões de produto

- A cidade de residência é contexto para a Home e para eventos próximos, não filtro obrigatório da pesquisa nem limite do catálogo.
- A pesquisa é única, sem alternância “Minha cena/Brasil”. Uma busca por município/estado/região restringe a localização pesquisada; uma busca por gênero ou estilo encontra artistas/faixas em todo o país. Quando houver localização da pessoa, ordenar resultados por proximidade sem excluir os demais.
- A Home prioriza conteúdo da cidade cadastrada; se estiver vazia, expande por distância geográfica crescente (começando em faixas como 50 km e 100 km), mantendo município/UF de cada resultado visível. Se a região continuar vazia, mostra lançamentos recentes, conteúdo popular com ajuste de recência e recomendações baseadas em interesses. Não exibe slots vazios nem conteúdo patrocinado não identificado.
- A banda tem um cadastro próprio no CENA, com um único login e senha compartilhados entre os integrantes. Não há login individual OAuth para a conta da banda, convite, concessão de acesso, alternância entre identidades nem vínculo obrigatório com contas pessoais. Ações feitas com as credenciais comuns são atribuídas à própria conta/perfil da banda, não a uma pessoa identificada. O login OAuth de ouvintes e artistas individuais permanece independente.
- Uma conta individual de artista pode ouvir com o mesmo login; criar o perfil artístico não deve retirar o acesso pessoal ao acervo.
- Cadastro de ouvinte: e-mail autenticado, nome completo, telefone, cidade de residência e interesses privados. Sexo/gênero fica opcional e privado; não pode ser usado como informação pública nem coletado sem finalidade e explicação claras. Acesso a ouvir não depende de preencher perfil completo.
- Upload é permitido somente para identidade artística com perfil válido e campos obrigatórios completos, validados também no servidor. Não exigir/documentar verificação de identidade governamental sem requisito e finalidade explicitados.

## Abordagem técnica e dependências

### Descoberta e busca

Normalizar municípios pelo código oficial do IBGE e persistir UF, região e latitude/longitude de referência para distâncias; conservar os textos legados enquanto dados antigos são classificados. A pesquisa recebe termo e, quando selecionado/detectado, escopo geográfico (município/UF/região) e gênero/estilo. Resultados devem ser públicos elegíveis; localização afeta ordenação, nunca o direito de ouvir conteúdo público. A Home consulta de forma gradual e retorna seções identificáveis: “Perto de você”, “Lançamentos” e “Em alta”. Ranking de popularidade usa plays válidos recentes e proteção contra repetição artificial, com limites/critério documentados.

O dataset geográfico precisa vir de fonte oficial e ter referência/licença e processo de atualização. A coordenada municipal é aproximação para ordenar descoberta, não distância exata da residência. Não usar localização GPS automática.

### Perfil pessoal de ouvinte

Reutilizar `users.email`, `users.name`, `users.city` e `users.favoriteGenres` quando for semanticamente adequado; adicionar apenas campos ausentes após revisão do schema real. Remover a exposição pública de `publicBio`/interesses de ouvinte ou mantê-los apenas em superfície autenticada da própria conta. Criar validação de entrada, recuperação de leitura/escrita e persistência confirmada por releitura. Migração deve ser aditiva, com valores nulos para dados históricos; não pedir informação pessoal obrigatória para ouvir.

### Perfil artístico e publicação

Definir campos de completude do perfil artístico com base no formulário já existente (nome público, handle, tipo, cidade normalizada, gênero/estilo, bio e meios de contato adequados). Validar o mesmo conjunto em criação/edição e em todas as mutations de upload/publicação/evento, sem confiar em condição de UI. Perfis legados incompletos podem ouvir e editar, mas recebem CTA de completar para publicar. Preservar privacidade dos dados pessoais do titular e independência do admin role.

### Conta compartilhada da banda

 A conta de banda tem autenticação própria, separada dos tokens OAuth pessoais: senha com hash scrypt, sessão persistida/revogável, limitação temporária após falhas e recuperação por chave aleatória de uso único guardada como hash. A identidade de banda está ligada ao perfil artístico para autorizar mutações server-side; o reset invalida a chave anterior e revoga sessões. O login lembrado persiste apenas o e-mail no dispositivo e pode estender a sessão por até 30 dias. Não criar contas pessoais vinculadas, convites, grants ou seletor de contas. O teste anterior cobriu cadastro/login, falha de senha, reset, invalidação e revogação com conta temporária removida; falta validar a jornada completa no navegador e concorrência/antiabuso sob carga.

### App e Web

Web continua usando rotas e autorização atuais com mudança progressiva. Mobile permanece read-only enquanto não houver contrato real de login/conta, mas recebe Home/busca apoiadas por endpoints públicos. Preferências locais de cidade/biblioteca são separadas do servidor e protegidas contra perda. Preservar navegação mobile e player existentes.

## Estrutura principal do projeto

- `client/src/pages/Home.tsx`: Home, pesquisa e navegação do site.
- `client/src/components/AccountProfileView.tsx` e componentes de formulário: interfaces de perfil pessoal e artístico.
- `server/routers.ts`: contratos tRPC e autorização server-side.
- `server/db.ts` e `drizzle/schema.ts`: consultas, ownership e esquema MySQL.
- `drizzle/migrations/`: mudanças aditivas versionadas, não aplicadas automaticamente.
- `mobile/app/(tabs)/index.tsx`, `mobile/lib/cena-api.ts` e hooks: Home/busca e storage local do app.
- `TODO.md`: requisitos verificáveis e status real de cada entrega.

## Ordem de execução

1. Fixar schema, contrato público e origem/licença do dataset geográfico; migrations aditivas 0015–0017 foram aplicadas ao banco compartilhado após autorização explícita do usuário.
2. Implementar pesquisa aberta, geocodificação estruturada e Home de fallback por distância, lançamentos e popularidade; exibir a origem dos resultados.
3. Implementar perfil de ouvinte privado, completude artística e gates de publicação no servidor.
4. Login/senha compartilhados da banda, sessão isolada e recuperação estão implementados e passaram por teste E2E limitado com conta temporária; endurecer concorrência/antiabuso e validar a jornada visual completa.
5. TypeScript Web/Mobile, build Web e teste unitário do índice municipal passaram nesta rodada. Faltam validação operacional em dispositivo e storage, além de confirmação do comportamento do deploy; não reaplicar migrations já executadas.

## Design

Manter a direção já aprovada do CENA: preto, vermelho e rosa de apoio, visual musical independente, compacto e legível no celular. A Home é uma fila de descoberta com contexto local, não um painel de filtros segmentados. Resultados alternativos devem aparecer como seções naturais, com explicação curta de por que estão ali (“a 42 km”, “novo lançamento”, “mais ouvido recentemente”), sem modal intrusivo nem bloqueio do player. A pesquisa é um único campo com filtros/contexto de localização, não duas experiências separadas.
