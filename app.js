// Treino — app pessoal de academia. Tudo fica salvo no próprio celular (localStorage).

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const CHAVE = 'gymapp:v1';
const DESCANSOS = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeISO = () => isoDe(new Date());
const formatarData = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const fmtTempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const nomeEx = (e) => e.name || CATALOGO[e.ex]?.nome || 'Sem nome';
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const resumo = (e) => esc(`${e.sets || 0}×${e.reps || '?'}${e.weight ? ` · ${e.weight} kg` : ''}`);

const animacao = (ex) => (ex && CATALOGO[ex]
  ? `<div class="anim"><img src="img/${ex}/0.jpg" alt=""><img src="img/${ex}/1.jpg" alt="" class="fim"></div>`
  : '');
const miniatura = (ex) => (ex && CATALOGO[ex] ? `<img class="mini" src="img/${ex}/0.jpg" alt="">` : '<span class="mini"></span>');

// ---------- Estado ----------

function estadoNovo() {
  return { plan: Array.from({ length: 7 }, () => ({ title: '', exercises: [] })), log: [], session: null };
}

function valido(s) {
  return s && Array.isArray(s.plan) && s.plan.length === 7 && Array.isArray(s.log ?? []);
}

// Completa campos que versões antigas não tinham.
function normalizar(s) {
  s = { log: [], session: null, ...s };
  for (const dia of s.plan) {
    delete dia.time;
    dia.exercises ??= [];
    for (const e of dia.exercises) {
      e.ex ??= '';
      e.rest ??= 90;
      if (!e.ex && e.name) e.custom = true;
    }
  }
  for (const it of s.session?.items ?? []) { it.ex ??= ''; it.rest ??= 90; }
  return s;
}

function carregar() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE));
    if (valido(s)) return normalizar(s);
  } catch { /* começa do zero */ }
  return estadoNovo();
}

let state = carregar();
const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(state));

navigator.storage?.persist?.();

// ---------- CSV do plano da semana ----------
// Colunas: dia;treino;exercicio;series;repeticoes;carga_kg;descanso_s;observacao;catalogo
// "catalogo" é o id do exercício em exercicios.js (opcional — sem ele, tenta casar pelo nome).

const COLUNAS = ['dia', 'treino', 'exercicio', 'series', 'repeticoes', 'carga_kg', 'descanso_s', 'observacao', 'catalogo'];

// Nomes alternativos usados em fichas externas. Sem equivalente, mantém como personalizado.
const ALIASES_CSV = {
  'Supino inclinado na máquina': 'Leverage_Incline_Chest_Press',
  'Puxada com barra neutra': 'V-Bar_Pulldown',
  'Remada baixa com triângulo': 'Seated_Cable_Rows',
  'Crucifixo na máquina': 'Butterfly',
  'Elevação lateral com halteres': 'Side_Lateral_Raise',
  'Tríceps na polia com corda': 'Triceps_Pushdown_-_Rope_Attachment',
  'Rosca direta na polia': 'Standing_Biceps_Cable_Curl',
  'Leg press 45°': 'Leg_Press',
  'Panturrilha sentada': 'Seated_Calf_Raise',
  'Supino reto na máquina': 'Machine_Bench_Press',
  'Desenvolvimento de ombro na máquina': 'Machine_Shoulder_Military_Press',
  'Elevação lateral na polia': 'Cable_Seated_Lateral_Raise',
  'Crucifixo inverso na máquina': 'Reverse_Machine_Flyes',
  'Rosca martelo com halteres': 'Hammer_Curls',
  'Agachamento Hack': 'Hack_Squat',
};

async function textoDoArquivo(arquivo) {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  // O Excel também salva CSV como UTF-16 ou Windows-1252.
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || bytes[1] === 0) return new TextDecoder('utf-16le').decode(bytes);
  if ((bytes[0] === 0xfe && bytes[1] === 0xff) || bytes[0] === 0) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

