# Plano de ações para conformidade do CENA

Este plano transforma as pendências identificadas em ações executáveis para o site, backend e app Android. A ordem evita publicar o produto antes de resolver autenticação, privacidade, segurança, direitos autorais, produção e QA físico.

## Fase 0 — Congelar o escopo e preparar o lançamento

1. Definir o primeiro lançamento como **beta fechado para convidados**.
2. Registrar a lista de funcionalidades permitidas no beta.
3. Registrar explicitamente o que ficará fora do beta, como checkout, pagamentos, reservas e notificações externas.
4. Definir o responsável técnico, responsável por conteúdo, responsável por privacidade e canal de suporte.
5. Criar um quadro de acompanhamento com tarefa, responsável, dependência, evidência e status.
6. Criar ambientes separados para desenvolvimento, homologação e produção.
7. Proibir uso de dados reais de ouvintes em desenvolvimento e testes.
8. Definir um procedimento de rollback para cada publicação.

**Conclusão da fase:** existe uma versão de escopo aprovada e nenhum recurso de produção depende de decisões improvisadas.

## Fase 1 — Configurar produção com segurança

1. Escolher e registrar o provedor MySQL oficial.
2. Criar banco separado para desenvolvimento, homologação e produção.
3. Configurar `DATABASE_URL` como segredo somente no backend.
4. Nunca colocar `DATABASE_URL` no GitHub, no site compilado ou no app Android.
5. Configurar storage privado para áudio, capas e arquivos enviados.
6. Criar URLs públicas somente para conteúdo que realmente for público.
7. Configurar domínio HTTPS oficial do site.
8. Configurar a origem HTTPS oficial da API usada pelo Android.
9. Configurar Manus OAuth com os domínios e callbacks de produção.
10. Registrar o deep link Android de OAuth e validar o retorno `cena://oauth/callback`.
11. Configurar segredos separados para OAuth, sessão, storage e e-mail.
12. Ativar logs sem senha, token, e-mail completo ou URL privada de storage.
13. Configurar monitoramento de erros, disponibilidade da API e falhas de upload.
14. Configurar backup automático do banco.
15. Testar restauração de backup em ambiente separado.
16. Documentar quem pode acessar cada segredo.
17. Rotacionar credenciais de teste antes do beta.

**Conclusão da fase:** site, API, banco, storage e OAuth funcionam em ambientes separados, com segredos fora do código e restauração testada.

## Fase 2 — Validar schema e aplicar migrations com controle

1. Comparar o schema Drizzle com o schema real de homologação.
2. Revisar as migrations `0018` e `0019`.
3. Confirmar que a migration `0019_local_auth_credentials.sql` cria apenas as estruturas previstas para login local.
4. Fazer backup antes de qualquer aplicação.
5. Aplicar migrations primeiro em desenvolvimento.
6. Rodar testes contra banco MySQL real em ambiente isolado.
7. Aplicar em homologação após aprovação técnica.
8. Executar smoke tests de login, biblioteca, histórico, eventos e catálogo.
9. Registrar o resultado e o tempo da migration.
10. Aplicar no banco compartilhado somente com autorização específica.
11. Não usar `db:push` para contornar o journal.
12. Atualizar o handoff com migration aplicada, ambiente e rollback disponível.

**Conclusão da fase:** o banco está compatível com o código e existe rollback ou procedimento de recuperação conhecido.

## Fase 3 — Concluir autenticação

1. Ativar cadastro local com e-mail, senha e data de nascimento.
2. Validar a maioridade no servidor.
3. Usar Argon2id para armazenar somente o hash da senha.
4. Normalizar e-mails e impedir duplicidade de identidade.
5. Enviar confirmação por link usando provedor transacional.
6. Impedir operações protegidas antes da confirmação de e-mail e da conformidade 18+.
7. Implementar login com e-mail e senha.
8. Implementar logout da sessão atual.
9. Implementar encerramento de uma sessão específica.
10. Implementar encerramento de todas as outras sessões.
11. Implementar recuperação de senha com token de uso único e expiração curta.
12. Implementar alteração de senha dentro da conta.
13. Revogar sessões após recuperação ou troca de senha, conforme a política definida.
14. Manter Manus OAuth como método de acesso alternativo.
15. Permitir vincular login local a uma conta OAuth existente após confirmação.
16. Impedir criação automática de conta duplicada quando houver o mesmo e-mail.
17. Criar mensagens que não revelem se um e-mail está cadastrado.
18. Adicionar limite de tentativas por IP, e-mail e dispositivo.
19. Adicionar atraso progressivo e bloqueio temporário contra brute force.
20. Adicionar proteção CSRF aos fluxos web baseados em cookie.
21. Usar cookies `HttpOnly`, `Secure` e `SameSite` adequado.
22. Armazenar tokens Android apenas no SecureStore.
23. Nunca colocar senha ou token em URL, log, analytics ou deep link.
24. Cobrir cadastro, login, logout, recuperação, expiração e revogação com testes unitários e de integração.

