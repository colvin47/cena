# Auditoria de experiência do CENA — site e Android

**Data:** 08/12/2026  
**Escopo:** acesso público, login, conformidade 18+, descoberta, player, biblioteca, perfil de artista, catálogo, uploads, agenda, merchandise, métricas, privacidade e prontidão para publicação.

## Veredito

A base de produto está bem encaminhada no código, mas o CENA ainda não está pronto para publicação. O principal bloqueio é operacional: o site publicado responde HTTP 500 na consulta pública de descoberta, e o Android usa outra URL de API. Isso faz o site e o app enxergarem estados diferentes do catálogo.

A segunda lacuna é a jornada de criação artística no Android. A API oferece a troca de conta para artista, mas a tela de Conta não oferece ao ouvinte uma ação para ativar esse papel. Um usuário que entra como ouvinte pode ficar sem caminho visível para criar perfil, publicar música ou criar evento.

O player, os detalhes de faixa, letras, fila e retirada de publicação estão representados de forma consistente no código. A confirmação final depende de build EAS autenticada e teste em aparelho Android real.

## Evidências executadas

- Site: `pnpm check` passou.
- Site: 17 testes Vitest passaram em 6 arquivos.
- Site: `pnpm build` passou.
- Android: instalação congelada, `pnpm check` e `expo export --platform android` passaram.
- Site publicado: a página inicial respondeu HTTP 200.
- API do site publicado: `scene.discovery` respondeu HTTP 500 para Campinas.
- API configurada no Android: respondeu HTTP 200, mas com listas vazias para Campinas e Recife.
- Não houve login real, build EAS concluída ou QA físico porque a sessão não tem autenticação Expo/EAS.

## Bloqueios de publicação

### 1. Site e API não estão saudáveis em produção

A chamada pública ao deployment do site para `scene.discovery` falha com uma consulta ao banco. O erro ocorre antes de retornar faixas, artistas ou eventos. A tela pode carregar o shell, mas a experiência principal de descoberta quebra.

A resposta registrada foi:

```text
HTTP 500
path: scene.discovery
Failed query: select ... from tracks inner join artists ...
params: public,published,2026-12-08 16:55:33.008,Campinas,50
```

A correção precisa ser feita no deployment que serve o site e no banco correspondente. Como há uma migração preparada localmente e a regra desta fase impede aplicar migração compartilhada sem autorização, o próximo passo deve ser identificar se o erro é schema divergente, deployment desatualizado ou conexão de banco incorreta. Não aplicar migração automaticamente.

**Aceite:** `scene.discovery` deve responder HTTP 200 para Campinas e para uma cidade sem catálogo. Uma cidade sem registros deve retornar estado vazio, não erro interno.

### 2. O Android aponta para uma API diferente do site

O cliente Android usa como padrão `https://cenaapp-rgtrg8wt.manus.space`. O site publicado está em outro deployment. A API usada pelo Android respondeu 200, mas retornou catálogo vazio até para Campinas, enquanto o código prevê amostra de demonstração nessa cidade.

Essa divergência impede validar paridade entre app e site. Também cria risco de um artista publicar em uma base e o público consultar outra.

**Aceite:** o site e o Android devem usar a mesma origem de API, definida por configuração de ambiente. A descoberta, login, detalhe de faixa, detalhe de artista, agenda e métricas devem apontar para o mesmo backend de produção.

### 3. EAS e QA físico continuam pendentes

O APK `preview` não foi gerado porque o EAS solicitou login Expo ou `EXPO_TOKEN`. A exportação Metro comprova que o bundle é compilável, mas não comprova instalação, deep link OAuth, áudio, safe area, upload ou comportamento em aparelho real.

**Aceite:** build EAS com status `Succeeded`, APK disponível, instalação em aparelho Android, login real, reprodução, retorno OAuth, upload de faixa de teste, edição, retirada e logout validados.

## Experiência do público

### O que está funcionando no desenho atual

O visitante consegue abrir a Home, escolher manualmente um município brasileiro, buscar por artista/faixa/gênero/evento e filtrar gêneros. O Android traz catálogo local dos municípios e deixa claro que não coleta localização automaticamente.

O produto diferencia demonstração, catálogo vazio e indisponibilidade. Isso é uma boa decisão de confiança: amostras não são apresentadas como uploads reais.

A navegação web tem barra lateral, barra inferior, botão Voltar e atalhos de acesso. O Android tem abas principais e uma barra secundária nas telas internas, com Voltar, CENA, Agenda e Conta.

O player web e o nativo incluem play/pause, faixa anterior, próxima, progresso, fila e detalhes. O Android também exibe letras quando cadastradas e evita substituir uma faixa real por uma amostra de mesmo identificador.

