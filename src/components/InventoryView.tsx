import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileEdit,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GitBranch,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ActiveProfile,
  DocumentType,
  Macroprocess,
  ProcessItem,
  ProcessStatus,
  SystemUser,
} from '../types/bpm';
import {
  canUserDecideValidation,
  computeEffectiveProcessStatus,
  computeProcessSummary,
  formatDateBR,
  permissionsForProfile,
} from '../utils/rules';
import { exportProcessesExcel, exportProcessesPDF } from '../utils/exports';
import { StatusText } from './StatusText';
import { ConfirmDialog } from './ConfirmDialog';
import { ProcessFormModal } from './ProcessFormModal';
import { DarkKpiItem, DarkKpiPanel } from './DarkKpiPanel';

interface InventoryViewProps {
  processos: ProcessItem[];
  macroprocessos: Macroprocess[];
  areas: string[];
  activeProfile: ActiveProfile;
  defaultReviewYears: number;
  emailSimulacaoAtiva: boolean;
  presetDocType?: DocumentType | 'ALL';
  mapsMode?: boolean;
  initialMacroIdForNew?: string | null;
  onClearInitialMacroId?: () => void;
  pendingEditProcess?: { processId: string; tab?: 'dados' | 'historico' } | null;
  onClearPendingEditProcess?: () => void;
  onSaveDraft: (process: ProcessItem) => void;
  onSubmitForValidation: (
    process: ProcessItem,
    validators: SystemUser[],
    prazoResposta: string,
    mensagem: string
  ) => void;
  onCancelValidation: (processId: string, motivo: string) => void;
  onDeleteProcess: (id: string) => void;
  onViewPop: (process: ProcessItem) => void;
  onViewPublishedVersion: (process: ProcessItem) => void;
  onViewMap: (process: ProcessItem) => void;
  onOpenDecisionModal: (process: ProcessItem) => void;
  onNotify: (message: string) => void;
}

const DOC_TYPES: DocumentType[] = ['POP', 'Política', 'Instrução de trabalho', 'Manual'];
const STATUS_OPTIONS: ProcessStatus[] = [
  'Vigente',
  'Rascunho',
  'Em validação',
  'Reprovado',
  'Em revisão',
  'Revisão vencida',
];

