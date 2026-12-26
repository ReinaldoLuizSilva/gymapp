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

const DIA_MS = 864e5;
const horaDe = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const minutos = (ms) => Math.max(1, Math.round(ms / 60000));
const duracao = (l) => (l.startedAt && l.finishedAt ? ` · ${minutos(l.finishedAt - l.startedAt)} min` : '');
const numKg = (v) => Number(String(v ?? '').replace(',', '.'));

// Mesmo exercício em treinos diferentes: pelo catálogo, ou pelo nome se for personalizado.
const chaveEx = (it) => it.ex || 'nome:' + semAcento(it.name);

// Carga de cada série feita (registros antigos só têm uma carga para o exercício).
const cargasFeitas = (it) => it.done.flatMap((d, j) => (d ? [it.pesos?.[j] ?? it.weight] : []));
function textoCargas(it) {
  const ps = cargasFeitas(it).filter((p) => p !== '' && p != null);
  if (!ps.length) return '';
  return new Set(ps).size === 1 ? `${ps[0]} kg` : `${ps.join(' / ')} kg`;
}

const registrosOrdenados = () => [...state.log].sort((a, b) => b.date.localeCompare(a.date) || b.finishedAt - a.finishedAt);

// O registro mais recente desse exercício com alguma série feita.
function ultimaVez(it) {
  const chave = chaveEx(it);
  for (const l of registrosOrdenados()) {
    const anterior = l.items.find((x) => chaveEx(x) === chave && x.done.some(Boolean));
    if (anterior) return { date: l.date, it: anterior };
  }
  return null;
}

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
  const aviso = atualizacaoPronta
    ? '<div class="card aviso"><span>Versão nova baixada.</span><button class="sec" data-act="recarregar">Atualizar agora</button></div>'
    : '';
  $app.innerHTML = aviso + (aba === 'hoje' ? telaHoje() : aba === 'semana' ? telaSemana() : telaHistorico());
}

let atualizacaoPronta = false;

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
  atualizarTelaBloqueada();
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
  $descanso.classList.remove('acabou');
  document.body.classList.remove('com-descanso');
  atualizarTelaBloqueada();
}

function ajustarDescanso(d) {
  if (!descanso) return;
  descanso.fim = Math.max(Date.now() + 1000, descanso.fim + d * 1000);
  descanso.total = Math.max(descanso.total + d, 1);
  guardarDescanso();
  atualizarDescanso();
  atualizarTelaBloqueada();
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
    atualizarTelaBloqueada();
    setTimeout(() => { if (!descanso) pararDescanso(); }, 5000);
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
  if (b.dataset.d === 'pular') pararDescanso();
  else ajustarDescanso(Number(b.dataset.d));
});

// ---------- Séries ----------

// Próxima série a fazer: continua no exercício da última série marcada; se ele acabou, o primeiro com série pendente.
function serieAtual(s) {
  const pendente = (k) => s.items[k]?.done.includes(false);
  const k = pendente(s.atual) ? s.atual : s.items.findIndex((_, i) => pendente(i));
  return k < 0 ? null : { k, j: s.items[k].done.indexOf(false) };
}

function marcarSerie(k, j) {
  const s = state.session;
  const it = s.items[k];
  it.done[j] = !it.done[j];
  it.pesos ??= [];
  it.pesos[j] = it.done[j] ? it.weight : null; // guarda a carga usada nesta série
  s.feitas = (s.feitas ?? []).filter(([a, b]) => a !== k || b !== j);
  if (!it.done[j]) return;
  s.feitas.push([k, j]);
  s.atual = k;
  navigator.vibrate?.(15);
  if (s.items.every((x) => x.done.every(Boolean))) pararDescanso();
  else iniciarDescanso(it.rest, it.name);
}

// ---------- Tela bloqueada ----------
// O Android mostra controles de mídia na tela bloqueada enquanto a página toca áudio.
// Um áudio inaudível em loop mantém esses controles e o cronômetro funcionando com a tela apagada.
// ⏭ conclui a série atual (ou pula o descanso), ⏮ desfaz a última série, ⏩/⏪ mudam o descanso em 15s.

const midia = navigator.mediaSession;
let $som = null;
let metadadosAtuais = '';

