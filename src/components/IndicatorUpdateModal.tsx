import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  LineChart as LineChartIcon,
  Save,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  ActionPlan,
  ActiveProfile,
  AttachmentInfo,
  Indicator,
  PeriodEntry,
} from '../types/bpm';
import {
  canUserViewActionPlan,
  computeEffectivePlanStatus,
  computeIndicatorStatus,
  formatDateBR,
  formatIndicatorValue,
  formatMetaLabel,
  getPendingAreas,
  getTodayISO,
  periodKeyToLabel,
  permissionsForProfile,
  requiresActionPlan,
} from '../utils/rules';
import { Modal } from './Modal';
import { StatusText } from './StatusText';

interface IndicatorUpdateModalProps {
  open: boolean;
  onClose: () => void;
  indicator: Indicator | null;
  initialPeriod?: string;
  planosAcao: ActionPlan[];
  activeProfile: ActiveProfile;
  onSaveEntry: (indicatorId: string, entry: PeriodEntry) => void;
  onOpenPlanModal: (indicator: Indicator, periodo: string, periodoLabel: string) => void;
  onNotify: (msg: string) => void;
}

const BAR_COLOR: Record<string, string> = {
  'Na meta': '#4B9866',
  Atenção: '#C2A24E',
  'Fora da meta': '#CE4247',
  Pendente: '#8C979B',
};

