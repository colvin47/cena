# Plano completo de melhorias do CENA

Este plano reúne todos os pontos levantados na análise de conta, login, biblioteca, histórico, eventos, perfis, catálogo, métricas, privacidade e comparação com Spotify, SoundCloud e Bandcamp. A ordem considera dependências técnicas e o fato de que o Android é o produto principal, enquanto o site apoia a divulgação e a administração do conteúdo.

## 1. Fixar o modelo de identidade do produto

1. Documentar que o CENA possui uma **conta única** por pessoa.
2. Separar claramente três conceitos na interface e na documentação:
   - conta autenticada;
   - papel de uso, como ouvinte ou artista;
   - perfil público, que pode ser de artista, banda, coletivo, bar, zine, selo ou outro divulgador cultural.
3. Permitir que a mesma conta altere ou acumule papéis sem criar uma segunda identidade.
4. Permitir que um artista administre mais de um perfil público no futuro, caso exista uma necessidade real de banda, coletivo ou projeto cultural.
5. Definir o proprietário e os administradores de cada perfil público.
6. Registrar auditoria básica de alterações importantes, como troca de proprietário, retirada de faixa e exclusão lógica.
7. Manter a data de nascimento privada e usada somente para a regra de maiores de 18 anos.
8. Exibir nos textos de login que o CENA é exclusivo para maiores de 18 anos.

**Critério de aceite:** o usuário entende, antes de concluir o cadastro, que sua conta, seu papel e seu perfil público são coisas diferentes. Trocar de papel não cria outra conta nem apaga biblioteca, histórico ou eventos de interesse.

## 2. Melhorar o onboarding de ouvintes e artistas

1. Substituir o fluxo genérico por duas trilhas:
   - **Quero ouvir e descobrir**;
   - **Quero publicar e divulgar**.
2. Manter uma conta única por trás das duas trilhas.
3. Depois da autenticação, mostrar uma tela curta de progresso da conta.
4. Criar o onboarding do ouvinte com cidade, município, estado, gêneros favoritos, artistas iniciais e permissões de notificação.
5. Criar o onboarding do artista com nome público, tipo de perfil, cidade, descrição, imagem, links, primeiro lançamento e primeiro evento.
6. Permitir tipos de perfil como artista solo, banda, coletivo, selo, bar, casa de show, zine, produtor, feira, projeto cultural e divulgador.
7. Separar campos obrigatórios de campos opcionais.
8. Permitir terminar o onboarding mais tarde sem bloquear a navegação pública.
9. Mostrar um primeiro valor rápido, como salvar uma faixa, seguir um artista, encontrar um evento ou publicar uma faixa.
10. Criar estados vazios úteis, com uma ação clara em vez de telas sem orientação.
11. Exibir erros em linguagem simples, com opção de tentar novamente.

**Critério de aceite:** um novo ouvinte consegue chegar a uma faixa ou evento em poucos passos. Um artista consegue concluir o perfil público e entender como publicar o primeiro lançamento sem procurar funções escondidas.

## 3. Implementar login e senha próprios do CENA

O OAuth atual deve continuar funcionando. O login próprio deve ser adicionado como uma segunda forma de acesso, vinculada à mesma conta quando o e-mail for comprovadamente o mesmo.

### 3.1 Modelo de dados

1. Adicionar à identidade da conta campos para indicar se o e-mail foi verificado pelo CENA.
2. Criar uma tabela de credenciais locais vinculada ao usuário, sem guardar senha em texto puro.
3. Armazenar somente um hash de senha com **Argon2id**, usando parâmetros calibrados para o servidor disponível.
4. Criar tabela de tokens de verificação de e-mail com valor armazenado em forma de hash, prazo de expiração, finalidade e data de uso.
5. Criar tabela de tokens de recuperação de senha com uso único, hash do token, prazo curto de expiração e registro de consumo.
6. Criar tabela de sessões ou refresh tokens rotacionáveis, com hash do token, dispositivo, data de criação, último uso, expiração e revogação.
7. Não colocar senha, token de recuperação ou refresh token em logs.
8. Não alterar a identidade existente do usuário só porque o mesmo e-mail foi digitado em um formulário. A vinculação precisa exigir e-mail verificado ou confirmação explícita em uma sessão autenticada.