A biblioteca Android é explicitamente privada e local. O site oferece biblioteca e playlists autenticadas. A separação de privacidade é correta, mas a diferença entre plataformas precisa ser comunicada melhor.

### Problemas para o público

A descoberta real está bloqueada pelo HTTP 500 do deployment do site. No Android, a origem atual retorna vazio e pode esconder conteúdo que deveria aparecer.

Os dados demonstrativos de Campinas podem gerar uma expectativa diferente da experiência real. O visitante vê uma vitrine visualmente rica no código, mas pode receber uma tela vazia em produção quando a API não entrega os dados.

A biblioteca não tem a mesma semântica nas duas plataformas. No Android, ela é local e não sincronizada. No site, há biblioteca protegida no servidor. O usuário pode salvar uma faixa em um dispositivo e não encontrá-la em outro.

O fluxo de interesse em evento mostra a quantidade agregada ao artista, mas não oferece identidade individual dos interessados. Isso está alinhado com a privacidade definida para o produto. Ainda falta validar a jornada real de marcar e desmarcar interesse com login.

A experiência de agenda ainda depende da cidade escolhida. Não há rotas de circulação, casas relacionadas ou calendário sincronizado como camada própria.

## Experiência do artista e divulgador cultural

### O que está implementado

No site, o usuário pode escolher o papel de artista/banda, criar e editar perfil público, escolher tipos como banda, MC, produtor, DJ, coletivo, selo, bar, zine, espaço cultural, festival, mídia, loja ou organizador, e informar gênero livre.

O Centro do Criador reúne perfil, faixas, discografia agrupada por tipo e álbum, agenda, merchandise informativo, links de Pix, apoio externo, Bandcamp, Instagram e métricas agregadas.

O servidor protege as mutações por sessão e propriedade. O artista pode editar metadados de faixa, alterar visibilidade, adicionar letras e créditos, retirar uma publicação sem apagar o histórico, criar/editar/cancelar/excluir eventos e criar/editar/excluir merchandise.

O upload exige declaração de direitos. O storage valida tipo, extensão, limite de tamanho e prefixo pertencente ao usuário. A publicação usa faixa e capa separadas.

A exclusão do perfil artístico é lógica: oculta o perfil, preserva o histórico e retorna a conta ao papel de ouvinte. Isso atende ao requisito de preservação histórica.

No Android, já existem telas para editar perfil, publicar faixa, editar metadados, retirar faixa, visualizar discografia, administrar eventos, merchandise e métricas.

### Problemas para o artista

No Android, existe endpoint para `setAccountType`, mas não existe ação visível na Conta para o ouvinte ativar o perfil artístico. A frase “ative um perfil de artista” não é acompanhada por botão ou fluxo. Esse é um bloqueio direto para a criação de catálogo pelo app.

O formulário Android de publicação sempre envia `releaseType: "single"`. O servidor aceita single, EP, álbum, demo, ao vivo, split e compilação, mas o app não oferece seleção de formato nem álbum. Assim, o artista não consegue montar uma discografia completa pelo Android.

O formulário Android de evento envia somente nome, local, data, descrição e URL externa. A API suporta tipo de evento, entrada, acessibilidade, espaço seguro, classificação e programação, mas esses campos não estão expostos no app.

O tipo de perfil artístico no Android é digitado livremente e normalizado depois. Isso permite valores inválidos ou uma seleção pouco clara. Um seletor com opções e “Outro” seria mais seguro.

O Android informa que rascunho persistente e processamento ainda serão adicionados. Se o app for fechado durante o upload, o artista pode perder o formulário e não tem uma fila de processamento para acompanhar.

O upload Android lê o arquivo inteiro como `Blob` antes de enviar. Para arquivos próximos ao limite de 50 MB, isso pode pressionar memória em aparelhos modestos. A publicação também precisa de progresso, retry idempotente visível e limpeza confirmada.

O catálogo público depende do backend de produção. Enquanto o site retorna 500 e o Android consulta outra origem, não é possível confirmar que uma faixa publicada aparece para o público.

## Login, cadastro e conformidade

O site usa Manus OAuth e oferece escolha de ouvinte ou artista/banda. O Android abre o navegador do sistema, valida `state`, troca um ticket temporário por token e guarda o token no SecureStore.

A data de nascimento é solicitada e validada no servidor. Ela não é exibida no perfil. O acesso autenticado fica bloqueado até a conformidade ser concluída.

A confirmação de e-mail ainda não é independente. O sistema usa o e-mail fornecido pelo provedor OAuth e informa que a confirmação por link será criada quando houver provedor transacional. Para a política de maiores de 18 e proteção de criadores, essa distinção deve permanecer explícita no produto e ser fechada antes de uma abertura pública ampla.

O logout Android remove o token local. O logout web limpa o cookie de sessão. Ainda falta testar a revogação real da sessão no backend após logout, expiração e exclusão de perfil.

