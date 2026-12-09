# CENA — plano final compartilhado para continuidade

**Origem:** [conversa compartilhada](https://manus.im/share/8njyXX9NXVSqqXnWYfsyKF)

**Objetivo deste arquivo:** anexar ao projeto atual o plano operacional final, sem aplicar automaticamente mudanças de código, migrações, publicação ou build.

## Próximo ciclo local recomendado

O próximo ciclo local recomendado é o **Ciclo 35 — carregamento incremental da Home + testes de concorrência e deduplicação**.

A implementação deve usar a mesma estratégia já aplicada na Busca e precisa preservar cidade e gênero ativos, evitar duplicação de faixas, artistas e eventos, descartar respostas antigas quando houver troca de contexto, manter fila, bloqueios e histórico e não ativar autoplay.

Os testes do carregamento incremental devem cobrir a concatenação de páginas, deduplicação de faixas/artistas/eventos, troca de cidade durante uma requisição, troca de gênero ou termo de busca, falha e retry de carregamento adicional e o comportamento correto quando `hasMore` for falso, ocultando o botão de carregar mais.

Também devem ser revisados os avisos do build. O script `/api/platform/config.js` deve ser corrigido para usar corretamente o atributo `type="module"`, e o code-splitting do chunk principal acima de 500 kB deve ser avaliado. Depois de cada alteração, repetir as cinco validações do projeto.

A acessibilidade mobile deve ser revisada considerando TalkBack, labels semânticos, tamanho dos alvos de toque, contraste, foco e fechamento de modais, além dos estados de carregamento e erro.

O pacote de transposição só deve ser atualizado quando novos ciclos tiverem evidência real. Essas tarefas locais não exigem publicação, acesso ao WebDev, migração no banco compartilhado, autenticação publicada ou build EAS.

## Quando houver acesso ao projeto original

Primeiro, criar uma branch ou cópia de segurança. Depois, comparar o schema original com os requisitos de conformidade 18+, confirmação de e-mail, créditos, paginação, índices, playlists, denúncias e eventos.

Em seguida, comparar o `AppRouter` original com o contrato mobile. Corrigir primeiro divergências de procedures e tipos. Aplicar as mudanças de backend antes das telas e executar migrações somente em ambiente autorizado.

Depois, integrar cliente API, hooks, player e componentes. Integrar as telas Home, Busca, Agenda, Biblioteca, Conta e Centro do Criador. Integrar também o site de suporte e as páginas legais. Por fim, rodar os cinco comandos obrigatórios do projeto.

A regra operacional é: se uma tabela, campo ou procedure não existir no projeto original, o fluxo deve ser adaptado ou interrompido. Não simular dependências ausentes com dados inventados.

## Pendências externas depois da transposição

Depois que o código estiver integrado e validado, configurar o provedor transacional de e-mail, definir a URL oficial da API, aplicar as migrações autorizadas e medir os índices com `EXPLAIN`.

Também será necessário validar o login autenticado no ambiente real e executar um smoke test publicado cobrindo cadastro, conformidade, confirmação de e-mail, perfil, upload, publicação, player, evento, playlist e denúncia.

A build APK/EAS só deve ser considerada concluída com resultado `Succeeded`. Depois disso, executar QA físico em Android, incluindo background, Bluetooth, chamadas, notificações, rede lenta e upload grande.

Somente após essas etapas avaliar piloto fechado, domínio oficial, divulgação e catálogo real.

## Limites de produto preservados

O CENA permanece como uma experiência mobile-first de descoberta local, circulação, presença física, apoio direto e segurança comunitária para música independente. Não deve se transformar em um “Spotify menor”, feed social genérico ou marketplace.

A experiência deve continuar editorial, escura, direta, contextual e brasileira, com cidade ativa visível e coral/vermelho como cor de ação. O app deve favorecer escuta, descoberta de artistas, eventos e circulação local sem alegar personalização ou popularidade quando não houver sinais reais.

Não introduzir autoplay, publicidade comercial invasiva, checkout, comissão, venda ou reserva de ingressos, estoque/preço de merchandise inventados, ranking opaco, gamificação de plays, chat, comentários, feed social genérico, recomendações opacas ou download offline de áudio.

Playlists continuam próprias, privadas por padrão e reproduzidas online. Merchandise, ingressos, Pix, Bandcamp, vaquinhas e redes sociais permanecem links externos informativos; o CENA não processa pagamento, reserva ou atendimento comercial.

As regras da comunidade devem rejeitar preconceito, racismo, LGBTfobia, misoginia, capacitismo, xenofobia, intolerância religiosa, assédio, ameaça, discurso de ódio e violência contra qualquer pessoa. O posicionamento contra práticas opressivas não autoriza violência retaliatória.

## Critério para anexação ao projeto original

Este arquivo é um anexo de planejamento. Ele não substitui a comparação com o projeto original, não autoriza migrações e não deve ser interpretado como confirmação de que o provedor de e-mail, o banco compartilhado, a autenticação publicada, o WebDev ou o QA físico já estão disponíveis.
