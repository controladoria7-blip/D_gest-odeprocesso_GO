import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Download,
  FileText,
  History,
  Lock,
  Mail,
  MessageSquarePlus,
  Paperclip,
  Save,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  ActionPlan,
  ActionPlanHistoryEntry,
  ActionPlanOrigin,
  ActionPlanStatus,
  ActionPlanUserLink,
  ActionPlanUserRole,
  ActiveProfile,
  AttachmentInfo,
  Indicator,
  ProcessItem,
} from '../types/bpm';
import { SYSTEM_USERS } from '../data/seed';
import {
  canUserCreateActionPlan,
  computeEffectivePlanStatus,
  formatDateBR,
  formatDateTimeBR,
  getTodayISO,
  resolveActionPlanOrigin,
} from '../utils/rules';
import { Modal } from './Modal';
import { StatusText } from './StatusText';

interface ActionPlanFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: ActionPlan | null;
  processos: ProcessItem[];
  indicadores: Indicator[];
  activeProfile: ActiveProfile;
  emailSimulacaoAtiva: boolean;
  initialTab?: 'dados' | 'anexos' | 'historico';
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
  onNotify: (msg: string) => void;
}

type ModalTab = 'dados' | 'anexos' | 'historico';

const PLAN_STATUSES: ActionPlanStatus[] = ['Não iniciado', 'Em andamento', 'Atrasado', 'Concluído'];
const ORIGIN_OPTIONS: { value: ActionPlanOrigin; label: string }[] = [
  { value: 'indicador', label: 'Indicador' },
  { value: 'processo', label: 'Processo' },
  { value: 'avulso', label: 'Avulso' },
];