// WAV de 10 s quase em silêncio. O Android só mostra os controles para áudio com mais de 5 s.
function audioInaudivel() {
  const taxa = 8000, n = taxa * 10;
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE');
  txt(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  txt(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i % 2 ? 1 : -1, true); // amplitude mínima: não é silêncio absoluto
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
}

// Precisa ser chamado num toque do usuário.
function ligarTelaBloqueada() {
  if (!midia || !state.session) return;
  if (!$som) {
    $som = new Audio(audioInaudivel());
    $som.loop = true;
  }
  if ($som.paused) $som.play().then(atualizarTelaBloqueada, () => {});
  else atualizarTelaBloqueada();
}

function desligarTelaBloqueada() {
  $som?.pause();
  metadadosAtuais = '';
  if (!midia) return;
  midia.metadata = null;
  midia.playbackState = 'none';
  try { midia.setPositionState(); } catch { /* sem barra */ }
}

function atualizarTelaBloqueada() {
  const s = state.session;
  if (!midia || !s || !$som || $som.paused) return;
  const a = serieAtual(s);
  const it = a && s.items[a.k];
  let title, artist;
  if (!a) {
    title = 'Treino completo ✓';
    artist = 'Abra o app para finalizar';
  } else {
    const serie = `${it.name} · série ${a.j + 1}/${it.done.length}`;
    const detalhe = `${it.reps || '?'} reps${it.weight ? ` · ${it.weight} kg` : ''}`;
    if (descanso) { title = 'Descanso'; artist = `Próxima: ${serie} · ${detalhe}`; }
    else { title = serie; artist = `${detalhe} · ⏭ conclui a série`; }
  }
  const capa = new URL(it?.ex && CATALOGO[it.ex] ? `img/${it.ex}/0.jpg` : 'icon-512.png', location.href).href;
  const chave = [title, artist, capa].join('|');
  if (chave !== metadadosAtuais) {
    metadadosAtuais = chave;
    midia.metadata = new MediaMetadata({ title, artist, album: s.title, artwork: [{ src: capa }] });
  }
  midia.playbackState = 'playing';
  // A barra mostra o descanso; fora dele, o tempo de treino (em blocos de 1 h).
  try {
    if (descanso) {
      const pos = Math.min(descanso.total, Math.max(0, descanso.total - (descanso.fim - Date.now()) / 1000));
      midia.setPositionState({ duration: descanso.total, position: pos, playbackRate: 1 });
    } else {
      const pos = Math.max(0, (Date.now() - (s.startedAt || Date.now())) / 1000);
      midia.setPositionState({ duration: Math.ceil((pos + 1) / 3600) * 3600, position: pos, playbackRate: 1 });
    }
  } catch { /* sem barra */ }
}

function concluirSerieAtual() {
  if (!state.session) return;
  if (descanso) { pararDescanso(); return; }
  const a = serieAtual(state.session);
  if (!a) return;
  marcarSerie(a.k, a.j);
  salvar();
  render();
}

function desfazerUltimaSerie() {
  const s = state.session;
  const ultima = s?.feitas?.at(-1);
  if (!ultima || !s.items[ultima[0]]?.done[ultima[1]]) return;
  marcarSerie(...ultima);
  s.atual = ultima[0];
  pararDescanso();
  salvar();
  render();
}

if (midia) {
  const acaoMidia = (nome, fn) => { try { midia.setActionHandler(nome, fn); } catch { /* não suportado */ } };
  acaoMidia('nexttrack', concluirSerieAtual);
  acaoMidia('previoustrack', desfazerUltimaSerie);
  acaoMidia('seekforward', () => ajustarDescanso(15));
  acaoMidia('seekbackward', () => ajustarDescanso(-15));
  // Play/pause não param o treino: o áudio precisa continuar para os controles ficarem na tela.
  acaoMidia('play', () => $som?.play().then(atualizarTelaBloqueada, () => {}));
  acaoMidia('pause', () => $som?.play().then(atualizarTelaBloqueada, () => {}));
}

// Qualquer toque durante o treino religa o áudio (ex.: depois de reabrir o app).
document.addEventListener('click', () => { if (state.session) { desbloquearAudio(); ligarTelaBloqueada(); } });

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
  html += lembreteBackup();
  html += cardPlano(diaEscolhido);
  html += `<label>Treinar outro dia
    <select data-act="escolher-dia">
      ${DIAS.map((d, i) => `<option value="${i}" ${i === diaEscolhido ? 'selected' : ''}>${d}${state.plan[i].title ? ' — ' + esc(state.plan[i].title) : ''}${i === diaHoje ? ' (hoje)' : ''}</option>`).join('')}
    </select></label>`;
  return html;
}

