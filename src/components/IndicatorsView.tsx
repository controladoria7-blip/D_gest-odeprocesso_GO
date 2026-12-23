import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  ActionPlan,
  ActiveProfile,
  Indicator,
  IndicatorDirection,
  IndicatorPeriodicity,
  IndicatorStatus,
  ProcessItem,
} from '../types/bpm';
import {
  canUserViewActionPlan,
  computeIndicatorPeriodStatus,
  computeIndicatorStatus,
  computeIndicatorSummary,
  formatIndicatorValue,
  formatMetaLabel,
  getPendingAreas,
  getPeriodEntry,
  permissionsForProfile,
} from '../utils/rules';
import { exportIndicatorsExcel, exportIndicatorsPDF } from '../utils/exports';
import { StatusText } from './StatusText';
import { Modal } from './Modal';
import { DarkKpiItem, DarkKpiPanel } from './DarkKpiPanel';

interface IndicatorsViewProps {
  indicadores: Indicator[];
  processos: ProcessItem[];
  planosAcao: ActionPlan[];
  areas: string[];
  activeProfile: ActiveProfile;
  initialSearch?: string;
  onClearInitialSearch?: () => void;
  onSaveIndicator: (indicator: Indicator) => void;
  onOpenUpdateModal: (indicator: Indicator, periodo?: string) => void;
  onOpenPlanModal: (indicator: Indicator, periodo: string, periodoLabel: string) => void;
  onNotify: (msg: string) => void;
}

const INDICATOR_STATUSES: IndicatorStatus[] = ['Na meta', 'Atenção', 'Fora da meta', 'Pendente'];
const PERIODICITIES: IndicatorPeriodicity[] = ['Mensal', 'Bimestral', 'Trimestral', 'Semestral'];

