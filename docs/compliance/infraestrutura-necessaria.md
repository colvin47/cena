# Infraestrutura necessária para o beta

O código não contém valores de produção. A configuração abaixo precisa ser criada no provedor autorizado antes do beta.

## Backend

- `DATABASE_URL`: conexão somente do backend para o banco do ambiente.
- `MANUS_PROJECT_ID`: projeto OAuth do ambiente.
- `MANUS_JWT_SECRET`: segredo de sessão armazenado no gerenciador de segredos.
- `MANUS_OAUTH_API_URL`: origem do serviço OAuth.
- `MANUS_API_URL` e `MANUS_API_KEY`: somente quando o runtime do projeto exigir a integração de plataforma.
- `CENA_PUBLIC_BASE_URL`: origem HTTPS oficial do site. Não usar fallback de deployment antigo.
- `CENA_MOBILE_APP_CALLBACK_URIS`: lista autorizada de callbacks Android, começando por `cena://oauth/callback`.
- Credenciais do storage privado, quando o provedor não as injeta pelo runtime.

## Android

`EXPO_PUBLIC_CENA_API_BASE_URL` deve receber somente a origem HTTPS pública da API. Não deve conter usuário, senha, token, caminho de storage privado ou chave de backend.

## Ambientes

Desenvolvimento, homologação e produção precisam de bancos, storage, OAuth e segredos separados. `TEST_DATABASE_URL` deve apontar para um MySQL isolado e nunca para o banco usado pela aplicação.

## Estado verificado nesta execução

O ambiente atual não possui `DATABASE_URL`, `TEST_DATABASE_URL`, `MANUS_OAUTH_API_URL`, `MANUS_PROJECT_ID` ou credenciais de storage. Por isso, migrations, testes MySQL, backup, restore, OAuth ponta a ponta e upload real não foram executados.

## Evidências necessárias

A operação deve guardar o identificador do ambiente, origem HTTPS, callback cadastrado, data de rotação dos segredos, resultado do backup/restore, teste de upload privado e smoke test do OAuth. Valores secretos não entram na evidência.
