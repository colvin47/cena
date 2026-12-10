# Conta, login, biblioteca e experiência do CENA

O CENA já possui uma base funcional de contas para ouvintes e artistas, com autenticação por OAuth, validação para maiores de 18 anos, biblioteca persistente no servidor e métricas agregadas para criadores. A principal lacuna não é a existência de dados, mas a forma como a experiência os apresenta: hoje o usuário pode entender que criou apenas um perfil, enquanto o produto precisa deixar claro que existe uma conta única, um papel de uso e, para artistas, um perfil público separado.

## Como a criação de conta funciona hoje

No site, o usuário toca em **Entrar na Cena**. O modal apresenta as opções **Ouvinte** e **Artista / banda**, mas a autenticação efetiva acontece pelo botão **Continuar com Manus**. O primeiro login cria ou atualiza automaticamente a conta do CENA a partir da identidade OAuth. O CENA não mantém uma senha própria para essa conta.

No Android, o fluxo abre o navegador do sistema para a autenticação OAuth. Depois da autorização, o navegador retorna ao app por meio do endereço `cena://oauth/callback`. O app troca o ticket temporário por uma sessão Bearer e armazena o token no SecureStore do dispositivo. O usuário não precisa digitar uma senha criada dentro do CENA.

Depois do primeiro acesso, o servidor exige um e-mail disponível e verificado pelo provedor de identidade, além de uma data de nascimento válida que confirme idade mínima de 18 anos. A data de nascimento é usada para conformidade e não aparece no perfil público. As operações autenticadas ficam bloqueadas até que essa etapa seja concluída.

O usuário pode escolher o papel de ouvinte ou artista e pode alterar esse papel depois. O papel não deve ser tratado como duas contas separadas. A melhor interpretação do modelo atual é:

- **Conta:** identidade autenticada, e-mail, conformidade e sessão.
- **Papel:** forma principal de uso, como ouvinte ou artista.
- **Perfil público:** informações que podem ser exibidas a outras pessoas. Um artista possui um perfil público de divulgação separado dos dados privados da conta.

Para o ouvinte, o onboarding pode incluir cidade, gêneros favoritos e preferências. Para o artista, o Centro do Criador permite configurar perfil, catálogo, eventos, links externos, merchandise informativo, apoio por Pix ou outro link externo e métricas agregadas.

## Existe senha, recuperação de senha e confirmação independente de e-mail?

Atualmente, não existe uma senha própria do CENA. Se o provedor de identidade usar senha, essa senha pertence ao provedor, não ao CENA. Por isso, também não existe uma tela de “esqueci minha senha CENA” nem uma troca de senha administrada pelo CENA.

O CENA exige um e-mail disponibilizado e verificado pelo OAuth. Ainda não há uma confirmação independente por link enviada diretamente pelo CENA, porque esse fluxo depende de um provedor transacional de e-mail. Essa distinção deve aparecer no texto da interface para evitar que o usuário procure uma senha que o produto não oferece.

A decisão mais segura para a evolução é não armazenar senhas próprias enquanto o produto ainda pode usar identidade federada. Como alternativas futuras, o CENA pode adicionar login por link mágico e passkeys. Essas opções devem vincular-se à mesma identidade de usuário, sem criar contas duplicadas.

## O que fica salvo na conta

A conta autenticada pode manter dados de uso e preferências no backend. O modelo já contempla músicas reproduzidas, eventos de interesse, faixas salvas, artistas seguidos e playlists. Também pode guardar cidade, gêneros favoritos, preferências de notificação e configurações do perfil.

A reprodução é registrada quando a escuta supera um limiar de qualidade: depois de 30 segundos, ao atingir 50% da faixa ou ao terminar a faixa, uma vez por sessão. Esse mecanismo evita contar cada toque acidental como uma escuta válida e oferece uma base mais justa para métricas de artistas.

O backend também possui uma consulta protegida de biblioteca que retorna identificadores de artistas seguidos, eventos de interesse, playlists, faixas salvas e reproduções recentes. Portanto, a conta tem persistência real para esse histórico. A experiência visual ainda não expõe tudo isso de forma tão clara quanto uma aba de “Ouvidas recentemente” e “Mais ouvidas”.

