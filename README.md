# Treino

App pessoal de academia. Sem conta, sem servidor, sem notificações push. Os dados ficam salvos só no celular.

- **Hoje**: treino do dia, marcar séries, ajustar carga (a carga nova vira padrão no plano). Cada série guarda a carga usada no momento em que foi marcada, e cada exercício mostra o que você fez na última vez. Se o último backup tiver mais de 14 dias, aparece um aviso nesta tela (não é notificação).
- **Semana**: monte o treino de cada dia escolhendo exercícios do catálogo (com animação), séries, repetições, carga e descanso.
- **Descanso**: ao marcar uma série, começa o cronômetro do exercício e bipa/vibra no fim. A tela fica ligada durante o treino.
- **Tela bloqueada** (Android): durante o treino, o app aparece nos controles de mídia da tela bloqueada, com o exercício e a série atuais. ⏭ conclui a série ou pula o descanso, ⏮ desfaz a última série, e a barra mostra o descanso. Para isso o app toca um áudio inaudível em loop, que pode pausar outro app de música.
- **Histórico**: treinos concluídos com duração, gráfico da maior carga por treino de cada exercício, e backup (exportar/importar JSON).

## Arquivos

HTML/CSS/JS puro, sem build. `sw.js` faz o app funcionar offline.

## Importar um programa

Em **Histórico → Importar backup ou CSV**, selecione o arquivo. O CSV substitui o plano da semana e preserva o histórico.

Além do formato exportado pelo app, são aceitas fichas com `Dia`, `Treino`, `Ordem`, `Exercício`, `Séries efetivas`, limites de repetições, carga inicial e descanso, e `Observações`, como `Programa_02_Upper_Lower_PPL.csv`. A carga inicial usa o mínimo informado e o cronômetro usa o descanso máximo; as faixas completas ficam nas observações. Cargas em branco continuam em branco. Exercícios sem equivalente no catálogo ficam como personalizados, com o nome original.

## Atualizar depois de mudar o código

Ao alterar arquivos, troque `VERSAO` em `versao.js` (`v9`, `v10`…) e publique de novo. O `sw.js` usa esse valor no nome do cache, e a versão aparece no fim da aba Histórico.
Quando o celular baixa a versão nova, o app mostra o aviso "Versão nova baixada" com o botão "Atualizar agora".

## Créditos

Imagens dos exercícios: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (domínio público).
