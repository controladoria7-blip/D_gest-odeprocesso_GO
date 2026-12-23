import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  FileText,
  History,
  Lock,
  Mail,
  Save,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveProfile,
  AttachmentInfo,
  DocumentType,
  Macroprocess,
  ProcessItem,
  ProcessStatus,
  SystemUser,
} from '../types/bpm';
import { SYSTEM_USERS } from '../data/seed';
import {
  addDaysISO,
  addYearsISO,
  canUserCancelValidation,
  canUserDecideValidation,
  createProcessSnapshot,
  formatDateBR,
  formatDateTimeBR,
  getTodayISO,
  incrementRevisionLabel,
  incrementVersion,
  isValidationOverdue,
  validateSubmissionRequirements,
} from '../utils/rules';
import { Modal } from './Modal';
import { StatusText } from './StatusText';
import { ValidationHistoryTable } from './ValidationHistoryTable';

interface ProcessFormModalProps {
  open: boolean;
  editing: ProcessItem | null;
  macroprocessos: Macroprocess[];
  areas: string[];
  activeProfile: ActiveProfile;
  defaultReviewYears: number;
  defaultMacroId?: string;
  presetDocType?: DocumentType | 'ALL';
  emailSimulacaoAtiva: boolean;
  initialTab?: 'dados' | 'historico';
  onClose: () => void;
  onSaveDraft: (process: ProcessItem) => void;
  onSubmitForValidation: (
    process: ProcessItem,
    validators: SystemUser[],
    prazoResposta: string,
    mensagem: string
  ) => void;
  onCancelValidation: (processId: string, motivo: string) => void;
  onOpenDecisionModal?: (process: ProcessItem) => void;
  onNotify: (msg: string) => void;
}

const DOC_TYPES: DocumentType[] = ['POP', 'Política', 'Instrução de trabalho', 'Manual'];