function lerCSV(txt) {
  txt = txt.trimStart();
  // Alguns arquivos do Excel incluem uma linha "sep=;" antes do cabeçalho.
  const separador = txt.match(/^sep=([;,\t])[^\S\r\n]*(?:\r\n|\n|\r)/i);
  if (separador) txt = txt.slice(separador[0].length).trimStart();
  const cabecalho = txt.split(/\r\n|\n|\r/, 1)[0];
  const sep = separador?.[1] || (cabecalho.includes(';') ? ';' : cabecalho.includes('\t') ? '\t' : ',');
  const linhas = [];
  let campo = '', linha = [], aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (aspas) {
      if (c === '"' && txt[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
      if (c === '\r' && txt[i + 1] === '\n') i++;
    } else campo += c;
  }
  linha.push(campo);
  linhas.push(linha);
  return linhas.filter((l) => l.some((c) => c.trim()));
}

function planoDoCSV(txt) {
  const [cabecalho = [], ...linhas] = lerCSV(txt);
  const col = Object.fromEntries(cabecalho.map((c, i) => [semAcento(c), i]));
  if (col.dia === undefined || col.exercicio === undefined) {
    throw new Error(`O CSV precisa das colunas "dia" e "exercicio". Cabeçalhos encontrados: ${cabecalho.join(' | ') || '(arquivo vazio)'}.`);
  }
  const pegar = (l, c) => (col[c] === undefined ? '' : (l[col[c]] ?? '').trim());
  const porNome = Object.fromEntries([
    ...Object.entries(ALIASES_CSV).map(([nome, id]) => [semAcento(nome), id]),
    ...Object.entries(CATALOGO).map(([id, c]) => [semAcento(c.nome), id]),
  ]);
  const faixa = (min, max) => min && max && min !== max ? `${min}-${max}` : min || max;

  // Fichas com coluna Ordem podem vir fora de sequência. Sem ela, conserva a ordem do arquivo.
  if (col.ordem !== undefined) linhas.sort((a, b) => Number(pegar(a, 'ordem')) - Number(pegar(b, 'ordem')));

  const plan = Array.from({ length: 7 }, () => ({ title: '', exercises: [] }));
  for (const l of linhas) {
    const d = DIAS.findIndex((n) => semAcento(pegar(l, 'dia')).startsWith(semAcento(n).slice(0, 3)));
    if (d < 0) throw new Error(`Dia não reconhecido: "${pegar(l, 'dia')}"`);
    const nome = pegar(l, 'exercicio');
    const ex = CATALOGO[pegar(l, 'catalogo')] ? pegar(l, 'catalogo') : porNome[semAcento(nome)] || '';
    const cargaMin = pegar(l, 'carga inicial minima (kg)');
    const cargaMax = pegar(l, 'carga inicial maxima (kg)');
    const descansoMin = pegar(l, 'descanso minimo (s)');
    const descansoMax = pegar(l, 'descanso maximo (s)');
    const notas = [pegar(l, 'observacao') || pegar(l, 'observacoes')];
    if (cargaMin && cargaMax && cargaMin !== cargaMax) notas.push(`Carga inicial: ${faixa(cargaMin, cargaMax)} kg.`);
    if (descansoMin && descansoMax && descansoMin !== descansoMax) notas.push(`Descanso: ${faixa(descansoMin, descansoMax)} s.`);
    if (pegar(l, 'treino')) plan[d].title = pegar(l, 'treino');
    plan[d].exercises.push({
      id: uid(), ex, custom: !ex, name: nome,
      sets: Number(pegar(l, 'series') || pegar(l, 'series efetivas')) || 3,
      reps: pegar(l, 'repeticoes') || faixa(pegar(l, 'repeticoes minimas'), pegar(l, 'repeticoes maximas')),
      weight: (pegar(l, 'carga_kg') || cargaMin || cargaMax).replace(',', '.'),
      rest: Number(pegar(l, 'descanso_s') || descansoMax || descansoMin) || 90,
      notes: notas.filter(Boolean).join(' '),
    });
  }
  return plan;
}

function csvDoPlano() {
  const q = (v) => { v = String(v ?? ''); return /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const linhas = [COLUNAS.join(';')];
  state.plan.forEach((p, d) => p.exercises.forEach((e) => {
    linhas.push([DIAS[d], p.title, nomeEx(e), e.sets, e.reps, e.weight, e.rest, e.notes, e.ex].map(q).join(';'));
  }));
  return '﻿' + linhas.join('\r\n'); // BOM: Excel abre os acentos certinho
}

function baixar(conteudo, nome, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- Estado de tela ----------

let aba = 'hoje';
let diaEscolhido = new Date().getDay();
let diaEditando = new Date().getDay();

const $app = document.getElementById('app');

function render() {
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('ativo', b.dataset.tab === aba));
  document.getElementById('titulo').textContent = { hoje: 'Hoje', semana: 'Minha semana', historico: 'Histórico' }[aba];
  $app.innerHTML = aba === 'hoje' ? telaHoje() : aba === 'semana' ? telaSemana() : telaHistorico();
}

// ---------- Som, vibração e tela ligada ----------

let audio = null;

// Precisa ser chamado num toque do usuário (regra dos navegadores para tocar som).
function desbloquearAudio() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhone: toca mesmo no modo silencioso
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
  } catch { /* sem som */ }
}