const HISTORY_TYPE_LABELS: Record<ActionPlanHistoryEntry['tipo'], string> = {
  criado: 'Criação',
  status: 'Status',
  atualizacao: 'Atualização',
  anexo: 'Anexo',
  compartilhamento: 'Compartilhamento',
  resposta: 'Resposta',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ActionPlanFormModal({
  open,
  onClose,
  editing,
  processos,
  indicadores,
  activeProfile,
  emailSimulacaoAtiva,
  initialTab = 'dados',
  onSavePlan,
  onAddUpdateEntry,
  onNotify,
}: ActionPlanFormModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [titulo, setTitulo] = useState('');
  const [origem, setOrigem] = useState<ActionPlanOrigin>('avulso');
  const [indicadorId, setIndicadorId] = useState('');
  const [processoId, setProcessoId] = useState('');
  const [periodo, setPeriodo] = useState('');
  const [causa, setCausa] = useState('');
  const [acao, setAcao] = useState('');
  const [como, setComo] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [prazo, setPrazo] = useState(getTodayISO());
  const [situacao, setSituacao] = useState<ActionPlanStatus>('Não iniciado');
  const [anexos, setAnexos] = useState<AttachmentInfo[]>([]);
  const [linkedUsers, setLinkedUsers] = useState<ActionPlanUserLink[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [formError, setFormError] = useState('');

  // Quick update / observation inside existing plan
  const [updateText, setUpdateText] = useState('');
  const [updateStatus, setUpdateStatus] = useState<ActionPlanStatus>('Em andamento');

  const canEditFields = editing
    ? activeProfile.role === 'admin' ||
      editing.criadoPorId === activeProfile.id ||
      activeProfile.role === 'area_manager'
    : canUserCreateActionPlan(activeProfile);

  const canAddNote = Boolean(editing);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setFormError('');
    setUserSearch('');
    setUpdateText('');

    if (editing) {
      setTitulo(editing.titulo || editing.acaoCorretiva);
      setOrigem(resolveActionPlanOrigin(editing));
      setIndicadorId(editing.indicadorId || '');
      setProcessoId(editing.processoId || '');
      setPeriodo(editing.periodo || '');
      setCausa(editing.causaProvavel);
      setAcao(editing.acaoCorretiva);
      setComo(editing.comoSeraFeito);
      setObservacoes(editing.observacoes ?? '');
      setResponsavel(editing.responsavel);
      setPrazo(editing.prazo);
      setSituacao(editing.situacao);
      setUpdateStatus(editing.situacao);
      setAnexos(editing.anexos ?? []);
      setLinkedUsers(editing.usuariosVinculados ?? []);
    } else {
      const now = new Date().toISOString();
      const me = SYSTEM_USERS.find((u) => u.id === activeProfile.id);
      setTitulo('');
      setOrigem('avulso');
      setIndicadorId('');
      setProcessoId('');
      setPeriodo('');
      setCausa('');
      setAcao('');
      setComo('');
      setObservacoes('');
      setResponsavel(activeProfile.name);
      setPrazo('2027-01-31');
      setSituacao('Não iniciado');
      setUpdateStatus('Não iniciado');
      setAnexos([]);
      setLinkedUsers(
        me
          ? [
              {
                userId: me.id,
                name: me.name,
                email: me.email,
                area: me.area,
                papel: 'compartilhado',
                adicionadoEm: now,
              },
            ]
          : []
      );
    }
  }, [open, editing, initialTab, activeProfile]);

  const availablePeriods = useMemo(() => {
    if (!indicadorId) return [];
    const ind = indicadores.find((i) => i.id === indicadorId);
    if (!ind) return [];
    return [...ind.historico].sort((a, b) => b.periodo.localeCompare(a.periodo));
  }, [indicadorId, indicadores]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return SYSTEM_USERS;
    return SYSTEM_USERS.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.area.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [userSearch]);

  if (!open) return null;

  const isUserLinked = (userId: string) => linkedUsers.some((u) => u.userId === userId);
  const creatorStillLinked = linkedUsers.some((u) => u.userId === activeProfile.id);

  const toggleUserLink = (userId: string) => {
    const found = SYSTEM_USERS.find((u) => u.id === userId);
    if (!found) return;
    if (isUserLinked(userId)) {
      setLinkedUsers((prev) => prev.filter((u) => u.userId !== userId));
    } else {
      setLinkedUsers((prev) => [
        ...prev,
        {
          userId: found.id,
          name: found.name,
          email: found.email,
          area: found.area,
          papel: 'notificado',
          adicionadoEm: new Date().toISOString(),
        },
      ]);
    }
  };

  const changeUserRole = (userId: string, papel: ActionPlanUserRole) => {
    setLinkedUsers((prev) => prev.map((u) => (u.userId === userId ? { ...u, papel } : u)));
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const now = new Date().toISOString();

    files.forEach((file) => {
      const storeInline = file.size <= 1_500_000;
      const finalize = (dataUrl?: string) => {
        const attachment: AttachmentInfo = {
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size,
          dataUrl,
          uploadedAt: now,
        };
        setAnexos((prev) => {
          const exists = prev.some((a) => a.name === attachment.name);
          return exists ? prev : [...prev, attachment];
        });
        if (editing) {
          onAddUpdateEntry(
            editing.id,
            {
              usuarioId: activeProfile.id,
              usuarioNome: activeProfile.name,
              usuarioArea: activeProfile.area,
              tipo: 'anexo',
              descricao: `Anexo adicionado: ${file.name}.`,
            },
            { addAttachments: [attachment] }
          );
          onNotify(`Anexo "${file.name}" vinculado ao plano.`);
        }
      };

      if (storeInline) {
        const reader = new FileReader();
        reader.onload = () => finalize(typeof reader.result === 'string' ? reader.result : undefined);
        reader.onerror = () => finalize(undefined);
        reader.readAsDataURL(file);
      } else {
        finalize(undefined);
      }
    });

    e.target.value = '';
  };

  const handleRemoveAttachment = (att: AttachmentInfo) => {
    setAnexos((prev) => prev.filter((a) => a.name !== att.name));
    if (editing) {
      onAddUpdateEntry(
        editing.id,
        {
          usuarioId: activeProfile.id,
          usuarioNome: activeProfile.name,
          usuarioArea: activeProfile.area,
          tipo: 'anexo',
          descricao: `Anexo removido: ${att.name}.`,
        },
        { removeAttachmentName: att.name }
      );
      onNotify(`Anexo "${att.name}" removido.`);
    }
  };

  const handleDownloadAttachment = (att: AttachmentInfo) => {
    if (att.dataUrl) {
      const a = document.createElement('a');
      a.href = att.dataUrl;
      a.download = att.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      onNotify(`Arquivo de referência: ${att.name} (salvo apenas como metadado de demonstração).`);
    }
  };

  const handleSave = () => {
    const cleanTitle = titulo.trim();
    const cleanAcao = acao.trim();
    if (!cleanTitle || !cleanAcao || !responsavel.trim() || !prazo) {
      setActiveTab('dados');
      setFormError('Preencha título, ação corretiva, responsável e previsão de conclusão.');
      return;
    }
    if (origem === 'indicador' && !indicadorId) {
      setActiveTab('dados');
      setFormError('Selecione o indicador vinculado ou altere a origem para Processo / Avulso.');
      return;
    }
    if (origem === 'processo' && !processoId) {
      setActiveTab('dados');
      setFormError('Selecione o processo vinculado ou altere a origem para Avulso.');
      return;
    }
    if (linkedUsers.length === 0) {
      setActiveTab('dados');
      setFormError(
        'Vincule ao menos um usuário como Notificado ou Compartilhado para controlar a visualização.'
      );
      return;
    }

    const now = new Date().toISOString();
    const periodEntry = availablePeriods.find((h) => h.periodo === periodo);
    const prevUserIds = new Set((editing?.usuariosVinculados ?? []).map((u) => u.userId));
    const newlyAddedUserIds = linkedUsers
      .filter((u) => !prevUserIds.has(u.userId))
      .map((u) => u.userId);

    const history: ActionPlanHistoryEntry[] = [...(editing?.historicoAtualizacoes ?? [])];

    if (!editing) {
      const originText =
        origem === 'indicador'
          ? `a partir do indicador selecionado`
          : origem === 'processo'
          ? `vinculado ao processo selecionado`
          : `como plano de ação avulso`;
      history.unshift({
        id: `h-ap-${Date.now()}-c`,
        dataHora: now,
        usuarioId: activeProfile.id,
        usuarioNome: activeProfile.name,
        usuarioArea: activeProfile.area,
        tipo: 'criado',
        descricao: `Plano criado ${originText} com previsão para ${formatDateBR(prazo)}.`,
        statusNovo: situacao,
      });
    } else {
      if (editing.situacao !== situacao) {
        history.unshift({
          id: `h-ap-${Date.now()}-s`,
          dataHora: now,
          usuarioId: activeProfile.id,
          usuarioNome: activeProfile.name,
          usuarioArea: activeProfile.area,
          tipo: 'status',
          descricao: `Status alterado de "${editing.situacao}" para "${situacao}".`,
          statusAnterior: editing.situacao,
          statusNovo: situacao,
        });
      }
      if (editing.prazo !== prazo) {
        history.unshift({
          id: `h-ap-${Date.now()}-p`,
          dataHora: now,
          usuarioId: activeProfile.id,
          usuarioNome: activeProfile.name,
          usuarioArea: activeProfile.area,
          tipo: 'atualizacao',
          descricao: `Previsão de conclusão alterada de ${formatDateBR(editing.prazo)} para ${formatDateBR(prazo)}.`,
        });
      }
      if ((editing.observacoes ?? '').trim() !== observacoes.trim() && observacoes.trim()) {
        history.unshift({
          id: `h-ap-${Date.now()}-o`,
          dataHora: now,
          usuarioId: activeProfile.id,
          usuarioNome: activeProfile.name,
          usuarioArea: activeProfile.area,
          tipo: 'atualizacao',
          descricao: `Observações atualizadas: ${observacoes.trim()}`,
        });
      }
      if (newlyAddedUserIds.length > 0) {
        const addedNames = linkedUsers
          .filter((u) => newlyAddedUserIds.includes(u.userId))
          .map((u) => `${u.name} (${u.papel === 'notificado' ? 'Notificado' : 'Compartilhado'})`)
          .join(', ');
        history.unshift({
          id: `h-ap-${Date.now()}-u`,
          dataHora: now,
          usuarioId: activeProfile.id,
          usuarioNome: activeProfile.name,
          usuarioArea: activeProfile.area,
          tipo: 'compartilhamento',
          descricao: `Novo(s) usuário(s) vinculado(s): ${addedNames}.`,
        });
      }
      if (
        editing.situacao === situacao &&
        editing.prazo === prazo &&
        (editing.observacoes ?? '').trim() === observacoes.trim() &&
        newlyAddedUserIds.length === 0
      ) {
        history.unshift({
          id: `h-ap-${Date.now()}-e`,
          dataHora: now,
          usuarioId: activeProfile.id,
          usuarioNome: activeProfile.name,
          usuarioArea: activeProfile.area,
          tipo: 'atualizacao',
          descricao: 'Dados gerais e vínculos do plano de ação atualizados.',
        });
      }
    }

    const plan: ActionPlan = {
      id: editing ? editing.id : `plano-${Date.now()}`,
      titulo: cleanTitle,
      origem,
      indicadorId: indicadorId || undefined,
      processoId: processoId || undefined,
      periodo: indicadorId ? periodo || undefined : undefined,
      periodoLabel: indicadorId ? periodEntry?.periodoLabel || periodo || undefined : undefined,
      causaProvavel: causa.trim() || 'Iniciativa preventiva / acompanhamento',
      acaoCorretiva: cleanAcao,
      comoSeraFeito: como.trim(),
      observacoes: observacoes.trim(),
      responsavel: responsavel.trim(),
      prazo,
      situacao,
      criadoEm: editing?.criadoEm ?? now,
      atualizadoEm: now,
      criadoPorId: editing?.criadoPorId ?? activeProfile.id,
      criadoPorNome: editing?.criadoPorNome ?? activeProfile.name,
      mensagemNotificacao: editing?.mensagemNotificacao,
      anexos,
      usuariosVinculados: linkedUsers,
      historicoAtualizacoes: history,
      notificacoes: editing?.notificacoes ?? [],
      respostas: editing?.respostas ?? [],
    };

    onSavePlan(plan, !editing, newlyAddedUserIds);
    onClose();
  };

  const handleRegisterQuickUpdate = () => {
    if (!editing) return;
    const cleanText = updateText.trim();
    const statusChanged = updateStatus !== editing.situacao;
    if (!cleanText && !statusChanged) {
      onNotify('Informe uma observação ou altere o status para registrar a atualização.');
      return;
    }

    const desc = cleanText
      ? statusChanged
        ? `${cleanText} (status: ${editing.situacao} → ${updateStatus})`
        : cleanText
      : `Status atualizado de "${editing.situacao}" para "${updateStatus}".`;

    onAddUpdateEntry(
      editing.id,
      {
        usuarioId: activeProfile.id,
        usuarioNome: activeProfile.name,
        usuarioArea: activeProfile.area,
        tipo: statusChanged ? 'status' : 'atualizacao',
        descricao: desc,
        statusAnterior: statusChanged ? editing.situacao : undefined,
        statusNovo: statusChanged ? updateStatus : undefined,
      },
      {
        newStatus: statusChanged ? updateStatus : undefined,
        newObservation: cleanText || undefined,
      }
    );

    if (statusChanged) setSituacao(updateStatus);
    if (cleanText) setObservacoes(cleanText);
    setUpdateText('');
    onNotify('Atualização registrada no histórico do plano.');
  };

  const historyList = [...(editing?.historicoAtualizacoes ?? [])].sort((a, b) =>
    b.dataHora.localeCompare(a.dataHora)
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? editing.titulo || editing.acaoCorretiva : 'Novo plano de ação'}
      subtitle={
        editing
          ? `Previsão: ${formatDateBR(editing.prazo)} · Atualizado em ${formatDateTimeBR(editing.atualizadoEm)}`
          : 'Vincule a um processo, indicador ou registre como plano avulso'
      }
      size="xl"
      zIndexClass="z-[60]"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
          >
            Cancelar
          </button>
          {canEditFields && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
            >
              <Save className="w-4 h-4" />
              {editing ? 'Salvar alterações' : 'Criar plano de ação'}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EEF3F0] border border-[#DCE8E0]"
          role="tablist"
          aria-label="Seções do plano de ação"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dados'}
            onClick={() => setActiveTab('dados')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'dados'
                ? 'bg-white text-[#346A47] shadow-sm'
                : 'text-[#526458] hover:text-[#1E2B22]'
            }`}
          >
            Dados e vínculos
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'anexos'}
            onClick={() => setActiveTab('anexos')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'anexos'
                ? 'bg-white text-[#346A47] shadow-sm'
                : 'text-[#526458] hover:text-[#1E2B22]'
            }`}
          >
            <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
            Anexos e observações ({anexos.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'historico'}
            onClick={() => setActiveTab('historico')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'historico'
                ? 'bg-white text-[#346A47] shadow-sm'
                : 'text-[#526458] hover:text-[#1E2B22]'
            }`}
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            Histórico ({historyList.length})
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-[#FCEBEC] border border-[#F1CFD1] text-xs font-medium text-[#B32D32]"
          >
            {formError}
          </div>
        )}

        {/* TAB 1: Dados e vínculos */}
        {activeTab === 'dados' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3.5">
              {editing && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#F6F8F6] border border-[#DCE8E0]">
                  <StatusText status={computeEffectivePlanStatus(editing)} />
                  <span className="text-xs text-[#5F7366] tabular-nums">
                    Criado em {formatDateBR(editing.criadoEm)} · {editing.criadoPorNome || editing.responsavel}
                  </span>
                </div>
              )}

              <div>
                <span className="block text-xs font-semibold text-[#346A47] mb-1.5">
                  Origem do plano de ação
                </span>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F3F6F4] border border-[#DCE8E0]">
                  {ORIGIN_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!canEditFields}
                      onClick={() => {
                        setOrigem(opt.value);
                        if (opt.value === 'avulso') {
                          setIndicadorId('');
                          setProcessoId('');
                          setPeriodo('');
                        }
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        origem === opt.value
                          ? 'bg-[#346A47] text-white'
                          : 'text-[#526458] hover:text-[#1E2B22]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="apf-titulo" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Título do plano *
                </label>
                <input
                  id="apf-titulo"
                  type="text"
                  disabled={!canEditFields}
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex.: Padronizar checklist de admissão"
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                />
              </div>

              {/* Linked Process / Indicator */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="apf-proc" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Vincular processo {origem === 'processo' ? '*' : '(opcional)'}
                  </label>
                  <select
                    id="apf-proc"
                    disabled={!canEditFields}
                    value={processoId}
                    onChange={(e) => setProcessoId(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                  >
                    <option value="">Sem processo vinculado</option>
                    {processos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.codigo} · {p.subprocesso}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="apf-ind" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Vincular indicador {origem === 'indicador' ? '*' : '(opcional)'}
                  </label>
                  <select
                    id="apf-ind"
                    disabled={!canEditFields}
                    value={indicadorId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setIndicadorId(nextId);
                      const found = indicadores.find((i) => i.id === nextId);
                      if (found && !processoId) setProcessoId(found.processoId);
                      if (found && found.historico.length > 0) {
                        const latest = [...found.historico].sort((a, b) =>
                          b.periodo.localeCompare(a.periodo)
                        )[0];
                        setPeriodo(latest.periodo);
                      } else {
                        setPeriodo('');
                      }
                    }}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                  >
                    <option value="">Sem indicador vinculado</option>
                    {indicadores.map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        {ind.nome} ({ind.area})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {indicadorId && availablePeriods.length > 0 && (
                <div className="sm:w-56">
                  <label htmlFor="apf-per" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Período de referência
                  </label>
                  <select
                    id="apf-per"
                    disabled={!canEditFields}
                    value={periodo}
                    onChange={(e) => setPeriodo(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                  >
                    {availablePeriods.map((h) => (
                      <option key={h.periodo} value={h.periodo}>
                        {h.periodoLabel}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="apf-acao" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Ação corretiva / iniciativa *
                </label>
                <input
                  id="apf-acao"
                  type="text"
                  disabled={!canEditFields}
                  value={acao}
                  onChange={(e) => setAcao(e.target.value)}
                  placeholder="Descreva objetivamente a ação a executar"
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="apf-causa" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Causa / contexto
                  </label>
                  <textarea
                    id="apf-causa"
                    rows={2}
                    disabled={!canEditFields}
                    value={causa}
                    onChange={(e) => setCausa(e.target.value)}
                    placeholder="Motivo ou diagnóstico que originou o plano"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="apf-como" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Como será feito
                  </label>
                  <textarea
                    id="apf-como"
                    rows={2}
                    disabled={!canEditFields}
                    value={como}
                    onChange={(e) => setComo(e.target.value)}
                    placeholder="Etapas, recursos e responsáveis de apoio"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="apf-resp" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Responsável *
                  </label>
                  <input
                    id="apf-resp"
                    type="text"
                    disabled={!canEditFields}
                    value={responsavel}
                    onChange={(e) => setResponsavel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="apf-prazo" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Previsão de conclusão *
                  </label>
                  <input
                    id="apf-prazo"
                    type="date"
                    disabled={!canEditFields}
                    value={prazo}
                    onChange={(e) => setPrazo(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums disabled:bg-[#F3F6F4]"
                  />
                </div>
                <div>
                  <label htmlFor="apf-sit" className="block text-xs font-semibold text-[#346A47] mb-1">
                    Status
                  </label>
                  <select
                    id="apf-sit"
                    disabled={!canEditFields}
                    value={situacao}
                    onChange={(e) => setSituacao(e.target.value as ActionPlanStatus)}
                    className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                  >
                    {PLAN_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="apf-obs" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Observações
                </label>
                <textarea
                  id="apf-obs"
                  rows={2}
                  disabled={!canEditFields}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Anotações de acompanhamento, riscos ou dependências..."
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                />
              </div>
            </div>

            {/* Right: Access Control / Linked Users */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-xl border border-[#D5E4DA] bg-[#FAFBF9] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#346A47] flex items-center gap-1.5">
                      <Users className="w-4 h-4" aria-hidden="true" />
                      Usuários vinculados ({linkedUsers.length})
                    </h3>
                    <p className="text-[11px] text-[#5F7366] mt-0.5 leading-snug">
                      Apenas usuários marcados como <strong>Notificado</strong> ou{' '}
                      <strong>Compartilhado</strong> conseguem visualizar este plano.
                    </p>
                  </div>
                  <Lock className="w-4 h-4 text-[#4B9866] shrink-0" aria-hidden="true" />
                </div>

                {emailSimulacaoAtiva && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#F8F3E4] border border-[#EEDFA9] text-[11px] text-[#6B5315] flex items-center gap-1.5">
                    <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>E-mail em modo simulação (sem servidor SMTP configurado)</span>
                  </div>
                )}

                {!creatorStillLinked && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#FCEBEC] border border-[#F1CFD1] text-[11px] text-[#B32D32]">
                    Atenção: você não está vinculado a este plano e deixará de visualizá-lo após salvar.
                  </div>
                )}

                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#7A8C80] absolute left-2.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Buscar usuário ou área"
                    aria-label="Buscar usuário para vincular ao plano"
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[#D5E4DA] rounded-lg bg-white"
                  />
                </div>

                <div className="max-h-[330px] overflow-y-auto divide-y divide-[#E3ECE6] pr-1">
                  {filteredUsers.map((u) => {
                    const link = linkedUsers.find((lu) => lu.userId === u.id);
                    const checked = Boolean(link);
                    return (
                      <div
                        key={u.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <label className="flex items-start gap-2 min-w-0 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            disabled={!canEditFields}
                            checked={checked}
                            onChange={() => toggleUserLink(u.id)}
                            className="mt-0.5 accent-[#346A47]"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#1E2B22] truncate">
                              {u.name}
                            </div>
                            <div className="text-[11px] text-[#6B7E72] truncate">
                              {u.area}
                            </div>
                          </div>
                        </label>

                        {checked && link && (
                          <select
                            aria-label={`Papel de ${u.name}`}
                            disabled={!canEditFields}
                            value={link.papel}
                            onChange={(e) =>
                              changeUserRole(u.id, e.target.value as ActionPlanUserRole)
                            }
                            className="text-[11px] font-medium border border-[#D5E4DA] rounded-md px-1.5 py-1 bg-white text-[#346A47] shrink-0"
                          >
                            <option value="notificado">Notificado</option>
                            <option value="compartilhado">Compartilhado</option>
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Anexos e observações */}
        {activeTab === 'anexos' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#D5E4DA] bg-[#FAFBF9] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#346A47]">Anexos e evidências</h3>
                  <p className="text-xs text-[#5F7366]">
                    Envie documentos de apoio, planilhas ou comprovantes de execução (PDF, Word, Excel, imagem).
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538] cursor-pointer whitespace-nowrap">
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  Anexar arquivo
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.txt"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {anexos.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#6B7E72] border border-dashed border-[#C7D8CD] rounded-lg bg-white">
                  Nenhum anexo adicionado a este plano ainda.
                </div>
              ) : (
                <div className="divide-y divide-[#E3ECE6] bg-white border border-[#DCE8E0] rounded-lg">
                  {anexos.map((att) => (
                    <div
                      key={att.name}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[#4B9866] shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1E2B22] truncate">
                            {att.name}
                          </div>
                          <div className="text-[11px] text-[#6B7E72] tabular-nums">
                            {formatFileSize(att.size)} · Enviado em {formatDateTimeBR(att.uploadedAt)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(att)}
                          aria-label={`Baixar ${att.name}`}
                          className="p-1.5 rounded-lg text-[#346A47] hover:bg-[#EBF4EE]"
                          title="Baixar arquivo"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(att)}
                          aria-label={`Remover ${att.name}`}
                          className="p-1.5 rounded-lg text-[#CE4247] hover:bg-[#FCEBEC]"
                          title="Remover anexo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canAddNote && editing ? (
              <div className="rounded-xl border border-[#D5E4DA] bg-white p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#346A47]">
                  Registrar atualização ou observação
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-3">
                  <textarea
                    rows={3}
                    value={updateText}
                    onChange={(e) => setUpdateText(e.target.value)}
                    placeholder="Descreva avanços, impedimentos ou observações relevantes..."
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg"
                  />
                  <div className="space-y-2">
                    <label htmlFor="apf-up-status" className="block text-xs font-semibold text-[#346A47]">
                      Atualizar status
                    </label>
                    <select
                      id="apf-up-status"
                      value={updateStatus}
                      onChange={(e) => setUpdateStatus(e.target.value as ActionPlanStatus)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg bg-white"
                    >
                      {PLAN_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleRegisterQuickUpdate}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#4B9866] rounded-lg hover:bg-[#3A7D52]"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Registrar no histórico
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#D5E4DA] bg-white p-4 text-xs text-[#5F7366]">
                Salve o plano primeiro para liberar o registro incremental de atualizações no histórico. As observações iniciais podem ser preenchidas na aba <strong>Dados e vínculos</strong>.
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Histórico de atualizações */}
        {activeTab === 'historico' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#5F7366]">
                Registro cronológico imutável de datas, status, anexos, compartilhamentos e observações.
              </p>
              <span className="text-xs font-semibold text-[#346A47] tabular-nums">
                {historyList.length} evento(s)
              </span>
            </div>

            {historyList.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7E72] border border-[#DCE8E0] rounded-xl bg-[#FAFBF9]">
                Nenhum evento registrado ainda. Ao salvar este plano, a criação será registrada automaticamente.
              </div>
            ) : (
              <div className="border border-[#D5E4DA] rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[640px]">
                    <thead>
                      <tr className="bg-[#F6F8F6] border-b border-[#DCE8E0] font-semibold text-[#346A47]">
                        <th className="py-2.5 px-4">Data e hora</th>
                        <th className="py-2.5 px-4">Tipo</th>
                        <th className="py-2.5 px-4">Usuário / Área</th>
                        <th className="py-2.5 px-4">Descrição</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF3EF]">
                      {historyList.map((entry) => (
                        <tr key={entry.id} className="hover:bg-[#FAFBF9]">
                          <td className="py-2.5 px-4 tabular-nums whitespace-nowrap text-[#3E5044]">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#4B9866]" aria-hidden="true" />
                              {formatDateTimeBR(entry.dataHora)}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-[#346A47] whitespace-nowrap">
                            {HISTORY_TYPE_LABELS[entry.tipo] ?? entry.tipo}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[#1E2B22]">{entry.usuarioNome}</div>
                            <div className="text-[11px] text-[#6B7E72]">{entry.usuarioArea}</div>
                          </td>
                          <td className="py-2.5 px-4 text-[#2E3F34] leading-relaxed">
                            {entry.descricao}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