// Aviso discreto dentro do app (sem notificação) quando o backup está velho.
function lembreteBackup() {
  if (!state.log.length) return '';
  const dias = state.lastBackup ? Math.floor((Date.now() - state.lastBackup) / DIA_MS) : null;
  if (dias !== null && dias < 14) return '';
  return `<div class="card aviso">
    <span>${dias === null ? 'Você ainda não fez backup.' : `Último backup há ${dias} dias.`} Os dados ficam só neste celular.</span>
    <button class="sec" data-act="exportar">Fazer backup</button>
  </div>`;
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
  const tempo = s.startedAt ? ` · começou ${horaDe(s.startedAt)} (${minutos(Date.now() - s.startedAt)} min)` : '';
  let html = `<p class="sub">${esc(s.title)} · ${formatarData(s.date)}${tempo}</p>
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
      ${linhaUltimaVez(it)}
      <div class="series">${it.done.map((d, j) => `<div class="serie-box">
        <button class="serie ${d ? 'on' : ''}" data-act="serie" data-k="${k}" data-j="${j}">${j + 1}</button>
        <span class="sub">${d && it.pesos?.[j] ? esc(it.pesos[j]) : ''}</span>
      </div>`).join('')}</div>
    </div>`;
  });

  html += `<p class="sub dica">${midia ? 'Com a tela bloqueada: ⏭ conclui a série ou pula o descanso, ⏮ desfaz a última série.' : ''}</p>
    <div class="row">
    <button class="primario" data-act="finalizar">Finalizar treino</button>
    <button class="sec" data-act="descartar">Descartar</button>
  </div>`;
  return html;
}