function bip() {
  if (!audio) return;
  const t = audio.currentTime;
  [[0, 880], [0.3, 880], [0.6, 1320]].forEach(([d, freq]) => {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(0.5, t + d + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + (d === 0.6 ? 0.45 : 0.2));
    o.connect(g).connect(audio.destination);
    o.start(t + d);
    o.stop(t + d + 0.5);
  });
}

let wakeLock = null;
async function manterTelaLigada() {
  if (!state.session || document.visibilityState !== 'visible' || wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
    wakeLock?.addEventListener('release', () => { wakeLock = null; });
  } catch { /* não suportado */ }
}
function liberarTela() { wakeLock?.release(); wakeLock = null; }

// ---------- Cronômetro de descanso ----------

const $descanso = document.getElementById('descanso');
const $dNome = document.getElementById('d-nome');
const $dTempo = document.getElementById('d-tempo');
const $dProg = document.getElementById('d-prog');
let descanso = null; // { fim, total, nome }
let intervalo = null;

function iniciarDescanso(seg, nome) {
  descanso = { fim: Date.now() + seg * 1000, total: seg, nome };
  guardarDescanso();
  clearInterval(intervalo);
  intervalo = setInterval(atualizarDescanso, 250);
  atualizarDescanso();
}

// Guarda o cronômetro na sessão: se o celular fechar o app, ele continua ao reabrir.
function guardarDescanso() {
  if (!state.session) return;
  state.session.descanso = descanso;
  salvar();
}

function pararDescanso() {
  descanso = null;
  guardarDescanso();
  clearInterval(intervalo);
  $descanso.hidden = true;
  document.body.classList.remove('com-descanso');
}

function atualizarDescanso() {
  if (!descanso) return;
  const resta = Math.max(0, Math.ceil((descanso.fim - Date.now()) / 1000));
  $descanso.hidden = false;
  document.body.classList.add('com-descanso');

  if (resta === 0) {
    clearInterval(intervalo);
    descanso = null;
    guardarDescanso();
    bip();
    navigator.vibrate?.([400, 150, 400, 150, 400]);
    $descanso.classList.add('acabou');
    $dNome.textContent = 'Descanso acabou';
    $dTempo.textContent = 'Bora! 💪';
    $dProg.style.width = '100%';
    setTimeout(() => { if (!descanso) { pararDescanso(); $descanso.classList.remove('acabou'); } }, 5000);
    return;
  }
  $descanso.classList.remove('acabou');
  $dNome.textContent = `Descanso · ${descanso.nome}`;
  $dTempo.textContent = fmtTempo(resta);
  $dProg.style.width = `${(1 - resta / descanso.total) * 100}%`;
}

$descanso.addEventListener('click', (e) => {
  const b = e.target.closest('[data-d]');
  if (!b) return;
  if (b.dataset.d === 'pular') { pararDescanso(); $descanso.classList.remove('acabou'); return; }
  if (!descanso) return;
  const d = Number(b.dataset.d);
  descanso.fim = Math.max(Date.now() + 1000, descanso.fim + d * 1000);
  descanso.total = Math.max(descanso.total + d, 1);
  guardarDescanso();
  atualizarDescanso();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  manterTelaLigada();
  atualizarDescanso();
  // Voltou ao app em outro dia: a aba Hoje mostra o treino do dia certo.
  if (aba === 'hoje' && !state.session && diaEscolhido !== new Date().getDay()) {
    diaEscolhido = new Date().getDay();
    render();
  }
});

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
    <ul class="lista">${p.exercises.map((e) => `<li>${miniatura(e.ex)}<b>${esc(nomeEx(e))}</b><span>${resumo(e)}</span></li>`).join('')}</ul>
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
      ${animacao(it.ex)}
      <div class="ex-top">
        <h3>${esc(it.name)}</h3>
        <label class="kg"><input type="number" inputmode="decimal" step="0.5" min="0" value="${esc(it.weight)}" data-act="peso" data-k="${k}"> kg</label>
      </div>
      <p class="sub">${esc(it.reps || '?')} repetições · descanso ${fmtTempo(it.rest)}${it.notes ? ' · ' + esc(it.notes) : ''}</p>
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

