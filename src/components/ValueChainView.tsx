import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Download,
  FileText,
  GitBranch,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ActiveProfile,
  Indicator,
  MacroCategory,
  Macroprocess,
  ProcessItem,
} from '../types/bpm';
import {
  computeEffectiveProcessStatus,
  permissionsForProfile,
} from '../utils/rules';
import { exportElementToPDF, exportElementToPNG } from '../utils/exports';
import { Modal } from './Modal';
import { StatusText } from './StatusText';
import { ConfirmDialog } from './ConfirmDialog';

interface ValueChainViewProps {
  macroprocessos: Macroprocess[];
  processos: ProcessItem[];
  indicadores: Indicator[];
  activeProfile: ActiveProfile;
  areas: string[];
  onSaveMacro: (macro: Macroprocess, linkedProcessIds: string[]) => void;
  onDeleteMacro: (macroId: string) => void;
  onViewPop: (process: ProcessItem) => void;
  onViewMap: (process: ProcessItem) => void;
  onGoToIndicators: (areaOrProcess?: string) => void;
  onNewProcessForMacro: (macroId: string) => void;
  onNotify: (message: string) => void;
}

const CATEGORY_META: Record<MacroCategory, { label: string; desc: string; bg: string }> = {
  gestao: {
    label: 'Processos de gestão',
    desc: 'Direção estratégica, governança e qualidade',
    bg: 'bg-[#EBF4EE]',
  },
  finalistico: {
    label: 'Processos finalísticos',
    desc: 'Cadeia principal de geração de valor ao cliente',
    bg: 'bg-[#FFFFFF]',
  },
  apoio: {
    label: 'Processos de apoio',
    desc: 'Suporte estrutural e administrativo às operações',
    bg: 'bg-[#F1F6F3]',
  },
};

