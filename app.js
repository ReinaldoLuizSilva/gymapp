// Treino — app pessoal de academia. Tudo fica salvo no próprio celular (localStorage).

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const CHAVE = 'gymapp:v1';

const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const formatarData = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const resumo = (e) => `${e.sets || 0}×${e.reps || '?'}${e.weight ? ` · ${e.weight} kg` : ''}`;

// ---------- Estado ----------

function estadoNovo() {
  return {
    plan: Array.from({ length: 7 }, () => ({ title: '', time: '', exercises: [] })),
    log: [],
    session: null,
  };
}

function valido(s) {
  return s && Array.isArray(s.plan) && s.plan.length === 7 && Array.isArray(s.log ?? []);
}

function carregar() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE));
    if (valido(s)) return { log: [], session: null, ...s };
  } catch { /* começa do zero */ }
  return estadoNovo();
}

let state = carregar();
const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(state));

// Pede ao navegador para não apagar os dados quando faltar espaço.
navigator.storage?.persist?.();

// ---------- Estado de tela ----------

let aba = 'hoje';
let diaEscolhido = new Date().getDay(); // dia mostrado em "Hoje"
let diaEditando = new Date().getDay();  // dia aberto em "Semana"

const $app = document.getElementById('app');

function render() {
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('ativo', b.dataset.tab === aba));
  document.getElementById('titulo').textContent = { hoje: 'Hoje', semana: 'Minha semana', historico: 'Histórico' }[aba];
  $app.innerHTML = aba === 'hoje' ? telaHoje() : aba === 'semana' ? telaSemana() : telaHistorico();
}

// ---------- Tela: Hoje ----------

function telaHoje() {
  if (state.session) return telaSessao(state.session);

  const hoje = hojeISO();
  const diaHoje = new Date().getDay();
  const feitos = state.log.filter((l) => l.date === hoje);

  let html = `<p class="sub">${DIAS[diaHoje]}, ${formatarData(hoje)}</p>`;
  if (feitos.length) {
    html += `<div class="card ok">✓ Treino concluído hoje: ${esc(feitos.map((l) => l.title).join(', '))}</div>`;
  }
  html += cardPlano(diaEscolhido);
  html += `<label>Treinar outro dia
    <select data-act="escolher-dia">
      ${DIAS.map((d, i) => `<option value="${i}" ${i === diaEscolhido ? 'selected' : ''}>${d}${state.plan[i].title ? ' — ' + esc(state.plan[i].title) : ''}${i === diaHoje ? ' (hoje)' : ''}</option>`).join('')}
    </select></label>`;
  return html;
}

function cardPlano(i) {
  const p = state.plan[i];
  if (!p.exercises.length) {
    return `<div class="card vazio">
      <h2>Descanso</h2>
      <p class="sub">Nada planejado para ${DIAS[i].toLowerCase()}.</p>
      <button class="sec" data-act="ir-semana" data-dia="${i}">Montar treino</button>
    </div>`;
  }
  return `<div class="card">
    <h2>${esc(p.title || 'Treino de ' + DIAS[i])}</h2>
    ${p.time ? `<p class="sub">⏰ ${esc(p.time)}</p>` : ''}
    <ul class="lista">${p.exercises.map((e) => `<li><b>${esc(e.name || 'Sem nome')}</b><span>${resumo(e)}</span></li>`).join('')}</ul>
    <button class="primario" data-act="comecar" data-dia="${i}">Começar treino</button>
  </div>`;
}

function telaSessao(s) {
  const total = s.items.reduce((a, it) => a + it.done.length, 0);
  const feitos = s.items.reduce((a, it) => a + it.done.filter(Boolean).length, 0);
  let html = `<p class="sub">${esc(s.title)} · ${formatarData(s.date)}</p>
    <div class="progresso"><div style="width:${total ? (feitos / total) * 100 : 0}%"></div></div>
    <p class="sub">${feitos} de ${total} séries</p>`;

  s.items.forEach((it, k) => {
    const completo = it.done.length && it.done.every(Boolean);
    html += `<div class="card ex ${completo ? 'completo' : ''}">
      <div class="ex-top">
        <h3>${esc(it.name || 'Sem nome')}</h3>
        <label class="kg"><input type="number" inputmode="decimal" step="0.5" min="0" value="${esc(it.weight)}" data-act="peso" data-k="${k}"> kg</label>
      </div>
      <p class="sub">${esc(it.reps || '?')} repetições${it.notes ? ' · ' + esc(it.notes) : ''}</p>
      <div class="series">${it.done.map((d, j) => `<button class="serie ${d ? 'on' : ''}" data-act="serie" data-k="${k}" data-j="${j}">${j + 1}</button>`).join('')}</div>
    </div>`;
  });

  html += `<div class="row">
    <button class="primario" data-act="finalizar">Finalizar treino</button>
    <button class="sec" data-act="descartar">Descartar</button>
  </div>`;
  return html;
}

