const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function app() {
  const root = path.resolve(__dirname, '..');
  const context = vm.createContext({ TextDecoder, navigator: {}, localStorage: { getItem: () => null } });
  vm.runInContext(fs.readFileSync(path.join(root, 'exercicios.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8').split('// ---------- Estado de tela')[0], context);
  return vm.runInContext('({ textoDoArquivo, planoDoCSV, csvDoPlano, setPlan(plan) { state.plan = plan; } })', context);
}

test('importa o formato original, acentos, decimais e observações entre aspas', () => {
  const { planoDoCSV } = app();
  const plan = planoDoCSV('\uFEFFdia;treino;exercicio;series;repeticoes;carga_kg;descanso_s;observacao;catalogo\r\nSegunda;Upper;Nome próprio;2;8-12;2,5;120;"Pausa; controlar a descida";Side_Lateral_Raise');
  const e = plan[1].exercises[0];
  assert.equal(plan[1].title, 'Upper');
  assert.equal(e.ex, 'Side_Lateral_Raise');
  assert.equal(e.sets, 2);
  assert.equal(e.weight, '2.5');
  assert.equal(e.rest, 120);
  assert.equal(e.notes, 'Pausa; controlar a descida');
  assert.equal(e.name, 'Nome próprio');
});

test('importa fichas com limites, ordena exercícios e conserva nomes sem equivalente', () => {
  const api = app();
  const csv = 'Dia,Ficha,Treino,Ordem,Exercício,Séries efetivas,Repetições mínimas,Repetições máximas,Carga inicial mínima (kg),Carga inicial máxima (kg),Descanso mínimo (s),Descanso máximo (s),Observações\n'
    + 'Segunda-feira,A,Upper,2,Rosca direta na polia,2,10,15,25,30,60,90,Controlar a descida.\n'
    + 'Segunda-feira,A,Upper,1,Supino inclinado na máquina,3,8,12,20,20,120,180,\n'
    + 'Terça-feira,B,Lower,1,Abdominal na máquina,2,12,15,,,60,90,Ajustar carga.\n'
    + 'Quinta-feira,C,Push,1,Tríceps francês na polia,2,10,15,,,120,120,\n';
  const plan = api.planoDoCSV(csv);
  assert.deepEqual(Array.from(plan, p => p.exercises.length), [0, 2, 1, 0, 1, 0, 0]);
  const [supino, rosca] = plan[1].exercises;
  assert.equal(supino.ex, 'Leverage_Incline_Chest_Press');
  assert.equal(supino.reps, '8-12');
  assert.equal(supino.rest, 180);
  assert.equal(supino.notes, 'Descanso: 120-180 s.');
  assert.equal(rosca.sets, 2);
  assert.equal(rosca.weight, '25');
  assert.equal(rosca.notes, 'Controlar a descida. Carga inicial: 25-30 kg. Descanso: 60-90 s.');
  for (const day of [2, 4]) {
    assert.equal(plan[day].exercises[0].weight, '');
    assert.equal(plan[day].exercises[0].custom, true);
    assert.equal(plan[day].exercises[0].ex, '');
  }
  api.setPlan(plan);
  const reimported = api.planoDoCSV(api.csvDoPlano());
  const withoutIds = p => JSON.parse(JSON.stringify(p, (k, v) => k === 'id' ? undefined : v));
  assert.deepEqual(withoutIds(reimported), withoutIds(plan));
});

test('rejeita um dia desconhecido antes de substituir o plano', () => {
  assert.throws(() => app().planoDoCSV('dia,exercicio\nInválido,Agachamento'), /Dia não reconhecido/);
});

test('aceita linhas vazias iniciais, sep do Excel, tabulações e finais de linha CR', () => {
  for (const sep of [';', ',', '\t']) {
    const csv = `\uFEFF\r\nsep=${sep}\r\n\r\nDia${sep}Exercício${sep}series\rSegunda${sep}Agachamento Hack${sep}2\r`;
    const plan = app().planoDoCSV(csv);
    assert.equal(plan[1].exercises[0].ex, 'Hack_Squat');
    assert.equal(plan[1].exercises[0].sets, 2);
  }
  assert.equal(app().planoDoCSV('\n\nDia;Exercício\nSegunda;Agachamento Hack')[1].exercises.length, 1);
});

test('lê arquivos UTF-8, UTF-16 e Windows-1252 sem perder o cabeçalho Exercício', async () => {
  const csv = 'Dia;Exercício\r\nSegunda;Agachamento Hack';
  const utf16le = Buffer.from('\uFEFF' + csv, 'utf16le');
  const utf16be = Buffer.from(utf16le).swap16();
  for (const bytes of [Buffer.from(csv), utf16le, utf16be, Buffer.from(csv, 'latin1')]) {
    const api = app();
    const text = await api.textoDoArquivo({ arrayBuffer: async () => Uint8Array.from(bytes).buffer });
    assert.equal(api.planoDoCSV(text)[1].exercises[0].ex, 'Hack_Squat');
  }
});

test('informa os cabeçalhos encontrados quando faltam as colunas obrigatórias', () => {
  assert.throws(() => app().planoDoCSV('nome;series\nSupino;3'), /Cabeçalhos encontrados: nome \| series/);
});
