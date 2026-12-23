import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  ActionPlan,
  ActionPlanHistoryEntry,
  ActionPlanStatus,
  ActiveProfile,
  AppNotification,
  AppSettings,
  AppStateData,
  AttachmentInfo,
  DocumentType,
  Indicator,
  Macroprocess,
  NavSection,
  PeriodEntry,
  ProcessItem,
  SystemUser,
} from './types/bpm';
import { loadAppState, resetAppState, saveAppState } from './utils/storage';
import {
  canUserViewActionPlan,
  computeEffectivePlanStatus,
  computeEffectiveProcessStatus,
  computeIndicatorPeriodStatus,
  computeValidationRoundOutcome,
  countPendingValidationsForUser,
  filterVisibleActionPlans,
  formatDateBR,
} from './utils/rules';
import { SYSTEM_USERS } from './data/seed';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { ValueChainView } from './components/ValueChainView';
import { InventoryView } from './components/InventoryView';
import { MyValidationsView } from './components/MyValidationsView';
import { IndicatorsView } from './components/IndicatorsView';
import { ActionPlansView } from './components/ActionPlansView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { DocumentViewerModal } from './components/DocumentViewerModal';
import { ProcessMapModal } from './components/ProcessMapModal';
import { IndicatorUpdateModal } from './components/IndicatorUpdateModal';
import { ActionPlanModal } from './components/ActionPlanModal';
import { ValidationDecisionModal } from './components/ValidationDecisionModal';

