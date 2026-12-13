# CENA Mobile

App Expo Router / React Native para descobrir e ouvir música independente e consultar eventos. O código mobile em `mobile/` é separado do bundle publicado do Web.

## Estado em 04/12/2026

A fonte inclui uma aba Conta com cadastro/login nativo para conta compartilhada de artista/banda, recuperação de senha por chave, logout, gravação segura de token via SecureStore e opção de lembrar somente o e-mail. Inclui formulário privado de ouvinte, Estúdio do artista, ficha com status de completude, agenda, publicação de faixas por link ou upload validado e retirada de faixa/cancelamento de evento.

O servidor local nesta fonte contém endpoints complementares e foi alterado para aceitar token Bearer de banda. Os perfis EAS usam a mesma origem canônica do site (`https://cenaweb-yk7wg6ps.manus.space`) por meio de `EXPO_PUBLIC_CENA_API_BASE_URL`, evitando que o Android consulte outra base. O acesso autenticado e o OAuth nativo ainda precisam de validação ponta a ponta.

TypeScript Web/Mobile, 84 testes não integrados, build Web e export Metro Android passaram. A suíte completa não conseguiu conectar ao MySQL para o teste de integração (`ETIMEDOUT`); não houve gravação no banco compartilhado. Isso não substitui teste de login/upload em aparelho. O export Metro não é APK/AAB. Não foi feita publicação nem build instalável.

## Configurar e executar

Requer Node.js 22 e pnpm 10.18.0.

```bash
cp .env.example .env
# Mantenha EXPO_PUBLIC_CENA_API_BASE_URL igual à origem canônica do site/API.
pnpm install --frozen-lockfile
pnpm check
pnpm start
```

A variável `EXPO_PUBLIC_CENA_API_BASE_URL` deve conter somente a origem HTTPS, sem caminho ou credenciais. Nunca coloque tokens ou segredos em variáveis `EXPO_PUBLIC_*`. Antes de publicar outra origem, valide `/api/health` e `scene.discovery` nessa mesma origem. O Preview Web não persiste sessão nativa; login e SecureStore destinam-se a Android/iOS.

Ingressos, apoio e merchandise são links externos. O CENA não processa pagamentos nem reserva ingressos. Pix/Apoia.se/vaquinha permanecem inativos enquanto não houver destinos reais fornecidos e configurados.

## Build Android

O diretório contém código-fonte Expo, não APK/AAB assinado, credenciais ou projeto EAS configurado. Depois de importar/configurar o projeto Mobile, publicar e validar a API, gerar APK (uso pessoal) ou AAB (Google Play) pela ação de build no Dashboard e instalar/testar em aparelho. `expo export --platform android` é apenas export de bundle Metro; não é um instalador.

## Uploads e recuperação de rascunhos (MVP, sem publicação)

O Estúdio mobile salva os campos do rascunho e referências dos arquivos selecionados no AsyncStorage do aparelho. O envio usa progresso percentual, timeout e até três tentativas; a chave idempotente persiste entre tentativas para evitar duplicação no storage. O cache de documentos do Android pode ser limpo pelo sistema: se isso acontecer, selecione o arquivo novamente. Não há upload em segundo plano nem garantia de recuperação após limpeza de cache/desinstalação. No Web, o upload usa XHR para exibir percentual e repete falhas transitórias; o navegador mantém os campos textuais, mas arquivos binários selecionados podem precisar ser escolhidos novamente após recarregar a página.

## Autenticação: estado e matriz de validação manual

Os fluxos implementados incluem OAuth de ouvinte por ticket de uso único, sessão separada para ouvinte e artista, armazenamento seguro de token nativo, logout e recuperação de senha. Não foi possível validar o fluxo com provedor OAuth real ou conta de produção nesta sessão. Antes de uma publicação, testar em aparelho Android: (1) login OAuth concluído, cancelado e retorno malformado; (2) resgate repetido/expirado do ticket; (3) login e logout de artista, confirmando que o token sai do SecureStore; (4) sessão expirada/401, confirmando retorno ao login e preservação do rascunho; (5) logout de ouvinte sem encerrar a sessão artística; (6) reset de senha, uso único da chave e invalidação das sessões anteriores; (7) inicialização sem rede e nova tentativa.

Confirmação de endereço de e-mail e verificação confiável de maioridade não foram localizadas nos fluxos examinados e não devem ser tratadas como implementadas ou testadas. Não aceitar uma caixa de seleção ou data de nascimento autodeclarada como verificação. Caso esses requisitos sejam necessários, devem ser desenhados e implementados no servidor com fornecedor/fluxo apropriado antes da publicação; não foram inventados neste MVP.

## Biblioteca do Android: decisão do item 12

A biblioteca do aplicativo Android permanece local e privada no aparelho, persistida por AsyncStorage; não sincroniza favoritos com a conta ou com outros dispositivos e não envia essa lista ao servidor. Essa é uma decisão intencional para o MVP, que reduz coleta e exposição de dados de escuta e evita conflito de sincronização. O estado vazio/erro não deve sobrescrever dados locais que não puderam ser lidos. Sincronização entre dispositivos fica fora do escopo até haver consentimento explícito, política de retenção e comportamento de conflito definidos.

## Validação desta rodada

Não houve publicação, deploy, chamada de produção ou teste OAuth real. A checagem TypeScript mobile não foi executada: o pnpm offline não encontrou o pacote do gerenciador `pnpm@10.18.0` no store local, e a instalação online não foi tentada nesta rodada. Os testes da aplicação e a verificação em aparelho continuam pendentes. Portanto, os recursos descritos são mudanças de código ainda não validadas por build.
