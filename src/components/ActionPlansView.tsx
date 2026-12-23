import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  ListChecks,
  Lock,
  MinusCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  ActionPlan,
  ActionPlanHistoryEntry,
  ActionPlanOrigin,
  ActionPlanStatus,
  ActiveProfile,
  AttachmentInfo,
  Indicator,
  ProcessItem,
} from '../types/bpm';
import {
  canUserCreateActionPlan,
  computeActionPlanSummary,
  computeEffectivePlanStatus,
  filterVisibleActionPlans,
  formatDateBR,
  getUserActionPlanLink,
  resolveActionPlanOrigin,
} from '../utils/rules';
import { exportActionPlansExcel, exportActionPlansPDF } from '../utils/exports';
import { DarkKpiItem, DarkKpiPanel } from './DarkKpiPanel';
import { StatusText } from './StatusText';
import { ConfirmDialog } from './ConfirmDialog';
import { ActionPlanFormModal } from './ActionPlanFormModal';

interface ActionPlansViewProps {
  planosAcao: ActionPlan[];
  processos: ProcessItem[];
  indicadores: Indicator[];
  activeProfile: ActiveProfile;
  emailSimulacaoAtiva: boolean;
  pendingOpenPlanId?: string | null;
  onClearPendingOpenPlan?: () => void;
  onSavePlan: (plan: ActionPlan, isNew: boolean, newlyAddedUserIds: string[]) => void;
  onAddUpdateEntry: (
    planId: string,
    entry: Omit<ActionPlanHistoryEntry, 'id' | 'dataHora'>,
    options?: {
      newStatus?: ActionPlanStatus;
      newObservation?: string;
      addAttachments?: AttachmentInfo[];
      removeAttachmentName?: string;
    }
  ) => void;
  onDeletePlan: (planId: string) => void;
  onNotify: (msg: string) => void;
}

const ORIGIN_LABEL: Record<ActionPlanOrigin, string> = {
  indicador: 'Indicador',
  processo: 'Processo',
  avulso: 'Avulso',
};

const PLAN_STATUS_OPTIONS: ActionPlanStatus[] = [
  'Não iniciado',
  'Em andamento',
  'Atrasado',
  'Concluído',
];

