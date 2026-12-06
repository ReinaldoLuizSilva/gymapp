# Treino

App pessoal de academia. Sem conta, sem servidor, sem notificações. Os dados ficam salvos só no celular.

- **Hoje**: treino do dia, marcar séries, ajustar carga (a carga nova vira padrão no plano).
- **Semana**: monte o treino de cada dia escolhendo exercícios do catálogo (com animação), séries, repetições, carga e descanso.
- **Descanso**: ao marcar uma série, começa o cronômetro do exercício e bipa/vibra no fim. A tela fica ligada durante o treino.
- **Histórico**: treinos concluídos + backup (exportar/importar JSON).

## Arquivos

HTML/CSS/JS puro, sem build. `sw.js` faz o app funcionar offline.

## Atualizar depois de mudar o código

Ao alterar arquivos, troque `CACHE = 'treino-v1'` em `sw.js` para `v2`, `v3`… e publique de novo.
O celular pega a versão nova na segunda vez que abrir o app.

## Créditos

Imagens dos exercícios: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (domínio público).
