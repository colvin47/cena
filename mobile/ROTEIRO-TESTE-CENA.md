# Roteiro de teste do CENA

O CENA é uma plataforma para descobrir música independente, acompanhar eventos, salvar faixas e apresentar o trabalho de artistas e coletivos.

## Antes de começar

1. Instale o APK do CENA no Android.
2. Abra o aplicativo e aguarde a tela **Descobrir**.
3. O acesso ao catálogo público não exige cadastro.
4. Use uma conexão estável para carregar faixas, perfis e eventos.

## 1. Conhecer a tela inicial

Na tela **Descobrir**, confira:

- identidade visual, título e textos do CENA;
- bloco **Acesso rápido para teste**;
- atalhos para **Agenda**, **Salvos**, **Conta** e **Descobrir**;
- campo opcional de cidade;
- botão de localização atual;
- campo de busca;
- filtros por gênero;
- faixas, artistas e próximos encontros retornados pelo catálogo.

Toque em **Descobrir** no bloco de teste para limpar filtros e recarregar a amostra do catálogo.

## 2. Testar a Agenda

1. Toque em **Agenda** no topo ou no atalho da tela inicial.
2. Verifique se os eventos aparecem com data, local, cidade e artista.
3. Toque em um evento publicado para abrir os detalhes.
4. Confira informações de acessibilidade, classificação, espaço seguro e ingresso quando existirem.
5. Use o botão de voltar para retornar à agenda.

A compra de ingresso, quando houver link, é feita fora do CENA.

## 3. Testar uma faixa e o player

1. Volte para **Descobrir**.
2. Pesquise por uma faixa, artista ou gênero.
3. Toque no botão de reprodução de uma faixa.
4. Confira se o player persistente aparece na tela.
5. Teste pausar, continuar, faixa anterior, próxima faixa e avanço na linha de progresso.
6. Toque no nome da faixa no player para abrir os detalhes.

## 4. Testar a Biblioteca

1. Abra **Salvos** no topo.
2. Volte para uma faixa em **Descobrir**.
3. Toque no ícone de salvar da faixa.
4. Retorne a **Salvos** e verifique se a faixa aparece.
5. Toque na faixa salva para reproduzi-la.
6. Remova o salvamento e confirme que ela deixa de aparecer.

Sem login, os salvos ficam no aparelho. Com uma conta conectada, o CENA tenta sincronizar a biblioteca privada.

## 5. Testar a Conta de ouvinte

1. Abra **Conta**.
2. Teste o botão de conexão da conta pessoal de ouvinte.
3. Se a autorização abrir no navegador, conclua o login e retorne ao app.
4. Preencha nome, cidade e interesses.
5. Salve o perfil privado.
6. Confirme que os dados privados não aparecem em um perfil público.
7. Desconecte a sessão e confirme a mensagem.

Não use uma senha real compartilhada com outras pessoas durante o teste.

## 6. Testar a conta de artista

1. Em **Conta**, escolha criar ou acessar uma conta de artista/banda.
2. Complete a ficha pública no **Estúdio artístico**.
3. Adicione nome do projeto, cidade, descrição, gênero e imagem quando disponíveis.
4. Cadastre uma faixa e acompanhe o progresso do upload.
5. Publique ou edite a faixa conforme as opções apresentadas.
6. Cadastre um evento na agenda.
7. Abra o perfil público e confira se as informações aparecem para o público.

Use arquivos de teste e dados autorizados pelo artista. Não exclua conta ou conteúdo real durante a validação.

## 7. Testar navegação e comportamento no celular

- Toque na barra de acesso rápido no topo em cada tela.
- Confirme que a barra não fica sobreposta pelos atalhos de navegação do Android.
- Gire ou redimensione a tela, se o aparelho permitir, e confira se os textos continuam legíveis.
- Abra e feche o teclado nos campos de busca e login.
- Volte de uma página de detalhe usando o botão do app e o botão do Android.
- Feche e reabra o app para verificar se a biblioteca local continua disponível.

## 8. Como relatar um problema

Envie:

- tela em que o problema aconteceu;
- passo a passo até o erro;
- mensagem exibida;
- modelo e versão do Android;
- se estava conectado ao Wi-Fi ou à rede móvel;
- captura de tela ou gravação, quando possível.

Não envie senhas, chaves de recuperação, tokens ou dados privados de ouvintes.

## O que está sendo validado

O app mobile usa a mesma API pública do CENA para catálogo, perfis, agenda, autenticação, biblioteca, uploads e player. O site continua disponível em https://cenaweb-yk7wg6ps.manus.space.