**Conclusão da fase:** um usuário consegue criar, confirmar, acessar, recuperar e encerrar sua conta no site e no Android sem perder biblioteca, histórico ou perfil.

## Fase 4 — Fechar privacidade e LGPD

1. Publicar Política de Privacidade em português claro.
2. Publicar Termos de Uso.
3. Publicar regra de uso exclusivo para maiores de 18 anos.
4. Publicar política de conteúdo, direitos autorais e denúncias.
5. Informar quais dados são coletados no cadastro, reprodução, biblioteca e eventos.
6. Explicar a finalidade de cada dado.
7. Explicar prazo de retenção ou critério de descarte.
8. Informar que data de nascimento não aparece publicamente.
9. Informar que artistas recebem somente métricas agregadas.
10. Informar o limiar de cidade e público para evitar identificação individual.
11. Criar tela de preferências de privacidade e atividade.
12. Permitir pausar o uso do histórico em recomendações.
13. Permitir consultar o histórico privado.
14. Permitir apagar uma escuta ou o histórico inteiro.
15. Permitir corrigir dados da conta.
16. Permitir exportar os dados pessoais em formato utilizável.
17. Implementar exclusão lógica com confirmação e resumo dos efeitos.
18. Ocultar perfil e conteúdo público após exclusão.
19. Anonimizar dados históricos mantidos para métricas e integridade.
20. Criar canal para solicitações de privacidade.
21. Definir prazo interno para responder solicitações.
22. Registrar solicitações sem expor dados em logs comuns.

**Conclusão da fase:** o usuário entende o uso dos dados, controla histórico e personalização e consegue corrigir, exportar ou excluir a conta.

## Fase 5 — Direitos autorais e moderação

1. Exigir declaração de que o uploader tem direito de publicar o áudio, capa, letra e créditos.
2. Registrar a declaração com usuário, data e conteúdo publicado.
3. Criar botão de denúncia em faixa, perfil e evento.
4. Definir categorias de denúncia.
5. Criar fila privada de moderação.
6. Criar estados de denúncia: aberta, em análise, resolvida, rejeitada e escalada.
7. Permitir ocultar preventivamente conteúdo com risco alto, conforme política.
8. Enviar aviso ao responsável pelo conteúdo quando apropriado.
9. Permitir contestação ou resposta do responsável.
10. Registrar decisão, moderador, data e fundamento.
11. Criar procedimento para reincidência.
12. Implementar retirada lógica sem destruir imediatamente o histórico necessário.
13. Remover ou proteger arquivos de storage após retirada definitiva.
14. Testar autorização para impedir que outro usuário edite ou retire conteúdo.

**Conclusão da fase:** o CENA consegue receber, analisar, retirar e documentar denúncias sem expor dados privados.

## Fase 6 — Sincronização e experiência do produto

1. Definir o backend autenticado como fonte de verdade da biblioteca.
2. Sincronizar salvos, follows, playlists, histórico e eventos de interesse.
3. Manter cache local do Android sem criar um segundo banco de contas.
4. Implementar fila offline com retry e idempotência.
5. Resolver conflitos de alterações entre dispositivos.
6. Exibir estado de sincronização ao usuário.
7. Criar telas de ouvidas recentemente e mais ouvidas.
8. Criar controles para limpar histórico.
9. Criar calendário pessoal de eventos de interesse.
10. Separar interesse, lembrete e presença confirmada.
11. Criar preferências persistentes de notificação.
12. Permitir silenciar categorias ou artistas.
13. Mostrar recomendações regionais explicáveis.
14. Permitir desativar recomendações personalizadas.
15. Validar que o artista nunca recebe nome, e-mail ou identificador individual de ouvinte.

**Conclusão da fase:** site e Android mostram a mesma conta e os mesmos dados, mesmo quando o Android usa cache ou fica temporariamente offline.

## Fase 7 — Catálogo e Centro do Criador

1. Finalizar criação e edição de perfil público.
2. Definir tipos de criador: artista, banda, coletivo, selo, bar, zine, casa de show e divulgador.
3. Definir suporte a múltiplos perfis por conta ou registrar formalmente que o beta terá um perfil por conta.
4. Definir administradores e proprietário de cada perfil.
5. Finalizar upload com validação de formato, tamanho e duração.
6. Finalizar capa de faixa e capa de lançamento.
7. Criar entidade formal de lançamento quando necessário.
8. Suportar single, EP, álbum, demo, live, split e compilação.
9. Ordenar faixas dentro de cada lançamento.
10. Editar créditos, participantes, compositores e letras.
11. Permitir rascunho, não listado, público e retirado.
12. Retirar faixa e lançamento com confirmação.
13. Mostrar discografia pública organizada.
14. Permitir eventos, merchandise informativo e links externos.
15. Exibir Pix ou apoio externo sem processar pagamento no CENA.
16. Mostrar métricas com período e definição.
17. Mostrar plays qualificados, ouvintes únicos, seguidores, salvos e interesses agregados.
18. Mostrar cidades apenas quando o limiar mínimo for atingido.
19. Explicar deduplicação e limiar de escuta.
20. Implementar bloqueio básico contra inflação artificial de plays.
21. Validar as telas essenciais no Android.

