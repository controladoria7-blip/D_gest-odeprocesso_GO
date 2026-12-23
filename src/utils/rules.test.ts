import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addYearsISO,
  canUserCancelValidation,
  canUserCreateActionPlan,
  canUserDecideValidation,
  canUserEditProcessVersion,
  canUserViewActionPlan,
  computeActionPlanSummary,
  computeEffectivePlanStatus,
  computeEffectiveProcessStatus,
  computeIndicatorStatus,
  computeIndicatorSummary,
  computeProcessSummary,
  computeValidationRoundOutcome,
  diffProcessSnapshots,
  filterVisibleActionPlans,
  formatDateBR,
  formatMetaLabel,
  getPendingAreas,
  incrementRevisionLabel,
  incrementVersion,
  isValidationOverdue,
  migrateLegacyProcessStatus,
  permissionsForProfile,
  resolveActionPlanOrigin,
  validateSubmissionRequirements,
} from './rules';
import { ActionPlan, Indicator, ProcessItem, ProcessSnapshot } from '../types/bpm';

test('formatDateBR formats ISO dates into dd/mm/aaaa', () => {
  assert.equal(formatDateBR('2026-11-30'), '30/11/2026');
  assert.equal(formatDateBR('2027-01-31'), '31/01/2027');
  assert.equal(formatDateBR(undefined), '—');
});

test('addYearsISO adds 2 years and handles leap year Feb 29', () => {
  assert.equal(addYearsISO('2025-04-15', 2), '2027-04-15');
  assert.equal(addYearsISO('2024-02-29', 2), '2026-02-28');
  assert.equal(addYearsISO('2024-02-29', 4), '2028-02-29');
});

test('computeEffectiveProcessStatus flags overdue reviews automatically and preserves workflow statuses', () => {
  assert.equal(
    computeEffectiveProcessStatus({ status: 'Vigente', dataRevisao: '2026-01-10' }, '2026-12-23'),
    'Revisão vencida'
  );
  assert.equal(
    computeEffectiveProcessStatus({ status: 'Vigente', dataRevisao: '2027-01-10' }, '2026-12-23'),
    'Vigente'
  );
  assert.equal(
    computeEffectiveProcessStatus({ status: 'Rascunho', dataRevisao: '2025-01-10' }, '2026-12-23'),
    'Rascunho'
  );
  assert.equal(
    computeEffectiveProcessStatus({ status: 'Em validação', dataRevisao: '2025-01-10' }, '2026-12-23'),
    'Em validação'
  );
  assert.equal(
    computeEffectiveProcessStatus({ status: 'Reprovado', dataRevisao: '2025-01-10' }, '2026-12-23'),
    'Reprovado'
  );
  assert.equal(migrateLegacyProcessStatus('Em elaboração'), 'Rascunho');
});

test('computeIndicatorStatus computes maior and menor targets accurately', () => {
  assert.equal(computeIndicatorStatus(5, 5, 'menor', 10), 'Na meta');
  assert.equal(computeIndicatorStatus(4, 5, 'menor', 10), 'Na meta');
  assert.equal(computeIndicatorStatus(5.5, 5, 'menor', 10), 'Atenção');
  assert.equal(computeIndicatorStatus(6, 5, 'menor', 10), 'Fora da meta');
  assert.equal(computeIndicatorStatus(8, 5, 'menor', 10), 'Fora da meta');

  assert.equal(computeIndicatorStatus(95, 95, 'maior', 10), 'Na meta');
  assert.equal(computeIndicatorStatus(91, 95, 'maior', 10), 'Atenção');
  assert.equal(computeIndicatorStatus(78, 90, 'maior', 10), 'Fora da meta');

  assert.equal(computeIndicatorStatus(null, 100, 'maior', 10), 'Pendente');
  assert.equal(computeIndicatorStatus(undefined, 100, 'maior', 10), 'Pendente');
});

test('formatMetaLabel formats symbols correctly', () => {
  assert.equal(formatMetaLabel(5, 'menor', 'dias'), '≤ 5 dias');
  assert.equal(formatMetaLabel(95, 'maior', '%'), '≥ 95%');
});

test('computeProcessSummary counts all effective statuses accurately', () => {
  const sample: Pick<ProcessItem, 'status' | 'dataRevisao'>[] = [
    { status: 'Vigente', dataRevisao: '2027-06-01' },
    { status: 'Vigente', dataRevisao: '2025-06-01' }, // overdue
    { status: 'Em revisão', dataRevisao: '2027-01-01' },
    { status: 'Rascunho', dataRevisao: '2027-01-01' },
    { status: 'Em validação', dataRevisao: '2027-01-01' },
    { status: 'Reprovado', dataRevisao: '2027-01-01' },
  ];
  const summary = computeProcessSummary(sample as ProcessItem[], '2026-12-23');
  assert.deepEqual(summary, {
    total: 6,
    vigentes: 1,
    rascunho: 1,
    emValidacao: 1,
    reprovado: 1,
    emRevisao: 1,
    revisaoVencida: 1,
  });
});

