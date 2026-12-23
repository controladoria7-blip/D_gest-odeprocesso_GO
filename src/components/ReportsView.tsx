import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, AlertTriangle, ExternalLink } from 'lucide-react';
import {
  ActionPlan,
  ActiveProfile,
  Indicator,
  Macroprocess,
  ProcessItem,
} from '../types/bpm';
import {
  computeEffectivePlanStatus,
  computeEffectiveProcessStatus,
  computeIndicatorSummary,
  computeProcessSummary,
  filterVisibleActionPlans,
  formatDateBR,
  getPendingAreas,
  resolveActionPlanOrigin,
} from '../utils/rules';
import {
  exportIndicatorsExcel,
  exportIndicatorsPDF,
  exportProcessesExcel,
  exportProcessesPDF,
} from '../utils/exports';
import { StatusText } from './StatusText';

interface ReportsViewProps {
  macroprocessos: Macroprocess[];
  processos: ProcessItem[];
  indicadores: Indicator[];
  planosAcao: ActionPlan[];
  activeProfile: ActiveProfile;
  onOpenPlanModal: (indicator: Indicator, periodo: string, periodoLabel: string) => void;
  onOpenActionPlan?: (plan: ActionPlan) => void;
  onViewPop: (process: ProcessItem) => void;
  onNotify: (msg: string) => void;
}

