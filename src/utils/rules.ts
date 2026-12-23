import {
  ActionPlan,
  ActionPlanStatus,
  ActiveProfile,
  Indicator,
  IndicatorDirection,
  IndicatorStatus,
  PeriodEntry,
  ProcessItem,
  ProcessSnapshot,
  ProcessStatus,
  ValidationRound,
  ValidationValidatorStatus,
} from '../types/bpm';

export const MONTH_LABELS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateBR(isoDate?: string): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDateTimeBR(isoDateTime?: string): string {
  if (!isoDateTime) return '—';
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return isoDateTime;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} às ${hours}:${minutes}`;
}

export function addYearsISO(isoDate: string, years: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const y = Number(match[1]) + years;
  const m = Number(match[2]);
  const d = Number(match[3]);
  // Handle Feb 29 safely
  const safeDay = m === 2 && d === 29 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 28 : d;
  return `${y}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

export function periodKeyToLabel(periodKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (!match) return periodKey;
  const monthIdx = Number(match[2]) - 1;
  const label = MONTH_LABELS_PT[monthIdx] ?? match[2];
  return `${label}/${match[1]}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function migrateLegacyProcessStatus(status: string): ProcessStatus {
  if (status === 'Em elaboração') return 'Rascunho';
  if (
    status === 'Vigente' ||
    status === 'Rascunho' ||
    status === 'Em validação' ||
    status === 'Reprovado' ||
    status === 'Em revisão' ||
    status === 'Revisão vencida'
  ) {
    return status;
  }
  return 'Rascunho';
}

export function computeEffectiveProcessStatus(
  process: Pick<ProcessItem, 'status' | 'dataRevisao'>,
  referenceDateISO: string = getTodayISO()
): ProcessStatus {
  const normalized = migrateLegacyProcessStatus(process.status);
  if (
    normalized === 'Rascunho' ||
    normalized === 'Em validação' ||
    normalized === 'Reprovado'
  ) {
    return normalized;
  }
  if (process.dataRevisao && process.dataRevisao < referenceDateISO) {
    return 'Revisão vencida';
  }
  return normalized === 'Revisão vencida' ? 'Vigente' : normalized;
}

export function computeProcessSummary(
  processos: ProcessItem[],
  referenceDateISO: string = getTodayISO()
) {
  let vigentes = 0;
  let rascunho = 0;
  let emValidacao = 0;
  let reprovado = 0;
  let emRevisao = 0;
  let revisaoVencida = 0;

  for (const p of processos) {
    const eff = computeEffectiveProcessStatus(p, referenceDateISO);
    if (eff === 'Vigente') vigentes++;
    else if (eff === 'Rascunho') rascunho++;
    else if (eff === 'Em validação') emValidacao++;
    else if (eff === 'Reprovado') reprovado++;
    else if (eff === 'Em revisão') emRevisao++;
    else if (eff === 'Revisão vencida') revisaoVencida++;
  }

  return {
    total: processos.length,
    vigentes,
    rascunho,
    emValidacao,
    reprovado,
    emRevisao,
    revisaoVencida,
  };
}

export function incrementVersion(versao: string): string {
  const clean = (versao || '1.0').trim().replace(/^v/i, '');
  const major = parseInt(clean.split('.')[0], 10);
  if (Number.isNaN(major) || major < 1) return '2.0';
  return `${major + 1}.0`;
}

export function incrementRevisionLabel(rev: string): string {
  const match = /(\d+)/.exec(rev || '');
  const num = match ? parseInt(match[1], 10) + 1 : 2;
  return `Rev. ${String(num).padStart(2, '0')}`;
}

export function createProcessSnapshot(proc: ProcessItem, savedAt?: string): ProcessSnapshot {
  return {
    versao: proc.versao || '1.0',
    revisaoNumero: proc.revisaoNumero,
    macroprocessoId: proc.macroprocessoId,
    processo: proc.processo,
    subprocesso: proc.subprocesso,
    tipoDocumento: proc.tipoDocumento,
    codigo: proc.codigo,
    dataElaboracao: proc.dataElaboracao,
    dataRevisao: proc.dataRevisao,
    responsavel: proc.responsavel,
    aprovador: proc.aprovador,
    area: proc.area,
    objetivo: proc.objetivo,
    escopo: proc.escopo,
    etapasResumo: [...proc.etapasResumo],
    anexoDocumento: proc.anexoDocumento ? { ...proc.anexoDocumento } : undefined,
    anexoMapa: proc.anexoMapa ? { ...proc.anexoMapa } : undefined,
    mudancasVersao: proc.mudancasVersao,
    salvoEm: savedAt ?? new Date().toISOString(),
  };
}

export function validateSubmissionRequirements(params: {
  codigo: string;
  processo: string;
  subprocesso: string;
  responsavel: string;
  aprovador: string;
  validatorIds: string[];
  requesterId: string;
  hasDocument: boolean;
  mudancasVersao: string;
  prazoResposta: string;
}): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!params.codigo.trim() || !params.processo.trim() || !params.subprocesso.trim()) {
    errors.push('Preencha código, processo e subprocesso.');
  }
  if (!params.responsavel.trim() || !params.aprovador.trim()) {
    errors.push('Informe o responsável e o aprovador.');
  }
  if (!params.validatorIds.length) {
    errors.push('Selecione pelo menos um validador.');
  }
  if (params.validatorIds.includes(params.requesterId)) {
    errors.push('O solicitante não pode validar o próprio envio.');
  }
  if (!params.hasDocument) {
    errors.push('Anexe o documento (PDF ou Word) antes de enviar para validação.');
  }
  if (!params.mudancasVersao.trim()) {
    errors.push('Descreva o que mudou nesta versão.');
  }
  if (!params.prazoResposta) {
    errors.push('Defina o prazo de resposta para os validadores.');
  }
  return { ok: errors.length === 0, errors };
}

export function computeValidationRoundOutcome(
  validadores: Pick<ValidationValidatorStatus, 'decisao'>[]
): 'aprovado' | 'reprovado' | undefined {
  if (!validadores.length) return undefined;
  if (validadores.some((v) => v.decisao === 'reprovado')) {
    return 'reprovado';
  }
  if (validadores.every((v) => v.decisao === 'aprovado')) {
    return 'aprovado';
  }
  return undefined;
}

export function isValidationOverdue(
  round?: Pick<ValidationRound, 'prazoResposta' | 'resultado'>,
  referenceDateISO: string = getTodayISO()
): boolean {
  if (!round || round.resultado) return false;
  return Boolean(round.prazoResposta && round.prazoResposta < referenceDateISO);
}

export function canUserDecideValidation(
  process: Pick<ProcessItem, 'status' | 'validacaoAtual'>,
  userId: string
): boolean {
  if (process.status !== 'Em validação') return false;
  const round = process.validacaoAtual;
  if (!round || round.resultado) return false;
  if (round.solicitanteId === userId) return false;
  return round.validadores.some((v) => v.userId === userId && v.decisao === 'pendente');
}

export function canUserCancelValidation(
  process: Pick<ProcessItem, 'status' | 'validacaoAtual'>,
  user: Pick<ActiveProfile, 'id' | 'role'>
): boolean {
  if (process.status !== 'Em validação' || !process.validacaoAtual || process.validacaoAtual.resultado) {
    return false;
  }
  return user.id === process.validacaoAtual.solicitanteId || user.role === 'admin';
}

export function canUserEditProcessVersion(
  process: Pick<ProcessItem, 'status'> | null,
  user: Pick<ActiveProfile, 'role'>
): boolean {
  if (user.role !== 'admin') return false;
  if (!process) return true;
  return process.status !== 'Em validação';
}

export function countPendingValidationsForUser(
  processos: ProcessItem[],
  userId: string
): number {
  return processos.filter((p) => canUserDecideValidation(p, userId)).length;
}

export interface SnapshotDiffItem {
  campo: string;
  anterior: string;
  atual: string;
}

export function diffProcessSnapshots(
  prev: ProcessSnapshot | undefined,
  current: Pick<
    ProcessItem,
    | 'versao'
    | 'revisaoNumero'
    | 'processo'
    | 'subprocesso'
    | 'tipoDocumento'
    | 'dataRevisao'
    | 'responsavel'
    | 'aprovador'
    | 'objetivo'
    | 'escopo'
    | 'etapasResumo'
    | 'anexoDocumento'
    | 'anexoMapa'
  >
): SnapshotDiffItem[] {
  if (!prev) return [];
  const diffs: SnapshotDiffItem[] = [];
  const compare = (campo: string, a: string, b: string) => {
    const cleanA = (a || '').trim() || '—';
    const cleanB = (b || '').trim() || '—';
    if (cleanA !== cleanB) diffs.push({ campo, anterior: cleanA, atual: cleanB });
  };

  compare('Versão', prev.versao, current.versao);
  compare('Nº da revisão', prev.revisaoNumero, current.revisaoNumero);
  compare('Tipo de documento', prev.tipoDocumento, current.tipoDocumento);
  compare('Processo', prev.processo, current.processo);
  compare('Subprocesso', prev.subprocesso, current.subprocesso);
  compare('Próxima revisão', formatDateBR(prev.dataRevisao), formatDateBR(current.dataRevisao));
  compare('Responsável', prev.responsavel, current.responsavel);
  compare('Aprovador', prev.aprovador, current.aprovador);
  compare('Objetivo', prev.objetivo, current.objetivo);
  compare('Escopo', prev.escopo, current.escopo);
  compare('Etapas', prev.etapasResumo.join('\n'), current.etapasResumo.join('\n'));
  compare(
    'Documento anexado',
    prev.anexoDocumento?.name ?? 'Sem anexo',
    current.anexoDocumento?.name ?? 'Sem anexo'
  );
  compare(
    'Mapa anexado',
    prev.anexoMapa?.name ?? 'Sem anexo',
    current.anexoMapa?.name ?? 'Sem anexo'
  );
  return diffs;
}

/**
 * Calculates indicator status automatically based on direction and tolerance band.
 * - Na meta: met or exceeded the target
 * - Atenção: deviation <= faixaAtencaoPct (default 10%)
 * - Fora da meta: deviation > faixaAtencaoPct
 * - Pendente: no value registered
 */
export function computeIndicatorStatus(
  valor: number | null | undefined,
  meta: number,
  sentido: IndicatorDirection,
  faixaAtencaoPct = 10
): IndicatorStatus {
  if (valor === null || valor === undefined || Number.isNaN(valor)) {
    return 'Pendente';
  }

  if (sentido === 'maior') {
    if (valor >= meta) return 'Na meta';
    if (meta === 0) return 'Fora da meta';
    const desvioPct = ((meta - valor) / Math.abs(meta)) * 100;
    return desvioPct <= faixaAtencaoPct + 1e-9 ? 'Atenção' : 'Fora da meta';
  } else {
    if (valor <= meta) return 'Na meta';
    if (meta === 0) return 'Fora da meta';
    const desvioPct = ((valor - meta) / Math.abs(meta)) * 100;
    return desvioPct <= faixaAtencaoPct + 1e-9 ? 'Atenção' : 'Fora da meta';
  }
}

export function getPeriodEntry(
  indicator: Indicator,
  periodoKey?: string
): PeriodEntry | undefined {
  if (!indicator.historico.length) return undefined;
  const sorted = [...indicator.historico].sort((a, b) => a.periodo.localeCompare(b.periodo));
  if (!periodoKey) return sorted[sorted.length - 1];
  return sorted.find((h) => h.periodo === periodoKey);
}

export function computeIndicatorPeriodStatus(
  indicator: Indicator,
  periodoKey?: string
): IndicatorStatus {
  const entry = getPeriodEntry(indicator, periodoKey);
  if (!entry) return 'Pendente';
  return computeIndicatorStatus(
    entry.valorAtingido,
    entry.meta ?? indicator.meta,
    indicator.sentido,
    indicator.faixaAtencaoPct
  );
}

export function computeIndicatorSummary(
  indicadores: Indicator[],
  periodoKey?: string
) {
  const ativos = indicadores.filter((i) => i.ativo);
  let naMeta = 0;
  let atencao = 0;
  let foraDaMeta = 0;
  let semAtualizacao = 0;

  for (const ind of ativos) {
    const status = computeIndicatorPeriodStatus(ind, periodoKey);
    if (status === 'Na meta') naMeta++;
    else if (status === 'Atenção') atencao++;
    else if (status === 'Fora da meta') foraDaMeta++;
    else semAtualizacao++;
  }

  return {
    ativos: ativos.length,
    naMeta,
    atencao,
    foraDaMeta,
    semAtualizacao,
  };
}

export function formatIndicatorValue(value: number | null | undefined, unidade: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'Pendente';
  const formatted = Number.isInteger(value)
    ? String(value)
    : value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  if (unidade === '%') return `${formatted}%`;
  return `${formatted} ${unidade}`;
}

export function formatMetaLabel(meta: number, sentido: IndicatorDirection, unidade: string): string {
  const op = sentido === 'maior' ? '≥' : '≤';
  const formatted = Number.isInteger(meta)
    ? String(meta)
    : meta.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  if (unidade === '%') return `${op} ${formatted}%`;
  return `${op} ${formatted} ${unidade}`;
}

export function computeEffectivePlanStatus(
  plan: Pick<ActionPlan, 'situacao' | 'prazo'>,
  referenceDateISO: string = getTodayISO()
): ActionPlanStatus {
  if (plan.situacao === 'Concluído') return 'Concluído';
  if (plan.prazo && plan.prazo < referenceDateISO) return 'Atrasado';
  return plan.situacao;
}

export function getPendingAreas(plan: ActionPlan): string[] {
  const respondedSet = new Set(plan.respostas.map((r) => r.area.toLowerCase()));
  return plan.notificacoes
    .filter((n) => !n.respondido && !respondedSet.has(n.area.toLowerCase()))
    .map((n) => n.area);
}

export function requiresActionPlan(status: IndicatorStatus): boolean {
  return status === 'Fora da meta';
}

export function allowsActionPlan(status: IndicatorStatus): boolean {
  return status === 'Atenção' || status === 'Fora da meta';
}

export function resolveActionPlanOrigin(
  plan: Pick<ActionPlan, 'origem' | 'indicadorId' | 'processoId'>
): 'indicador' | 'processo' | 'avulso' {
  if (plan.origem) return plan.origem;
  if (plan.indicadorId) return 'indicador';
  if (plan.processoId) return 'processo';
  return 'avulso';
}

export function canUserViewActionPlan(
  plan: Pick<ActionPlan, 'usuariosVinculados'>,
  userId: string
): boolean {
  if (!userId || !Array.isArray(plan.usuariosVinculados) || plan.usuariosVinculados.length === 0) {
    return false;
  }
  return plan.usuariosVinculados.some(
    (u) => u.userId === userId && (u.papel === 'notificado' || u.papel === 'compartilhado')
  );
}

export function getUserActionPlanLink(
  plan: Pick<ActionPlan, 'usuariosVinculados'>,
  userId: string
) {
  return plan.usuariosVinculados?.find((u) => u.userId === userId);
}

export function filterVisibleActionPlans(
  planos: ActionPlan[],
  userId: string
): ActionPlan[] {
  return planos.filter((p) => canUserViewActionPlan(p, userId));
}

export function computeActionPlanSummary(
  planos: ActionPlan[],
  referenceDateISO: string = getTodayISO()
) {
  let naoIniciado = 0;
  let emAndamento = 0;
  let atrasado = 0;
  let concluido = 0;

  for (const p of planos) {
    const eff = computeEffectivePlanStatus(p, referenceDateISO);
    if (eff === 'Concluído') concluido++;
    else if (eff === 'Atrasado') atrasado++;
    else if (eff === 'Em andamento') emAndamento++;
    else naoIniciado++;
  }

  return {
    total: planos.length,
    naoIniciado,
    emAndamento,
    atrasado,
    concluido,
  };
}

export function canUserCreateActionPlan(profile: Pick<ActiveProfile, 'role'>): boolean {
  return profile.role === 'admin' || profile.role === 'area_manager';
}

export function permissionsForProfile(profile: ActiveProfile) {
  const isAdmin = profile.role === 'admin';
  const isAreaManager = profile.role === 'area_manager';
  return {
    canEditMacroprocesses: isAdmin,
    canEditInventory: isAdmin,
    canCreateIndicator: isAdmin,
    canEditSettings: isAdmin,
    canUpdateIndicator: (area: string) =>
      isAdmin || (isAreaManager && area.toLowerCase() === profile.area.toLowerCase()),
    canCreateOrEditPlan: (area: string) =>
      isAdmin || (isAreaManager && area.toLowerCase() === profile.area.toLowerCase()),
    canRespondNotification: (targetAreas: string[]) =>
      isAdmin ||
      (isAreaManager &&
        targetAreas.some((a) => a.toLowerCase() === profile.area.toLowerCase())),
    canExport: true,
    isViewer: profile.role === 'viewer',
  };
}