export function ValueChainView({
  macroprocessos,
  processos,
  indicadores,
  activeProfile,
  onSaveMacro,
  onDeleteMacro,
  onViewPop,
  onViewMap,
  onGoToIndicators,
  onNewProcessForMacro,
  onNotify,
}: ValueChainViewProps) {
  const perms = permissionsForProfile(activeProfile);
  const diagramRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);

  const [selectedMacro, setSelectedMacro] = useState<Macroprocess | null>(null);
  const [editingMacro, setEditingMacro] = useState<Macroprocess | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Macroprocess | null>(null);

  // Form state for create/edit block
  const [formNome, setFormNome] = useState('');
  const [formCategoria, setFormCategoria] = useState<MacroCategory>('finalistico');
  const [formResponsavel, setFormResponsavel] = useState('');
  const [formPosicao, setFormPosicao] = useState(1);
  const [formObjetivo, setFormObjetivo] = useState('');
  const [formLinkedIds, setFormLinkedIds] = useState<string[]>([]);
  const [formError, setFormError] = useState('');

  const grouped = useMemo(() => {
    const sortByPos = (a: Macroprocess, b: Macroprocess) => a.posicao - b.posicao || a.nome.localeCompare(b.nome);
    return {
      gestao: macroprocessos.filter((m) => m.categoria === 'gestao').sort(sortByPos),
      finalistico: macroprocessos.filter((m) => m.categoria === 'finalistico').sort(sortByPos),
      apoio: macroprocessos.filter((m) => m.categoria === 'apoio').sort(sortByPos),
    };
  }, [macroprocessos]);

  const processesByMacro = useMemo(() => {
    const map: Record<string, ProcessItem[]> = {};
    for (const m of macroprocessos) map[m.id] = [];
    for (const p of processos) {
      if (!map[p.macroprocessoId]) map[p.macroprocessoId] = [];
      map[p.macroprocessoId].push(p);
    }
    return map;
  }, [macroprocessos, processos]);

  const openCreateModal = () => {
    setEditingMacro(null);
    setFormNome('');
    setFormCategoria('apoio');
    setFormResponsavel('');
    setFormPosicao(grouped.apoio.length + 1);
    setFormObjetivo('');
    setFormLinkedIds([]);
    setFormError('');
    setIsNewModalOpen(true);
  };

  const openEditModal = (macro: Macroprocess) => {
    setEditingMacro(macro);
    setFormNome(macro.nome);
    setFormCategoria(macro.categoria);
    setFormResponsavel(macro.responsavel);
    setFormPosicao(macro.posicao);
    setFormObjetivo(macro.objetivo);
    setFormLinkedIds(processos.filter((p) => p.macroprocessoId === macro.id).map((p) => p.id));
    setFormError('');
    setIsNewModalOpen(true);
  };

  const handleSaveForm = () => {
    if (!formNome.trim()) {
      setFormError('Informe o nome do bloco (macroprocesso).');
      return;
    }
    if (!formResponsavel.trim()) {
      setFormError('Informe o responsável.');
      return;
    }
    const id = editingMacro ? editingMacro.id : `mac-${Date.now()}`;
    const saved: Macroprocess = {
      id,
      nome: formNome.trim(),
      categoria: formCategoria,
      responsavel: formResponsavel.trim(),
      posicao: Math.max(1, Number(formPosicao) || 1),
      objetivo: formObjetivo.trim(),
    };
    onSaveMacro(saved, formLinkedIds);
    setIsNewModalOpen(false);
    if (selectedMacro?.id === saved.id) setSelectedMacro(saved);
    onNotify(editingMacro ? 'Bloco atualizado na cadeia de valor.' : 'Novo bloco criado na cadeia de valor.');
  };

  const handleExportPNG = async () => {
    if (!diagramRef.current) return;
    try {
      setExporting('png');
      await exportElementToPNG(diagramRef.current, 'cadeia-de-valor-ggo.png');
      onNotify('Cadeia de valor exportada em PNG.');
    } catch {
      onNotify('Erro ao gerar a imagem PNG. Tente novamente.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPDF = async () => {
    if (!diagramRef.current) return;
    try {
      setExporting('pdf');
      await exportElementToPDF(diagramRef.current, 'Cadeia de Valor', 'cadeia-de-valor-ggo.pdf');
      onNotify('Cadeia de valor exportada em PDF.');
    } catch {
      onNotify('Erro ao gerar o PDF. Tente novamente.');
    } finally {
      setExporting(null);
    }
  };

  const selectedProcesses = selectedMacro ? processesByMacro[selectedMacro.id] ?? [] : [];
  const selectedIndicatorCount = useMemo(() => {
    if (!selectedMacro) return 0;
    const pIds = new Set(selectedProcesses.map((p) => p.id));
    return indicadores.filter((i) => pIds.has(i.processoId)).length;
  }, [selectedMacro, selectedProcesses, indicadores]);

  const renderBlockCard = (macro: Macroprocess, isFinalistico: boolean) => {
    const linked = processesByMacro[macro.id] ?? [];
    const overdue = linked.filter((p) => computeEffectiveProcessStatus(p) === 'Revisão vencida').length;

    return (
      <button
        key={macro.id}
        type="button"
        onClick={() => setSelectedMacro(macro)}
        className={`group w-full h-full text-left rounded-xl border transition-all p-3.5 flex flex-col justify-between gap-2 ${
          isFinalistico
            ? 'bg-[#FFFFFF] border-[#4B9866]/50 hover:border-[#346A47] hover:shadow-md'
            : 'bg-white border-[#D5E4DA] hover:border-[#4B9866] hover:shadow-md'
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-[#346A47] group-hover:text-[#234A31] leading-snug">
              {macro.nome}
            </h3>
            <span className="text-[11px] font-semibold tabular-nums text-[#4B9866] bg-[#EBF4EE] px-1.5 py-0.5 rounded shrink-0">
              {linked.length} {linked.length === 1 ? 'proc.' : 'procs.'}
            </span>
          </div>
          <p className="text-[11px] text-[#5F7366] mt-0.5">Resp.: {macro.responsavel}</p>

          <ul className="mt-2 space-y-1 border-t border-[#EDF3EF] pt-2">
            {linked.length === 0 ? (
              <li className="text-xs text-[#8C979B] italic">Nenhum processo vinculado</li>
            ) : (
              linked.slice(0, 4).map((p) => {
                const eff = computeEffectiveProcessStatus(p);
                return (
                  <li
                    key={p.id}
                    className="text-xs text-[#2B3B31] flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{p.subprocesso}</span>
                    {eff === 'Revisão vencida' && (
                      <span className="text-[10px] font-semibold text-[#CE4247] shrink-0">
                        Vencida
                      </span>
                    )}
                  </li>
                );
              })
            )}
            {linked.length > 4 && (
              <li className="text-[11px] font-medium text-[#4B9866]">
                + {linked.length - 4} processo(s)
              </li>
            )}
          </ul>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#6B7E72] pt-1">
          <span>
            {overdue > 0 ? (
              <span className="text-[#CE4247] font-semibold">
                {overdue} revisão vencida
              </span>
            ) : (
              'Ver detalhes e ações'
            )}
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-[#4B9866] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <p className="text-sm text-[#4F6356] min-w-0">
          Visão integrada dos macroprocessos do Grupo Geraldo Oliveira. Clique em um bloco para detalhes, documentos e indicadores.
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportPNG}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4" />
            {exporting === 'png' ? 'Gerando...' : 'Exportar PNG'}
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            {exporting === 'pdf' ? 'Gerando...' : 'Exportar PDF'}
          </button>
          {perms.canEditMacroprocesses && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Novo bloco
            </button>
          )}
        </div>
      </div>

      {/* Exportable Value Chain Diagram */}
      <div
        ref={diagramRef}
        className="space-y-3 p-3.5 sm:p-5 bg-white border border-[#D5E4DA] rounded-xl"
      >
        {/* Top Banner */}
        <div className="w-full rounded-lg bg-[#346A47] text-white px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/geraldo_oliveira_logo_fd939443.jpg"
              alt="Logo Grupo Geraldo Oliveira"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-md object-contain bg-[#E6F0E6] p-0.5 shrink-0"
            />
            <span className="hidden sm:inline text-xs font-medium text-[#D4EAD9]">
              Grupo Geraldo Oliveira
            </span>
          </div>
          <p className="text-sm font-semibold tracking-tight text-center flex-1">
            Necessidades dos clientes e das partes interessadas
          </p>
          <span className="hidden sm:inline w-[145px] shrink-0" aria-hidden="true" />
        </div>

        {/* Lane 1: Gestão */}
        <section className={`rounded-xl border border-[#D5E4DA] p-3 ${CATEGORY_META.gestao.bg}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
            <h2 className="text-xs sm:text-sm font-bold text-[#346A47]">
              {CATEGORY_META.gestao.label}
            </h2>
            <span className="text-xs text-[#5F7366]">{CATEGORY_META.gestao.desc}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
            {grouped.gestao.map((m) => renderBlockCard(m, false))}
          </div>
        </section>

        {/* Lane 2: Finalísticos with arrows */}
        <section className="rounded-xl border border-[#4B9866]/40 bg-[#F9FCFA] p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
            <h2 className="text-xs sm:text-sm font-bold text-[#346A47]">
              {CATEGORY_META.finalistico.label}
            </h2>
            <span className="text-xs text-[#5F7366]">{CATEGORY_META.finalistico.desc}</span>
          </div>
          <div className="flex flex-col lg:flex-row items-stretch gap-2.5">
            {grouped.finalistico.map((m, idx) => (
              <div key={m.id} className="flex flex-col lg:flex-row items-center gap-2.5 flex-1 min-w-0">
                <div className="w-full h-full flex-1">{renderBlockCard(m, true)}</div>
                {idx < grouped.finalistico.length - 1 && (
                  <div
                    className="flex items-center justify-center text-[#4B9866] shrink-0"
                    aria-hidden="true"
                  >
                    <ArrowRight className="w-5 h-5 rotate-90 lg:rotate-0" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Lane 3: Apoio */}
        <section className={`rounded-xl border border-[#D5E4DA] p-3 ${CATEGORY_META.apoio.bg}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
            <h2 className="text-xs sm:text-sm font-bold text-[#346A47]">
              {CATEGORY_META.apoio.label}
            </h2>
            <span className="text-xs text-[#5F7366]">{CATEGORY_META.apoio.desc}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
            {grouped.apoio.map((m) => renderBlockCard(m, false))}
          </div>
        </section>

        {/* Bottom Banner */}
        <div className="w-full rounded-lg bg-[#4B9866] text-white px-4 py-2.5 text-center">
          <p className="text-sm font-semibold tracking-tight">
            Valor entregue e satisfação dos clientes
          </p>
        </div>
      </div>

      {/* Block Detail Modal */}
      <Modal
        open={selectedMacro !== null}
        onClose={() => setSelectedMacro(null)}
        title={selectedMacro?.nome ?? ''}
        subtitle={
          selectedMacro
            ? `${CATEGORY_META[selectedMacro.categoria].label} · Responsável: ${selectedMacro.responsavel}`
            : ''
        }
        size="lg"
        footer={
          selectedMacro && (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex flex-wrap items-center gap-2">
                {perms.canEditMacroprocesses && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedMacro)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Editar bloco
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedMacro)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#CE4247] bg-white border border-[#F1CFD1] rounded-lg hover:bg-[#FCEBEC]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir bloco
                    </button>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const m = selectedMacro;
                    setSelectedMacro(null);
                    onGoToIndicators(m.nome);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#346A47] bg-[#EBF4EE] rounded-lg hover:bg-[#DCECE1]"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Indicadores ({selectedIndicatorCount})
                </button>
                {perms.canEditInventory && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedMacro.id;
                      setSelectedMacro(null);
                      onNewProcessForMacro(id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Novo processo
                  </button>
                )}
              </div>
            </div>
          )
        }
      >
        {selectedMacro && (
          <div className="space-y-5">
            <div className="p-4 rounded-lg bg-[#F6F8F6] border border-[#E3ECE6]">
              <div className="text-xs font-semibold text-[#5F7366] mb-1">Objetivo</div>
              <p className="text-sm text-[#1E2B22] leading-relaxed">
                {selectedMacro.objetivo || 'Nenhum objetivo descrito.'}
              </p>
              <div className="mt-3 pt-2.5 border-t border-[#E3ECE6] flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#526458]">
                <span>
                  <strong className="text-[#346A47]">Responsável:</strong> {selectedMacro.responsavel}
                </span>
                <span>
                  <strong className="text-[#346A47]">Posição na faixa:</strong> {selectedMacro.posicao}
                </span>
                <span>
                  <strong className="text-[#346A47]">Processos cadastrados:</strong>{' '}
                  <span className="tabular-nums">{selectedProcesses.length}</span>
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#346A47] mb-2.5">
                Processos e subprocessos vinculados
              </h3>
              {selectedProcesses.length === 0 ? (
                <p className="text-sm text-[#6B7E72] py-6 text-center border border-dashed border-[#D5E4DA] rounded-lg">
                  Nenhum processo vinculado a este bloco ainda.
                </p>
              ) : (
                <div className="divide-y divide-[#E7EFEA] border border-[#D5E4DA] rounded-lg overflow-hidden">
                  {selectedProcesses.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-[#FAFBF9]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#1E2B22]">
                            {p.subprocesso}
                          </span>
                          <StatusText status={computeEffectiveProcessStatus(p)} subtle />
                        </div>
                        <div className="text-xs text-[#5F7366] mt-0.5">
                          {p.processo} · {p.codigo} · {p.tipoDocumento}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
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
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Block Modal */}
      <Modal
        open={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title={editingMacro ? 'Editar bloco da cadeia de valor' : 'Novo bloco na cadeia de valor'}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSaveForm}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
            >
              Salvar bloco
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="macro-nome" className="block text-xs font-semibold text-[#346A47] mb-1">
                Nome do macroprocesso *
              </label>
              <input
                id="macro-nome"
                type="text"
                value={formNome}
                onChange={(e) => setFormNome(e.target.value)}
                placeholder="Ex.: Jurídico e Compliance"
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg focus:border-[#4B9866]"
              />
            </div>

            <div>
              <label htmlFor="macro-categoria" className="block text-xs font-semibold text-[#346A47] mb-1">
                Categoria (faixa) *
              </label>
              <select
                id="macro-categoria"
                value={formCategoria}
                onChange={(e) => setFormCategoria(e.target.value as MacroCategory)}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white"
              >
                <option value="gestao">Gestão</option>
                <option value="finalistico">Finalístico</option>
                <option value="apoio">Apoio</option>
              </select>
            </div>

            <div>
              <label htmlFor="macro-resp" className="block text-xs font-semibold text-[#346A47] mb-1">
                Responsável *
              </label>
              <input
                id="macro-resp"
                type="text"
                value={formResponsavel}
                onChange={(e) => setFormResponsavel(e.target.value)}
                placeholder="Ex.: Marina Duarte"
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="macro-pos" className="block text-xs font-semibold text-[#346A47] mb-1">
                Posição na faixa
              </label>
              <input
                id="macro-pos"
                type="number"
                min={1}
                value={formPosicao}
                onChange={(e) => setFormPosicao(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="macro-obj" className="block text-xs font-semibold text-[#346A47] mb-1">
              Objetivo
            </label>
            <textarea
              id="macro-obj"
              rows={3}
              value={formObjetivo}
              onChange={(e) => setFormObjetivo(e.target.value)}
              placeholder="Descreva o propósito e entregas deste macroprocesso..."
              className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#346A47] mb-1.5">
              Processos vinculados
            </span>
            <div className="max-h-44 overflow-y-auto border border-[#D5E4DA] rounded-lg divide-y divide-[#EEF3F0]">
              {processos.map((p) => {
                const checked = formLinkedIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-[#F6F8F6] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormLinkedIds((prev) => [...prev, p.id]);
                        } else {
                          setFormLinkedIds((prev) => prev.filter((id) => id !== p.id));
                        }
                      }}
                      className="accent-[#346A47]"
                    />
                    <span className="font-medium text-[#1E2B22]">{p.subprocesso}</span>
                    <span className="text-[#6B7E72]">({p.codigo})</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir bloco da cadeia de valor"
        description={
          deleteTarget
            ? `Tem certeza de que deseja excluir "${deleteTarget.nome}"? Os processos vinculados não serão apagados, apenas ficarão sem bloco atribuído até você vinculá-los a outro macroprocesso.`
            : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteMacro(deleteTarget.id);
            if (selectedMacro?.id === deleteTarget.id) setSelectedMacro(null);
            onNotify('Bloco excluído da cadeia de valor.');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
