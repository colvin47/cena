# Escopo do beta fechado do CENA

## Objetivo

O primeiro lançamento será um beta fechado para convidados. O objetivo é validar os fluxos essenciais com um grupo pequeno antes do beta público controlado.

## Funcionalidades incluídas

- Login inicial com Manus OAuth.
- Validação de maioridade e uso exclusivo por pessoas com 18 anos ou mais.
- Descoberta de faixas, artistas e eventos por cidade.
- Player com fila, pausa, avanço, retorno e salvamento de faixas.
- Biblioteca sincronizada entre Web e Android, com cache local e fila offline.
- Histórico privado com consulta, exclusão e controle local de personalização.
- Agenda cultural com interesse em eventos e informações de acessibilidade.
- Perfis públicos de artistas, bandas, coletivos e outros tipos cadastrados.
- Upload de áudio e capa com declaração de direitos e revisão antes da publicação pública.
- Centro do Criador com catálogo, eventos e métricas agregadas.
- Denúncias, moderação inicial e retirada lógica de conteúdo.
- Notificações apenas dentro do site e do aplicativo.

## Funcionalidades fora do beta inicial

- Checkout, pagamentos, reservas e venda de ingressos ou merchandise dentro do CENA.
- Notificações push, SMS ou e-mail de relacionamento.
- Login local com e-mail e senha, salvo decisão posterior documentada.
- Múltiplos perfis por conta com convites e papéis avançados, até a camada de schema ser aplicada e validada.
- Exportação automática de métricas para artistas.
- Qualquer exposição de nome, e-mail ou identificador individual de ouvinte.

## Critérios de entrada

O beta só começa depois de os gates definidos em `docs/compliance/gates-beta.md` estarem aprovados. Cada gate precisa de evidência registrada e de um responsável definido.

## Dados de teste

Desenvolvimento e homologação devem usar contas, faixas, eventos e uploads de teste. Dados reais de ouvintes não entram nesses ambientes.

## Rollback

Toda publicação precisa registrar versão, horário, responsável, alterações, smoke test e procedimento de retorno à última versão aprovada. A publicação deve ser interrompida quando o smoke test falhar.
