# Matriz de responsabilidades do lançamento

Os nomes dos responsáveis ainda precisam ser preenchidos pelo proprietário do projeto. Nenhuma tarefa deve ser marcada como aprovada sem responsável e evidência.

| Frente | Responsável | Dependência | Evidência mínima | Estado |
|---|---|---|---|---|
| Produto e escopo do beta | A definir | Decisão do proprietário | Escopo aprovado e versionado | Preparado |
| Engenharia | A definir | Acesso ao repositório | Checks, testes e diff revisados | Preparado |
| Banco e migrations | A definir | MySQL de desenvolvimento/homologação, backup e autorização | Relatório de migration e rollback | Bloqueado por infraestrutura |
| Storage e uploads | A definir | Storage privado e credenciais de ambiente | Teste de upload, retirada e limpeza | Bloqueado por infraestrutura |
| OAuth e Android | A definir | Domínios, callback e aparelho físico | Evidência de login e deep link | Bloqueado por QA físico |
| Privacidade | A definir | Texto aprovado e canal de atendimento | Política, Termos e fluxo de solicitação | Pendente |
| Conteúdo e moderação | A definir | Política de conteúdo e fila operacional | Denúncia, decisão e retirada testadas | Parcial |
| Suporte | A definir | E-mail ou canal oficial | Canal publicado e prazo de resposta | Pendente |
| Release e rollback | A definir | Ambiente de homologação | Registro de versão e smoke test | Preparado |

## Regras de aprovação

A pessoa responsável pela frente registra a evidência. A aprovação técnica deve ser feita por alguém diferente quando a mudança envolver banco, autenticação, privacidade ou publicação.

Migrations no banco compartilhado, publicação na Google Play, alterações de produção e envio ao GitHub continuam dependendo de autorização específica quando aplicável.
