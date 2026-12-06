# Treino

App pessoal de academia. Sem conta, sem servidor, sem notificações. Os dados ficam salvos só no celular.

- **Hoje**: treino do dia, marcar séries, ajustar carga (a carga nova vira padrão no plano).
- **Semana**: monte o treino de cada dia (exercícios, séries, repetições, carga, horário).
- **Histórico**: treinos concluídos + backup (exportar/importar JSON).

## Arquivos

HTML/CSS/JS puro, sem build. `sw.js` faz o app funcionar offline.

## Atualizar depois de mudar o código

Ao alterar arquivos, troque `CACHE = 'treino-v1'` em `sw.js` para `v2`, `v3`… e publique de novo.
O celular pega a versão nova na segunda vez que abrir o app.