function TrendSparkline({ indicator }: { indicator: Indicator }) {
  const sorted = [...indicator.historico]
    .sort((a, b) => a.periodo.localeCompare(b.periodo))
    .slice(-6)
    .filter((h) => h.valorAtingido !== null);

  if (sorted.length < 2) {
    return <span className="text-xs text-[#8C979B]">Sem série</span>;
  }

  const values = sorted.map((s) => s.valorAtingido as number);
  const min = Math.min(...values, indicator.meta);
  const max = Math.max(...values, indicator.meta);
  const range = max - min || 1;
  const w = 92;
  const h = 28;
  const pad = 4;

  const pts = values.map((v, idx) => {
    const x = pad + (idx / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / range) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const last = sorted[sorted.length - 1];
  const lastStatus = computeIndicatorStatus(
    last.valorAtingido,
    last.meta ?? indicator.meta,
    indicator.sentido,
    indicator.faixaAtencaoPct
  );
  const strokeColor =
    lastStatus === 'Na meta'
      ? '#4B9866'
      : lastStatus === 'Atenção'
      ? '#C2A24E'
      : '#CE4247';

  const metaY = h - pad - ((indicator.meta - min) / range) * (h - pad * 2);

  return (
    <svg width={w} height={h} className="overflow-visible" aria-hidden="true">
      <line
        x1={pad}
        x2={w - pad}
        y1={metaY}
        y2={metaY}
        stroke="#B8C8BD"
        strokeDasharray="3 2"
        strokeWidth="1"
      />
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}

export function IndicatorsView({
  indicadores,
  processos,
  planosAcao,
  areas,
  activeProfile,
  initialSearch,
  onClearInitialSearch,
  onSaveIndicator,
  onOpenUpdateModal,
  onOpenPlanModal,
  onNotify,
}: IndicatorsViewProps) {
  const perms = permissionsForProfile(activeProfile);
  const [search, setSearch] = useState('');
  const [filterArea, setFilterArea] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterPeriodo, setFilterPeriodo] = useState('2026-11');

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      onClearInitialSearch?.();
    }
  }, [initialSearch, onClearInitialSearch]);

  // Indicator create/edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Indicator | null>(null);
  const [formNome, setFormNome] = useState('');
  const [formProcessoId, setFormProcessoId] = useState('');
  const [formArea, setFormArea] = useState(areas[0] ?? 'Suprimentos');
  const [formFormula, setFormFormula] = useState('');
  const [formUnidade, setFormUnidade] = useState('%');
  const [formMeta, setFormMeta] = useState('95');
  const [formSentido, setFormSentido] = useState<IndicatorDirection>('maior');
  const [formPeriodicidade, setFormPeriodicidade] = useState<IndicatorPeriodicity>('Mensal');
  const [formFaixa, setFormFaixa] = useState('10');
  const [formResp, setFormResp] = useState('');
  const [formAreasRel, setFormAreasRel] = useState<string[]>([]);
  const [formError, setFormError] = useState('');

  const processMap = useMemo(() => {
    const map: Record<string, ProcessItem> = {};
    for (const p of processos) map[p.id] = p;
    return map;
  }, [processos]);

  const availablePeriods = useMemo(() => {
    const map = new Map<string, string>();
    for (const ind of indicadores) {
      for (const h of ind.historico) map.set(h.periodo, h.periodoLabel);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [indicadores]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indicadores.filter((ind) => {
      const status = computeIndicatorPeriodStatus(ind, filterPeriodo);
      if (filterArea !== 'ALL' && ind.area !== filterArea) return false;
      if (filterStatus !== 'ALL' && status !== filterStatus) return false;
      if (q) {
        const proc = processMap[ind.processoId];
        const hay = `${ind.nome} ${ind.area} ${proc?.subprocesso ?? ''} ${proc?.processo ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [indicadores, search, filterArea, filterStatus, filterPeriodo, processMap]);

  const summary = useMemo(
    () => computeIndicatorSummary(indicadores, filterPeriodo),
    [indicadores, filterPeriodo]
  );

  const openCreateModal = () => {
    setEditing(null);
    setFormNome('');
    setFormProcessoId(processos[0]?.id ?? '');
    setFormArea(areas[0] ?? 'Suprimentos');
    setFormFormula('');
    setFormUnidade('%');
    setFormMeta('95');
    setFormSentido('maior');
    setFormPeriodicidade('Mensal');
    setFormFaixa('10');
    setFormResp(activeProfile.name);
    setFormAreasRel([areas[0] ?? 'Suprimentos']);
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (ind: Indicator) => {
    setEditing(ind);
    setFormNome(ind.nome);
    setFormProcessoId(ind.processoId);
    setFormArea(ind.area);
    setFormFormula(ind.formula);
    setFormUnidade(ind.unidade);
    setFormMeta(String(ind.meta));
    setFormSentido(ind.sentido);
    setFormPeriodicidade(ind.periodicidade);
    setFormFaixa(String(ind.faixaAtencaoPct));
    setFormResp(ind.responsavelAtualizacao);
    setFormAreasRel(ind.areasRelacionadas);
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSave = () => {
    if (!formNome.trim() || !formFormula.trim() || !formResp.trim()) {
      setFormError('Preencha nome, fórmula e responsável pela atualização.');
      return;
    }
    const metaNum = Number(formMeta);
    const faixaNum = Number(formFaixa);
    if (Number.isNaN(metaNum) || Number.isNaN(faixaNum) || faixaNum < 0) {
      setFormError('Informe meta e faixa de atenção numéricas válidas.');
      return;
    }
    const saved: Indicator = {
      id: editing ? editing.id : `ind-${Date.now()}`,
      nome: formNome.trim(),
      processoId: formProcessoId,
      area: formArea,
      formula: formFormula.trim(),
      unidade: formUnidade.trim() || '%',
      meta: metaNum,
      sentido: formSentido,
      periodicidade: formPeriodicidade,
      faixaAtencaoPct: faixaNum,
      responsavelAtualizacao: formResp.trim(),
      areasRelacionadas: formAreasRel.length > 0 ? formAreasRel : [formArea],
      ativo: true,
      historico: editing
        ? editing.historico
        : [{ periodo: filterPeriodo, periodoLabel: availablePeriods.find(([k]) => k === filterPeriodo)?.[1] ?? filterPeriodo, meta: metaNum, valorAtingido: null }],
    };
    onSaveIndicator(saved);
    setIsFormOpen(false);
    onNotify(editing ? 'Indicador atualizado.' : 'Novo indicador cadastrado.');
  };

  const naMetaPct = summary.ativos > 0 ? Math.round((summary.naMeta / summary.ativos) * 100) : 0;
  const activePeriodLabel =
    availablePeriods.find(([k]) => k === filterPeriodo)?.[1] ?? filterPeriodo;

  const kpiItems: DarkKpiItem[] = [
    {
      key: 'na-meta',
      label: 'Na meta',
      description: 'Dentro do resultado esperado',
      value: summary.naMeta,
      tone: 'green',
      icon: CheckCircle2,
      filterVal: 'Na meta',
    },
    {
      key: 'atencao',
      label: 'Atenção',
      description: 'Próximo ao limite da meta',
      value: summary.atencao,
      tone: 'amber',
      icon: AlertTriangle,
      filterVal: 'Atenção',
    },
    {
      key: 'fora-da-meta',
      label: 'Fora da meta',
      description: 'Exige plano de ação',
      value: summary.foraDaMeta,
      tone: 'red',
      icon: XCircle,
      filterVal: 'Fora da meta',
    },
    {
      key: 'sem-atualizacao',
      label: 'Sem atualização',
      description: 'Aguardando lançamento',
      value: summary.semAtualizacao,
      tone: 'slate',
      icon: Clock,
      filterVal: 'Pendente',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Executive Dark KPI Panel */}
      <DarkKpiPanel
        title="Indicadores de desempenho"
        subtitle={`Resultado consolidado · Período: ${activePeriodLabel} · clique em um cartão para filtrar a relação abaixo`}
        headlinePct={naMetaPct}
        headlineLabel="na meta"
        hero={{
          label: 'Indicadores ativos',
          description: 'Em monitoramento no período',
          value: summary.ativos,
          summaryText: `${summary.naMeta} de ${summary.ativos} na meta`,
          icon: Activity,
          filterVal: 'ALL',
        }}
        items={kpiItems}
        columns={4}
        selectedFilter={filterStatus}
        onSelectFilter={setFilterStatus}
      />

      {/* Separated Light Section: Filters & Indicators Table */}
      <div className="space-y-4">
        {/* Filters & Actions */}
        <div className="bg-white border border-[#D5E4DA] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold text-[#346A47]">
              Relação de indicadores e planos de ação
            </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exportIndicatorsExcel(filtered, processMap, filterPeriodo);
                onNotify('Indicadores exportados para Excel.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE]"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportIndicatorsPDF(filtered, processMap, filterPeriodo);
                onNotify('Indicadores exportados em PDF.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE]"
            >
              <Download className="w-4 h-4" />
              PDF
            </button>
            {perms.canCreateIndicator && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
              >
                <Plus className="w-4 h-4" />
                Novo indicador
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7A8C80] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar indicador ou processo"
              aria-label="Buscar indicador ou processo"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-[#FAFBF9]"
            />
          </div>

          <select
            aria-label="Filtrar por período"
            value={filterPeriodo}
            onChange={(e) => setFilterPeriodo(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
          >
            {availablePeriods.map(([key, label]) => (
              <option key={key} value={key}>
                Período: {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por área"
            value={filterArea}
            onChange={(e) => setFilterArea(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
          >
            <option value="ALL">Todas as áreas</option>
            {Array.from(new Set(indicadores.map((i) => i.area))).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por status do indicador"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
          >
            <option value="ALL">Todos os status</option>
            {INDICATOR_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Indicators Table */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-[#DCE8E0] bg-[#F6F8F6] text-xs font-semibold text-[#346A47]">
                <th className="py-3 px-4">Indicador</th>
                <th className="py-3 px-4">Processo / Área</th>
                <th className="py-3 px-4">Meta</th>
                <th className="py-3 px-4">Valor atingido</th>
                <th className="py-3 px-4">Tendência</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3EF] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-sm text-[#6B7E72]">
                    Nenhum indicador encontrado para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filtered.map((ind) => {
                  const entry = getPeriodEntry(ind, filterPeriodo);
                  const status = computeIndicatorPeriodStatus(ind, filterPeriodo);
                  const plan = entry
                    ? planosAcao.find((p) => p.indicadorId === ind.id && p.periodo === entry.periodo)
                    : undefined;
                  const pendingCount = plan ? getPendingAreas(plan).length : 0;

                  return (
                    <tr key={ind.id} className="hover:bg-[#FAFBF9] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#1E2B22]">{ind.nome}</div>
                        <div className="text-xs text-[#6B7E72]">
                          Resp.: {ind.responsavelAtualizacao}
                          {plan && canUserViewActionPlan(plan, activeProfile.id) && (
                            <>
                              {' · '}
                              <button
                                type="button"
                                onClick={() => onOpenPlanModal(ind, entry!.periodo, entry!.periodoLabel)}
                                className="font-semibold text-[#346A47] hover:underline"
                              >
                                Plano ({plan.situacao}
                                {pendingCount > 0 ? `, ${pendingCount} pend.` : ''})
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-medium text-[#2E3F34]">
                          {processMap[ind.processoId]?.subprocesso ?? '—'}
                        </div>
                        <div className="text-[#6B7E72]">{ind.area}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold font-kpi text-[#346A47] whitespace-nowrap">
                        {formatMetaLabel(entry?.meta ?? ind.meta, ind.sentido, ind.unidade)}
                      </td>
                      <td className="py-3.5 px-4 text-[15px] font-bold font-kpi text-[#1E2B22] whitespace-nowrap">
                        {formatIndicatorValue(entry?.valorAtingido, ind.unidade)}
                      </td>
                      <td className="py-3.5 px-4">
                        <TrendSparkline indicator={ind} />
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusText status={status} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenUpdateModal(ind, filterPeriodo)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                            Atualizar
                          </button>
                          {perms.canCreateIndicator && (
                            <button
                              type="button"
                              onClick={() => openEditModal(ind)}
                              aria-label={`Editar indicador ${ind.nome}`}
                              className="p-1.5 rounded-lg text-[#4B9866] hover:bg-[#EBF4EE] hover:text-[#346A47]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      {/* Create / Edit Indicator Modal */}
      <Modal
        open={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editing ? 'Editar indicador' : 'Cadastrar novo indicador'}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
            >
              Salvar indicador
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-[#FCEBEC] border border-[#F1CFD1] text-xs font-medium text-[#B32D32]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="ind-f-nome" className="block text-xs font-semibold text-[#346A47] mb-1">
                Nome do indicador *
              </label>
              <input
                id="ind-f-nome"
                type="text"
                value={formNome}
                onChange={(e) => setFormNome(e.target.value)}
                placeholder="Ex.: Tempo médio de atendimento"
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="ind-f-proc" className="block text-xs font-semibold text-[#346A47] mb-1">
                Processo vinculado
              </label>
              <select
                id="ind-f-proc"
                value={formProcessoId}
                onChange={(e) => setFormProcessoId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white"
              >
                {processos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.subprocesso} ({p.codigo})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ind-f-area" className="block text-xs font-semibold text-[#346A47] mb-1">
                Área responsável
              </label>
              <select
                id="ind-f-area"
                value={formArea}
                onChange={(e) => setFormArea(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white"
              >
                {areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ind-f-resp" className="block text-xs font-semibold text-[#346A47] mb-1">
                Responsável pela atualização *
              </label>
              <input
                id="ind-f-resp"
                type="text"
                value={formResp}
                onChange={(e) => setFormResp(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ind-f-form" className="block text-xs font-semibold text-[#346A47] mb-1">
              Fórmula de cálculo *
            </label>
            <input
              id="ind-f-form"
              type="text"
              value={formFormula}
              onChange={(e) => setFormFormula(e.target.value)}
              placeholder="Ex.: (Entregas no prazo ÷ Total de entregas) × 100"
              className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="ind-f-un" className="block text-xs font-semibold text-[#346A47] mb-1">
                Unidade
              </label>
              <input
                id="ind-f-un"
                type="text"
                value={formUnidade}
                onChange={(e) => setFormUnidade(e.target.value)}
                placeholder="%, dias, R$"
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ind-f-meta" className="block text-xs font-semibold text-[#346A47] mb-1">
                Meta
              </label>
              <input
                id="ind-f-meta"
                type="number"
                step="any"
                value={formMeta}
                onChange={(e) => setFormMeta(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ind-f-sent" className="block text-xs font-semibold text-[#346A47] mb-1">
                Sentido
              </label>
              <select
                id="ind-f-sent"
                value={formSentido}
                onChange={(e) => setFormSentido(e.target.value as IndicatorDirection)}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white"
              >
                <option value="maior">Maior é melhor (≥)</option>
                <option value="menor">Menor é melhor (≤)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ind-f-faixa" className="block text-xs font-semibold text-[#346A47] mb-1">
                Faixa atenção (%)
              </label>
              <input
                id="ind-f-faixa"
                type="number"
                min={0}
                max={50}
                value={formFaixa}
                onChange={(e) => setFormFaixa(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ind-f-per" className="block text-xs font-semibold text-[#346A47] mb-1">
              Periodicidade
            </label>
            <select
              id="ind-f-per"
              value={formPeriodicidade}
              onChange={(e) => setFormPeriodicidade(e.target.value as IndicatorPeriodicity)}
              className="w-full sm:w-56 px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white"
            >
              {PERIODICITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#346A47] mb-1.5">
              Áreas relacionadas (notificações)
            </span>
            <div className="flex flex-wrap gap-2">
              {areas.map((a) => {
                const checked = formAreasRel.includes(a);
                return (
                  <label
                    key={a}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                      checked
                        ? 'bg-[#EBF4EE] border-[#4B9866] text-[#346A47] font-semibold'
                        : 'bg-white border-[#D5E4DA] text-[#526458]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setFormAreasRel((prev) => [...prev, a]);
                        else setFormAreasRel((prev) => prev.filter((item) => item !== a));
                      }}
                      className="accent-[#346A47]"
                    />
                    {a}
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
