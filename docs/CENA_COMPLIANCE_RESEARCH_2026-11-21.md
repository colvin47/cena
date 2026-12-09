# Referências de conformidade do CENA — 21/11/2026

## Decisões aplicadas

- O CENA deve tratar a idade como requisito de acesso, mas a data de nascimento não deve aparecer em perfis públicos.
- A data exata deve ser usada apenas para calcular maioridade e ficar restrita ao próprio fluxo de conformidade.
- A camada de idade deve minimizar dados e não coletar biometria/documento nesta fase.
- O e-mail retornado pelo provedor OAuth deve ser tratado como atributo da identidade autenticada; isso não substitui uma confirmação independente por link se o produto precisar comprovar posse do endereço.
- Tokens de confirmação futuros devem ser aleatórios, de uso único, com expiração, limitação de tentativas e sem serem registrados em logs.

## Fontes

[1]: https://www.gov.br/anpd/pt-br/centrais-de-conteudo/documentos-tecnicos-orientativos/radar-tecnologico-5-mecanismos-de-afericao-de-idade.pdf/@@display-file/file "ANPD — Radar tecnológico: mecanismos de aferição de idade"

[2]: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm "Planalto — Lei Geral de Proteção de Dados Pessoais, artigo 14"

[3]: https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html "OWASP — Email Validation and Verification Cheat Sheet"

[4]: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html "OWASP — Authentication Cheat Sheet"

## Observações

A ANPD destaca proteção da privacidade, minimização, proporcionalidade e mecanismos que atestem apenas o atributo necessário, como “18+”, sem revelar a data de nascimento. Também registra que dados obtidos para aferição etária não devem ser reutilizados para outras finalidades.

A LGPD, no artigo 14, exige que o tratamento de dados de crianças e adolescentes observe o melhor interesse e que a participação não seja condicionada a dados além do estritamente necessário. A arquitetura do CENA deve ser revisada por assessoria jurídica antes do lançamento público.

A OWASP recomenda que a confirmação de posse de e-mail use token criptograficamente aleatório, de uso único e com prazo; também recomenda respostas anti-enumeração, limitação de tentativas, não registrar tokens e não tratar e-mail como fator forte isolado.