export function IndicatorUpdateModal({
  open,
  onClose,
  indicator,
  initialPeriod,
  planosAcao,
  activeProfile,
  onSaveEntry,
  onOpenPlanModal,
  onNotify,
}: IndicatorUpdateModalProps) {
  const perms = permissionsForProfile(activeProfile);
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [periodo, setPeriodo] = useState('2026-11');
  const [meta, setMeta] = useState('');
  const [valor, setValor] = useState('');
  const [dataApuracao, setDataApuracao] = useState(getTodayISO());
  const [analise, setAnalise] = useState('');
  const [evidencia, setEvidencia] = useState<AttachmentInfo | undefined>(undefined);
  const [errorMsg, setErrorMsg] = useState('');

  const loadPeriodIntoForm = (ind: Indicator, periodKey: string) => {
    const found = ind.historico.find((h) => h.periodo === periodKey);
    setPeriodo(periodKey);
    setMeta(String(found?.meta ?? ind.meta));
    setValor(found?.valorAtingido !== null && found?.valorAtingido !== undefined ? String(found.valorAtingido) : '');
    setDataApuracao(found?.dataApuracao ?? getTodayISO());
    setAnalise(found?.analise ?? '');
    setEvidencia(found?.evidencia);
    setErrorMsg('');
  };

  useEffect(() => {
    if (!open || !indicator) return;
    const sorted = [...indicator.historico].sort((a, b) => a.periodo.localeCompare(b.periodo));
    const defaultKey = initialPeriod ?? sorted[sorted.length - 1]?.periodo ?? '2026-11';
    loadPeriodIntoForm(indicator, defaultKey);
  }, [open, indicator, initialPeriod]);

  const sortedHistory = useMemo(() => {
    if (!indicator) return [];
    return [...indicator.historico].sort((a, b) => a.periodo.localeCompare(b.periodo));
  }, [indicator]);

  const chartData = useMemo(() => {
    if (!indicator) return [];
    return sortedHistory.map((h) => {
      const st = computeIndicatorStatus(
        h.valorAtingido,
        h.meta ?? indicator.meta,
        indicator.sentido,
        indicator.faixaAtencaoPct
      );
      return {
        periodo: h.periodo,
        periodoLabel: h.periodoLabel,
        valor: h.valorAtingido,
        meta: h.meta ?? indicator.meta,
        status: st,
      };
    });
  }, [indicator, sortedHistory]);

  if (!open || !indicator) return null;

  const canEdit = perms.canUpdateIndicator(indicator.area);
  const parsedMeta = Number(meta);
  const parsedValor = valor.trim() === '' ? null : Number(valor.replace(',', '.'));
  const previewStatus = computeIndicatorStatus(
    parsedValor,
    Number.isNaN(parsedMeta) ? indicator.meta : parsedMeta,
    indicator.sentido,
    indicator.faixaAtencaoPct
  );
  const existingPlanForPeriod = planosAcao.find(
    (p) =>
      p.indicadorId === indicator.id &&
      p.periodo === periodo &&
      canUserViewActionPlan(p, activeProfile.id)
  );

  const buildEntry = (): PeriodEntry | null => {
    if (!periodo) {
      setErrorMsg('Informe o período de apuração.');
      return null;
    }
    if (Number.isNaN(parsedMeta)) {
      setErrorMsg('Informe uma meta numérica válida.');
      return null;
    }
    if (valor.trim() !== '' && (parsedValor === null || Number.isNaN(parsedValor))) {
      setErrorMsg('Informe um valor atingido válido.');
      return null;
    }
    return {
      periodo,
      periodoLabel: periodKeyToLabel(periodo),
      meta: parsedMeta,
      valorAtingido: parsedValor,
      dataApuracao,
      analise: analise.trim(),
      evidencia,
    };
  };

  const handleSave = (openPlanAfter: boolean) => {
    const entry = buildEntry();
    if (!entry) return;
    onSaveEntry(indicator.id, entry);
    if (openPlanAfter) {
      onNotify(`Resultado de ${entry.periodoLabel} salvo. Abra o plano de ação.`);
      onOpenPlanModal(indicator, entry.periodo, entry.periodoLabel);
    } else {
      if (requiresActionPlan(previewStatus) && !existingPlanForPeriod) {
        onNotify(
          `Atualização salva como "Fora da meta". Atenção: este resultado exige registro de plano de ação!`
        );
      } else {
        onNotify(`Atualização de ${entry.periodoLabel} salva com sucesso.`);
      }
    }
  };

  const handleEvidence = (file: File | undefined) => {
    if (!file) return;
    setEvidencia({
      name: file.name,
      type: file.type,
      size: file.size,
      uploadedAt: new Date().toISOString(),
    });
  };

  const openPeriodDetail = (periodKey: string, label: string) => {
    loadPeriodIntoForm(indicator, periodKey);
    onOpenPlanModal(indicator, periodKey, label);
  };

  const handleChartClick = (state: { activeLabel?: string | number }) => {
    if (!state?.activeLabel) return;
    const match = chartData.find((d) => d.periodoLabel === String(state.activeLabel));
    if (match) {
      openPeriodDetail(match.periodo, match.periodoLabel);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={indicator.nome}
      subtitle={`Meta padrão: ${formatMetaLabel(indicator.meta, indicator.sentido, indicator.unidade)} · Área: ${indicator.area} · Periodicidade: ${indicator.periodicidade}`}
      size="full"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="text-xs text-[#5F7366]">
            {requiresActionPlan(previewStatus) && !existingPlanForPeriod && (
              <span className="inline-flex items-center gap-1.5 text-[#CE4247] font-semibold">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                Resultado fora da meta exige plano de ação obrigatório.
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
            >
              Cancelar
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#346A47] bg-[#EBF4EE] rounded-lg hover:bg-[#DCECE1]"
                >
                  <Save className="w-4 h-4" />
                  Salvar atualização
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
                >
                  <AlertTriangle className="w-4 h-4" />
                  Salvar e criar plano de ação
                </button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full">
        {/* Left: Entry Form */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="p-4 rounded-xl bg-[#F6F8F6] border border-[#DCE8E0] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#346A47]">
                Lançamento do período ({periodKeyToLabel(periodo)})
              </h3>
              <StatusText status={previewStatus} />
            </div>

            {!canEdit && (
              <p className="text-xs text-[#8C6D1F] bg-[#F8F3E4] p-2.5 rounded-lg">
                Modo leitura: seu perfil atual ({activeProfile.area}) não tem permissão para editar indicadores de {indicator.area}.
              </p>
            )}

            {errorMsg && (
              <p className="text-xs text-[#B32D32] bg-[#FCEBEC] p-2.5 rounded-lg font-medium">
                {errorMsg}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ind-per" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Período (mês/ano)
                </label>
                <input
                  id="ind-per"
                  type="month"
                  value={periodo}
                  onChange={(e) => loadPeriodIntoForm(indicator, e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="ind-data" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Data da apuração
                </label>
                <input
                  id="ind-data"
                  type="date"
                  disabled={!canEdit}
                  value={dataApuracao}
                  onChange={(e) => setDataApuracao(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white tabular-nums disabled:bg-[#EEF2EF]"
                />
              </div>

              <div>
                <label htmlFor="ind-meta" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Meta do período ({indicator.unidade})
                </label>
                <input
                  id="ind-meta"
                  type="number"
                  step="any"
                  disabled={!canEdit}
                  value={meta}
                  onChange={(e) => setMeta(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white tabular-nums disabled:bg-[#EEF2EF]"
                />
              </div>

              <div>
                <label htmlFor="ind-valor" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Valor atingido ({indicator.unidade})
                </label>
                <input
                  id="ind-valor"
                  type="number"
                  step="any"
                  disabled={!canEdit}
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="Deixe vazio se pendente"
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white tabular-nums disabled:bg-[#EEF2EF]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ind-analise" className="block text-xs font-semibold text-[#346A47] mb-1">
                Análise do resultado
              </label>
              <textarea
                id="ind-analise"
                rows={4}
                disabled={!canEdit}
                value={analise}
                onChange={(e) => setAnalise(e.target.value)}
                placeholder="Descreva os principais fatores que explicam o resultado deste período..."
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#EEF2EF]"
              />
            </div>

            <label
              className={`flex flex-col gap-1 p-3 rounded-lg border border-dashed border-[#B7CEBF] bg-white ${
                canEdit ? 'hover:border-[#4B9866] cursor-pointer' : 'opacity-70 pointer-events-none'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#346A47]">
                <Upload className="w-3.5 h-3.5" />
                Evidência anexa (opcional)
              </span>
              <input
                type="file"
                disabled={!canEdit}
                onChange={(e) => handleEvidence(e.target.files?.[0])}
                className="text-xs text-[#5F7366]"
              />
              {evidencia && (
                <span className="text-[11px] font-medium text-[#4B9866] truncate">
                  Arquivo: {evidencia.name}
                </span>
              )}
            </label>

            <div className="pt-2 border-t border-[#E3ECE6] text-xs text-[#526458] space-y-1">
              <div>
                <strong className="text-[#346A47]">Fórmula:</strong> {indicator.formula}
              </div>
              <div>
                <strong className="text-[#346A47]">Responsável:</strong> {indicator.responsavelAtualizacao}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Chart + Periods Table */}
        <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
          <div className="p-4 rounded-xl bg-white border border-[#D5E4DA] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#346A47]">Histórico de desempenho</h3>
                <p className="text-xs text-[#6B7E72]">
                  Clique em uma barra, ponto ou linha da tabela para abrir o plano de ação e respostas.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-[#F1F6F3] rounded-lg border border-[#DCE8E0]">
                <button
                  type="button"
                  onClick={() => setChartType('bar')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    chartType === 'bar'
                      ? 'bg-white text-[#346A47] shadow-sm'
                      : 'text-[#5F7366] hover:text-[#346A47]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Barras
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('line')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    chartType === 'line'
                      ? 'bg-white text-[#346A47] shadow-sm'
                      : 'text-[#5F7366] hover:text-[#346A47]'
                  }`}
                >
                  <LineChartIcon className="w-3.5 h-3.5" />
                  Linhas
                </button>
              </div>
            </div>

            <div className="w-full h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'bar' ? (
                  <BarChart
                    data={chartData}
                    margin={{ top: 14, right: 20, left: 0, bottom: 5 }}
                    onClick={handleChartClick}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6EEE8" />
                    <XAxis dataKey="periodoLabel" tick={{ fontSize: 12, fill: '#3E5044' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#3E5044' }} />
                    <Tooltip
                      formatter={(val: unknown) => [
                        val === null || val === undefined
                          ? 'Pendente'
                          : formatIndicatorValue(Number(val), indicator.unidade),
                        'Atingido',
                      ]}
                      contentStyle={{
                        borderRadius: 8,
                        borderColor: '#D5E4DA',
                        fontSize: 12,
                      }}
                    />
                    <ReferenceLine
                      y={indicator.meta}
                      stroke="#346A47"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      label={{
                        value: `Meta ${indicator.meta}`,
                        position: 'insideBottomLeft',
                        dy: -6,
                        fill: '#346A47',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                    <Bar
                      dataKey="valor"
                      radius={[6, 6, 0, 0]}
                      cursor="pointer"
                      onClick={(barData: unknown) => {
                        const p = (barData as { payload?: { periodo?: string; periodoLabel?: string } })?.payload;
                        if (p?.periodo && p?.periodoLabel) {
                          openPeriodDetail(p.periodo, p.periodoLabel);
                        }
                      }}
                    >
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.periodo}
                          fill={BAR_COLOR[entry.status] ?? '#4B9866'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                  <LineChart
                    data={chartData}
                    margin={{ top: 14, right: 20, left: 0, bottom: 5 }}
                    onClick={handleChartClick}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6EEE8" />
                    <XAxis dataKey="periodoLabel" tick={{ fontSize: 12, fill: '#3E5044' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#3E5044' }} />
                    <Tooltip
                      formatter={(val: unknown) => [
                        val === null || val === undefined
                          ? 'Pendente'
                          : formatIndicatorValue(Number(val), indicator.unidade),
                        'Atingido',
                      ]}
                      contentStyle={{
                        borderRadius: 8,
                        borderColor: '#D5E4DA',
                        fontSize: 12,
                      }}
                    />
                    <ReferenceLine
                      y={indicator.meta}
                      stroke="#346A47"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      label={{
                        value: `Meta ${indicator.meta}`,
                        position: 'insideBottomLeft',
                        dy: -6,
                        fill: '#346A47',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="valor"
                      stroke="#4B9866"
                      strokeWidth={2.5}
                      connectNulls={false}
                      dot={(props: { cx?: number; cy?: number; payload?: { periodo: string; periodoLabel: string; status: string } }) => {
                        if (props.cx === undefined || props.cy === undefined || !props.payload) {
                          return <g key={Math.random()} />;
                        }
                        const payload = props.payload;
                        return (
                          <circle
                            key={payload.periodo}
                            cx={props.cx}
                            cy={props.cy}
                            r={6}
                            fill={BAR_COLOR[payload.status] ?? '#4B9866'}
                            stroke="#FFFFFF"
                            strokeWidth={2}
                            style={{ cursor: 'pointer' }}
                            onClick={() => openPeriodDetail(payload.periodo, payload.periodoLabel)}
                          />
                        );
                      }}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* Periods Table */}
          <div className="rounded-xl bg-white border border-[#D5E4DA] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E3ECE6] bg-[#F6F8F6] text-xs font-bold text-[#346A47]">
              Tabela de períodos e situação do plano de ação
            </div>
            <div className="overflow-x-auto max-h-[250px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[560px]">
                <thead className="sticky top-0 bg-white border-b border-[#E3ECE6] text-[#5F7366]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Período</th>
                    <th className="py-2.5 px-3 font-semibold">Meta</th>
                    <th className="py-2.5 px-3 font-semibold">Atingido</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold">Plano de ação</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Apuração</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3EF]">
                  {[...sortedHistory].reverse().map((h) => {
                    const st = computeIndicatorStatus(
                      h.valorAtingido,
                      h.meta ?? indicator.meta,
                      indicator.sentido,
                      indicator.faixaAtencaoPct
                    );
                    const plan = planosAcao.find(
                      (p) =>
                        p.indicadorId === indicator.id &&
                        p.periodo === h.periodo &&
                        canUserViewActionPlan(p, activeProfile.id)
                    );
                    const pending = plan ? getPendingAreas(plan).length : 0;
                    const isActiveRow = h.periodo === periodo;

                    return (
                      <tr
                        key={h.periodo}
                        onClick={() => {
                          loadPeriodIntoForm(indicator, h.periodo);
                          if (plan) {
                            onOpenPlanModal(indicator, h.periodo, h.periodoLabel);
                          }
                        }}
                        className={`cursor-pointer transition-colors ${
                          isActiveRow ? 'bg-[#EBF4EE]/70' : 'hover:bg-[#FAFBF9]'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-semibold text-[#1E2B22] tabular-nums">
                          {h.periodoLabel}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums text-[#526458]">
                          {formatMetaLabel(h.meta ?? indicator.meta, indicator.sentido, indicator.unidade)}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums font-semibold text-[#1E2B22]">
                          {formatIndicatorValue(h.valorAtingido, indicator.unidade)}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusText status={st} subtle />
                        </td>
                        <td className="py-2.5 px-3">
                          {plan ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenPlanModal(indicator, h.periodo, h.periodoLabel);
                              }}
                              className="inline-flex items-center gap-1.5 font-semibold text-[#346A47] hover:underline"
                            >
                              <span>{computeEffectivePlanStatus(plan)}</span>
                              {pending > 0 && (
                                <span className="text-[#CE4247] tabular-nums">
                                  ({pending} pend.)
                                </span>
                              )}
                            </button>
                          ) : st === 'Fora da meta' || st === 'Atenção' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenPlanModal(indicator, h.periodo, h.periodoLabel);
                              }}
                              className={`font-semibold hover:underline ${
                                st === 'Fora da meta' ? 'text-[#CE4247]' : 'text-[#8C6D1F]'
                              }`}
                            >
                              {st === 'Fora da meta' ? 'Obrigatório criar' : 'Criar plano'}
                            </button>
                          ) : (
                            <span className="text-[#8C979B]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-[#5F7366]">
                          {formatDateBR(h.dataApuracao)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