**Conclusão da fase:** o artista consegue publicar e administrar sua discografia e agenda, e o público consegue entender o perfil sem confundir lançamento, single, evento ou link externo.

## Fase 8 — App Android e operação física

1. Configurar a origem HTTPS definitiva da API no build.
2. Confirmar que nenhuma credencial de backend entra no bundle.
3. Gerar build EAS de homologação.
4. Confirmar status `Succeeded`.
5. Instalar o APK em aparelho físico.
6. Testar primeiro login OAuth.
7. Testar retorno pelo deep link.
8. Testar login local quando ativado.
9. Testar SecureStore, logout e expiração de sessão.
10. Testar reprodução, fila, seek, anterior e próxima.
11. Testar tela bloqueada e retomada do áudio.
12. Testar histórico e limiar de escuta.
13. Testar biblioteca online e offline.
14. Testar upload, edição e retirada autorizada.
15. Testar agenda e notificações internas.
16. Testar rede lenta, perda de conexão e retry.
17. Testar Android em pelo menos um aparelho de tela pequena e um de tela maior.
18. Registrar vídeos ou evidências dos fluxos críticos.
19. Corrigir regressões antes do beta.
20. Repetir a validação no APK final.

**Conclusão da fase:** existe APK instalável com build EAS `Succeeded` e evidência de QA físico dos fluxos críticos.

## Fase 9 — Testes de lançamento

1. Rodar `pnpm check` na raiz.
2. Rodar `pnpm test` na raiz.
3. Rodar `pnpm build` na raiz.
4. Rodar `pnpm --dir mobile check`.
5. Rodar export Android.
6. Rodar testes de integração com MySQL isolado.
7. Rodar testes de storage isolado.
8. Rodar `git diff --check`.
9. Verificar que não existem `.env`, senhas, chaves ou tokens no commit.
10. Testar rotas públicas sem sessão.
11. Testar rotas protegidas sem sessão.
12. Testar autorização com usuário errado.
13. Testar rate limit.
14. Testar expiração e revogação de tokens.
15. Testar exclusão e anonimização.
16. Testar backup e restauração.
17. Executar smoke test após deploy em homologação.
18. Registrar falhas conhecidas e decisão de aceite.

## Fase 10 — Google Play e beta

1. Criar ou revisar conta de desenvolvedor Google Play.
2. Configurar nome, ícone, screenshots e descrição.
3. Definir classificação etária compatível com o produto 18+.
4. Preencher formulário de segurança de dados.
5. Informar coleta de e-mail, data de nascimento, reprodução, localização escolhida e dados de uso.
6. Informar que artistas recebem métricas agregadas.
7. Publicar URL de Política de Privacidade.
8. Publicar instruções de exclusão de conta.
9. Configurar e-mail oficial de suporte.
10. Criar faixa de teste interno.
11. Distribuir para poucos convidados.
12. Coletar erros e feedback sem coletar dados desnecessários.
13. Corrigir bloqueios de login, reprodução, upload e biblioteca.
14. Passar para beta fechado.
15. Monitorar estabilidade e suporte.
16. Só ampliar a distribuição após critérios de qualidade atingidos.

## Ordem mínima para declarar conformidade do beta

O beta fechado só deve começar depois que estes itens estiverem concluídos:

1. HTTPS, banco, storage, OAuth e segredos configurados.
2. Política de Privacidade, Termos, regra 18+ e política de conteúdo publicados.
3. Login OAuth funcionando no site e no Android.
4. Login próprio, se incluído no beta, com confirmação e recuperação funcionando.
5. Migrations revisadas e aplicadas somente no ambiente autorizado.
6. Exclusão, exportação e controles básicos de privacidade funcionando.
7. Denúncia e retirada de conteúdo funcionando.
8. Biblioteca e histórico sincronizados.
9. APK EAS com status `Succeeded` instalado e testado fisicamente.
10. Smoke tests de produção aprovados.
11. Canal de suporte ativo.
12. Registro das limitações aceitas para o beta.

## Itens que não devem ser feitos sem autorização específica

- Aplicar migration no banco compartilhado.
- Alterar ou apagar dados de produção.
- Publicar o app na Google Play.
- Ativar pagamentos, checkout ou reservas.
- Enviar notificações externas em massa.
- Expor nomes, e-mails ou identificadores de ouvintes.
- Colocar `DATABASE_URL` ou qualquer segredo no código, no GitHub ou no APK.
