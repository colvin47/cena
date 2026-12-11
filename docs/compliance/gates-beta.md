# Gates de conformidade do beta fechado

Um gate só pode receber o estado `Aprovado` quando houver evidência no campo correspondente. O estado inicial de todos os gates é `Pendente`.

| Gate | Critério | Evidência | Estado |
|---|---|---|---|
| G1 — Escopo | Escopo incluído e excluído aprovado | `beta-fechado-escopo.md` | Preparado |
| G2 — Ambientes | Desenvolvimento, homologação e produção separados | Configuração do provedor | Pendente |
| G3 — Segredos | Nenhum segredo no cliente, GitHub ou APK | Auditoria automatizada e revisão | Pendente |
| G4 — Banco | Backup, restore e migrations testados em ambiente isolado | Relatório de banco | Pendente |
| G5 — Storage | Upload privado, publicação controlada e limpeza testados | Teste de storage | Pendente |
| G6 — OAuth | Login Web, Android e deep link validados | Evidência de aparelho físico | Pendente |
| G7 — Privacidade | Política, Termos, regra 18+ e canal publicados | URLs e revisão | Pendente |
| G8 — Moderação | Denúncia, análise, retirada e autorização testadas | Casos de teste | Parcial |
| G9 — Sincronização | Biblioteca, histórico, follows e interesses reconciliados | Teste em dois dispositivos | Parcial |
| G10 — Android | APK EAS `Succeeded` instalado e validado | Build e registro de QA | Pendente |
| G11 — Testes | Checks, testes, build, export e integrações aprovados | Logs anexados | Parcial |
| G12 — Suporte | Canal oficial e prazo de resposta publicados | URL ou contato | Pendente |
| G13 — Rollback | Procedimento testado em homologação | Registro de rollback | Pendente |

## Regra de bloqueio

O beta não deve receber convidados enquanto G2, G3, G4, G5, G6, G7, G10, G12 e G13 estiverem pendentes.