No Android, a biblioteca ainda é apresentada em algumas telas como local e privada. Isso cria uma diferença importante: parte dos dados está associada à conta no servidor, mas o usuário pode perceber que a biblioteca do app é independente da biblioteca do site. O objetivo deve ser uma biblioteca sincronizada, com cache local para uso rápido e backend como fonte da verdade para os itens autenticados.

## O que o ouvinte consegue fazer

Hoje, o ouvinte pode configurar cidade e gêneros, seguir artistas, salvar faixas, criar playlists, demonstrar interesse em eventos, receber notificações e consultar itens de biblioteca. O player do Android registra escutas segundo o limiar descrito acima.

A conta já tem os elementos necessários para oferecer histórico de escuta, mas a interface ainda precisa transformar esses dados em uma experiência explícita. O produto deveria mostrar, em uma área própria, **Ouvidas recentemente**, **Mais ouvidas**, **Salvas**, **Playlists** e **Eventos de interesse**. O histórico deveria ser privado por padrão.

A prevalência das músicas ouvidas deve servir primeiro ao próprio ouvinte, para retomada e descoberta. Ela também pode alimentar recomendações regionais, desde que o usuário consiga controlar a personalização e entender por que uma faixa ou evento foi recomendado. O CENA deve evitar transformar histórico individual em exposição pública automática.

## O que o artista consegue ver

O Centro do Criador foi estruturado para mostrar catálogo, faixas, discografia, eventos, merchandise informativo, links externos, apoio direto e métricas agregadas. O artista pode receber informações como reproduções, ouvintes únicos, seguidores, interesse em eventos e cidades, conforme a disponibilidade e as regras de agregação.

O artista não deve receber nomes, e-mails ou identificadores individuais de ouvintes. Cidades de ouvintes só devem ser exibidas quando houver um grupo agregado mínimo, como a regra atual de pelo menos cinco ouvintes. A mesma proteção deve valer para eventos de interesse: o criador pode ver a quantidade de pessoas interessadas e tendências agregadas, mas não uma lista nominal de participantes sem consentimento explícito.

O artista precisa de uma explicação visível para cada métrica. A tela deve dizer o período, o que conta como escuta, como sessões duplicadas são deduplicadas e por que alguns recortes de cidade ou público não aparecem. Isso melhora a confiança e reduz a pressão para inflar reproduções.

## O que já existe e o que ainda falta

Já existe autenticação OAuth no site e no Android, sessão persistente no app, conformidade 18+, escolha de papel, perfis de ouvinte e artista, catálogo, eventos, biblioteca protegida, reprodução registrada, interesse em eventos, faixas salvas, playlists e métricas agregadas.

Ainda faltam uma explicação mais direta de que não existe senha CENA, uma recuperação específica de credenciais do provedor, confirmação independente de e-mail por link, uma tela visual completa de histórico, controles concentrados de privacidade e atividade e uma sincronização percebida como única entre site e Android.

Também falta transformar o fluxo de exclusão em uma experiência clara. A exclusão lógica deve ocultar o perfil público e preservar os registros necessários para integridade histórica e métricas agregadas. A interface deve explicar o que será ocultado, o que será mantido de forma anonimizada e como o usuário pode cancelar ou solicitar suporte antes da confirmação.

## Comparação com plataformas de referência

O Spotify oferece uma referência forte para a experiência de histórico e descoberta. A plataforma pode exibir artistas ouvidos recentemente no perfil, com controles de privacidade, e mantém recursos analíticos para artistas sobre streams, saves, audiência, playlists, segmentos de ouvintes e principais cidades [1] [2]. O CENA não precisa copiar a escala nem a lógica de recomendação do Spotify, mas precisa alcançar a mesma clareza para histórico, retomada e controle de privacidade.

O SoundCloud é uma referência para a relação entre publicação independente e dados de audiência. Seus Insights apresentam plays, likes, comentários, reposts, downloads, períodos, cidades, fontes e, em recursos avançados, fãs mais dedicados [3]. O CENA pode adotar a ideia de fontes e períodos, mas deve preservar uma regra mais forte de anonimização e manter o foco em cena local, eventos e apoio direto.

O Bandcamp se diferencia pela relação direta entre artista e fã, pelas ferramentas de comunicação, coleções, listening parties, dados de vendas e dashboard do artista [4] [5]. O CENA se aproxima dessa proposta quando oferece links de apoio, Pix, agenda, catálogo e divulgação independente. Como o CENA não processa checkout, pagamentos ou reservas, os links externos devem ser apresentados com clareza, sem sugerir que a compra acontece dentro da plataforma.