test('computeIndicatorSummary aggregates active KPIs by period', () => {
  const inds: Indicator[] = [
    {
      id: '1',
      nome: 'Cotação',
      processoId: 'p1',
      area: 'Suprimentos',
      formula: '',
      unidade: 'dias',
      meta: 5,
      sentido: 'menor',
      periodicidade: 'Mensal',
      faixaAtencaoPct: 10,
      responsavelAtualizacao: 'Ana',
      areasRelacionadas: [],
      ativo: true,
      historico: [{ periodo: '2026-11', periodoLabel: 'Nov/2026', meta: 5, valorAtingido: 8 }],
    },
    {
      id: '2',
      nome: 'Notas',
      processoId: 'p2',
      area: 'Financeiro',
      formula: '',
      unidade: '%',
      meta: 98,
      sentido: 'maior',
      periodicidade: 'Mensal',
      faixaAtencaoPct: 10,
      responsavelAtualizacao: 'Carlos',
      areasRelacionadas: [],
      ativo: true,
      historico: [{ periodo: '2026-11', periodoLabel: 'Nov/2026', meta: 98, valorAtingido: 99 }],
    },
    {
      id: '3',
      nome: 'Integrações',
      processoId: 'p3',
      area: 'Gestão de Pessoas',
      formula: '',
      unidade: '%',
      meta: 100,
      sentido: 'maior',
      periodicidade: 'Mensal',
      faixaAtencaoPct: 10,
      responsavelAtualizacao: 'Paula',
      areasRelacionadas: [],
      ativo: true,
      historico: [{ periodo: '2026-11', periodoLabel: 'Nov/2026', meta: 100, valorAtingido: null }],
    },
  ];
  assert.deepEqual(computeIndicatorSummary(inds, '2026-11'), {
    ativos: 3,
    naMeta: 1,
    atencao: 0,
    foraDaMeta: 1,
    semAtualizacao: 1,
  });
});

test('getPendingAreas detects areas without responses', () => {
  const plan: ActionPlan = {
    id: 'pl1',
    indicadorId: 'i1',
    periodo: '2026-11',
    periodoLabel: 'Nov/2026',
    causaProvavel: 'Poucos fornecedores homologados',
    acaoCorretiva: 'Homologar 3 novos fornecedores',
    comoSeraFeito: 'Pesquisa e qualificação',
    responsavel: 'Mariana',
    prazo: '2027-01-31',
    situacao: 'Em andamento',
    criadoEm: '2026-12-01T10:00:00Z',
    atualizadoEm: '2026-12-01T10:00:00Z',
    notificacoes: [
      { area: 'Compras', enviadoEm: '2026-12-01T10:00:00Z', reenvios: 0, respondido: true, canal: 'sistema_email_simulado' },
      { area: 'Financeiro', enviadoEm: '2026-12-01T10:00:00Z', reenvios: 0, respondido: true, canal: 'sistema_email_simulado' },
      { area: 'Gerência de Suprimentos', enviadoEm: '2026-12-01T10:00:00Z', reenvios: 0, respondido: false, canal: 'sistema_email_simulado' },
    ],
    respostas: [
      { id: 'r1', autor: 'João', area: 'Compras', mensagem: 'Em andamento', dataHora: '2026-12-02T10:00:00Z' },
      { id: 'r2', autor: 'Fernanda', area: 'Financeiro', mensagem: 'Aprovado', dataHora: '2026-12-03T10:00:00Z' },
    ],
  };
  assert.deepEqual(getPendingAreas(plan), ['Gerência de Suprimentos']);
  assert.equal(computeEffectivePlanStatus(plan, '2026-12-23'), 'Em andamento');
  assert.equal(computeEffectivePlanStatus(plan, '2027-02-05'), 'Atrasado');
});

test('permissionsForProfile enforces RBAC roles cleanly', () => {
  const admin = permissionsForProfile({ id: 'u1', role: 'admin', name: 'A', area: 'Escritório de Processos', email: 'a@x.com' });
  const manager = permissionsForProfile({ id: 'u2', role: 'area_manager', name: 'B', area: 'Suprimentos', email: 'b@x.com' });
  const viewer = permissionsForProfile({ id: 'u3', role: 'viewer', name: 'C', area: 'Diretoria', email: 'c@x.com' });

  assert.equal(admin.canEditInventory, true);
  assert.equal(manager.canEditInventory, false);
  assert.equal(manager.canUpdateIndicator('Suprimentos'), true);
  assert.equal(manager.canUpdateIndicator('Financeiro'), false);
  assert.equal(viewer.canUpdateIndicator('Suprimentos'), false);
  assert.equal(viewer.canExport, true);
});