export function ProcessFormModal({
  open,
  editing,
  macroprocessos,
  areas,
  activeProfile,
  defaultReviewYears,
  defaultMacroId,
  presetDocType = 'ALL',
  emailSimulacaoAtiva,
  initialTab = 'dados',
  onClose,
  onSaveDraft,
  onSubmitForValidation,
  onCancelValidation,
  onOpenDecisionModal,
  onNotify,
}: ProcessFormModalProps) {
  const [activeTab, setActiveTab] = useState<'dados' | 'historico'>(initialTab);

  // Form fields
  const [formMacroId, setFormMacroId] = useState('');
  const [formProcesso, setFormProcesso] = useState('');
  const [formSubprocesso, setFormSubprocesso] = useState('');
  const [formTipoDoc, setFormTipoDoc] = useState<DocumentType>('POP');
  const [formCodigo, setFormCodigo] = useState('');
  const [formVersao, setFormVersao] = useState('1.0');
  const [formRevNum, setFormRevNum] = useState('Rev. 01');
  const [formMudancas, setFormMudancas] = useState('');
  const [formDataElab, setFormDataElab] = useState(getTodayISO());
  const [formDataRev, setFormDataRev] = useState(addYearsISO(getTodayISO(), defaultReviewYears));
  const [formResp, setFormResp] = useState('');
  const [formAprov, setFormAprov] = useState('');
  const [formArea, setFormArea] = useState(areas[0] ?? 'Escritório de Processos');
  const [formObjetivo, setFormObjetivo] = useState('');
  const [formEscopo, setFormEscopo] = useState('');
  const [formEtapas, setFormEtapas] = useState('');
  const [formAnexoDoc, setFormAnexoDoc] = useState<AttachmentInfo | undefined>(undefined);
  const [formAnexoMapa, setFormAnexoMapa] = useState<AttachmentInfo | undefined>(undefined);

  // Validation request panel
  const [validatorSearch, setValidatorSearch] = useState('');
  const [selectedValidatorIds, setSelectedValidatorIds] = useState<string[]>([]);
  const [prazoResposta, setPrazoResposta] = useState(addDaysISO(getTodayISO(), 7));
  const [mensagemValidacao, setMensagemValidacao] = useState('');

  // Errors & cancel state
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const isLockedInValidation = editing?.status === 'Em validação';
  const isEditingVigente = Boolean(
    editing &&
      (editing.status === 'Vigente' ||
        editing.status === 'Revisão vencida' ||
        editing.status === 'Em revisão')
  );
  const isRejected = editing?.status === 'Reprovado';
  const canCancel = editing ? canUserCancelValidation(editing, activeProfile) : false;
  const canDecide = editing ? canUserDecideValidation(editing, activeProfile.id) : false;

  const macroMap = useMemo(() => {
    const map: Record<string, Macroprocess> = {};
    for (const m of macroprocessos) map[m.id] = m;
    return map;
  }, [macroprocessos]);

  useEffect(() => {
    if (!open) return;
    const today = getTodayISO();
    setActiveTab(initialTab);
    setFormErrors([]);
    setConfirmCancelOpen(false);
    setCancelReason('');
    setValidatorSearch('');

    if (editing) {
      const creatingNewVersion =
        editing.status === 'Vigente' ||
        editing.status === 'Revisão vencida' ||
        editing.status === 'Em revisão';

      setFormMacroId(editing.macroprocessoId);
      setFormProcesso(editing.processo);
      setFormSubprocesso(editing.subprocesso);
      setFormTipoDoc(editing.tipoDocumento);
      setFormCodigo(editing.codigo);
      setFormVersao(creatingNewVersion ? incrementVersion(editing.versao) : editing.versao || '1.0');
      setFormRevNum(
        creatingNewVersion ? incrementRevisionLabel(editing.revisaoNumero) : editing.revisaoNumero
      );
      setFormMudancas(creatingNewVersion ? '' : editing.mudancasVersao || '');
      setFormDataElab(creatingNewVersion ? today : editing.dataElaboracao);
      setFormDataRev(
        creatingNewVersion ? addYearsISO(today, defaultReviewYears) : editing.dataRevisao
      );
      setFormResp(editing.responsavel);
      setFormAprov(editing.aprovador);
      setFormArea(editing.area);
      setFormObjetivo(editing.objetivo);
      setFormEscopo(editing.escopo);
      setFormEtapas(editing.etapasResumo.join('\n'));
      setFormAnexoDoc(editing.anexoDocumento);
      setFormAnexoMapa(editing.anexoMapa);

      const previousValidators =
        editing.validacaoAtual?.validadores
          .map((v) => v.userId)
          .filter((id) => id !== activeProfile.id) ?? [];
      setSelectedValidatorIds(previousValidators);
      setPrazoResposta(
        editing.status === 'Em validação' && editing.validacaoAtual?.prazoResposta
          ? editing.validacaoAtual.prazoResposta
          : addDaysISO(today, 7)
      );
      setMensagemValidacao(
        editing.status === 'Reprovado'
          ? 'Versão corrigida conforme apontamentos da rodada anterior. Favor validar novamente.'
          : editing.validacaoAtual?.mensagem ?? ''
      );
    } else {
      setFormMacroId(defaultMacroId ?? macroprocessos[0]?.id ?? '');
      setFormProcesso('');
      setFormSubprocesso('');
      setFormTipoDoc(presetDocType !== 'ALL' ? presetDocType : 'POP');
      setFormCodigo('');
      setFormVersao('1.0');
      setFormRevNum('Rev. 01');
      setFormMudancas('');
      setFormDataElab(today);
      setFormDataRev(addYearsISO(today, defaultReviewYears));
      setFormResp(activeProfile.name);
      setFormAprov('Geraldo Oliveira');
      setFormArea(areas[0] ?? 'Escritório de Processos');
      setFormObjetivo('');
      setFormEscopo('');
      setFormEtapas('');
      setFormAnexoDoc(undefined);
      setFormAnexoMapa(undefined);
      setSelectedValidatorIds([]);
      setPrazoResposta(addDaysISO(today, 7));
      setMensagemValidacao('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id, initialTab]);

  const filteredUsers = useMemo(() => {
    const q = validatorSearch.trim().toLowerCase();
    return SYSTEM_USERS.filter((u) => {
      if (!q) return true;
      return `${u.name} ${u.email} ${u.area} ${u.roleLabel}`.toLowerCase().includes(q);
    });
  }, [validatorSearch]);

  const selectedUsers = useMemo(
    () =>
      selectedValidatorIds
        .map((id) => SYSTEM_USERS.find((u) => u.id === id))
        .filter((u): u is SystemUser => Boolean(u)),
    [selectedValidatorIds]
  );

  const toggleValidator = (userId: string) => {
    if (isLockedInValidation || userId === activeProfile.id) return;
    setSelectedValidatorIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleFileUpload = (file: File | undefined, target: 'doc' | 'map') => {
    if (!file || isLockedInValidation) return;
    if (file.size > 2.5 * 1024 * 1024) {
      onNotify('Arquivo acima de 2,5 MB — armazenado apenas o nome para preservar o espaço local.');
      const meta: AttachmentInfo = {
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        uploadedAt: new Date().toISOString(),
      };
      if (target === 'doc') setFormAnexoDoc(meta);
      else setFormAnexoMapa(meta);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const meta: AttachmentInfo = {
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        uploadedAt: new Date().toISOString(),
      };
      if (target === 'doc') setFormAnexoDoc(meta);
      else setFormAnexoMapa(meta);
    };
    reader.readAsDataURL(file);
  };

  const buildProcessPayload = (targetStatus: ProcessStatus): ProcessItem => {
    const stepsList = formEtapas
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const preserveVigenteSnapshot = editing?.versaoVigentePublicada
      ? editing.versaoVigentePublicada
      : editing && (editing.status === 'Vigente' || editing.status === 'Revisão vencida' || editing.status === 'Em revisão')
      ? createProcessSnapshot(editing)
      : undefined;

    const versaoAnterior = editing?.versaoAnterior
      ? editing.versaoAnterior
      : preserveVigenteSnapshot;

    return {
      id: editing ? editing.id : `proc-${Date.now()}`,
      macroprocessoId: formMacroId,
      processo: formProcesso.trim(),
      subprocesso: formSubprocesso.trim(),
      tipoDocumento: formTipoDoc,
      codigo: formCodigo.trim().toUpperCase(),
      versao: formVersao.trim().replace(/^v/i, '') || '1.0',
      revisaoNumero: formRevNum.trim() || 'Rev. 01',
      dataElaboracao: formDataElab,
      dataRevisao: formDataRev,
      status: targetStatus,
      responsavel: formResp.trim(),
      aprovador: formAprov.trim(),
      area: formArea,
      objetivo: formObjetivo.trim(),
      escopo: formEscopo.trim(),
      etapasResumo: stepsList,
      anexoDocumento: formAnexoDoc,
      anexoMapa: formAnexoMapa,
      mudancasVersao: formMudancas.trim(),
      swimlanes: editing?.swimlanes?.length
        ? editing.swimlanes
        : [formArea || 'Área Responsável', 'Gestão / Aprovação'],
      mapaEtapas: editing?.mapaEtapas?.length
        ? editing.mapaEtapas
        : [
            {
              id: 's1',
              lane: formArea || 'Área Responsável',
              type: 'start',
              label: 'Início',
              col: 0,
              next: [{ targetId: 's2' }],
            },
            {
              id: 's2',
              lane: formArea || 'Área Responsável',
              type: 'task',
              label: formSubprocesso.trim().slice(0, 26) || 'Executar etapa',
              col: 1,
              next: [{ targetId: 's3' }],
            },
            {
              id: 's3',
              lane: 'Gestão / Aprovação',
              type: 'end',
              label: 'Conclusão',
              col: 2,
            },
          ],
      validacaoAtual: targetStatus === 'Em validação' ? editing?.validacaoAtual : editing?.validacaoAtual,
      historicoValidacao: editing?.historicoValidacao ?? [],
      versaoAnterior,
      versaoVigentePublicada: preserveVigenteSnapshot,
    };
  };

  const handleSaveDraft = () => {
    const errors: string[] = [];
    if (!formSubprocesso.trim() || !formProcesso.trim() || !formCodigo.trim()) {
      errors.push('Preencha código, processo e subprocesso.');
    }
    if (!formResp.trim() || !formAprov.trim()) {
      errors.push('Informe o responsável e o aprovador.');
    }
    if (errors.length > 0) {
      setFormErrors(errors);
      setActiveTab('dados');
      return;
    }
    setFormErrors([]);
    const payload = buildProcessPayload('Rascunho');
    onSaveDraft(payload);
    onClose();
  };

  const handleSubmitValidation = () => {
    const validation = validateSubmissionRequirements({
      codigo: formCodigo,
      processo: formProcesso,
      subprocesso: formSubprocesso,
      responsavel: formResp,
      aprovador: formAprov,
      validatorIds: selectedValidatorIds,
      requesterId: activeProfile.id,
      hasDocument: Boolean(formAnexoDoc),
      mudancasVersao: formMudancas,
      prazoResposta,
    });
    if (!validation.ok) {
      setFormErrors(validation.errors);
      setActiveTab('dados');
      return;
    }
    setFormErrors([]);
    const payload = buildProcessPayload('Em validação');
    onSubmitForValidation(payload, selectedUsers, prazoResposta, mensagemValidacao.trim());
    onClose();
  };

  const lastRejection = useMemo(() => {
    if (!editing) return undefined;
    return [...editing.historicoValidacao]
      .reverse()
      .find((h) => h.acao === 'reprovado');
  }, [editing]);

  const modalTitle = editing
    ? isLockedInValidation
      ? `Processo em validação (${editing.codigo} · v${editing.versao})`
      : isEditingVigente
      ? `Nova versão — ${editing.codigo}`
      : `Editar processo (${editing.codigo} · v${editing.versao})`
    : 'Cadastrar novo processo / documento';

  const modalSubtitle = editing
    ? `${editing.subprocesso} · ${macroMap[editing.macroprocessoId]?.nome ?? '—'}`
    : 'Salve como rascunho ou envie diretamente para validação formal.';

  const previewProcessForHistory: ProcessItem = editing ?? buildProcessPayload('Rascunho');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      size="xl"
      footer={
        isLockedInValidation ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {canCancel && !confirmCancelOpen && (
                <button
                  type="button"
                  onClick={() => setConfirmCancelOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#B32D32] bg-[#FCEBEC] border border-[#F1CFD1] rounded-lg hover:bg-[#F8DCE0]"
                >
                  <X className="w-4 h-4" />
                  Cancelar envio para corrigir
                </button>
              )}
              {canDecide && editing && onOpenDecisionModal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDecisionModal(editing);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
                >
                  <Check className="w-4 h-4" />
                  Analisar e decidir
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
            >
              Fechar
            </button>
          </div>
        ) : (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
            >
              Cancelar
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#346A47] bg-[#EBF4EE] border border-[#C6DEC9] rounded-lg hover:bg-[#DCECE1]"
              >
                <Save className="w-4 h-4" />
                Salvar rascunho
              </button>
              <button
                type="button"
                onClick={handleSubmitValidation}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
              >
                <Send className="w-4 h-4" />
                {isRejected ? 'Reenviar para validação' : 'Enviar para validação'}
              </button>
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Seções do cadastro de processo"
          className="flex items-center gap-1 border-b border-[#DCE8E0]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dados'}
            onClick={() => setActiveTab('dados')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'dados'
                ? 'border-[#346A47] text-[#346A47]'
                : 'border-transparent text-[#5F7366] hover:text-[#346A47]'
            }`}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            Dados e documentos
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'historico'}
            onClick={() => setActiveTab('historico')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'historico'
                ? 'border-[#346A47] text-[#346A47]'
                : 'border-transparent text-[#5F7366] hover:text-[#346A47]'
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            Histórico de validação
            {editing && editing.historicoValidacao.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#EBF4EE] text-[#346A47] text-[11px] font-bold tabular-nums">
                {editing.historicoValidacao.length}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'historico' ? (
          <ValidationHistoryTable
            process={previewProcessForHistory}
            macroName={macroMap[formMacroId]?.nome ?? '—'}
            onNotify={onNotify}
          />
        ) : (
          <div className="space-y-4">
            {/* Contextual Status Banners */}
            {isLockedInValidation && editing?.validacaoAtual && (
              <div className="p-3.5 rounded-xl bg-[#F8F3E4] border border-[#E6D49F] text-xs text-[#6B5315] space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#8C6D1F]" aria-hidden="true" />
                    <div>
                      <p className="font-bold">
                        Edição bloqueada — versão {editing.versao} em validação (Rodada{' '}
                        {editing.validacaoAtual.rodada})
                      </p>
                      <p className="mt-0.5">
                        Solicitado por <strong>{editing.validacaoAtual.solicitanteNome}</strong> em{' '}
                        {formatDateTimeBR(editing.validacaoAtual.enviadoEm)} · Prazo:{' '}
                        <strong
                          className={
                            isValidationOverdue(editing.validacaoAtual) ? 'text-[#B32D32]' : ''
                          }
                        >
                          {formatDateBR(editing.validacaoAtual.prazoResposta)}
                          {isValidationOverdue(editing.validacaoAtual) ? ' (Vencido)' : ''}
                        </strong>
                      </p>
                    </div>
                  </div>
                  <StatusText status="Em validação" />
                </div>

                {confirmCancelOpen && (
                  <div className="pt-2 border-t border-[#E6D49F] space-y-2">
                    <label
                      htmlFor="cancel-val-reason"
                      className="block text-xs font-semibold text-[#6B5315]"
                    >
                      Motivo do cancelamento (opcional)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="cancel-val-reason"
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Ex.: Ajuste adicional identificado no documento antes da aprovação"
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#D9C689] rounded-lg text-[#1E2B22]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmCancelOpen(false)}
                          className="px-3 py-1.5 text-xs font-medium bg-white border border-[#D5E4DA] text-[#3B4B41] rounded-lg"
                        >
                          Voltar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onCancelValidation(editing.id, cancelReason.trim());
                            setConfirmCancelOpen(false);
                            onClose();
                          }}
                          className="px-3 py-1.5 text-xs font-semibold bg-[#CE4247] text-white rounded-lg hover:bg-[#B32D32]"
                        >
                          Confirmar cancelamento
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {isEditingVigente && editing && (
              <div className="p-3.5 rounded-xl bg-[#EBF4EE] border border-[#CFE1D5] text-xs text-[#2B593B] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#346A47]" aria-hidden="true" />
                <div>
                  <p className="font-bold">
                    Nova versão em criação: v{editing.versao} → v{formVersao}
                  </p>
                  <p className="mt-0.5">
                    A versão atual <strong>v{editing.versao}</strong> permanece vigente até que todos
                    os validadores selecionados aprovem a nova versão.
                  </p>
                </div>
              </div>
            )}

            {isRejected && lastRejection && (
              <div className="p-3.5 rounded-xl bg-[#FCEBEC] border border-[#F1CFD1] text-xs text-[#8E2227] flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#CE4247]" aria-hidden="true" />
                <div>
                  <p className="font-bold">
                    Processo reprovado por {lastRejection.usuarioNome} em{' '}
                    {formatDateTimeBR(lastRejection.dataHora)}
                  </p>
                  <p className="mt-0.5">
                    <strong>Motivo:</strong> {lastRejection.motivo || 'Não informado.'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#A23B40]">
                    Corrija os itens abaixo e clique em &ldquo;Reenviar para validação&rdquo; para
                    iniciar a rodada {(editing?.validacaoAtual?.rodada ?? 1) + 1}.
                  </p>
                </div>
              </div>
            )}

            {formErrors.length > 0 && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-[#FCEBEC] border border-[#F1CFD1] text-xs text-[#B32D32] space-y-1"
              >
                <p className="font-bold">Não foi possível concluir a ação. Verifique:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {formErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Main Form Fields */}
            <fieldset disabled={isLockedInValidation} className="space-y-4 disabled:opacity-80">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="p-macro" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Macroprocesso *
                  </label>
                  <select
                    id="p-macro"
                    value={formMacroId}
                    onChange={(e) => setFormMacroId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                  >
                    {macroprocessos.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="p-proc" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Processo *
                  </label>
                  <input
                    id="p-proc"
                    type="text"
                    value={formProcesso}
                    onChange={(e) => setFormProcesso(e.target.value)}
                    placeholder="Ex.: Aquisições"
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="p-sub" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Subprocesso *
                  </label>
                  <input
                    id="p-sub"
                    type="text"
                    value={formSubprocesso}
                    onChange={(e) => setFormSubprocesso(e.target.value)}
                    placeholder="Ex.: Homologação de fornecedores"
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>

                <div>
                  <label htmlFor="p-tipo" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Tipo de documento *
                  </label>
                  <select
                    id="p-tipo"
                    value={formTipoDoc}
                    onChange={(e) => setFormTipoDoc(e.target.value as DocumentType)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                  >
                    {DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="p-cod" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Código *
                  </label>
                  <input
                    id="p-cod"
                    type="text"
                    value={formCodigo}
                    onChange={(e) => setFormCodigo(e.target.value)}
                    placeholder="Ex.: POP-SUP-003"
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg uppercase disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="p-versao" className="block text-xs font-semibold text-[#346A47] mb-1">
                      Versão *
                    </label>
                    <input
                      id="p-versao"
                      type="text"
                      value={formVersao}
                      onChange={(e) => setFormVersao(e.target.value)}
                      placeholder="1.0"
                      className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums disabled:bg-[#F3F6F4]"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-revnum" className="block text-xs font-semibold text-[#346A47] mb-1">
                      Revisão
                    </label>
                    <input
                      id="p-revnum"
                      type="text"
                      value={formRevNum}
                      onChange={(e) => setFormRevNum(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="p-elab" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Data de elaboração *
                  </label>
                  <input
                    id="p-elab"
                    type="date"
                    value={formDataElab}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormDataElab(val);
                      if (!editing && val) {
                        setFormDataRev(addYearsISO(val, defaultReviewYears));
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="p-rev" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Próxima revisão ({defaultReviewYears} anos)
                  </label>
                  <input
                    id="p-rev"
                    type="date"
                    value={formDataRev}
                    onChange={(e) => setFormDataRev(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="p-area" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Área
                  </label>
                  <select
                    id="p-area"
                    value={formArea}
                    onChange={(e) => setFormArea(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                  >
                    {areas.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="p-resp" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Responsável / Elaborador *
                  </label>
                  <input
                    id="p-resp"
                    type="text"
                    value={formResp}
                    onChange={(e) => setFormResp(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="p-aprov" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Aprovador *
                  </label>
                  <input
                    id="p-aprov"
                    type="text"
                    value={formAprov}
                    onChange={(e) => setFormAprov(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <span className="block text-xs font-semibold text-[#346A47] mb-1">
                    Status do fluxo
                  </span>
                  <div className="h-[38px] flex items-center px-3 rounded-lg border border-[#DCE8E0] bg-[#F6F8F6]">
                    <StatusText status={editing ? editing.status : 'Rascunho'} subtle />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="p-mudancas" className="block text-xs font-semibold text-[#346A47] mb-1">
                  O que mudou nesta versão (obrigatório para envio)
                </label>
                <textarea
                  id="p-mudancas"
                  rows={2}
                  value={formMudancas}
                  onChange={(e) => setFormMudancas(e.target.value)}
                  placeholder="Descreva resumidamente as inclusões, correções ou atualizações realizadas nesta versão..."
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="p-obj" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Objetivo
                  </label>
                  <textarea
                    id="p-obj"
                    rows={3}
                    value={formObjetivo}
                    onChange={(e) => setFormObjetivo(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="p-esc" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Escopo
                  </label>
                  <textarea
                    id="p-esc"
                    rows={3}
                    value={formEscopo}
                    onChange={(e) => setFormEscopo(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="p-etapas" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Etapas resumidas (uma por linha)
                </label>
                <textarea
                  id="p-etapas"
                  rows={3}
                  value={formEtapas}
                  onChange={(e) => setFormEtapas(e.target.value)}
                  placeholder="1. Receber solicitação&#10;2. Analisar conformidade&#10;3. Aprovar e registrar"
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                />
              </div>

              {/* Attachments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-3 rounded-lg border border-dashed border-[#B7CEBF] bg-[#FAFBF9] space-y-1.5">
                  <label className="flex flex-col gap-1 cursor-pointer">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#346A47]">
                      <Upload className="w-3.5 h-3.5" />
                      Anexo do documento (PDF ou Word) *
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      disabled={isLockedInValidation}
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'doc')}
                      className="text-xs text-[#5F7366] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-[#EBF4EE] file:text-[#346A47] hover:file:bg-[#DCECE1]"
                    />
                  </label>
                  {formAnexoDoc ? (
                    <div className="flex items-center justify-between gap-2 text-[11px] bg-[#EBF4EE] text-[#2F6B43] px-2.5 py-1.5 rounded">
                      <span className="font-medium truncate">{formAnexoDoc.name}</span>
                      {!isLockedInValidation && (
                        <button
                          type="button"
                          onClick={() => setFormAnexoDoc(undefined)}
                          aria-label="Remover documento anexado"
                          className="text-[#B32D32] hover:text-[#8E2227] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#7A8C80]">
                      Obrigatório para enviar para validação.
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-lg border border-dashed border-[#B7CEBF] bg-[#FAFBF9] space-y-1.5">
                  <label className="flex flex-col gap-1 cursor-pointer">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#346A47]">
                      <Upload className="w-3.5 h-3.5" />
                      Anexo do mapa (PNG ou BPMN)
                    </span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.bpmn,.svg"
                      disabled={isLockedInValidation}
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'map')}
                      className="text-xs text-[#5F7366] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-[#EBF4EE] file:text-[#346A47] hover:file:bg-[#DCECE1]"
                    />
                  </label>
                  {formAnexoMapa && (
                    <div className="flex items-center justify-between gap-2 text-[11px] bg-[#EBF4EE] text-[#2F6B43] px-2.5 py-1.5 rounded">
                      <span className="font-medium truncate">{formAnexoMapa.name}</span>
                      {!isLockedInValidation && (
                        <button
                          type="button"
                          onClick={() => setFormAnexoMapa(undefined)}
                          aria-label="Remover mapa anexado"
                          className="text-[#B32D32] hover:text-[#8E2227] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Solicitar Validação Panel */}
              <div className="border border-[#C9DEC9] rounded-xl bg-[#F8FBF9] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#346A47]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-[#346A47]">Solicitar validação</h3>
                  </div>
                  {emailSimulacaoAtiva && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8C6D1F] bg-[#F8F3E4] px-2.5 py-0.5 rounded">
                      <Mail className="w-3 h-3" aria-hidden="true" />
                      E-mail em modo simulação (sem SMTP)
                    </span>
                  )}
                </div>

                {selectedUsers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedUsers.map((u) => (
                      <span
                        key={u.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EBF4EE] border border-[#CFE1D5] text-xs font-medium text-[#2B593B]"
                      >
                        <span>
                          {u.name} · {u.area}
                        </span>
                        {!isLockedInValidation && (
                          <button
                            type="button"
                            onClick={() => toggleValidator(u.id)}
                            aria-label={`Remover validador ${u.name}`}
                            className="text-[#5F7366] hover:text-[#B32D32]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.9fr] gap-3.5">
                  <div className="space-y-2">
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-[#7A8C80] absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={validatorSearch}
                        onChange={(e) => setValidatorSearch(e.target.value)}
                        placeholder="Buscar usuário por nome, área ou e-mail"
                        aria-label="Buscar validadores"
                        disabled={isLockedInValidation}
                        className="w-full pl-9 pr-3 py-2 text-xs border border-[#D5E4DA] rounded-lg bg-white"
                      />
                    </div>
                    <div className="max-h-[168px] overflow-y-auto border border-[#DCE8E0] rounded-lg bg-white divide-y divide-[#EEF3EF]">
                      {filteredUsers.map((u) => {
                        const isRequester = u.id === activeProfile.id;
                        const checked = selectedValidatorIds.includes(u.id);
                        return (
                          <label
                            key={u.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                              isRequester || isLockedInValidation
                                ? 'bg-[#F6F8F6] text-[#7A8C80] cursor-not-allowed'
                                : 'hover:bg-[#F3F8F5] cursor-pointer text-[#1E2B22]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={isRequester || isLockedInValidation}
                                onChange={() => toggleValidator(u.id)}
                                className="rounded border-[#B7CEBF] text-[#346A47] focus:ring-[#4B9866]"
                              />
                              <span className="min-w-0">
                                <span className="font-semibold block truncate">
                                  {u.name}
                                  {isRequester ? ' (Solicitante)' : ''}
                                </span>
                                <span className="text-[11px] text-[#6B7E72] block truncate">
                                  {u.area} · {u.email}
                                </span>
                              </span>
                            </span>
                            {u.switchable && (
                              <span className="text-[10px] font-semibold text-[#4B9866] bg-[#EBF4EE] px-1.5 py-0.5 rounded shrink-0">
                                Perfil demo
                              </span>
                            )}
                          </label>
                        );
                      })}
                      {filteredUsers.length === 0 && (
                        <p className="p-3 text-xs text-[#6B7E72] text-center">
                          Nenhum usuário encontrado.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="p-prazo-val"
                        className="block text-xs font-semibold text-[#346A47] mb-1"
                      >
                        Prazo de resposta *
                      </label>
                      <input
                        id="p-prazo-val"
                        type="date"
                        value={prazoResposta}
                        onChange={(e) => setPrazoResposta(e.target.value)}
                        disabled={isLockedInValidation}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="p-msg-val"
                        className="block text-xs font-semibold text-[#346A47] mb-1"
                      >
                        Mensagem aos validadores
                      </label>
                      <textarea
                        id="p-msg-val"
                        rows={4}
                        value={mensagemValidacao}
                        onChange={(e) => setMensagemValidacao(e.target.value)}
                        disabled={isLockedInValidation}
                        placeholder="Oriente os validadores sobre os pontos principais a revisar..."
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </fieldset>
          </div>
        )}
      </div>
    </Modal>
  );
}