### 3.2 Cadastro local

1. Adicionar botão **Criar conta com e-mail**.
2. Solicitar e-mail pessoal, senha, confirmação de senha e data de nascimento.
3. Validar idade mínima de 18 anos no servidor, não somente no app.
4. Validar senha no servidor e no cliente.
5. Recomendar senha longa, com no mínimo 12 caracteres, sem exigir regras artificiais difíceis de lembrar.
6. Recusar e-mails descartáveis quando houver uma política definida para isso, sem bloquear provedores comuns.
7. Criar a conta em estado pendente até a confirmação do e-mail.
8. Enviar link de confirmação por provedor transacional de e-mail.
9. Não liberar operações autenticadas que dependam de identidade confirmada antes da validação do e-mail e da conformidade 18+.
10. Após a confirmação, pedir o papel e iniciar o onboarding correspondente.

### 3.3 Login local

1. Criar endpoint de login com e-mail e senha.
2. Comparar senha usando Argon2id em tempo constante.
3. Retornar mensagens que não revelem se um e-mail existe, evitando enumeração de contas.
4. Aplicar limite por IP, e-mail e dispositivo.
5. Adicionar atraso progressivo ou bloqueio temporário após várias tentativas inválidas.
6. Criar sessão curta no servidor e refresh token rotacionável.
7. No site, usar cookie seguro, `HttpOnly`, `Secure` e `SameSite` adequado.
8. No Android, armazenar somente o token de sessão no SecureStore.
9. Mostrar em **Sessões e dispositivos** onde a conta está conectada.
10. Permitir encerrar uma sessão específica e todas as outras sessões.

### 3.4 Recuperação e alteração de senha

1. Criar **Esqueci minha senha**.
2. Enviar link de recuperação com prazo curto e uso único.
3. Invalidar tokens anteriores quando uma nova recuperação for solicitada.
4. Revogar sessões existentes depois de uma troca de senha, exceto a sessão que concluiu a operação, se essa for a decisão de produto.
5. Enviar aviso de alteração de senha por e-mail.
6. Permitir alteração da senha dentro da conta após a senha atual ou uma confirmação forte.
7. Permitir que uma conta criada por OAuth adicione uma senha local depois de confirmar o e-mail.
8. Permitir remover a senha local somente se restar outra forma de acesso, como OAuth ou passkey.

### 3.5 Vinculação com OAuth

1. Manter Manus OAuth como opção de login.
2. Se o usuário já estiver autenticado por OAuth, permitir adicionar uma senha local em **Métodos de acesso**.
3. Se o usuário entrar por senha e usar OAuth com o mesmo e-mail, solicitar confirmação de vinculação quando necessário.
4. Nunca criar automaticamente uma segunda conta quando houver ambiguidade.
5. Exibir os métodos vinculados na conta.
6. Permitir desvincular OAuth somente se existir outra forma válida de acesso.
7. Registrar a vinculação e a desvinculação em auditoria.

### 3.6 Segurança adicional

1. Adicionar proteção contra CSRF nos fluxos web que usam cookies.
2. Usar HTTPS em produção.
3. Adotar política de conteúdo, proteção contra clickjacking e cookies seguros.
4. Sanitizar entradas de e-mail, nome e perfil.
5. Não enviar senha ao analytics.
6. Adicionar passkey como evolução posterior, depois que o login local estiver estável.
7. Avaliar MFA opcional para artistas e contas com múltiplos administradores.
8. Criar testes para brute force, enumeração de contas, replay de token, expiração e revogação.

**Critério de aceite:** o usuário consegue criar conta, confirmar e-mail, entrar, sair, recuperar e trocar senha no site e no Android. O OAuth continua funcionando. Uma conta OAuth pode adicionar login local sem perder biblioteca, histórico, eventos ou perfil.

## 4. Organizar a tela de conta e privacidade

