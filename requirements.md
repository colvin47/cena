# Requisitos do produto CENA

## Objetivo
Oferecer uma experiência web responsiva para descobrir eventos, artistas, cenas culturais e espaços locais no Brasil.

## Escopo funcional
- Descoberta por cidade, categoria, termo e data.
- Agenda com listagem, detalhes, horários, locais e informações relevantes.
- Visualização geográfica de eventos e espaços culturais quando o recurso estiver disponível.
- Perfis de artistas, bandas e coletivos com biografia, links, agenda e conteúdo relacionado.
- Páginas e conteúdo de cenas culturais locais.
- Recursos de comunidade, acompanhamento e participação.
- Interface confortável em desktop e dispositivos móveis.
- Integração web com a API Express/tRPC existente e banco Drizzle/MySQL quando configurados.

## Restrições conhecidas
- QA offline não comprova SMTP, storage remoto, login OAuth, banco publicado ou reprodução em produção.
- Uploads e mídia devem respeitar autenticação, propriedade, visibilidade e limites de bytes antes de beta aberta.
- A busca deve manter limite de texto e contrato de campos coerente entre interface, seed e servidor.
- Não prometer no frontend fluxos de e-mail, OAuth Android ou storage que ainda não estejam configurados.

## Critérios de validação
- `pnpm check` sem erros TypeScript.
- `pnpm build` concluído.
- `pnpm test` concluído quando dependências e ambiente permitirem.
- `/api/health` e `/manus-routes.json` respondem corretamente no Preview.
- O site abre em rota pública e permanece responsivo sem exigir login para descoberta.