// ---------- Tela: Semana ----------

function telaSemana() {
  const p = state.plan[diaEditando];
  const nomes = [...new Set(state.plan.flatMap((d) => d.exercises.map((e) => e.name.trim())).filter(Boolean))].sort();
  const outrosDias = DIAS.map((d, i) => ({ d, i })).filter(({ i }) => i !== diaEditando && state.plan[i].exercises.length);

  return `
    <div class="chips">${DIAS.map((d, i) => `<button class="chip ${i === diaEditando ? 'on' : ''} ${state.plan[i].exercises.length ? 'tem' : ''}" data-act="editar-dia" data-dia="${i}">${d.slice(0, 3)}</button>`).join('')}</div>

    <div class="card">
      <h2>${DIAS[diaEditando]}</h2>
      <div class="grid2">
        <label>Nome do treino<input data-f="title" value="${esc(p.title)}" placeholder="Ex: Peito e tríceps"></label>
        <label>Horário<input type="time" data-f="time" value="${esc(p.time)}"></label>
      </div>
      ${p.exercises.length ? '' : '<p class="sub">Sem exercícios = dia de descanso.</p>'}
    </div>

    ${p.exercises.map((e, k) => `
      <div class="card">
        <input list="nomes" data-e="name" data-k="${k}" value="${esc(e.name)}" placeholder="Nome do exercício">
        <div class="grid3">
          <label>Séries<input type="number" inputmode="numeric" min="1" max="20" data-e="sets" data-k="${k}" value="${esc(e.sets)}"></label>
          <label>Repetições<input data-e="reps" data-k="${k}" value="${esc(e.reps)}" placeholder="10 ou 8-12"></label>
          <label>Carga (kg)<input type="number" inputmode="decimal" step="0.5" min="0" data-e="weight" data-k="${k}" value="${esc(e.weight)}"></label>
        </div>
        <input data-e="notes" data-k="${k}" value="${esc(e.notes)}" placeholder="Observação (opcional)">
        <div class="row acoes">
          <button class="sec" data-act="subir" data-k="${k}" ${k === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
          <button class="sec" data-act="descer" data-k="${k}" ${k === p.exercises.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
          <button class="perigo" data-act="remover" data-k="${k}">Remover</button>
        </div>
      </div>`).join('')}

    <button class="primario" data-act="add-ex">+ Adicionar exercício</button>
    ${outrosDias.length ? `<select data-act="copiar-de">
      <option value="">Copiar treino de outro dia…</option>
      ${outrosDias.map(({ d, i }) => `<option value="${i}">${d}${state.plan[i].title ? ' — ' + esc(state.plan[i].title) : ''}</option>`).join('')}
    </select>` : ''}
    <datalist id="nomes">${nomes.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
}

// ---------- Tela: Histórico ----------

function telaHistorico() {
  const seteDiasAtras = new Date(Date.now() - 6 * 864e5);
  const limite = `${seteDiasAtras.getFullYear()}-${String(seteDiasAtras.getMonth() + 1).padStart(2, '0')}-${String(seteDiasAtras.getDate()).padStart(2, '0')}`;
  const naSemana = state.log.filter((l) => l.date >= limite).length;

  let html = `<div class="stats">
    <div class="card"><b>${naSemana}</b><span class="sub">últimos 7 dias</span></div>
    <div class="card"><b>${state.log.length}</b><span class="sub">treinos no total</span></div>
  </div>`;

  if (!state.log.length) {
    html += '<div class="card vazio"><p class="sub">Nenhum treino registrado ainda. Finalize um treino na aba Hoje.</p></div>';
  }

  [...state.log].sort((a, b) => b.date.localeCompare(a.date) || b.finishedAt - a.finishedAt).forEach((l) => {
    const total = l.items.reduce((a, it) => a + it.done.length, 0);
    const feitos = l.items.reduce((a, it) => a + it.done.filter(Boolean).length, 0);
    html += `<details class="card">
      <summary><span><b>${formatarData(l.date)}</b> · ${esc(l.title)}</span><span class="sub">${feitos}/${total}</span></summary>
      <ul class="lista">${l.items.map((it) => `<li><b>${esc(it.name || 'Sem nome')}</b><span>${it.done.filter(Boolean).length}/${it.done.length} × ${esc(it.reps || '?')}${it.weight ? ` · ${it.weight} kg` : ''}</span></li>`).join('')}</ul>
      <button class="perigo" data-act="apagar-registro" data-id="${l.id}">Apagar registro</button>
    </details>`;
  });

  html += `<div class="card">
    <h3>Backup</h3>
    <p class="sub">Seus dados ficam só neste celular. Exporte de vez em quando para não perder nada.</p>
    <div class="row">
      <button class="sec" data-act="exportar">Exportar</button>
      <label class="sec" style="flex:1;display:flex;align-items:center;justify-content:center;border:1px solid var(--line);border-radius:12px;color:var(--txt);font-size:16px;min-height:44px;cursor:pointer">
        Importar<input type="file" accept="application/json,.json" data-act="importar" hidden>
      </label>
    </div>
  </div>`;
  return html;
}

// ---------- Ações ----------

function acao(nome, el) {
  const k = Number(el.dataset.k);
  const plano = state.plan[diaEditando];

  switch (nome) {
    case 'escolher-dia':
      diaEscolhido = Number(el.value);
      break;

    case 'ir-semana':
      diaEditando = Number(el.dataset.dia);
      aba = 'semana';
      break;

    case 'comecar': {
      const i = Number(el.dataset.dia);
      const p = state.plan[i];
      state.session = {
        date: hojeISO(),
        day: i,
        title: p.title || 'Treino de ' + DIAS[i],
        items: p.exercises.map((e) => ({
          exId: e.id, name: e.name, reps: e.reps, weight: e.weight, notes: e.notes,
          done: Array(Math.max(1, Number(e.sets) || 1)).fill(false),
        })),
      };
      break;
    }

    case 'serie': {
      const it = state.session.items[k];
      it.done[Number(el.dataset.j)] = !it.done[Number(el.dataset.j)];
      navigator.vibrate?.(15);
      break;
    }

    case 'peso': {
      // Ajustar a carga no treino também atualiza o plano, para a próxima vez.
      const it = state.session.items[k];
      it.weight = el.value;
      for (const dia of state.plan) {
        const ex = dia.exercises.find((e) => e.id === it.exId);
        if (ex) ex.weight = el.value;
      }
      salvar();
      return; // sem re-render para não perder o foco
    }

    case 'finalizar': {
      const s = state.session;
      const algum = s.items.some((it) => it.done.some(Boolean));
      if (!algum && !confirm('Nenhuma série marcada. Salvar mesmo assim?')) return;
      state.log.push({ id: uid(), finishedAt: Date.now(), date: s.date, day: s.day, title: s.title, items: s.items });
      state.session = null;
      break;
    }

    case 'descartar':
      if (!confirm('Descartar este treino? Nada será salvo no histórico.')) return;
      state.session = null;
      break;

    case 'editar-dia':
      diaEditando = Number(el.dataset.dia);
      break;

    case 'add-ex':
      plano.exercises.push({ id: uid(), name: '', sets: 3, reps: '10', weight: '', notes: '' });
      salvar();
      render();
      $app.querySelector(`[data-e="name"][data-k="${plano.exercises.length - 1}"]`)?.focus();
      return;

    case 'subir':
    case 'descer': {
      const alvo = nome === 'subir' ? k - 1 : k + 1;
      const ex = plano.exercises;
      [ex[k], ex[alvo]] = [ex[alvo], ex[k]];
      break;
    }

    case 'remover':
      if (!confirm(`Remover "${plano.exercises[k].name || 'exercício'}"?`)) return;
      plano.exercises.splice(k, 1);
      break;

    case 'copiar-de': {
      if (el.value === '') return;
      const origem = state.plan[Number(el.value)];
      if (plano.exercises.length && !confirm(`Substituir os exercícios de ${DIAS[diaEditando]}?`)) { el.value = ''; return; }
      plano.title = origem.title;
      plano.exercises = origem.exercises.map((e) => ({ ...e, id: uid() }));
      break;
    }

    case 'apagar-registro':
      if (!confirm('Apagar este treino do histórico?')) return;
      state.log = state.log.filter((l) => l.id !== el.dataset.id);
      break;

    case 'exportar': {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `treino-backup-${hojeISO()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }

    case 'importar': {
      const arquivo = el.files[0];
      if (!arquivo) return;
      arquivo.text().then((txt) => {
        try {
          const s = JSON.parse(txt);
          if (!valido(s)) throw new Error();
          if (!confirm('Substituir todos os dados atuais por este backup?')) return;
          state = { log: [], session: null, ...s };
          salvar();
          render();
          alert('Backup importado.');
        } catch {
          alert('Arquivo inválido.');
        }
      });
      return;
    }

    default:
      return;
  }
  salvar();
  render();
}

$app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.disabled) return;
  acao(el.dataset.act, el);
});

$app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.act && (el.tagName === 'INPUT' || el.tagName === 'SELECT')) acao(el.dataset.act, el);
});

// Campos da aba Semana: salva enquanto digita, sem re-render (mantém o foco).
$app.addEventListener('input', (e) => {
  const el = e.target;
  const plano = state.plan[diaEditando];
  if (el.dataset.f) {
    plano[el.dataset.f] = el.value;
  } else if (el.dataset.e) {
    plano.exercises[Number(el.dataset.k)][el.dataset.e] = el.value;
  } else {
    return;
  }
  salvar();
});

document.querySelector('nav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  aba = b.dataset.tab;
  if (aba === 'hoje' && !state.session) diaEscolhido = new Date().getDay();
  render();
  window.scrollTo(0, 0);
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js');
}

render();