function seletorExercicio(e, k) {
  const outro = e.custom && !e.ex;
  return `<select data-act="escolher-ex" data-k="${k}">
    <option value="" ${!e.ex && !outro ? 'selected' : ''} disabled>Escolha o exercício…</option>
    ${Object.entries(GRUPOS).map(([grupo, lista]) => `<optgroup label="${esc(grupo)}">
      ${lista.map(([id, nome]) => `<option value="${id}" ${e.ex === id ? 'selected' : ''}>${esc(nome)}</option>`).join('')}
    </optgroup>`).join('')}
    <option value="__outro" ${outro ? 'selected' : ''}>Outro (digitar nome)</option>
  </select>
  ${outro ? `<input data-e="name" data-k="${k}" value="${esc(e.name)}" placeholder="Nome do exercício">` : ''}`;
}

function telaSemana() {
  const p = state.plan[diaEditando];
  const outrosDias = DIAS.map((d, i) => ({ d, i })).filter(({ i }) => i !== diaEditando && state.plan[i].exercises.length);

  return `
    <div class="chips">${DIAS.map((d, i) => `<button class="chip ${i === diaEditando ? 'on' : ''} ${state.plan[i].exercises.length ? 'tem' : ''}" data-act="editar-dia" data-dia="${i}">${d.slice(0, 3)}</button>`).join('')}</div>

    <div class="card">
      <h2>${DIAS[diaEditando]}</h2>
      <label>Nome do treino<input data-f="title" value="${esc(p.title)}" placeholder="Ex: Peito e tríceps"></label>
      ${p.exercises.length ? '' : '<p class="sub">Sem exercícios = dia de descanso.</p>'}
    </div>

    ${p.exercises.map((e, k) => `
      <div class="card">
        ${animacao(e.ex)}
        ${seletorExercicio(e, k)}
        <div class="grid2">
          <label>Séries<input type="number" inputmode="numeric" min="1" max="20" data-e="sets" data-k="${k}" value="${esc(e.sets)}"></label>
          <label>Repetições<input data-e="reps" data-k="${k}" value="${esc(e.reps)}" placeholder="10 ou 8-12"></label>
          <label>Carga (kg)<input type="number" inputmode="decimal" step="0.5" min="0" data-e="weight" data-k="${k}" value="${esc(e.weight)}"></label>
          <label>Descanso
            <select data-e="rest" data-k="${k}">
              ${[...new Set([...DESCANSOS, Number(e.rest)])].sort((a, b) => a - b).map((s) => `<option value="${s}" ${Number(e.rest) === s ? 'selected' : ''}>${fmtTempo(s)}</option>`).join('')}
            </select>
          </label>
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
    </select>` : ''}`;
}

// ---------- Tela: Histórico ----------