## Segurança, privacidade e confiança

A separação entre dados públicos, biblioteca pessoal, métricas agregadas e identidade dos ouvintes está bem representada no código.

O artista vê contagens agregadas de reproduções, ouvintes únicos, seguidores, interesses e cidades somente acima do limite definido. Não há exposição planejada de nomes ou e-mails individuais.

Pix, Apoia-se, merchandise, Bandcamp e ingressos são links ou informações externas. O CENA não processa checkout, reserva ou pagamento. Essa limitação está comunicada nas telas e reduz risco operacional.

Ainda faltam testes de integração com banco e storage, rate limit distribuído, deduplicação de plays anônimos, confirmação de e-mail por token e revisão final dos textos legais.

## Problemas de navegação observados no código

A barra secundária Android usa posição absoluta no topo, mas não aplica `useSafeAreaInsets` nem reserva explícita de altura para o conteúdo. `Screen` usa área segura, porém o conteúdo começa com padding próprio e pode ficar parcialmente sob a barra em aparelhos com status bar alta. Isso precisa ser verificado e corrigido antes do QA físico.

O botão Voltar usa `router.back()`. Quando o usuário abre uma rota interna diretamente por link, pode não existir histórico suficiente. A barra oferece atalhos para CENA, Agenda e Conta, mas o botão Voltar deveria ter fallback para Descobrir quando não houver histórico.

O site possui duas ações de topo chamadas “Entrar” e “Criar perfil”, mas ambas abrem o mesmo modal de OAuth. O modal permite escolher ouvinte ou artista, então o fluxo funciona, mas o texto sugere caminhos diferentes sem registrar uma intenção específica.

## Plano de correção recomendado

### P0 — antes de qualquer publicação

1. Corrigir a origem do HTTP 500 em `scene.discovery` no deployment do site.
2. Confirmar o schema real do banco e a versão do deployment. Não aplicar migração compartilhada sem autorização.
3. Unificar a URL de API do site e Android em uma configuração de produção única.
4. Criar no Android o caminho “Ativar perfil de artista” para chamar `setAccountType` e atualizar a sessão.
5. Autenticar EAS, gerar APK preview e instalar em aparelho Android.

### P1 — antes do primeiro piloto com artistas

1. Adicionar no Android seleção de single, EP, álbum, demo, ao vivo, split e compilação.
2. Adicionar álbum, créditos, data de lançamento, descrição e visibilidade ao formulário de publicação.
3. Adicionar ao evento Android tipo, entrada, acessibilidade, espaço seguro, classificação e programação.
4. Ajustar a barra interna Android à área segura e criar fallback de Voltar.
5. Implementar progresso, retry e recuperação de upload.
6. Validar login OAuth, logout, expiração, maioridade e e-mail em ambiente real.

### P2 — antes de escalar a comunidade

1. Decidir e documentar se a biblioteca Android continuará local ou será sincronizada.
2. Implementar confirmação independente de e-mail por token.
3. Completar rotas de circulação, casas, coletivos, selos e contribuições de playlists.
4. Adicionar testes de integração de banco, storage, autorização, cidade, upload, plays, interesse e cancelamento.
5. Revisar acessibilidade, foco de teclado, leitores de tela e comportamento em telas pequenas.

## Critérios de aceite da próxima rodada

- A Home do site abre com HTTP 200 e `scene.discovery` responde HTTP 200 com dados ou estado vazio válido.
- Site e Android consultam a mesma API e retornam a mesma faixa de teste publicada.
- Um usuário novo consegue entrar, confirmar maioridade, escolher ouvinte ou artista e concluir o caminho sem instrução externa.
- Um ouvinte consegue ativar o papel de artista no Android e chegar ao formulário de perfil.
- Um artista consegue criar perfil, publicar uma faixa com formato e álbum, editar, tornar privada e retirar a publicação.
- O público consegue abrir o detalhe da faixa, tocar o áudio, ver letra/créditos e voltar para Descobrir.
- Um artista consegue criar, editar, cancelar e excluir evento com os campos relevantes.
- Um artista consegue cadastrar e abrir merchandise externo e links de apoio sem checkout no CENA.
- O botão Voltar não encobre conteúdo e funciona em navegação direta.
- O APK preview instala em aparelho Android e o login retorna do navegador para o app.
- Nenhum perfil público exibe data de nascimento ou identidade individual de ouvinte.

## Conclusão

O CENA já tem uma boa direção de experiência e uma camada server-side mais madura do que a superfície atual deixa perceber. O próximo ciclo não deve adicionar novas funções antes de resolver a conexão entre deployments, o erro da descoberta e a ativação de artista no Android. Esses três pontos determinam se o público consegue encontrar conteúdo e se o artista consegue colocar conteúdo no catálogo.