function linhaUltimaVez(it) {
  const u = ultimaVez(it);
  if (!u) return '';
  const feitas = u.it.done.filter(Boolean).length;
  const cargas = textoCargas(u.it);
  return `<p class="ultima">Última vez (${formatarData(u.date).slice(0, 5)}): ${feitas}/${u.it.done.length} séries × ${esc(u.it.reps || '?')}${cargas ? ' · ' + esc(cargas) : ''}</p>`;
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

  html += cardEvolucao();

  registrosOrdenados().forEach((l) => {
    const total = l.items.reduce((a, it) => a + it.done.length, 0);
    const feitos = l.items.reduce((a, it) => a + it.done.filter(Boolean).length, 0);
    html += `<details class="card">
      <summary><span><b>${formatarData(l.date)}</b> · ${esc(l.title)}${duracao(l)}</span><span class="sub">${feitos}/${total}</span></summary>
      <ul class="lista">${l.items.map((it) => `<li><b>${esc(it.name || 'Sem nome')}</b><span>${it.done.filter(Boolean).length}/${it.done.length} × ${esc(it.reps || '?')}${textoCargas(it) ? ` · ${esc(textoCargas(it))}` : ''}</span></li>`).join('')}</ul>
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
  </div>
  <p class="sub versao">Versão ${esc(typeof VERSAO === 'string' ? VERSAO : '?')}</p>`;
  return html;
}

// ---------- Gráfico de evolução de carga ----------

let exGrafico = null; // chave do exercício escolhido
let pontoGrafico = null; // índice do ponto tocado (padrão: o último)

// Por exercício: maior carga feita em cada treino, em ordem de data.
function historicoDeCargas() {
  const porEx = new Map();
  for (const l of [...registrosOrdenados()].reverse()) {
    for (const it of l.items) {
      const kgs = cargasFeitas(it).map(numKg).filter((n) => n > 0);
      if (!kgs.length) continue;
      const chave = chaveEx(it);
      if (!porEx.has(chave)) porEx.set(chave, { nome: it.name || 'Sem nome', pontos: [] });
      porEx.get(chave).pontos.push({ date: l.date, kg: Math.max(...kgs) });
    }
  }
  return porEx;
}

function cardEvolucao() {
  const porEx = historicoDeCargas();
  if (!porEx.size) return '';
  if (!porEx.has(exGrafico)) { exGrafico = [...porEx.keys()][0]; pontoGrafico = null; }
  const { pontos } = porEx.get(exGrafico);
  const sel = pontoGrafico ?? pontos.length - 1;
  const p = pontos[Math.min(sel, pontos.length - 1)];
  const opcoes = [...porEx].sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  return `<div class="card">
    <h3>Evolução da carga</h3>
    <select data-act="grafico-ex">${opcoes.map(([k, v]) => `<option value="${esc(k)}" ${k === exGrafico ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}</select>
    ${graficoSVG(pontos, sel)}
    <p class="sub leitura"><b>${p.kg} kg</b> em ${formatarData(p.date)} · maior carga do treino${pontos.length > 1 ? ' · toque nos pontos' : ''}</p>
  </div>`;
}

function graficoSVG(pontos, sel) {
  const L = 34, R = 10, T = 10, B = 22, W = 320, H = 150;
  const ts = pontos.map((p) => new Date(p.date + 'T12:00').getTime());
  const kgs = pontos.map((p) => p.kg);
  let lo = Math.min(...kgs), hi = Math.max(...kgs);
  if (hi - lo < 4) { lo -= 2; hi += 2; }
  const passo = Math.ceil((hi - lo) / 3 / 2.5) * 2.5; // linhas de grade em múltiplos de 2,5 kg
  lo = Math.max(0, Math.floor(lo / passo) * passo);
  hi = lo + passo * 3;
  const t0 = ts[0], t1 = ts[ts.length - 1];
  const x = (t) => (t1 === t0 ? (L + W - R) / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const y = (kg) => T + (1 - (kg - lo) / (hi - lo)) * (H - T - B);
  const grade = [0, 1, 2, 3].map((i) => lo + passo * i).map((v) =>
    `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g-grade"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const linha = pontos.length > 1 ? `<polyline class="g-linha" points="${pontos.map((p, i) => `${x(ts[i])},${y(p.kg)}`).join(' ')}"/>` : '';
  const marcas = pontos.map((p, i) => `<g data-act="grafico-ponto" data-i="${i}">
      <circle cx="${x(ts[i])}" cy="${y(p.kg)}" r="16" fill="transparent"/>
      <circle cx="${x(ts[i])}" cy="${y(p.kg)}" r="${i === sel ? 6 : 4}" class="g-ponto"/>
    </g>`).join('');
  const datas = `<text x="${L}" y="${H - 4}">${formatarData(pontos[0].date).slice(0, 5)}</text>`
    + (pontos.length > 1 ? `<text x="${W - R}" y="${H - 4}" text-anchor="end">${formatarData(pontos[pontos.length - 1].date).slice(0, 5)}</text>` : '');
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Maior carga por treino, em kg">${grade}${linha}${marcas}${datas}</svg>`;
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
        startedAt: Date.now(),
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

    case 'serie':
      desbloquearAudio();
      manterTelaLigada();
      marcarSerie(k, Number(el.dataset.j));
      break;

    case 'peso': {
      // Ajustar a carga no treino também atualiza o plano, para a próxima vez.
      const it = state.session.items[k];
      it.weight = el.value;
      for (const dia of state.plan) {
        const ex = dia.exercises.find((e) => e.id === it.exId);
        if (ex) ex.weight = el.value;
      }
      salvar();
      atualizarTelaBloqueada();
      return; // sem re-render para não perder o foco
    }

    case 'finalizar': {
      const s = state.session;
      const algum = s.items.some((it) => it.done.some(Boolean));
      if (!algum && !confirm('Nenhuma série marcada. Salvar mesmo assim?')) return;
      state.log.push({ id: uid(), startedAt: s.startedAt, finishedAt: Date.now(), date: s.date, day: s.day, title: s.title, items: s.items });
      state.session = null;
      pararDescanso();
      liberarTela();
      desligarTelaBloqueada();
      break;
    }

    case 'descartar':
      if (!confirm('Descartar este treino? Nada será salvo no histórico.')) return;
      state.session = null;
      pararDescanso();
      liberarTela();
      desligarTelaBloqueada();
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

    case 'grafico-ex':
      exGrafico = el.value;
      pontoGrafico = null;
      render();
      return;

    case 'grafico-ponto':
      pontoGrafico = Number(el.dataset.i);
      render();
      return;

    case 'exportar':
      state.lastBackup = Date.now();
      salvar();
      render();
      baixar(JSON.stringify(state, null, 2), `treino-backup-${hojeISO()}.json`, 'application/json');
      return;

    case 'recarregar':
      location.reload();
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
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.disabled) return;  acao(el.dataset.act, el);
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
  const jaTinhaVersao = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // Procura versão nova sempre que o app volta para a frente.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  });
  // Versão nova instalada: a tela atual ainda roda a antiga até recarregar.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!jaTinhaVersao || atualizacaoPronta) return;
    atualizacaoPronta = true;
    render();
  });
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