function telaHistorico() {
  const limite = isoDe(new Date(Date.now() - 6 * 864e5));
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
      <ul class="lista">${l.items.map((it) => `<li><b>${esc(it.name || 'Sem nome')}</b><span>${it.done.filter(Boolean).length}/${it.done.length} × ${esc(it.reps || '?')}${it.weight ? ` · ${esc(it.weight)} kg` : ''}</span></li>`).join('')}</ul>
      <button class="perigo" data-act="apagar-registro" data-id="${l.id}">Apagar registro</button>
    </details>`;
  });

  html += `<div class="card">
    <h3>Backup</h3>
    <p class="sub">Seus dados ficam só neste celular. Exporte o backup de vez em quando para não perder nada.
      O CSV tem só o treino da semana e abre no Excel.</p>
    <div class="row">
      <button class="sec" data-act="exportar">Backup (JSON)</button>
      <button class="sec" data-act="exportar-csv">Treino (CSV)</button>
    </div>
    <label class="botao-arquivo">Importar backup ou CSV<input type="file" accept=".json,.csv,application/json,text/csv" data-act="importar" hidden></label>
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
          exId: e.id, ex: e.ex, name: nomeEx(e), reps: e.reps, weight: e.weight, notes: e.notes,
          rest: Number(e.rest) || 90,
          done: Array(Math.max(1, Number(e.sets) || 1)).fill(false),
        })),
      };
      desbloquearAudio();
      manterTelaLigada();
      break;
    }

    case 'serie': {
      const s = state.session;
      const it = s.items[k];
      const j = Number(el.dataset.j);
      it.done[j] = !it.done[j];
      desbloquearAudio();
      manterTelaLigada();
      if (it.done[j]) {
        navigator.vibrate?.(15);
        const tudoFeito = s.items.every((x) => x.done.every(Boolean));
        if (tudoFeito) pararDescanso();
        else iniciarDescanso(it.rest, it.name);
      }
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
      pararDescanso();
      liberarTela();
      break;
    }

    case 'descartar':
      if (!confirm('Descartar este treino? Nada será salvo no histórico.')) return;
      state.session = null;
      pararDescanso();
      liberarTela();
      break;

    case 'editar-dia':
      diaEditando = Number(el.dataset.dia);
      break;

    case 'escolher-ex': {
      const e = plano.exercises[k];
      if (el.value === '__outro') {
        if (e.ex) e.name = ''; // vinha do catálogo: começa o nome em branco
        e.ex = '';
        e.custom = true;
      } else {
        e.ex = el.value;
        e.custom = false;
        e.name = CATALOGO[el.value].nome;
      }
      salvar();
      render();
      if (e.custom) $app.querySelector(`[data-e="name"][data-k="${k}"]`)?.focus();
      return;
    }

    case 'add-ex':
      plano.exercises.push({ id: uid(), ex: '', name: '', sets: 3, reps: '10', weight: '', rest: 90, notes: '' });
      salvar();
      render();
      $app.querySelector(`[data-act="escolher-ex"][data-k="${plano.exercises.length - 1}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;

    case 'subir':
    case 'descer': {
      const alvo = nome === 'subir' ? k - 1 : k + 1;
      const ex = plano.exercises;
      [ex[k], ex[alvo]] = [ex[alvo], ex[k]];
      break;
    }

    case 'remover':
      if (!confirm(`Remover "${nomeEx(plano.exercises[k])}"?`)) return;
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

    case 'exportar':
      baixar(JSON.stringify(state, null, 2), `treino-backup-${hojeISO()}.json`, 'application/json');
      return;

    case 'exportar-csv':
      baixar(csvDoPlano(), `treino-semana-${hojeISO()}.csv`, 'text/csv;charset=utf-8');
      return;

    case 'importar': {
      const arquivo = el.files[0];
      if (!arquivo) return;
      el.value = ''; // permite escolher o mesmo arquivo de novo
      textoDoArquivo(arquivo).then((txt) => {
        const ehJSON = txt.replace(/^﻿/, '').trimStart().startsWith('{');
        try {
          if (ehJSON) {
            const s = JSON.parse(txt);
            if (!valido(s)) throw new Error('Backup inválido.');
            if (!confirm('Substituir todos os dados atuais por este backup?')) return;
            state = normalizar(s);
          } else {
            const plan = planoDoCSV(txt);
            const qtd = plan.reduce((a, p) => a + p.exercises.length, 0);
            if (!qtd) throw new Error('Nenhum exercício encontrado no CSV.');
            if (!confirm(`Substituir o treino da semana por este CSV (${qtd} exercícios)? O histórico continua.`)) return;
            state.plan = plan;
          }
          salvar();
          render();
          alert('Importado.');
        } catch (err) {
          alert(`Não deu para importar: ${err.message || 'arquivo inválido.'}`);
        }
      }).catch(() => alert('Não deu para ler o arquivo. Selecione o CSV novamente.'));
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
  if (el.dataset.act === 'peso') { acao('peso', el); return; } // salva a carga sem esperar sair do campo
  const plano = state.plan[diaEditando];
  if (el.dataset.f) {
    plano[el.dataset.f] = el.value;
  } else if (el.dataset.e) {
    plano.exercises[Number(el.dataset.k)][el.dataset.e] = el.dataset.e === 'rest' ? Number(el.value) : el.value;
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

// Reabriu o app no meio de um descanso: o cronômetro continua de onde estava.
const descansoSalvo = state.session?.descanso;
if (descansoSalvo?.fim > Date.now()) {
  descanso = descansoSalvo;
  intervalo = setInterval(atualizarDescanso, 250);
  atualizarDescanso();
}

manterTelaLigada();
render();