test('validateSubmissionRequirements blocks missing validator, document, changes, or self-validation', () => {
  const invalid = validateSubmissionRequirements({
    codigo: 'POP-COM-001',
    processo: 'Vendas',
    subprocesso: 'Prospecção',
    responsavel: 'Camila',
    aprovador: 'Geraldo',
    validatorIds: ['u-camila'],
    requesterId: 'u-camila',
    hasDocument: false,
    mudancasVersao: '',
    prazoResposta: '',
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.errors.length, 4);

  const valid = validateSubmissionRequirements({
    codigo: 'POP-COM-001',
    processo: 'Vendas',
    subprocesso: 'Prospecção',
    responsavel: 'Camila',
    aprovador: 'Geraldo',
    validatorIds: ['u-ricardo', 'u-helena'],
    requesterId: 'u-camila',
    hasDocument: true,
    mudancasVersao: 'Inclusão do fluxo de margem.',
    prazoResposta: '2026-12-30',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.errors.length, 0);
});

test('validation round outcome requires all approvals and fails fast on single rejection', () => {
  assert.equal(
    computeValidationRoundOutcome([
      { decisao: 'aprovado' },
      { decisao: 'pendente' },
    ]),
    undefined
  );
  assert.equal(
    computeValidationRoundOutcome([
      { decisao: 'aprovado' },
      { decisao: 'reprovado' },
    ]),
    'reprovado'
  );
  assert.equal(
    computeValidationRoundOutcome([
      { decisao: 'aprovado' },
      { decisao: 'aprovado' },
    ]),
    'aprovado'
  );
});

test('validation permissions lock edits and restrict decisions to selected validators', () => {
  const proc: Pick<ProcessItem, 'status' | 'validacaoAtual'> = {
    status: 'Em validação',
    validacaoAtual: {
      rodada: 1,
      versao: '2.0',
      solicitanteId: 'u-camila',
      solicitanteNome: 'Camila Mendes',
      solicitanteEmail: 'c@ggo.com',
      solicitanteArea: 'Escritório de Processos',
      mensagem: 'Favor validar',
      prazoResposta: '2026-12-20',
      enviadoEm: '2026-12-18T10:00:00Z',
      validadores: [
        { userId: 'u-ricardo', name: 'Ricardo', email: 'r@ggo.com', area: 'Suprimentos', decisao: 'aprovado', enviadoEm: '2026-12-18T10:00:00Z', reenvios: 0 },
        { userId: 'u-helena', name: 'Helena', email: 'h@ggo.com', area: 'Diretoria', decisao: 'pendente', enviadoEm: '2026-12-18T10:00:00Z', reenvios: 0 },
      ],
    },
  };

  assert.equal(canUserEditProcessVersion(proc, { role: 'admin' }), false);
  assert.equal(canUserDecideValidation(proc, 'u-camila'), false); // requester
  assert.equal(canUserDecideValidation(proc, 'u-ricardo'), false); // already approved
  assert.equal(canUserDecideValidation(proc, 'u-helena'), true); // pending validator
  assert.equal(canUserDecideValidation(proc, 'u-other'), false); // not selected
  assert.equal(canUserCancelValidation(proc, { id: 'u-camila', role: 'admin' }), true);
  assert.equal(canUserCancelValidation(proc, { id: 'u-helena', role: 'viewer' }), false);
  assert.equal(isValidationOverdue(proc.validacaoAtual, '2026-12-23'), true);
  assert.equal(isValidationOverdue(proc.validacaoAtual, '2026-12-19'), false);
});

test('version helpers and snapshot diff track changes accurately', () => {
  assert.equal(incrementVersion('1.0'), '2.0');
  assert.equal(incrementVersion('v2.0'), '3.0');
  assert.equal(incrementRevisionLabel('Rev. 02'), 'Rev. 03');

  const prev: ProcessSnapshot = {
    versao: '1.0',
    revisaoNumero: 'Rev. 01',
    macroprocessoId: 'mac-com',
    processo: 'Vendas',
    subprocesso: 'Prospecção',
    tipoDocumento: 'POP',
    codigo: 'POP-COM-001',
    dataElaboracao: '2025-01-01',
    dataRevisao: '2027-01-01',
    responsavel: 'Eduardo',
    aprovador: 'Geraldo',
    area: 'Comercial',
    objetivo: 'Objetivo antigo',
    escopo: 'Escopo igual',
    etapasResumo: ['Etapa 1'],
    salvoEm: '2025-01-01T10:00:00Z',
  };

  const diffs = diffProcessSnapshots(prev, {
    versao: '2.0',
    revisaoNumero: 'Rev. 02',
    processo: 'Vendas',
    subprocesso: 'Prospecção',
    tipoDocumento: 'POP',
    dataRevisao: '2027-01-01',
    responsavel: 'Eduardo',
    aprovador: 'Geraldo',
    objetivo: 'Objetivo atualizado',
    escopo: 'Escopo igual',
    etapasResumo: ['Etapa 1', 'Etapa 2'],
    anexoDocumento: { name: 'pop-v2.pdf', type: 'application/pdf', size: 1024, uploadedAt: '2026-12-23T10:00:00Z' },
  });

  assert.equal(diffs.length, 5);
  assert.equal(diffs.some((d) => d.campo === 'Objetivo'), true);
  assert.equal(diffs.some((d) => d.campo === 'Documento anexado'), true);
  assert.equal(diffs.some((d) => d.campo === 'Escopo'), false);
});

test('action plan visibility strictly restricts access to linked notificado/compartilhado users', () => {
  const basePlan: ActionPlan = {
    id: 'pl-vis',
    causaProvavel: 'Causa',
    acaoCorretiva: 'Ação',
    comoSeraFeito: 'Como',
    responsavel: 'Camila',
    prazo: '2027-01-15',
    situacao: 'Em andamento',
    criadoEm: '2026-12-01T10:00:00Z',
    atualizadoEm: '2026-12-01T10:00:00Z',
    notificacoes: [],
    respostas: [],
    usuariosVinculados: [
      { userId: 'u-camila', name: 'Camila', email: 'c@ggo.com', area: 'Processos', papel: 'compartilhado', adicionadoEm: '2026-12-01T10:00:00Z' },
      { userId: 'u-ricardo', name: 'Ricardo', email: 'r@ggo.com', area: 'Suprimentos', papel: 'notificado', adicionadoEm: '2026-12-01T10:00:00Z' },
    ],
  };

  assert.equal(canUserViewActionPlan(basePlan, 'u-camila'), true);
  assert.equal(canUserViewActionPlan(basePlan, 'u-ricardo'), true);
  assert.equal(canUserViewActionPlan(basePlan, 'u-helena'), false);
  assert.equal(canUserViewActionPlan({ usuariosVinculados: [] }, 'u-camila'), false);

  const visibleHelena = filterVisibleActionPlans([basePlan], 'u-helena');
  assert.equal(visibleHelena.length, 0);
  const visibleRicardo = filterVisibleActionPlans([basePlan], 'u-ricardo');
  assert.equal(visibleRicardo.length, 1);

  assert.equal(canUserCreateActionPlan({ role: 'admin' }), true);
  assert.equal(canUserCreateActionPlan({ role: 'area_manager' }), true);
  assert.equal(canUserCreateActionPlan({ role: 'viewer' }), false);
});

test('resolveActionPlanOrigin and computeActionPlanSummary handle all origins and overdue dates', () => {
  assert.equal(resolveActionPlanOrigin({ indicadorId: 'ind-1' }), 'indicador');
  assert.equal(resolveActionPlanOrigin({ processoId: 'proc-1' }), 'processo');
  assert.equal(resolveActionPlanOrigin({}), 'avulso');
  assert.equal(resolveActionPlanOrigin({ origem: 'avulso', processoId: 'proc-1' }), 'avulso');

  const plans: ActionPlan[] = [
    {
      id: '1', causaProvavel: '', acaoCorretiva: '', comoSeraFeito: '', responsavel: '',
      prazo: '2027-02-01', situacao: 'Não iniciado', criadoEm: '', atualizadoEm: '', notificacoes: [], respostas: [],
    },
    {
      id: '2', causaProvavel: '', acaoCorretiva: '', comoSeraFeito: '', responsavel: '',
      prazo: '2027-02-01', situacao: 'Em andamento', criadoEm: '', atualizadoEm: '', notificacoes: [], respostas: [],
    },
    {
      id: '3', causaProvavel: '', acaoCorretiva: '', comoSeraFeito: '', responsavel: '',
      prazo: '2026-12-01', situacao: 'Em andamento', criadoEm: '', atualizadoEm: '', notificacoes: [], respostas: [],
    },
    {
      id: '4', causaProvavel: '', acaoCorretiva: '', comoSeraFeito: '', responsavel: '',
      prazo: '2026-11-01', situacao: 'Concluído', criadoEm: '', atualizadoEm: '', notificacoes: [], respostas: [],
    },
  ];
  assert.deepEqual(computeActionPlanSummary(plans, '2026-12-23'), {
    total: 4,
    naoIniciado: 1,
    emAndamento: 1,
    atrasado: 1,
    concluido: 1,
  });
});