O posicionamento do CENA pode ser melhor que uma simples cópia de streaming se combinar descoberta regional, agenda cultural, catálogo independente e apoio direto sem expor o público individual. Spotify é a referência para retomada e recomendação. SoundCloud é a referência para publicação e insights. Bandcamp é a referência para vínculo direto entre criador e público.

## Experiência recomendada para o CENA

O onboarding deve começar com duas trilhas explícitas: **Quero ouvir e descobrir** e **Quero publicar e divulgar**. A escolha inicial não cria duas contas. Ela apenas prepara a tela inicial, as permissões e os próximos passos adequados a cada objetivo.

Depois do OAuth e da confirmação 18+, o usuário deve ver um progresso curto da conta. Para o ouvinte, isso pode levar à escolha de cidade, gêneros e primeiros artistas. Para o artista, deve levar à criação do perfil público, primeira faixa, primeira capa, discografia e primeiro evento. Cada trilha deve entregar valor rápido antes de pedir configurações secundárias.

A conta deve ter uma tela **Privacidade e atividade**. Nela, o usuário controla histórico de escuta, recomendações baseadas em atividade, artistas recentes, notificações e visibilidade de eventuais compartilhamentos. O padrão deve ser histórico privado. Qualquer compartilhamento público precisa ser uma escolha separada e reversível.

A biblioteca deve ser uma área persistente do app e do site. Ela precisa sincronizar faixas salvas, playlists, artistas seguidos, histórico recente e eventos de interesse. O app pode manter cache local para funcionar com rapidez, mas a conta autenticada deve sincronizar as alterações e resolver conflitos de forma previsível.

A agenda deve aceitar filtros por cidade, município, data, gênero e distância. Eventos interessados precisam gerar lembretes configuráveis, sem transformar o interesse em confirmação de presença. O criador deve ver a quantidade agregada de interessados e tendências, nunca a identidade individual por padrão.

O Centro do Criador deve organizar catálogo por single, EP, álbum, demo e outros formatos. Cada lançamento precisa ter capa própria, faixas ordenadas, metadados editáveis, créditos, letras quando disponíveis, visibilidade e retirada. A discografia pública deve mostrar a relação entre lançamento e faixas, em vez de exibir tudo como singles soltos.

As métricas do artista devem incluir período comparável, reproduções qualificadas, ouvintes únicos, seguidores, salvamentos, eventos interessados, cidades agregadas e fontes quando houver dados suficientes. O painel também deve permitir exportar dados agregados e explicar os critérios de contagem.

## Prioridade técnica recomendada

A primeira prioridade é alinhar o contrato de produto: conta única, papel, perfil público, histórico privado e biblioteca sincronizada. A segunda é corrigir a diferença entre a biblioteca local percebida no Android e a biblioteca autenticada do backend. A terceira é entregar as telas de histórico, privacidade e atividade nos dois clientes.

Em paralelo, o fluxo de autenticação precisa informar claramente que o login ocorre por Manus OAuth e que o CENA não guarda senha própria. A verificação independente de e-mail pode ser adicionada quando houver provedor transacional. Magic link e passkey devem ser avaliados depois, com vinculação à identidade existente.

Antes de declarar o Android concluído, ainda é necessário concluir a build EAS, obter status `Succeeded`, instalar o APK e realizar QA físico. A migração preparada no repositório não deve ser aplicada ao banco compartilhado sem autorização específica. A próxima validação operacional também deve corrigir o erro conhecido de `scene.discovery` no deployment público e unificar a origem da API usada pelo Android.

## References

[1]: https://support.spotify.com/us/article/recently-played-artists/ "Spotify: artistas ouvidos recentemente"
[2]: https://artists.spotify.com/en/analytics "Spotify for Artists: analytics"
[3]: https://help.soundcloud.com/hc/en-us/articles/115003564988-Insights-on-SoundCloud "SoundCloud: Insights"
[4]: https://bandcamp.com/artists "Bandcamp: ferramentas para artistas"
[5]: https://blog.bandcamp.com/2020/05/12/the-new-artist-dashboard/ "Bandcamp: novo dashboard de artista"