export default function App() {
  const [state, setState] = useState<AppStateData>(() => loadAppState());
  const [activeSection, setActiveSection] = useState<NavSection>('cadeia');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist every change to localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Cross-module navigation helpers
  const [pendingMacroForNewProcess, setPendingMacroForNewProcess] = useState<string | null>(null);
  const [pendingEditProcess, setPendingEditProcess] = useState<{
    processId: string;
    tab?: 'dados' | 'historico';
  } | null>(null);
  const [pendingIndicatorSearch, setPendingIndicatorSearch] = useState<string>('');
  const [pendingOpenPlanId, setPendingOpenPlanId] = useState<string | null>(null);

  // Shared modals
  const [viewingPop, setViewingPop] = useState<ProcessItem | null>(null);
  const [viewingMap, setViewingMap] = useState<ProcessItem | null>(null);
  const [decisionProcessId, setDecisionProcessId] = useState<string | null>(null);
  const [updateModalState, setUpdateModalState] = useState<{
    indicatorId: string;
    periodo?: string;
  } | null>(null);
  const [planModalState, setPlanModalState] = useState<{
    indicatorId: string;
    periodo: string;
    periodoLabel: string;
  } | null>(null);

  const macroMap = useMemo(() => {
    const map: Record<string, Macroprocess> = {};
    for (const m of state.macroprocessos) map[m.id] = m;
    return map;
  }, [state.macroprocessos]);

  const overdueCount = useMemo(
    () => state.processos.filter((p) => computeEffectiveProcessStatus(p) === 'Revisão vencida').length,
    [state.processos]
  );

  const pendingValidationsForMe = useMemo(
    () => countPendingValidationsForUser(state.processos, state.activeProfile.id),
    [state.processos, state.activeProfile.id]
  );

  const outOfTargetCount = useMemo(
    () =>
      state.indicadores.filter(
        (i) => i.ativo && computeIndicatorPeriodStatus(i, '2026-11') === 'Fora da meta'
      ).length,
    [state.indicadores]
  );

  const overdueActionPlansCount = useMemo(
    () =>
      filterVisibleActionPlans(state.planosAcao, state.activeProfile.id).filter(
        (p) => computeEffectivePlanStatus(p) === 'Atrasado'
      ).length,
    [state.planosAcao, state.activeProfile.id]
  );

  // Macroprocess mutations
  const handleSaveMacro = (macro: Macroprocess, linkedProcessIds: string[]) => {
    setState((prev) => {
      const exists = prev.macroprocessos.some((m) => m.id === macro.id);
      const macroprocessos = exists
        ? prev.macroprocessos.map((m) => (m.id === macro.id ? macro : m))
        : [...prev.macroprocessos, macro];

      const linkedSet = new Set(linkedProcessIds);
      const processos = prev.processos.map((p) => {
        if (linkedSet.has(p.id)) {
          return { ...p, macroprocessoId: macro.id };
        }
        return p;
      });
      return { ...prev, macroprocessos, processos };
    });
  };

  const handleDeleteMacro = (macroId: string) => {
    setState((prev) => ({
      ...prev,
      macroprocessos: prev.macroprocessos.filter((m) => m.id !== macroId),
      processos: prev.processos.map((p) =>
        p.macroprocessoId === macroId ? { ...p, macroprocessoId: '' } : p
      ),
    }));
  };

  // Process & validation workflow mutations
  const handleSaveDraft = (proc: ProcessItem) => {
    setState((prev) => {
      const exists = prev.processos.some((p) => p.id === proc.id);
      return {
        ...prev,
        processos: exists
          ? prev.processos.map((p) => (p.id === proc.id ? proc : p))
          : [proc, ...prev.processos],
      };
    });
    showToast(`Rascunho salvo (${proc.codigo} · v${proc.versao}).`);
  };

  const handleSubmitForValidation = (
    proc: ProcessItem,
    validators: SystemUser[],
    prazoResposta: string,
    mensagem: string
  ) => {
    const now = new Date().toISOString();
    const isResubmit = Boolean(proc.validacaoAtual);
    const nextRoundNum = (proc.validacaoAtual?.rodada ?? 0) + 1;
    const requester = state.activeProfile;

    const round = {
      rodada: nextRoundNum,
      versao: proc.versao,
      solicitanteId: requester.id,
      solicitanteNome: requester.name,
      solicitanteEmail: requester.email,
      solicitanteArea: requester.area,
      mensagem,
      prazoResposta,
      enviadoEm: now,
      validadores: validators.map((u) => ({
        userId: u.id,
        name: u.name,
        email: u.email,
        area: u.area,
        decisao: 'pendente' as const,
        enviadoEm: now,
        reenvios: 0,
      })),
    };

    const historyEntry = {
      id: `vh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dataHora: now,
      versao: proc.versao,
      rodada: nextRoundNum,
      usuarioId: requester.id,
      usuarioNome: requester.name,
      usuarioArea: requester.area,
      acao: isResubmit ? ('reenviado' as const) : ('enviado' as const),
      motivo: `${proc.mudancasVersao || ''}${mensagem ? ` — Mensagem: ${mensagem}` : ''}`.trim(),
    };

    const updatedProc: ProcessItem = {
      ...proc,
      status: 'Em validação',
      validacaoAtual: round,
      historicoValidacao: [...proc.historicoValidacao, historyEntry],
    };

    const newNotifs: AppNotification[] = validators.map((u, idx) => ({
      id: `notif-val-${Date.now()}-${idx}`,
      titulo: `${isResubmit ? 'Reenvio para' : 'Solicitação de'} validação — ${proc.codigo} (v${proc.versao})`,
      mensagem: `${requester.name} solicitou sua validação até ${formatDateBR(prazoResposta)}. ${proc.mudancasVersao || ''}`.trim(),
      areaDestino: u.area,
      destinatarioId: u.id,
      destinatarioNome: u.name,
      tipo: 'validacao_solicitacao',
      processoId: proc.id,
      versao: proc.versao,
      prazoResposta,
      dataHora: now,
      lida: false,
      emailSimulado: state.settings.emailSimulacaoAtiva,
    }));

    setState((prev) => {
      const exists = prev.processos.some((p) => p.id === proc.id);
      return {
        ...prev,
        processos: exists
          ? prev.processos.map((p) => (p.id === proc.id ? updatedProc : p))
          : [updatedProc, ...prev.processos],
        notificacoes: [...newNotifs, ...prev.notificacoes],
      };
    });

    showToast(
      `Enviado para validação (${validators.length} validador${validators.length > 1 ? 'es' : ''}). Avisos no sino e e-mail simulado registrados.`
    );
  };

  const handleValidationDecision = (
    processId: string,
    decisao: 'aprovado' | 'reprovado',
    motivo: string
  ) => {
    const now = new Date().toISOString();
    const actor = state.activeProfile;
    let outcomeLabel = '';

    setState((prev) => {
      const target = prev.processos.find((p) => p.id === processId);
      if (!target || !target.validacaoAtual || target.status !== 'Em validação') return prev;
      const round = target.validacaoAtual;

      const updatedValidators = round.validadores.map((v) =>
        v.userId === actor.id
          ? { ...v, decisao, decididoEm: now, motivo: motivo || undefined }
          : v
      );

      const outcome = computeValidationRoundOutcome(updatedValidators);

      const historyEntry = {
        id: `vh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataHora: now,
        versao: target.versao,
        rodada: round.rodada,
        usuarioId: actor.id,
        usuarioNome: actor.name,
        usuarioArea: actor.area,
        acao: decisao,
        motivo: motivo || (decisao === 'aprovado' ? 'Versão aprovada.' : undefined),
      };

      const updatedRound = {
        ...round,
        validadores: updatedValidators,
        resultado: outcome,
        encerradoEm: outcome ? now : undefined,
      };

      let updatedProc: ProcessItem = {
        ...target,
        validacaoAtual: updatedRound,
        historicoValidacao: [...target.historicoValidacao, historyEntry],
      };

      if (outcome === 'aprovado') {
        const previousSnapshot = target.versaoVigentePublicada ?? target.versaoAnterior;
        updatedProc = {
          ...updatedProc,
          status: 'Vigente',
          versaoAnterior: previousSnapshot,
          versaoVigentePublicada: undefined,
        };
        outcomeLabel = `Aprovação final concluída! ${target.codigo} v${target.versao} agora está Vigente.`;
      } else if (outcome === 'reprovado') {
        updatedProc = {
          ...updatedProc,
          status: 'Reprovado',
        };
        outcomeLabel = `Processo reprovado e rodada encerrada. O solicitante foi notificado.`;
      } else {
        const approvedCount = updatedValidators.filter((v) => v.decisao === 'aprovado').length;
        outcomeLabel = `Sua aprovação foi registrada (${approvedCount}/${updatedValidators.length}). Aguardando demais validadores.`;
      }

      const cleanMotivo = motivo.trim().replace(/\.+$/, '');
      const notifToRequester: AppNotification = {
        id: `notif-dec-${Date.now()}`,
        titulo: `${decisao === 'aprovado' ? 'Aprovado' : 'Reprovado'} por ${actor.name} — ${target.codigo} (v${target.versao})`,
        mensagem:
          outcome === 'aprovado'
            ? `Todos os validadores aprovaram. O processo passou para status Vigente.`
            : outcome === 'reprovado'
            ? `Motivo: ${cleanMotivo}. A rodada foi encerrada para correção e reenvio.`
            : `${cleanMotivo ? `Obs.: ${cleanMotivo}. ` : ''}Aguardando os demais validadores.`,
        areaDestino: round.solicitanteArea,
        destinatarioId: round.solicitanteId,
        destinatarioNome: round.solicitanteNome,
        tipo: 'validacao_decisao',
        processoId: target.id,
        versao: target.versao,
        dataHora: now,
        lida: false,
        emailSimulado: prev.settings.emailSimulacaoAtiva,
      };

      return {
        ...prev,
        processos: prev.processos.map((p) => (p.id === processId ? updatedProc : p)),
        notificacoes: [notifToRequester, ...prev.notificacoes],
      };
    });

    if (outcomeLabel) showToast(outcomeLabel);
  };

  const handleCancelValidation = (processId: string, motivo: string) => {
    const now = new Date().toISOString();
    const actor = state.activeProfile;
    setState((prev) => {
      const target = prev.processos.find((p) => p.id === processId);
      if (!target || !target.validacaoAtual || target.status !== 'Em validação') return prev;
      const round = target.validacaoAtual;

      const historyEntry = {
        id: `vh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataHora: now,
        versao: target.versao,
        rodada: round.rodada,
        usuarioId: actor.id,
        usuarioNome: actor.name,
        usuarioArea: actor.area,
        acao: 'cancelado' as const,
        motivo: motivo || 'Envio cancelado pelo solicitante para correção.',
      };

      const cancelNotifs: AppNotification[] = round.validadores
        .filter((v) => v.decisao === 'pendente')
        .map((v, idx) => ({
          id: `notif-canc-${Date.now()}-${idx}`,
          titulo: `Validação cancelada — ${target.codigo} (v${target.versao})`,
          mensagem: `${actor.name} cancelou esta rodada para realizar correções. ${motivo || ''}`.trim(),
          areaDestino: v.area,
          destinatarioId: v.userId,
          destinatarioNome: v.name,
          tipo: 'validacao_cancelada',
          processoId: target.id,
          versao: target.versao,
          dataHora: now,
          lida: false,
          emailSimulado: prev.settings.emailSimulacaoAtiva,
        }));

      const updatedProc: ProcessItem = {
        ...target,
        status: 'Rascunho',
        validacaoAtual: {
          ...round,
          resultado: 'cancelado',
          encerradoEm: now,
        },
        historicoValidacao: [...target.historicoValidacao, historyEntry],
      };

      return {
        ...prev,
        processos: prev.processos.map((p) => (p.id === processId ? updatedProc : p)),
        notificacoes: [...cancelNotifs, ...prev.notificacoes],
      };
    });
    showToast('Envio cancelado. O processo voltou para Rascunho e pode ser editado.');
  };

  const handleResendValidationReminder = (processId: string, validatorUserId: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const target = prev.processos.find((p) => p.id === processId);
      if (!target || !target.validacaoAtual) return prev;
      const validator = target.validacaoAtual.validadores.find(
        (v) => v.userId === validatorUserId
      );
      if (!validator) return prev;

      const updatedRound = {
        ...target.validacaoAtual,
        validadores: target.validacaoAtual.validadores.map((v) =>
          v.userId === validatorUserId
            ? { ...v, enviadoEm: now, reenvios: v.reenvios + 1 }
            : v
        ),
      };

      const reminderNotif: AppNotification = {
        id: `notif-rem-${Date.now()}`,
        titulo: `Lembrete de validação — ${target.codigo} (v${target.versao})`,
        mensagem: `Sua decisão está pendente (prazo: ${formatDateBR(target.validacaoAtual.prazoResposta)}).`,
        areaDestino: validator.area,
        destinatarioId: validator.userId,
        destinatarioNome: validator.name,
        tipo: 'validacao_reenvio',
        processoId: target.id,
        versao: target.versao,
        prazoResposta: target.validacaoAtual.prazoResposta,
        dataHora: now,
        lida: false,
        emailSimulado: prev.settings.emailSimulacaoAtiva,
      };

      return {
        ...prev,
        processos: prev.processos.map((p) =>
          p.id === processId ? { ...p, validacaoAtual: updatedRound } : p
        ),
        notificacoes: [reminderNotif, ...prev.notificacoes],
      };
    });
    showToast('Aviso reenviado no sino e por e-mail (simulado).');
  };

  const handleDeleteProcess = (id: string) => {
    setState((prev) => ({
      ...prev,
      processos: prev.processos.filter((p) => p.id !== id),
    }));
  };

  const handleViewPublishedVersion = (proc: ProcessItem) => {
    if (!proc.versaoVigentePublicada) {
      setViewingPop(proc);
      return;
    }
    const snap = proc.versaoVigentePublicada;
    const publishedView: ProcessItem = {
      ...proc,
      ...snap,
      status: 'Vigente',
      versaoVigentePublicada: undefined,
    };
    setViewingPop(publishedView);
  };

  // Indicators & Action Plans mutations
  const handleSaveIndicator = (indicator: Indicator) => {
    setState((prev) => {
      const exists = prev.indicadores.some((i) => i.id === indicator.id);
      return {
        ...prev,
        indicadores: exists
          ? prev.indicadores.map((i) => (i.id === indicator.id ? indicator : i))
          : [...prev.indicadores, indicator],
      };
    });
  };

  const handleSaveIndicatorEntry = (indicatorId: string, entry: PeriodEntry) => {
    setState((prev) => ({
      ...prev,
      indicadores: prev.indicadores.map((ind) => {
        if (ind.id !== indicatorId) return ind;
        const exists = ind.historico.some((h) => h.periodo === entry.periodo);
        const historico = exists
          ? ind.historico.map((h) => (h.periodo === entry.periodo ? entry : h))
          : [...ind.historico, entry];
        historico.sort((a, b) => a.periodo.localeCompare(b.periodo));
        return { ...ind, historico };
      }),
    }));
  };

  const handleSaveActionPlan = (
    plan: ActionPlan,
    isNew: boolean,
    newlyAddedUserIds: string[]
  ) => {
    const now = new Date().toISOString();
    const actor = state.activeProfile;
    const newNotifs: AppNotification[] = newlyAddedUserIds
      .filter((uid) => uid !== actor.id)
      .map((uid, idx) => {
        const linkedUser =
          plan.usuariosVinculados?.find((u) => u.userId === uid) ??
          SYSTEM_USERS.find((u) => u.id === uid);
        const roleLabel =
          plan.usuariosVinculados?.find((u) => u.userId === uid)?.papel === 'compartilhado'
            ? 'compartilhado com você'
            : 'notificado a você';
        return {
          id: `notif-ap-${Date.now()}-${idx}`,
          titulo: `${isNew ? 'Novo plano de ação' : 'Plano compartilhado'} — ${plan.titulo || plan.acaoCorretiva}`,
          mensagem: `${actor.name} vinculou este plano (${roleLabel}). Previsão: ${formatDateBR(plan.prazo)}.`,
          areaDestino: linkedUser?.area ?? actor.area,
          destinatarioId: uid,
          destinatarioNome: linkedUser?.name,
          tipo: 'plano_acao',
          planoId: plan.id,
          indicadorId: plan.indicadorId,
          periodo: plan.periodo,
          dataHora: now,
          lida: false,
          emailSimulado: state.settings.emailSimulacaoAtiva,
        };
      });

    setState((prev) => {
      const exists = prev.planosAcao.some((p) => p.id === plan.id);
      return {
        ...prev,
        planosAcao: exists
          ? prev.planosAcao.map((p) => (p.id === plan.id ? plan : p))
          : [plan, ...prev.planosAcao],
        notificacoes: [...newNotifs, ...prev.notificacoes],
      };
    });
  };

  const handleAddActionPlanUpdate = (
    planId: string,
    entry: Omit<ActionPlanHistoryEntry, 'id' | 'dataHora'>,
    options?: {
      newStatus?: ActionPlanStatus;
      newObservation?: string;
      addAttachments?: AttachmentInfo[];
      removeAttachmentName?: string;
    }
  ) => {
    const now = new Date().toISOString();
    const actor = state.activeProfile;
    setState((prev) => {
      const target = prev.planosAcao.find((p) => p.id === planId);
      if (!target) return prev;

      const fullEntry: ActionPlanHistoryEntry = {
        ...entry,
        id: `aph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataHora: now,
      };

      let nextAttachments = target.anexos ?? [];
      if (options?.addAttachments && options.addAttachments.length > 0) {
        nextAttachments = [...nextAttachments, ...options.addAttachments];
      }
      if (options?.removeAttachmentName) {
        nextAttachments = nextAttachments.filter((a) => a.name !== options.removeAttachmentName);
      }

      const updatedPlan: ActionPlan = {
        ...target,
        atualizadoEm: now,
        situacao: options?.newStatus ?? target.situacao,
        observacoes:
          options?.newObservation !== undefined ? options.newObservation : target.observacoes,
        anexos: nextAttachments,
        historicoAtualizacoes: [...(target.historicoAtualizacoes ?? []), fullEntry],
      };

      const shouldNotify = Boolean(options?.newStatus || entry.tipo === 'atualizacao');
      const otherUsers = (target.usuariosVinculados ?? []).filter(
        (u) => u.userId !== actor.id
      );
      const updateNotifs: AppNotification[] = shouldNotify
        ? otherUsers.map((u, idx) => ({
            id: `notif-apu-${Date.now()}-${idx}`,
            titulo: `Atualização em plano de ação — ${target.titulo || target.acaoCorretiva}`,
            mensagem: `${actor.name}: ${entry.descricao}`,
            areaDestino: u.area,
            destinatarioId: u.userId,
            destinatarioNome: u.name,
            tipo: 'plano_acao',
            planoId: target.id,
            indicadorId: target.indicadorId,
            periodo: target.periodo,
            dataHora: now,
            lida: false,
            emailSimulado: prev.settings.emailSimulacaoAtiva,
          }))
        : [];

      return {
        ...prev,
        planosAcao: prev.planosAcao.map((p) => (p.id === planId ? updatedPlan : p)),
        notificacoes: [...updateNotifs, ...prev.notificacoes],
      };
    });
  };

  const handleDeleteActionPlan = (planId: string) => {
    setState((prev) => ({
      ...prev,
      planosAcao: prev.planosAcao.filter((p) => p.id !== planId),
    }));
  };

  const handleSaveActionPlanAndNotify = (
    plan: ActionPlan,
    notifyAreas: string[],
    message: string
  ) => {
    const ind = plan.indicadorId
      ? state.indicadores.find((i) => i.id === plan.indicadorId)
      : undefined;
    const now = new Date().toISOString();
    const newNotifs: AppNotification[] = notifyAreas.map((area, idx) => ({
      id: `notif-${Date.now()}-${idx}`,
      titulo: `Plano de ação — ${ind?.nome ?? plan.titulo ?? 'Indicador'}${plan.periodoLabel ? ` (${plan.periodoLabel})` : ''}`,
      mensagem: message || plan.acaoCorretiva,
      areaDestino: area,
      tipo: 'plano_acao',
      planoId: plan.id,
      indicadorId: plan.indicadorId,
      periodo: plan.periodo,
      dataHora: now,
      lida: false,
      emailSimulado: state.settings.emailSimulacaoAtiva,
    }));

    setState((prev) => {
      const exists = prev.planosAcao.some((p) => p.id === plan.id);
      return {
        ...prev,
        planosAcao: exists
          ? prev.planosAcao.map((p) => (p.id === plan.id ? plan : p))
          : [plan, ...prev.planosAcao],
        notificacoes: [...newNotifs, ...prev.notificacoes],
      };
    });
  };

  const handleAddPlanResponse = (
    planId: string,
    autor: string,
    area: string,
    mensagem: string
  ) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      planosAcao: prev.planosAcao.map((pl) => {
        if (pl.id !== planId) return pl;
        const histEntry: ActionPlanHistoryEntry = {
          id: `aph-resp-${Date.now()}`,
          dataHora: now,
          tipo: 'resposta',
          usuarioId: prev.activeProfile.id,
          usuarioNome: autor,
          usuarioArea: area,
          descricao: `Resposta da área ${area}: ${mensagem}`,
        };
        return {
          ...pl,
          atualizadoEm: now,
          respostas: [
            ...pl.respostas,
            { id: `resp-${Date.now()}`, autor, area, mensagem, dataHora: now },
          ],
          notificacoes: pl.notificacoes.map((n) =>
            n.area.toLowerCase() === area.toLowerCase() ? { ...n, respondido: true } : n
          ),
          historicoAtualizacoes: [...(pl.historicoAtualizacoes ?? []), histEntry],
        };
      }),
    }));
  };

  const handleResendNotification = (planId: string, area: string) => {
    const now = new Date().toISOString();
    const plan = state.planosAcao.find((p) => p.id === planId);
    const ind =
      plan && plan.indicadorId
        ? state.indicadores.find((i) => i.id === plan.indicadorId)
        : undefined;

    setState((prev) => ({
      ...prev,
      planosAcao: prev.planosAcao.map((pl) => {
        if (pl.id !== planId) return pl;
        return {
          ...pl,
          notificacoes: pl.notificacoes.map((n) =>
            n.area.toLowerCase() === area.toLowerCase()
              ? { ...n, enviadoEm: now, reenvios: n.reenvios + 1 }
              : n
          ),
        };
      }),
      notificacoes: [
        {
          id: `notif-resend-${Date.now()}`,
          titulo: `Reenvio: Plano pendente — ${ind?.nome ?? plan?.titulo ?? 'Plano de ação'}`,
          mensagem: `Aguardando posicionamento da área ${area}${plan?.periodoLabel ? ` (${plan.periodoLabel})` : ''}.`,
          areaDestino: area,
          tipo: 'plano_acao',
          planoId: planId,
          indicadorId: plan?.indicadorId,
          periodo: plan?.periodo,
          dataHora: now,
          lida: false,
          emailSimulado: prev.settings.emailSimulacaoAtiva,
        },
        ...prev.notificacoes,
      ],
    }));
  };

  const handleChangeProfile = (profile: ActiveProfile) => {
    setState((prev) => ({ ...prev, activeProfile: profile }));
    showToast(`Perfil alterado para ${profile.name} (${profile.area}).`);
  };

  const handleSaveSettings = (settings: AppSettings) => {
    setState((prev) => ({ ...prev, settings }));
  };

  const handleResetDemo = () => {
    const fresh = resetAppState();
    setState(fresh);
  };

  const handleMarkAllRead = () => {
    setState((prev) => ({
      ...prev,
      notificacoes: prev.notificacoes.map((n) =>
        !n.destinatarioId || n.destinatarioId === prev.activeProfile.id
          ? { ...n, lida: true }
          : n
      ),
    }));
  };

  const handleOpenNotification = (n: AppNotification) => {
    setState((prev) => ({
      ...prev,
      notificacoes: prev.notificacoes.map((item) =>
        item.id === n.id ? { ...item, lida: true } : item
      ),
    }));

    if (n.processoId) {
      setActiveSection('validacoes');
      setDecisionProcessId(n.processoId);
      return;
    }

    if (n.planoId) {
      const targetPlan = state.planosAcao.find((p) => p.id === n.planoId);
      if (targetPlan && canUserViewActionPlan(targetPlan, state.activeProfile.id)) {
        setActiveSection('planos');
        setPendingOpenPlanId(targetPlan.id);
        return;
      }
      if (targetPlan) {
        showToast('Você não está vinculado a este plano de ação para visualizá-lo.');
        return;
      }
    }

    if (n.indicadorId && n.periodo) {
      const ind = state.indicadores.find((i) => i.id === n.indicadorId);
      if (ind) {
        const entry = ind.historico.find((h) => h.periodo === n.periodo);
        setActiveSection('indicadores');
        setPlanModalState({
          indicatorId: ind.id,
          periodo: n.periodo,
          periodoLabel: entry?.periodoLabel ?? n.periodo,
        });
      }
    }
  };

  const docFilterPreset: DocumentType | 'ALL' =
    activeSection === 'pop'
      ? 'POP'
      : activeSection === 'instrucoes'
      ? 'Instrução de trabalho'
      : activeSection === 'manuais'
      ? 'Manual'
      : 'ALL';

  const activeDecisionProcess = decisionProcessId
    ? state.processos.find((p) => p.id === decisionProcessId) ?? null
    : null;

  const activeUpdateIndicator = updateModalState
    ? state.indicadores.find((i) => i.id === updateModalState.indicatorId) ?? null
    : null;

  const activePlanIndicator = planModalState
    ? state.indicadores.find((i) => i.id === planModalState.indicatorId) ?? null
    : null;

  const activeExistingPlan = planModalState
    ? state.planosAcao.find(
        (p) => p.indicadorId === planModalState.indicatorId && p.periodo === planModalState.periodo
      ) ?? null
    : null;

  return (
    <div className="min-h-screen flex bg-[#F6F8F6] text-[#1E2B22]">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        overdueCount={overdueCount}
        outOfTargetCount={outOfTargetCount}
        pendingValidationsCount={pendingValidationsForMe}
        overdueActionPlansCount={overdueActionPlansCount}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeSection={activeSection}
          activeProfile={state.activeProfile}
          onChangeProfile={handleChangeProfile}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          notifications={state.notificacoes}
          onMarkAllRead={handleMarkAllRead}
          onOpenNotification={handleOpenNotification}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeSection === 'cadeia' && (
            <ValueChainView
              macroprocessos={state.macroprocessos}
              processos={state.processos}
              indicadores={state.indicadores}
              activeProfile={state.activeProfile}
              areas={state.settings.areasCadastradas}
              onSaveMacro={handleSaveMacro}
              onDeleteMacro={handleDeleteMacro}
              onViewPop={setViewingPop}
              onViewMap={setViewingMap}
              onGoToIndicators={(areaOrName) => {
                setPendingIndicatorSearch(areaOrName ?? '');
                setActiveSection('indicadores');
              }}
              onNewProcessForMacro={(macroId) => {
                setPendingMacroForNewProcess(macroId);
                setActiveSection('processos');
              }}
              onNotify={showToast}
            />
          )}

          {activeSection === 'validacoes' && (
            <MyValidationsView
              processos={state.processos}
              macroprocessos={state.macroprocessos}
              activeProfile={state.activeProfile}
              emailSimulacaoAtiva={state.settings.emailSimulacaoAtiva}
              onOpenDecision={(proc) => setDecisionProcessId(proc.id)}
              onOpenEditProcess={(proc, tab) => {
                setPendingEditProcess({ processId: proc.id, tab });
                setActiveSection('processos');
              }}
              onResendReminder={handleResendValidationReminder}
              onCancelValidation={handleCancelValidation}
            />
          )}

          {activeSection === 'planos' && (
            <ActionPlansView
              planosAcao={state.planosAcao}
              processos={state.processos}
              indicadores={state.indicadores}
              activeProfile={state.activeProfile}
              emailSimulacaoAtiva={state.settings.emailSimulacaoAtiva}
              pendingOpenPlanId={pendingOpenPlanId}
              onClearPendingOpenPlan={() => setPendingOpenPlanId(null)}
              onSavePlan={handleSaveActionPlan}
              onAddUpdateEntry={handleAddActionPlanUpdate}
              onDeletePlan={handleDeleteActionPlan}
              onNotify={showToast}
            />
          )}

          {(activeSection === 'processos' ||
            activeSection === 'pop' ||
            activeSection === 'instrucoes' ||
            activeSection === 'manuais' ||
            activeSection === 'mapas') && (
            <InventoryView
              processos={state.processos}
              macroprocessos={state.macroprocessos}
              areas={state.settings.areasCadastradas}
              activeProfile={state.activeProfile}
              defaultReviewYears={state.settings.revisaoPadraoAnos}
              emailSimulacaoAtiva={state.settings.emailSimulacaoAtiva}
              presetDocType={docFilterPreset}
              mapsMode={activeSection === 'mapas'}
              initialMacroIdForNew={pendingMacroForNewProcess}
              onClearInitialMacroId={() => setPendingMacroForNewProcess(null)}
              pendingEditProcess={pendingEditProcess}
              onClearPendingEditProcess={() => setPendingEditProcess(null)}
              onSaveDraft={handleSaveDraft}
              onSubmitForValidation={handleSubmitForValidation}
              onCancelValidation={handleCancelValidation}
              onDeleteProcess={handleDeleteProcess}
              onViewPop={setViewingPop}
              onViewPublishedVersion={handleViewPublishedVersion}
              onViewMap={setViewingMap}
              onOpenDecisionModal={(proc) => setDecisionProcessId(proc.id)}
              onNotify={showToast}
            />
          )}

          {activeSection === 'indicadores' && (
            <IndicatorsView
              indicadores={state.indicadores}
              processos={state.processos}
              planosAcao={state.planosAcao}
              areas={state.settings.areasCadastradas}
              activeProfile={state.activeProfile}
              initialSearch={pendingIndicatorSearch}
              onClearInitialSearch={() => setPendingIndicatorSearch('')}
              onSaveIndicator={handleSaveIndicator}
              onOpenUpdateModal={(ind, periodo) =>
                setUpdateModalState({ indicatorId: ind.id, periodo })
              }
              onOpenPlanModal={(ind, periodo, periodoLabel) =>
                setPlanModalState({ indicatorId: ind.id, periodo, periodoLabel })
              }
              onNotify={showToast}
            />
          )}

          {activeSection === 'relatorios' && (
            <ReportsView
              macroprocessos={state.macroprocessos}
              processos={state.processos}
              indicadores={state.indicadores}
              planosAcao={state.planosAcao}
              activeProfile={state.activeProfile}
              onOpenPlanModal={(ind, periodo, periodoLabel) =>
                setPlanModalState({ indicatorId: ind.id, periodo, periodoLabel })
              }
              onOpenActionPlan={(plan) => {
                setActiveSection('planos');
                setPendingOpenPlanId(plan.id);
              }}
              onViewPop={setViewingPop}
              onNotify={showToast}
            />
          )}

          {activeSection === 'configuracoes' && (
            <SettingsView
              settings={state.settings}
              activeProfile={state.activeProfile}
              onSaveSettings={handleSaveSettings}
              onResetDemoData={handleResetDemo}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {/* Shared Modals */}
      <DocumentViewerModal
        process={viewingPop}
        macroName={viewingPop ? macroMap[viewingPop.macroprocessoId]?.nome ?? '—' : ''}
        onClose={() => setViewingPop(null)}
      />

      <ProcessMapModal
        process={viewingMap}
        macroName={viewingMap ? macroMap[viewingMap.macroprocessoId]?.nome ?? '—' : ''}
        onClose={() => setViewingMap(null)}
        onNotify={showToast}
      />

      <ValidationDecisionModal
        open={activeDecisionProcess !== null}
        process={activeDecisionProcess}
        macroName={
          activeDecisionProcess
            ? macroMap[activeDecisionProcess.macroprocessoId]?.nome ?? '—'
            : ''
        }
        activeProfile={state.activeProfile}
        emailSimulacaoAtiva={state.settings.emailSimulacaoAtiva}
        onClose={() => setDecisionProcessId(null)}
        onDecide={handleValidationDecision}
        onResendReminder={handleResendValidationReminder}
        onViewMap={setViewingMap}
        onViewPublishedVersion={handleViewPublishedVersion}
        onNotify={showToast}
      />

      <IndicatorUpdateModal
        open={updateModalState !== null}
        onClose={() => setUpdateModalState(null)}
        indicator={activeUpdateIndicator}
        initialPeriod={updateModalState?.periodo}
        planosAcao={state.planosAcao}
        activeProfile={state.activeProfile}
        onSaveEntry={handleSaveIndicatorEntry}
        onOpenPlanModal={(ind, periodo, periodoLabel) =>
          setPlanModalState({ indicatorId: ind.id, periodo, periodoLabel })
        }
        onNotify={showToast}
      />

      <ActionPlanModal
        open={planModalState !== null}
        onClose={() => setPlanModalState(null)}
        indicator={activePlanIndicator}
        periodo={planModalState?.periodo ?? '2026-11'}
        periodoLabel={planModalState?.periodoLabel ?? 'Nov/2026'}
        existingPlan={activeExistingPlan}
        areas={state.settings.areasCadastradas}
        activeProfile={state.activeProfile}
        emailSimulacaoAtiva={state.settings.emailSimulacaoAtiva}
        onSaveAndNotify={handleSaveActionPlanAndNotify}
        onAddResponse={handleAddPlanResponse}
        onResendNotification={handleResendNotification}
        onNotify={showToast}
      />

      {/* Accessible Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[80] max-w-sm bg-[#346A47] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 text-xs sm:text-sm font-medium"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#A7D4B6]" aria-hidden="true" />
          <span className="leading-snug">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="text-white/80 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