export function ActionPlansView({
  planosAcao,
  processos,
  indicadores,
  activeProfile,
  emailSimulacaoAtiva,
  pendingOpenPlanId,
  onClearPendingOpenPlan,
  onSavePlan,
  onAddUpdateEntry,
  onDeletePlan,
  onNotify,
}: ActionPlansViewProps) {
  const [search, setSearch] = useState('');
  const [filterOrigin, setFilterOrigin] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterRole, setFilterRole] = useState<string>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [modalInitialTab, setModalInitialTab] = useState<'dados' | 'anexos' | 'historico'>('dados');
  const [deleteTarget, setDeleteTarget] = useState<ActionPlan | null>(null);

  const canCreate = canUserCreateActionPlan(activeProfile);
  const isAdmin = activeProfile.role === 'admin';

  const processMap = useMemo(() => {
    const map: Record<string, ProcessItem> = {};
    for (const p of processos) map[p.id] = p;
    return map;
  }, [processos]);

  const indicatorMap = useMemo(() => {
    const map: Record<string, Indicator> = {};
    for (const i of indicadores) map[i.id] = i;
    return map;
  }, [indicadores]);

  // Strict visibility: only plans where activeProfile is linked as notificado or compartilhado
  const visibleToUser = useMemo(
    () => filterVisibleActionPlans(planosAcao, activeProfile.id),
    [planosAcao, activeProfile.id]
  );

  // Close modal if user switches profile to someone who cannot view the currently open plan
  useEffect(() => {
    if (editingPlanId && !visibleToUser.some((p) => p.id === editingPlanId)) {
      setIsModalOpen(false);
      setEditingPlanId(null);
    }
  }, [editingPlanId, visibleToUser]);

  // Handle opening a specific plan triggered by notification click
  useEffect(() => {
    if (!pendingOpenPlanId) return;
    const match = visibleToUser.find((p) => p.id === pendingOpenPlanId);
    if (match) {
      setEditingPlanId(match.id);
      setModalInitialTab('dados');
      setIsModalOpen(true);
    }
    onClearPendingOpenPlan?.();
  }, [pendingOpenPlanId, visibleToUser, onClearPendingOpenPlan]);

  const kpiBase = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleToUser.filter((pl) => {
      const origin = resolveActionPlanOrigin(pl);
      const myLink = getUserActionPlanLink(pl, activeProfile.id);
      if (filterOrigin !== 'ALL' && origin !== filterOrigin) return false;
      if (filterRole !== 'ALL' && myLink?.papel !== filterRole) return false;
      if (q) {
        const proc = pl.processoId ? processMap[pl.processoId] : undefined;
        const ind = pl.indicadorId ? indicatorMap[pl.indicadorId] : undefined;
        const hay = `${pl.titulo ?? ''} ${pl.acaoCorretiva} ${pl.responsavel} ${proc?.codigo ?? ''} ${proc?.subprocesso ?? ''} ${ind?.nome ?? ''} ${pl.observacoes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleToUser, search, filterOrigin, filterRole, activeProfile.id, processMap, indicatorMap]);

  const filtered = useMemo(() => {
    return kpiBase
      .filter((pl) => {
        if (filterStatus === 'ALL') return true;
        return computeEffectivePlanStatus(pl) === filterStatus;
      })
      .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  }, [kpiBase, filterStatus]);

  const summary = useMemo(() => computeActionPlanSummary(kpiBase), [kpiBase]);
  const concluidoPct = summary.total > 0 ? Math.round((summary.concluido / summary.total) * 100) : 0;

  const kpiItems: DarkKpiItem[] = [
    {
      key: 'em-andamento',
      label: 'Em andamento',
      description: 'Ações em execução no prazo',
      value: summary.emAndamento,
      tone: 'amber',
      icon: Clock,
      filterVal: 'Em andamento',
    },
    {
      key: 'atrasado',
      label: 'Atrasado',
      description: 'Previsão vencida sem conclusão',
      value: summary.atrasado,
      tone: 'red',
      icon: AlertTriangle,
      filterVal: 'Atrasado',
    },
    {
      key: 'nao-iniciado',
      label: 'Não iniciado',
      description: 'Aguardando início das atividades',
      value: summary.naoIniciado,
      tone: 'slate',
      icon: MinusCircle,
      filterVal: 'Não iniciado',
    },
    {
      key: 'concluido',
      label: 'Concluído',
      description: 'Finalizados e registrados',
      value: summary.concluido,
      tone: 'green',
      icon: CheckCircle2,
      filterVal: 'Concluído',
    },
  ];

  const activeEditingPlan = editingPlanId
    ? visibleToUser.find((p) => p.id === editingPlanId) ?? null
    : null;

  const openCreateModal = () => {
    setEditingPlanId(null);
    setModalInitialTab('dados');
    setIsModalOpen(true);
  };

  const openPlanModal = (plan: ActionPlan, tab: 'dados' | 'anexos' | 'historico' = 'dados') => {
    setEditingPlanId(plan.id);
    setModalInitialTab(tab);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Executive Dark KPI Panel */}
      <DarkKpiPanel
        title="Indicadores de planos de ação"
        subtitle={`Exibindo apenas planos em que ${activeProfile.name} está notificado ou compartilhado`}
        headlinePct={concluidoPct}
        headlineLabel="concluídos"
        hero={{
          label: 'Planos visíveis',
          description: 'Compartilhados com seu perfil',
          value: summary.total,
          summaryText: `${summary.concluido} de ${summary.total} concluídos`,
          icon: ListChecks,
          filterVal: 'ALL',
        }}
        items={kpiItems}
        columns={4}
        selectedFilter={filterStatus}
        onSelectFilter={setFilterStatus}
      />

      {/* Separated Light Section: Filters & Table */}
      <div className="space-y-4">
        <div className="bg-white border border-[#D5E4DA] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="text-sm font-semibold text-[#346A47]">
                Relação de planos de ação
              </h2>
              <span className="text-xs text-[#6B7E72] inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#4B9866]" aria-hidden="true" />
                Visibilidade restrita aos vinculados
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  exportActionPlansExcel(filtered, processMap, indicatorMap);
                  onNotify('Planos de ação exportados em Excel.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  exportActionPlansPDF(filtered, processMap, indicatorMap, activeProfile.name);
                  onNotify('Planos de ação exportados em PDF.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                PDF
              </button>
              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538] whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Novo plano de ação
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.5fr_0.9fr_0.9fr_0.9fr] gap-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#7A8C80] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar plano, processo ou indicador"
                aria-label="Buscar planos de ação"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-[#FAFBF9]"
              />
            </div>

            <select
              aria-label="Filtrar por origem"
              value={filterOrigin}
              onChange={(e) => setFilterOrigin(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
            >
              <option value="ALL">Todas as origens</option>
              <option value="indicador">De indicador</option>
              <option value="processo">De processo</option>
              <option value="avulso">Avulsos</option>
            </select>

            <select
              aria-label="Filtrar por status do plano"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
            >
              <option value="ALL">Todos os status</option>
              {PLAN_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por meu vínculo"
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
            >
              <option value="ALL">Todos os vínculos</option>
              <option value="notificado">Notificado</option>
              <option value="compartilhado">Compartilhado</option>
            </select>
          </div>
        </div>

        {/* Plans Table */}
        <div className="bg-white border border-[#D5E4DA] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="border-b border-[#DCE8E0] bg-[#F6F8F6] text-xs font-semibold text-[#346A47]">
                  <th className="py-3 px-4">Plano / Origem</th>
                  <th className="py-3 px-4">Vínculos</th>
                  <th className="py-3 px-4">Responsável / Atualização</th>
                  <th className="py-3 px-4">Previsão</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Compartilhamento / Anexos</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3EF] text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-sm text-[#6B7E72]">
                      {visibleToUser.length === 0
                        ? `Nenhum plano de ação compartilhado ou notificado para ${activeProfile.name}.`
                        : 'Nenhum plano encontrado para os filtros aplicados.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((pl) => {
                    const origin = resolveActionPlanOrigin(pl);
                    const effStatus = computeEffectivePlanStatus(pl);
                    const proc = pl.processoId ? processMap[pl.processoId] : undefined;
                    const ind = pl.indicadorId ? indicatorMap[pl.indicadorId] : undefined;
                    const myLink = getUserActionPlanLink(pl, activeProfile.id);
                    const attachCount = pl.anexos?.length ?? 0;
                    const linkedCount = pl.usuariosVinculados?.length ?? 0;

                    return (
                      <tr key={pl.id} className="hover:bg-[#FAFBF9] transition-colors">
                        <td className="py-3.5 px-4 max-w-[300px]">
                          <div className="text-sm font-semibold text-[#1E2B22] leading-snug">
                            {pl.titulo || pl.acaoCorretiva}
                          </div>
                          <div className="text-xs text-[#6B7E72] mt-0.5 truncate">
                            {ORIGIN_LABEL[origin]}
                            {myLink && (
                              <>
                                {' · '}
                                <span className="text-[#346A47] font-medium">
                                  Você: {myLink.papel === 'notificado' ? 'Notificado' : 'Compartilhado'}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#2E3F34]">
                          {!proc && !ind ? (
                            <span className="text-[#8C979B]">Sem vínculo</span>
                          ) : (
                            <div className="space-y-0.5">
                              {ind && (
                                <div className="font-medium text-[#1E2B22]">
                                  {ind.nome}
                                  {pl.periodoLabel ? ` · ${pl.periodoLabel}` : ''}
                                </div>
                              )}
                              {proc && (
                                <div className="text-[#5F7366] tabular-nums">
                                  {proc.codigo} · {proc.subprocesso}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="font-medium text-[#1E2B22]">{pl.responsavel}</div>
                          <div className="text-[#6B7E72] tabular-nums">
                            Atualiz.: {formatDateBR(pl.atualizadoEm)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-kpi tabular-nums whitespace-nowrap">
                          <span
                            className={
                              effStatus === 'Atrasado'
                                ? 'font-bold text-[#CE4247]'
                                : 'font-semibold text-[#2E3F34]'
                            }
                          >
                            {formatDateBR(pl.prazo)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText status={effStatus} />
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#526458] tabular-nums whitespace-nowrap">
                          {linkedCount} usuário(s) · {attachCount} anexo(s)
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openPlanModal(pl, 'dados')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#346A47] bg-[#EBF4EE] rounded-md hover:bg-[#DCECE1]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Abrir
                            </button>
                            <button
                              type="button"
                              onClick={() => openPlanModal(pl, 'historico')}
                              aria-label={`Ver histórico de ${pl.titulo || pl.acaoCorretiva}`}
                              title="Histórico de atualizações"
                              className="px-2 py-1.5 text-xs font-medium text-[#526458] hover:bg-[#EEF3EF] rounded-md"
                            >
                              Histórico
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(pl)}
                                aria-label={`Excluir plano ${pl.titulo || pl.acaoCorretiva}`}
                                title="Excluir plano"
                                className="p-1.5 rounded-lg text-[#CE4247] hover:bg-[#FCEBEC]"
                              >
                                <Trash2 className="w-4 h-4" />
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
          <div className="px-4 py-2.5 border-t border-[#E7EFEA] bg-[#FAFBF9] text-xs text-[#6B7E72] flex flex-wrap items-center justify-between gap-2">
            <span className="tabular-nums">
              Exibindo {filtered.length} de {visibleToUser.length} plano(s) visível(is)
            </span>
            <span>Visibilidade individual baseada nos vínculos de cada plano</span>
          </div>
        </div>
      </div>

      <ActionPlanFormModal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingPlanId(null);
        }}
        editing={activeEditingPlan}
        processos={processos}
        indicadores={indicadores}
        activeProfile={activeProfile}
        emailSimulacaoAtiva={emailSimulacaoAtiva}
        initialTab={modalInitialTab}
        onSavePlan={onSavePlan}
        onAddUpdateEntry={onAddUpdateEntry}
        onNotify={onNotify}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir plano de ação"
        description={
          deleteTarget
            ? `Tem certeza de que deseja excluir "${deleteTarget.titulo || deleteTarget.acaoCorretiva}"? Esta ação remove o plano e seu histórico local.`
            : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeletePlan(deleteTarget.id);
            onNotify('Plano de ação excluído.');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