export function InventoryView({
  processos,
  macroprocessos,
  areas,
  activeProfile,
  defaultReviewYears,
  emailSimulacaoAtiva,
  presetDocType = 'ALL',
  mapsMode = false,
  initialMacroIdForNew,
  onClearInitialMacroId,
  pendingEditProcess,
  onClearPendingEditProcess,
  onSaveDraft,
  onSubmitForValidation,
  onCancelValidation,
  onDeleteProcess,
  onViewPop,
  onViewPublishedVersion,
  onViewMap,
  onOpenDecisionModal,
  onNotify,
}: InventoryViewProps) {
  const perms = permissionsForProfile(activeProfile);

  const [search, setSearch] = useState('');
  const [filterMacro, setFilterMacro] = useState('ALL');
  const [filterProcesso, setFilterProcesso] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDocType, setFilterDocType] = useState<string>(presetDocType);

  useEffect(() => {
    setFilterDocType(presetDocType);
  }, [presetDocType]);

  // Modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProcessItem | null>(null);
  const [formInitialTab, setFormInitialTab] = useState<'dados' | 'historico'>('dados');
  const [formDefaultMacroId, setFormDefaultMacroId] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<ProcessItem | null>(null);

  const macroMap = useMemo(() => {
    const map: Record<string, Macroprocess> = {};
    for (const m of macroprocessos) map[m.id] = m;
    return map;
  }, [macroprocessos]);

  const openCreateModal = (macroId?: string) => {
    setEditing(null);
    setFormDefaultMacroId(macroId);
    setFormInitialTab('dados');
    setIsFormOpen(true);
  };

  const openEditModal = (item: ProcessItem, tab: 'dados' | 'historico' = 'dados') => {
    setEditing(item);
    setFormDefaultMacroId(undefined);
    setFormInitialTab(tab);
    setIsFormOpen(true);
  };

  useEffect(() => {
    if (initialMacroIdForNew) {
      openCreateModal(initialMacroIdForNew);
      onClearInitialMacroId?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMacroIdForNew]);

  useEffect(() => {
    if (pendingEditProcess) {
      const target = processos.find((p) => p.id === pendingEditProcess.processId);
      if (target) {
        openEditModal(target, pendingEditProcess.tab ?? 'dados');
      }
      onClearPendingEditProcess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingEditProcess]);

  const uniqueProcessNames = useMemo(() => {
    const set = new Set<string>();
    for (const p of processos) {
      if (filterMacro === 'ALL' || p.macroprocessoId === filterMacro) {
        set.add(p.processo);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [processos, filterMacro]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return processos.filter((p) => {
      const effStatus = computeEffectiveProcessStatus(p);
      if (filterDocType !== 'ALL' && p.tipoDocumento !== filterDocType) return false;
      if (filterMacro !== 'ALL' && p.macroprocessoId !== filterMacro) return false;
      if (filterProcesso !== 'ALL' && p.processo !== filterProcesso) return false;
      if (filterStatus !== 'ALL' && effStatus !== filterStatus) return false;
      if (q) {
        const hay = `${p.codigo} v${p.versao} ${p.processo} ${p.subprocesso} ${macroMap[p.macroprocessoId]?.nome ?? ''} ${p.responsavel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [processos, search, filterDocType, filterMacro, filterProcesso, filterStatus, macroMap]);

  const kpiBase = useMemo(() => {
    const q = search.trim().toLowerCase();
    return processos.filter((p) => {
      if (filterDocType !== 'ALL' && p.tipoDocumento !== filterDocType) return false;
      if (filterMacro !== 'ALL' && p.macroprocessoId !== filterMacro) return false;
      if (filterProcesso !== 'ALL' && p.processo !== filterProcesso) return false;
      if (q) {
        const hay = `${p.codigo} v${p.versao} ${p.processo} ${p.subprocesso} ${macroMap[p.macroprocessoId]?.nome ?? ''} ${p.responsavel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [processos, search, filterDocType, filterMacro, filterProcesso, macroMap]);

  const summary = useMemo(() => computeProcessSummary(kpiBase), [kpiBase]);
  const vigentesPct = summary.total > 0 ? Math.round((summary.vigentes / summary.total) * 100) : 0;

  const kpiItems: DarkKpiItem[] = [
    {
      key: 'vigentes',
      label: 'Vigentes',
      description: 'Aprovados e em vigor',
      value: summary.vigentes,
      tone: 'green',
      icon: CheckCircle2,
      filterVal: 'Vigente',
    },
    {
      key: 'rascunho',
      label: 'Rascunho',
      description: 'Em elaboração inicial',
      value: summary.rascunho,
      tone: 'slate',
      icon: FileEdit,
      filterVal: 'Rascunho',
    },
    {
      key: 'em-validacao',
      label: 'Em validação',
      description: 'Aguardando aprovadores',
      value: summary.emValidacao,
      tone: 'amber',
      icon: ClipboardCheck,
      filterVal: 'Em validação',
    },
    {
      key: 'reprovado',
      label: 'Reprovado',
      description: 'Pendentes de ajuste',
      value: summary.reprovado,
      tone: 'red',
      icon: XCircle,
      filterVal: 'Reprovado',
    },
    {
      key: 'em-revisao',
      label: 'Em revisão',
      description: 'Atualização em curso',
      value: summary.emRevisao,
      tone: 'amber',
      icon: Clock,
      filterVal: 'Em revisão',
    },
    {
      key: 'revisao-vencida',
      label: 'Revisão vencida',
      description: 'Prazo bienal expirado',
      value: summary.revisaoVencida,
      tone: 'red',
      icon: AlertTriangle,
      filterVal: 'Revisão vencida',
    },
  ];

  const pageTitle = mapsMode
    ? 'Mapas de processo (fluxogramas em raias)'
    : presetDocType === 'ALL'
    ? 'Relação de processos e documentos'
    : `Documentos filtrados: ${presetDocType}`;

  const kpiPanelTitle = mapsMode
    ? 'Indicadores dos mapas de processo'
    : presetDocType === 'ALL'
    ? 'Indicadores de processos'
    : `Indicadores — ${presetDocType}`;

  return (
    <div className="space-y-5">
      {/* Executive Dark KPI Panel */}
      <DarkKpiPanel
        title={kpiPanelTitle}
        subtitle="Distribuição atual por status · clique em um cartão para filtrar a relação abaixo"
        headlinePct={vigentesPct}
        headlineLabel="vigentes"
        hero={{
          label: 'Total de processos',
          description: 'Documentos no escopo atual',
          value: summary.total,
          summaryText: `${summary.vigentes} de ${summary.total} vigentes`,
          icon: FolderKanban,
          filterVal: 'ALL',
        }}
        items={kpiItems}
        columns={3}
        selectedFilter={filterStatus}
        onSelectFilter={setFilterStatus}
      />

      {/* Separated Light Section: Filters & Process Table */}
      <div className="space-y-4">
        {/* Filter & Actions Bar */}
        <div className="bg-white border border-[#D5E4DA] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold text-[#346A47]">{pageTitle}</div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                exportProcessesExcel(filtered, macroMap);
                onNotify('Planilha Excel exportada respeitando os filtros ativos.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportProcessesPDF(filtered, macroMap, pageTitle);
                onNotify('PDF exportado respeitando os filtros ativos.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              PDF
            </button>
            {perms.canEditInventory && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538] whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Novo processo
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.35fr_1.35fr_1.1fr_0.9fr_0.9fr] gap-2.5">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#7A8C80] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome ou código"
              aria-label="Buscar por nome ou código"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-[#FAFBF9]"
            />
          </div>

          <select
            aria-label="Filtrar por macroprocesso"
            value={filterMacro}
            onChange={(e) => {
              setFilterMacro(e.target.value);
              setFilterProcesso('ALL');
            }}
            className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
          >
            <option value="ALL">Todos os macroprocessos</option>
            {macroprocessos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por processo"
            value={filterProcesso}
            onChange={(e) => setFilterProcesso(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
          >
            <option value="ALL">Todos os processos</option>
            {uniqueProcessNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
          >
            <option value="ALL">Todos os status</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por tipo de documento"
            value={filterDocType}
            onChange={(e) => setFilterDocType(e.target.value)}
            disabled={presetDocType !== 'ALL'}
            className="px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4] disabled:text-[#5F7366]"
          >
            <option value="ALL">Todos os tipos</option>
            {DOC_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {dt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Data Table or Map Cards */}
      {mapsMode ? (
        filtered.length === 0 ? (
          <div className="bg-white border border-[#D5E4DA] rounded-xl p-10 text-center text-sm text-[#5F7366]">
            Nenhum mapa de processo encontrado para os filtros aplicados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((p) => {
              const eff = computeEffectiveProcessStatus(p);
              return (
                <div
                  key={p.id}
                  className="bg-white border border-[#D5E4DA] rounded-xl p-4 flex flex-col justify-between gap-4 hover:border-[#4B9866] transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#4B9866] tabular-nums">
                        {p.codigo} · v{p.versao} · {p.revisaoNumero}
                      </span>
                      <StatusText status={eff} subtle />
                    </div>
                    <h3 className="text-base font-bold text-[#1E2B22] mt-1">{p.subprocesso}</h3>
                    <p className="text-xs text-[#5F7366] mt-0.5">
                      {macroMap[p.macroprocessoId]?.nome ?? '—'} · {p.processo}
                    </p>
                    <p className="text-xs text-[#6B7E72] mt-2">
                      Raias: {p.swimlanes.join(', ')} ({p.mapaEtapas.length} etapas)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#EDF3EF]">
                    <button
                      type="button"
                      onClick={() => onViewMap(p)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Ver mapa
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewPop(p)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-[#EBF4EE] rounded-lg hover:bg-[#DCECE1]"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Ver POP
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-white border border-[#D5E4DA] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="border-b border-[#DCE8E0] bg-[#F6F8F6] text-xs font-semibold text-[#346A47]">
                  <th className="py-3 px-4">Macroprocesso</th>
                  <th className="py-3 px-4">Processo</th>
                  <th className="py-3 px-4">Subprocesso / Código</th>
                  <th className="py-3 px-4">Elaboração</th>
                  <th className="py-3 px-4">Revisão</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Documentos</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3EF] text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-4 text-center text-sm text-[#6B7E72]">
                      Nenhum processo encontrado para os filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const eff = computeEffectiveProcessStatus(p);
                    const isMeValidator = canUserDecideValidation(p, activeProfile.id);
                    const locked = p.status === 'Em validação';
                    return (
                      <tr key={p.id} className="hover:bg-[#FAFBF9] transition-colors">
                        <td className="py-3 px-4 text-xs font-medium text-[#346A47]">
                          {macroMap[p.macroprocessoId]?.nome ?? 'Sem bloco'}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#2E3F34]">{p.processo}</td>
                        <td className="py-3 px-4">
                          <div className="text-sm font-semibold text-[#1E2B22]">{p.subprocesso}</div>
                          <div className="text-xs text-[#6B7E72] tabular-nums">
                            {p.codigo} · v{p.versao} · {p.tipoDocumento} · {p.revisaoNumero}
                          </div>
                          {p.versaoVigentePublicada && (
                            <button
                              type="button"
                              onClick={() => onViewPublishedVersion(p)}
                              className="text-[11px] font-semibold text-[#4B9866] hover:underline mt-0.5 block"
                            >
                              v{p.versaoVigentePublicada.versao} segue vigente
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums text-[#3E5044] whitespace-nowrap">
                          {formatDateBR(p.dataElaboracao)}
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                          <span
                            className={
                              eff === 'Revisão vencida'
                                ? 'font-bold text-[#CE4247]'
                                : 'text-[#3E5044]'
                            }
                          >
                            {formatDateBR(p.dataRevisao)}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={eff} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewPop(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#346A47] bg-[#EBF4EE] rounded-md hover:bg-[#DCECE1] whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Ver POP
                            </button>
                            <button
                              type="button"
                              onClick={() => onViewMap(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-md hover:bg-[#F1F6F3] whitespace-nowrap"
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              Ver mapa
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isMeValidator && (
                              <button
                                type="button"
                                onClick={() => onOpenDecisionModal(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#346A47] rounded-md hover:bg-[#295538]"
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                Validar
                              </button>
                            )}
                            {!isMeValidator && p.status === 'Em validação' && (
                              <button
                                type="button"
                                onClick={() => onOpenDecisionModal(p)}
                                aria-label={`Acompanhar validação de ${p.subprocesso}`}
                                className="p-1.5 rounded-lg text-[#8C6D1F] hover:bg-[#F8F3E4]"
                                title="Ver andamento da validação"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            )}
                            {perms.canEditInventory && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  aria-label={
                                    locked
                                      ? `Visualizar ${p.subprocesso} (em validação)`
                                      : `Editar ${p.subprocesso}`
                                  }
                                  title={
                                    locked
                                      ? 'Em validação (edição bloqueada)'
                                      : 'Editar / Nova versão'
                                  }
                                  className={`p-1.5 rounded-lg ${
                                    locked
                                      ? 'text-[#8C6D1F] hover:bg-[#F8F3E4]'
                                      : 'text-[#4B9866] hover:bg-[#EBF4EE] hover:text-[#346A47]'
                                  }`}
                                >
                                  {locked ? (
                                    <Lock className="w-4 h-4" />
                                  ) : (
                                    <Pencil className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={locked}
                                  onClick={() => setDeleteTarget(p)}
                                  aria-label={`Excluir ${p.subprocesso}`}
                                  title={
                                    locked
                                      ? 'Não é possível excluir enquanto está em validação'
                                      : 'Excluir processo'
                                  }
                                  className="p-1.5 rounded-lg text-[#CE4247] hover:bg-[#FCEBEC] disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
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
          <div className="px-4 py-2.5 border-t border-[#E7EFEA] bg-[#FAFBF9] text-xs text-[#6B7E72] flex items-center justify-between">
            <span className="tabular-nums">
              Exibindo {filtered.length} de {processos.length} registros
            </span>
            <span>Revisão padrão configurada: {defaultReviewYears} ano(s)</span>
          </div>
        </div>
      )}
      </div>

      {/* Create / Edit Process Modal with Validation Workflow */}
      <ProcessFormModal
        open={isFormOpen}
        editing={editing}
        macroprocessos={macroprocessos}
        areas={areas}
        activeProfile={activeProfile}
        defaultReviewYears={defaultReviewYears}
        defaultMacroId={formDefaultMacroId}
        presetDocType={presetDocType}
        emailSimulacaoAtiva={emailSimulacaoAtiva}
        initialTab={formInitialTab}
        onClose={() => setIsFormOpen(false)}
        onSaveDraft={onSaveDraft}
        onSubmitForValidation={onSubmitForValidation}
        onCancelValidation={onCancelValidation}
        onOpenDecisionModal={onOpenDecisionModal}
        onNotify={onNotify}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir processo do inventário"
        description={
          deleteTarget
            ? `Tem certeza de que deseja excluir "${deleteTarget.subprocesso}" (${deleteTarget.codigo})? Esta ação remove o registro do inventário local.`
            : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteProcess(deleteTarget.id);
            onNotify('Processo excluído do inventário.');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