1. Criar uma tela de conta única no site e no Android.
2. Separar as áreas **Perfil**, **Biblioteca**, **Privacidade e atividade**, **Notificações**, **Métodos de acesso**, **Sessões e dispositivos** e **Excluir conta**.
3. Mostrar claramente se o e-mail está confirmado.
4. Mostrar o estado da conformidade 18+ sem expor a data de nascimento.
5. Permitir escolher cidade e município com busca completa dos municípios brasileiros.
6. Permitir selecionar gêneros conhecidos e adicionar gênero próprio quando não houver correspondência.
7. Permitir editar nome, bio e preferências sem alterar automaticamente o perfil público do artista.
8. Explicar quais dados são privados e quais dados podem aparecer agregados para criadores.
9. Permitir exportar os dados pessoais da conta em formato compreensível.
10. Criar fluxo de exclusão lógica com confirmação visual e resumo dos efeitos.
11. Ocultar perfil e conteúdo público conforme a política de exclusão.
12. Preservar apenas os registros históricos e agregados necessários, de forma anonimizada.
13. Informar ao usuário o que será apagado, ocultado ou mantido agregado.

## 5. Entregar a biblioteca sincronizada

1. Definir o backend autenticado como fonte da verdade para dados de conta.
2. Manter cache local no Android para velocidade e suporte limitado a instabilidade de rede.
3. Sincronizar faixas salvas, artistas seguidos, playlists, histórico e eventos de interesse.
4. Mostrar estado de sincronização quando uma alteração estiver pendente.
5. Implementar retry seguro para operações interrompidas.
6. Evitar duplicação quando o usuário salvar ou remover o mesmo item em dois dispositivos.
7. Criar abas persistentes:
   - Ouvidas recentemente;
   - Mais ouvidas;
   - Salvas;
   - Playlists;
   - Artistas seguidos;
   - Eventos de interesse.
8. Permitir remover itens individualmente.
9. Permitir limpar o histórico em períodos definidos.
10. Mostrar quando o histórico está vazio e indicar como começar.
11. Manter o histórico privado por padrão.
12. Não publicar artistas recentes ou músicas mais ouvidas sem opt-in.

**Critério de aceite:** uma faixa salva no Android aparece no site depois da sincronização. Uma playlist criada no site aparece no Android. O usuário consegue consultar, apagar e controlar o próprio histórico.

## 6. Implementar histórico e personalização com privacidade

1. Exibir a data ou período aproximado da escuta recente.
2. Mostrar retomada rápida da última faixa ou playlist.
3. Criar visão de faixas e artistas mais ouvidos em períodos selecionáveis.
4. Separar histórico operacional de métricas públicas do artista.
5. Permitir pausar o uso do histórico para recomendações.
6. Permitir excluir uma escuta ou limpar períodos do histórico.
7. Explicar que uma escuta só conta após 30 segundos, 50% da faixa ou conclusão, uma vez por sessão.
8. Usar histórico para recomendações regionais somente quando autorizado pelo usuário.
9. Explicar por que uma recomendação apareceu.
10. Permitir ajustar cidade, gêneros e intensidade de personalização.
11. Não usar notificações insistentes nem reproduções automáticas invasivas.

## 7. Melhorar descoberta local e agenda cultural

1. Manter cadastro completo de estados, municípios e cidades brasileiras.
2. Permitir que o usuário procure eventos por cidade, município, estado, data, gênero e distância.
3. Permitir que o divulgador escolha o tipo de evento e o público desejado.
4. Criar calendário pessoal de eventos de interesse.
5. Enviar lembretes configuráveis.
6. Diferenciar interesse, lembrete e presença confirmada.
7. Exibir quantidade agregada de interessados ao criador.
8. Ocultar nomes, e-mails e identificadores individuais por padrão.
9. Aplicar limiar mínimo para exibir recortes de cidade ou público.
10. Mostrar eventos relacionados a artistas seguidos e gêneros escolhidos.
11. Permitir links externos para ingressos, reservas ou informações sem sugerir que o CENA processa o pagamento.
12. Criar estados para evento cancelado, adiado, encerrado e removido.
13. Permitir editar e retirar eventos pelo perfil responsável.