export function ReportsView({
  macroprocessos,
  processos,
  indicadores,
  planosAcao,
  activeProfile,
  onOpenPlanModal,
  onOpenActionPlan,
  onViewPop,
  onNotify,
}: ReportsViewProps) {
  const macroMap = useMemo(() => {
    const map: Record<string, Macroprocess> = {};
    for (const m of macroprocessos) map[m.id] = m;
    return map;
  }, [macroprocessos]);

  const processMap = useMemo(() => {
    const map: Record<string, ProcessItem> = {};
    for (const p of processos) map[p.id] = p;
    return map;
  }, [processos]);

  const procSummary = useMemo(() => computeProcessSummary(processos), [processos]);
  const indSummary = useMemo(() => computeIndicatorSummary(indicadores, '2026-11'), [indicadores]);

  const procChartData = [
    { label: 'Vigentes', count: procSummary.vigentes, color: '#4B9866' },
    { label: 'Rascunho', count: procSummary.rascunho, color: '#8C979B' },
    { label: 'Em validação', count: procSummary.emValidacao, color: '#C2A24E' },
    { label: 'Reprovado', count: procSummary.reprovado, color: '#CE4247' },
    { label: 'Em revisão', count: procSummary.emRevisao, color: '#B08D32' },
    { label: 'Vencida', count: procSummary.revisaoVencida, color: '#A32A2E' },
  ];

  const indChartData = [
    { label: 'Na meta', count: indSummary.naMeta, color: '#4B9866' },
    { label: 'Atenção', count: indSummary.atencao, color: '#C2A24E' },
    { label: 'Fora da meta', count: indSummary.foraDaMeta, color: '#CE4247' },
    { label: 'Pendente', count: indSummary.semAtualizacao, color: '#8C979B' },
  ];

  const overdueProcesses = useMemo(
    () => processos.filter((p) => computeEffectiveProcessStatus(p) === 'Revisão vencida'),
    [processos]
  );

  const visiblePlans = useMemo(
    () => filterVisibleActionPlans(planosAcao, activeProfile.id),
    [planosAcao, activeProfile.id]
  );

  return (
    <div className="space-y-5">
      {/* Quick Export Panel */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#346A47]">
            Relatórios executivos e exportações
          </h2>
          <p className="text-xs sm:text-sm text-[#5F7366] mt-0.5">
            Consolidado atualizado em tempo real a partir dos processos, indicadores e planos de ação salvos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              exportProcessesExcel(processos, macroMap);
              onNotify('Relatório de processos exportado em Excel.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Processos (Excel)
          </button>
          <button
            type="button"
            onClick={() => {
              exportProcessesPDF(processos, macroMap, 'Relatório Completo de Processos');
              onNotify('Relatório de processos exportado em PDF.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE]"
          >
            <Download className="w-4 h-4" />
            Processos (PDF)
          </button>
          <button
            type="button"
            onClick={() => {
              exportIndicatorsExcel(indicadores, processMap, '2026-11');
              onNotify('Relatório de indicadores exportado em Excel.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-[#EBF4EE] rounded-lg hover:bg-[#DCECE1]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Indicadores (Excel)
          </button>
          <button
            type="button"
            onClick={() => {
              exportIndicatorsPDF(indicadores, processMap, '2026-11');
              onNotify('Relatório de indicadores exportado em PDF.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
          >
            <Download className="w-4 h-4" />
            Indicadores (PDF)
          </button>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#D5E4DA] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#346A47] mb-1">
            Situação dos documentos ({procSummary.total} total)
          </h3>
          <p className="text-xs text-[#6B7E72] mb-4">
            Distribuição atual considerando a regra de revisão vencida automática.
          </p>
          <div className="w-full h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={procChartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EFEA" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#3E5044' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#3E5044' }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} name="Processos">
                  {procChartData.map((d) => (
                    <Cell key={d.label} fill={d.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#D5E4DA] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#346A47] mb-1">
            Desempenho dos indicadores ({indSummary.ativos} ativos · Nov/2026)
          </h3>
          <p className="text-xs text-[#6B7E72] mb-4">
            Resultado automático frente às metas e faixa de atenção cadastradas.
          </p>
          <div className="w-full h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={indChartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EFEA" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#3E5044' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#3E5044' }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} name="Indicadores">
                  {indChartData.map((d) => (
                    <Cell key={d.label} fill={d.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Overdue Reviews Table */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E3ECE6] bg-[#FAFBF9] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#CE4247]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#346A47]">
            Documentos com revisão vencida ({overdueProcesses.length})
          </h3>
        </div>
        {overdueProcesses.length === 0 ? (
          <p className="p-6 text-sm text-[#5F7366] text-center">
            Nenhum documento com revisão vencida no momento.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[620px]">
              <thead>
                <tr className="border-b border-[#E3ECE6] text-xs font-semibold text-[#5F7366]">
                  <th className="py-2.5 px-5">Código</th>
                  <th className="py-2.5 px-4">Subprocesso</th>
                  <th className="py-2.5 px-4">Área</th>
                  <th className="py-2.5 px-4">Vencimento</th>
                  <th className="py-2.5 px-5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3EF]">
                {overdueProcesses.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-3 px-5 font-semibold text-xs text-[#346A47] tabular-nums">
                      {p.codigo}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#1E2B22]">{p.subprocesso}</td>
                    <td className="py-3 px-4 text-xs text-[#526458]">{p.area}</td>
                    <td className="py-3 px-4 text-xs font-bold text-[#CE4247] tabular-nums">
                      {formatDateBR(p.dataRevisao)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onViewPop(p)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#346A47] hover:underline"
                      >
                        Abrir documento
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Action Plans Overview */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E3ECE6] bg-[#FAFBF9]">
          <h3 className="text-sm font-bold text-[#346A47]">
            Planos de ação visíveis ({visiblePlans.length})
          </h3>
        </div>
        {visiblePlans.length === 0 ? (
          <p className="p-6 text-sm text-[#5F7366] text-center">
            Nenhum plano de ação vinculado ao seu usuário no momento.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E3ECE6] text-xs font-semibold text-[#5F7366]">
                  <th className="py-2.5 px-5">Plano / Vínculo</th>
                  <th className="py-2.5 px-4">Ação corretiva</th>
                  <th className="py-2.5 px-4">Previsão</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Pendências</th>
                  <th className="py-2.5 px-5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3EF]">
                {visiblePlans.map((pl) => {
                  const ind = pl.indicadorId
                    ? indicadores.find((i) => i.id === pl.indicadorId)
                    : undefined;
                  const proc = pl.processoId ? processMap[pl.processoId] : undefined;
                  const origin = resolveActionPlanOrigin(pl);
                  const pending = getPendingAreas(pl);
                  const linkLabel =
                    origin === 'indicador'
                      ? `${ind?.nome ?? 'Indicador'}${pl.periodoLabel ? ` · ${pl.periodoLabel}` : ''}`
                      : origin === 'processo'
                      ? `${proc?.codigo ?? 'Processo'}${proc ? ` · ${proc.subprocesso}` : ''}`
                      : 'Plano avulso';
                  return (
                    <tr key={pl.id} className="hover:bg-[#FAFBF9]">
                      <td className="py-3 px-5">
                        <div className="font-semibold text-[#1E2B22]">
                          {pl.titulo || ind?.nome || pl.acaoCorretiva}
                        </div>
                        <div className="text-xs text-[#6B7E72]">{linkLabel}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#2E3F34] max-w-[260px]">
                        {pl.acaoCorretiva}
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums text-[#3E5044]">
                        {formatDateBR(pl.prazo)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={computeEffectivePlanStatus(pl)} subtle />
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {pending.length > 0 ? (
                          <span className="font-semibold text-[#CE4247]">
                            {pending.join(', ')}
                          </span>
                        ) : (
                          <span className="text-[#4B9866] font-medium">
                            {pl.notificacoes.length > 0 ? 'Todas responderam' : 'Sem áreas pendentes'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right">
                        {onOpenActionPlan ? (
                          <button
                            type="button"
                            onClick={() => onOpenActionPlan(pl)}
                            className="text-xs font-semibold text-[#346A47] hover:underline"
                          >
                            Ver detalhes
                          </button>
                        ) : ind && pl.periodo ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPlanModal(ind, pl.periodo!, pl.periodoLabel ?? pl.periodo!)
                            }
                            className="text-xs font-semibold text-[#346A47] hover:underline"
                          >
                            Ver detalhes
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
