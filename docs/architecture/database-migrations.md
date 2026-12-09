# Migrações do banco

O schema ativo está em `drizzle/schema.ts`. A sequência que o Drizzle reconhece está em `drizzle/meta/_journal.json`.

A árvore também contém migrações de linhas históricas diferentes. Por isso existem prefixos repetidos, como `0001`, `0002` e `0007`. O nome numérico sozinho não identifica uma migração ativa.

Atualmente, o journal referencia:

```text
0000_initial_users
0001_gray_puck
0002_flowery_wolfsbane
0003_lyrical_ultragirl
0004_pink_logan
0005_confused_johnny_blaze
0006_powerful_masque
0007_young_maelstrom
0018_confused_christian_walker
```

Os demais SQL permanecem versionados para rastreabilidade. Não devem ser renomeados, apagados ou aplicados automaticamente. Antes de uma mudança de banco, compare o journal, os snapshots em `drizzle/meta/`, o schema e o banco autorizado.

Os comandos `pnpm db:migrate`, `pnpm db:push` e `pnpm db:reconcile` podem alterar dados compartilhados. Eles ficam fora da validação padrão e exigem autorização específica.