## 8. Completar perfis públicos e tipos de criador

1. Criar campos específicos para artista solo, banda, coletivo, selo, bar, casa de show, zine, produtor e divulgador cultural.
2. Separar perfil de pessoa física, projeto artístico e organização.
3. Mostrar cidade, descrição, gêneros, links e agenda conforme a privacidade escolhida.
4. Permitir links externos para streaming, redes sociais, merchandise, Pix ou Apoia-se.
5. Deixar claro que o CENA não processa pagamentos, checkout ou reservas.
6. Permitir editar perfil público.
7. Permitir pré-visualizar como o público verá o perfil.
8. Permitir ocultar temporariamente o perfil.
9. Implementar exclusão lógica com confirmação e recuperação conforme a política definida.
10. Preservar registros necessários para histórico e métricas agregadas sem manter exposição pública indevida.

## 9. Completar catálogo, discografia e uploads

1. Criar fluxo de upload de áudio com validação de formato, tamanho e duração.
2. Criar upload de capa para cada faixa e para cada lançamento.
3. Permitir criar lançamentos do tipo single, EP, álbum, demo e outro formato configurável.
4. Associar faixas a um lançamento.
5. Permitir ordenar faixas dentro do lançamento.
6. Editar título, versão, gênero, data, créditos, compositores, participantes, letras e links.
7. Controlar visibilidade como rascunho, privado, não listado ou público.
8. Permitir retirar uma faixa sem apagar imediatamente todos os registros históricos.
9. Permitir retirar um lançamento completo.
10. Mostrar discografia pública com capa, tipo, data, faixas e créditos.
11. Separar singles avulsos de faixas pertencentes a EPs e álbuns.
12. Criar telas de edição de faixa no site e no Android.
13. Criar telas de edição de lançamento no site e no Android.
14. Exibir progresso e erro de upload.
15. Validar autorização do usuário antes de editar, publicar ou retirar conteúdo.
16. Registrar alterações críticas.
17. Adicionar exclusão lógica e confirmação antes de retirar conteúdo.
18. Verificar se letras e capas respeitam as políticas do produto.

**Critério de aceite:** o artista consegue publicar um álbum com capa própria, faixas ordenadas e metadados. O álbum aparece como lançamento na discografia, e as faixas não ficam soltas como singles. O artista consegue editar, ocultar e retirar o conteúdo.

## 10. Melhorar o player

1. Manter play, pausa, avanço e retorno de faixa.
2. Permitir abrir o player expandido.
3. No player expandido, mostrar capa, título, artista, lançamento e ações de salvar ou adicionar à playlist.
4. Mostrar letras quando o artista tiver publicado letras.
5. Permitir buscar posição na faixa.
6. Manter fila, próxima faixa e faixa anterior.
7. Exibir estado de carregamento e erro de reprodução.
8. Preservar posição quando fizer sentido.
9. Integrar controles de tela bloqueada e notificações do Android.
10. Informar quando a escuta foi contabilizada, sem interromper a reprodução.
11. Evitar contagem duplicada quando a faixa for reiniciada na mesma sessão.
12. Manter identidade visual preta, vermelha e coral já definida.

## 11. Criar o Centro do Criador completo

1. Criar painel de visão geral.
2. Criar gestão de perfil público.
3. Criar gestão de catálogo e discografia.
4. Criar gestão de eventos.
5. Criar área de links e apoio direto.
6. Criar área de merchandise informativo.
7. Criar métricas de faixas, lançamentos, eventos e seguidores.
8. Mostrar período, comparação e definição de cada métrica.
9. Mostrar reproduções qualificadas e ouvintes únicos.
10. Mostrar salvamentos, seguidores e interesse agregado em eventos.
11. Mostrar cidades somente com agregação mínima.
12. Não expor nomes, e-mails ou IDs de ouvintes.
13. Mostrar fontes de reprodução quando houver dados suficientes.
14. Permitir exportar relatório agregado.
15. Criar proteção contra inflação de plays por repetição artificial.
16. Documentar limiar de escuta e deduplicação.
17. Mostrar estados sem dados com orientação para o próximo passo.
18. Criar versão equivalente no Android para tarefas essenciais.

## 12. Notificações e relacionamento

1. Permitir ativar ou desativar notificações por categoria.
2. Separar lançamentos, eventos, lembretes, seguidores e avisos de conta.
3. Pedir permissão de push somente depois de explicar o benefício.
4. Não usar push para engajamento genérico e excessivo.
5. Notificar o artista sobre processamento de upload e alterações críticas.
6. Notificar o ouvinte sobre eventos de interesse e artistas seguidos.
7. Permitir silenciar um artista, gênero ou cidade.
8. Permitir cancelar inscrição em e-mails de divulgação.

## 13. Navegação e experiência entre site e Android

1. Manter a barra de acesso principal nas telas relevantes.
2. Garantir opção clara de voltar em cada fluxo.
3. No Android, usar navegação persistente por abas e stack de retorno coerente.
4. No site, manter navegação global sem quebrar o estado do player.
5. Permitir mudar de aba sem perder a faixa atual.
6. Mostrar o estado ativo da seção.
7. Evitar páginas sem saída ou telas que exigem voltar pelo navegador sem aviso.
8. Padronizar carregamento, erro, vazio, sucesso e confirmação.
9. Preservar a identidade visual existente e não alterar cores sem solicitação.
10. Priorizar leitura e interação por tela de celular.

## 14. Backend, contratos e qualidade de dados

1. Atualizar contratos tipados do Android para todas as operações novas.
2. Centralizar a origem da API usada pelo Android.
3. Revisar autenticação, autorização e conformidade em cada procedimento tRPC.
4. Corrigir o erro conhecido de `scene.discovery` no deployment público.
5. Garantir que listas tenham paginação ou carregamento incremental quando crescerem.
6. Adicionar ordenação estável para histórico, catálogo e eventos.
7. Criar idempotência para salvar, seguir, demonstrar interesse e registrar escuta.
8. Validar limites de upload no servidor.
9. Validar permissões por perfil e por proprietário.
10. Evitar retorno de dados privados em consultas públicas.
11. Registrar métricas agregadas sem expor identidade individual.
12. Preparar migrações, mas não aplicar migração ao banco compartilhado sem autorização específica.
13. Manter o journal Drizzle e os snapshots consistentes antes de qualquer aplicação.
14. Não renomear nem remover migrações históricas durante reorganização.

## 15. Testes necessários

### Testes de autenticação

1. Cadastro com e-mail válido.
2. Cadastro com usuário menor de 18 anos.
3. Cadastro com e-mail não confirmado.
4. Confirmação de e-mail expirada.
5. Login correto.
6. Login com senha errada.
7. Limite de tentativas.
8. Logout.
9. Recuperação de senha.
10. Token de recuperação reutilizado.
11. Troca de senha.
12. Vinculação OAuth com conta existente.
13. Tentativa de criar conta duplicada.
14. Revogação de sessão.
15. Acesso sem conformidade concluída.

### Testes de ouvinte

1. Escolha de cidade e município.
2. Gêneros favoritos.
3. Seguir e deixar de seguir artista.
4. Salvar e remover faixa.
5. Criar, editar e excluir playlist.
6. Registrar escuta após o limiar.
7. Não registrar escuta abaixo do limiar.
8. Não duplicar escuta na mesma sessão.
9. Ver histórico.
10. Limpar histórico.
11. Demonstrar interesse em evento.
12. Remover interesse.
13. Sincronizar alterações entre Android e site.
14. Controlar privacidade e notificações.

### Testes de artista e divulgador

1. Criar perfil público.
2. Editar perfil.
3. Escolher tipo de criador.
4. Fazer upload de faixa.
5. Fazer upload de capa.
6. Criar single, EP, álbum e demo.
7. Ordenar faixas.
8. Editar metadados.
9. Adicionar créditos e letras.
10. Alterar visibilidade.
11. Retirar faixa.
12. Retirar lançamento.
13. Criar, editar e retirar evento.
14. Adicionar links externos e apoio.
15. Ver métricas agregadas.
16. Confirmar que nomes e e-mails de ouvintes não aparecem.
17. Confirmar limiar de cidade agregada.
18. Excluir logicamente perfil.

### Testes de dispositivo e operação

1. Instalar APK em aparelho físico.
2. Abrir OAuth pelo navegador do sistema.
3. Retornar pelo deep link `cena://oauth/callback`.
4. Interromper e retomar login.
5. Reproduzir com tela bloqueada.
6. Testar rede lenta e sem conexão.
7. Testar upload interrompido.
8. Testar rotação e retomada quando aplicável.
9. Validar push.
10. Validar EAS com status `Succeeded`.
11. Instalar o APK gerado.
12. Registrar QA físico com casos aprovados e falhas conhecidas.

## 16. Ordem recomendada de execução

### Fase 1 — Identidade e estabilidade

1. Corrigir `scene.discovery`.
2. Unificar a origem da API do Android.
3. Documentar conta, papel e perfil.
4. Melhorar textos do OAuth e da conformidade 18+.
5. Concluir telas de conta, privacidade e métodos de acesso.
6. Corrigir navegação, voltar, abas e estados de erro.

### Fase 2 — Login próprio

1. Escolher provedor transacional de e-mail.
2. Criar tabelas de credenciais, verificação, recuperação e sessões.
3. Implementar cadastro local.
4. Implementar login local.
5. Implementar verificação de e-mail.
6. Implementar recuperação e troca de senha.
7. Implementar vinculação OAuth.
8. Executar testes de segurança e autenticação.

### Fase 3 — Biblioteca e histórico

1. Alinhar contratos do backend e Android.
2. Sincronizar biblioteca autenticada.
3. Criar abas de histórico, salvos, playlists e eventos.
4. Adicionar controles de privacidade.
5. Implementar cache e retry.
6. Testar em site, Android e dois dispositivos.

### Fase 4 — Catálogo e Centro do Criador

1. Finalizar edição de faixa no site.
2. Finalizar edição de faixa no Android.
3. Implementar lançamento e discografia.
4. Implementar capas de lançamento.
5. Implementar visibilidade e retirada.
6. Criar discografia pública.
7. Finalizar eventos, links, apoio e merchandise informativo.
8. Entregar métricas agregadas com definições e períodos.

### Fase 5 — Descoberta e agenda

1. Completar cidades, municípios e gêneros.
2. Criar filtros de agenda.
3. Criar calendário de interesses.
4. Implementar lembretes configuráveis.
5. Criar recomendações regionais explicáveis.
6. Validar anonimização e limiares.

### Fase 6 — Qualidade de lançamento

1. Rodar checagem TypeScript e testes do site.
2. Rodar build do site.
3. Rodar checagem TypeScript do Android.
4. Rodar export Android.
5. Gerar build EAS.
6. Confirmar status `Succeeded`.
7. Instalar APK em aparelho físico.
8. Executar QA dos fluxos críticos.
9. Corrigir regressões.
10. Só aplicar migrações após autorização específica e validação do banco compartilhado.

## 17. Resultado esperado

Ao final, o CENA terá uma conta única com OAuth e login próprio opcional, senha protegida por Argon2id, confirmação de e-mail, recuperação segura e sessões revogáveis. O ouvinte terá biblioteca sincronizada, histórico privado, playlists, eventos e recomendações regionais controláveis.

O artista terá perfil público separado da conta, catálogo organizado por lançamentos, capas, letras, créditos, eventos, links de apoio e métricas agregadas. O público continuará protegido contra exposição individual.

O Android terá prioridade na experiência de uso, mas site e app apresentarão o mesmo modelo de conta e os mesmos dados. A identidade preta, vermelha e coral será preservada. O próximo marco técnico real será a validação dos fluxos críticos em build EAS instalada em aparelho físico.
