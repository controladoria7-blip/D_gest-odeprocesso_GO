import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileEdit,
  Mail,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import { ActiveProfile, Macroprocess, ProcessItem } from '../types/bpm';
import {
  canUserCancelValidation,
  canUserDecideValidation,
  formatDateBR,
  formatDateTimeBR,
  isValidationOverdue,
} from '../utils/rules';
import { StatusText } from './StatusText';

interface MyValidationsViewProps {
  processos: ProcessItem[];
  macroprocessos: Macroprocess[];
  activeProfile: ActiveProfile;
  emailSimulacaoAtiva: boolean;
  onOpenDecision: (process: ProcessItem) => void;
  onOpenEditProcess: (process: ProcessItem, tab?: 'dados' | 'historico') => void;
  onResendReminder: (processId: string, userId: string) => void;
  onCancelValidation: (processId: string, motivo: string) => void;
}

export function MyValidationsView({
  processos,
  macroprocessos,
  activeProfile,
  emailSimulacaoAtiva,
  onOpenDecision,
  onOpenEditProcess,
  onResendReminder,
  onCancelValidation,
}: MyValidationsViewProps) {
  const [activeTab, setActiveTab] = useState<'pendentes' | 'acompanhamento'>('pendentes');

  const macroMap = useMemo(() => {
    const map: Record<string, Macroprocess> = {};
    for (const m of macroprocessos) map[m.id] = m;
    return map;
  }, [macroprocessos]);

  const pendingForMe = useMemo(
    () =>
      processos
        .filter((p) => canUserDecideValidation(p, activeProfile.id))
        .sort((a, b) =>
          (a.validacaoAtual?.prazoResposta ?? '').localeCompare(
            b.validacaoAtual?.prazoResposta ?? ''
          )
        ),
    [processos, activeProfile.id]
  );

  const overdueForMe = useMemo(
    () => pendingForMe.filter((p) => isValidationOverdue(p.validacaoAtual)),
    [pendingForMe]
  );

  const trackedSubmissions = useMemo(() => {
    return processos
      .filter((p) => {
        if (!p.validacaoAtual && p.status !== 'Reprovado') return false;
        if (activeProfile.role === 'admin') return true;
        return (
          p.validacaoAtual?.solicitanteId === activeProfile.id ||
          p.validacaoAtual?.validadores.some((v) => v.userId === activeProfile.id)
        );
      })
      .sort((a, b) => {
        const score = (p: ProcessItem) =>
          p.status === 'Em validação' ? 0 : p.status === 'Reprovado' ? 1 : 2;
        return score(a) - score(b);
      });
  }, [processos, activeProfile.id, activeProfile.role]);

  const awaitingCount = trackedSubmissions.filter((p) => p.status === 'Em validação').length;
  const completedCount = processos.filter((p) =>
    p.historicoValidacao.some(
      (h) =>
        h.usuarioId === activeProfile.id &&
        (h.acao === 'aprovado' || h.acao === 'reprovado')
    )
  ).length;

  const kpis = [
    {
      label: 'Pendentes para mim',
      value: pendingForMe.length,
      color: 'text-[#8C6D1F]',
      iconBg: 'bg-[#F8F3E4] text-[#C2A24E]',
      icon: ClipboardCheck,
    },
    {
      label: 'Prazos vencidos',
      value: overdueForMe.length,
      color: 'text-[#CE4247]',
      iconBg: 'bg-[#FCEBEC] text-[#CE4247]',
      icon: AlertTriangle,
    },
    {
      label: 'Em andamento',
      value: awaitingCount,
      color: 'text-[#346A47]',
      iconBg: 'bg-[#EBF4EE] text-[#346A47]',
      icon: Clock,
    },
    {
      label: 'Decisões registradas',
      value: completedCount,
      color: 'text-[#4B9866]',
      iconBg: 'bg-[#EBF4EE] text-[#4B9866]',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white border border-[#D5E4DA] rounded-xl p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#5F7366] truncate">{card.label}</div>
                <div className={`text-2xl font-bold tabular-nums mt-1 leading-none ${card.color}`}>
                  {card.value}
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Email Simulation Notice */}
      {emailSimulacaoAtiva && (
        <div className="px-4 py-3 rounded-xl bg-[#F8F3E4] border border-[#E6D49F] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5315]">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 shrink-0 text-[#8C6D1F]" aria-hidden="true" />
            <span>
              <strong>E-mail em modo simulação (sem servidor SMTP configurado).</strong> Os avisos
              e reenvios ficam registrados no sino de notificações do sistema.
            </span>
          </div>
          <span className="font-semibold">
            Perfil ativo: {activeProfile.name} ({activeProfile.area})
          </span>
        </div>
      )}

      {/* Tabs Container */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl overflow-hidden">
        <div
          role="tablist"
          aria-label="Áreas de validação"
          className="flex flex-wrap items-center gap-1 px-4 pt-3 border-b border-[#DCE8E0] bg-[#FAFBF9]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pendentes'}
            onClick={() => setActiveTab('pendentes')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'pendentes'
                ? 'border-[#346A47] text-[#346A47]'
                : 'border-transparent text-[#5F7366] hover:text-[#346A47]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
            Pendentes para minha decisão
            {pendingForMe.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#CE4247] text-white text-[11px] font-bold tabular-nums">
                {pendingForMe.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'acompanhamento'}
            onClick={() => setActiveTab('acompanhamento')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'acompanhamento'
                ? 'border-[#346A47] text-[#346A47]'
                : 'border-transparent text-[#5F7366] hover:text-[#346A47]'
            }`}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            Acompanhamento e histórico
            <span className="px-1.5 py-0.5 rounded bg-[#EBF4EE] text-[#346A47] text-[11px] font-bold tabular-nums">
              {trackedSubmissions.length}
            </span>
          </button>
        </div>

        {activeTab === 'pendentes' ? (
          pendingForMe.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-[#4B9866] mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#1E2B22]">
                Nenhuma validação pendente para {activeProfile.name}.
              </p>
              <p className="text-xs text-[#6B7E72]">
                Quando alguém selecionar você como validador de uma versão, ela aparecerá aqui e no ícone de sino.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EDF3EF]">
              {pendingForMe.map((p) => {
                const round = p.validacaoAtual!;
                const overdue = isValidationOverdue(round);
                const approvedCount = round.validadores.filter(
                  (v) => v.decisao === 'aprovado'
                ).length;

                return (
                  <div
                    key={p.id}
                    className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                      overdue ? 'bg-[#FCEBEC]/35' : 'hover:bg-[#FAFBF9]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#346A47] tabular-nums">
                          {p.codigo} · v{p.versao} · Rodada {round.rodada}
                        </span>
                        <StatusText status={p.status} />
                        {overdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#CE4247] text-white text-[11px] font-bold">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            Prazo vencido
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#1E2B22]">{p.subprocesso}</h3>
                      <p className="text-xs text-[#5F7366]">
                        {macroMap[p.macroprocessoId]?.nome ?? '—'} · Solicitação de{' '}
                        <strong>{round.solicitanteNome}</strong> em{' '}
                        {formatDateTimeBR(round.enviadoEm)}
                      </p>
                      <p className="text-xs text-[#2E3F34] mt-1">
                        <strong>Alterações:</strong> {p.mudancasVersao || '—'}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                        <span
                          className={`tabular-nums font-semibold ${
                            overdue ? 'text-[#CE4247]' : 'text-[#3E5044]'
                          }`}
                        >
                          Prazo: {formatDateBR(round.prazoResposta)}
                        </span>
                        <span className="text-[#6B7E72] tabular-nums">
                          Progresso: {approvedCount}/{round.validadores.length} aprovados
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenDecision(p)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        Analisar e decidir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : trackedSubmissions.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6B7E72]">
            Nenhum envio de validação encontrado para este perfil.
          </div>
        ) : (
          <div className="divide-y divide-[#EDF3EF]">
            {trackedSubmissions.map((p) => {
              const round = p.validacaoAtual;
              const overdue = isValidationOverdue(round);
              const canCancel = canUserCancelValidation(p, activeProfile);

              return (
                <div key={p.id} className="p-4 sm:p-5 space-y-3 hover:bg-[#FAFBF9]">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#346A47] tabular-nums">
                          {p.codigo} · v{p.versao}
                          {round ? ` · Rodada ${round.rodada}` : ''}
                        </span>
                        <StatusText status={p.status} />
                        {overdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#CE4247] text-white text-[11px] font-bold">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            Prazo vencido
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-[#1E2B22]">
                        {p.subprocesso}
                      </h3>
                      <p className="text-xs text-[#5F7366]">
                        {round
                          ? `Solicitado por ${round.solicitanteNome} · Prazo: ${formatDateBR(round.prazoResposta)}`
                          : 'Sem rodada ativa'}
                        {p.versaoVigentePublicada &&
                          ` · Versão anterior v${p.versaoVigentePublicada.versao} segue vigente`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenDecision(p)}
                        className="px-3 py-1.5 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE]"
                      >
                        Ver detalhes
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenEditProcess(p, 'historico')}
                        className="px-3 py-1.5 text-xs font-medium text-[#346A47] bg-[#EBF4EE] rounded-lg hover:bg-[#DCECE1]"
                      >
                        Histórico
                      </button>
                      {p.status === 'Reprovado' && activeProfile.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => onOpenEditProcess(p, 'dados')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          Corrigir e reenviar
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => onCancelValidation(p.id, 'Cancelado para correção.')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#B32D32] bg-[#FCEBEC] rounded-lg hover:bg-[#F8DCE0]"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancelar envio
                        </button>
                      )}
                    </div>
                  </div>

                  {round && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {round.validadores.map((v) => (
                        <div
                          key={v.userId}
                          className="px-3 py-2 rounded-lg border border-[#E3ECE6] bg-white flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#1E2B22] truncate">{v.name}</div>
                            <div className="text-[11px] text-[#6B7E72] truncate">
                              {v.decisao === 'aprovado' && 'Aprovado'}
                              {v.decisao === 'reprovado' && 'Reprovado'}
                              {v.decisao === 'pendente' &&
                                (overdue ? 'Pendente · Atrasado' : 'Aguardando decisão')}
                              {v.reenvios > 0 && ` · ${v.reenvios} reenvio(s)`}
                            </div>
                          </div>
                          {v.decisao === 'pendente' &&
                            !round.resultado &&
                            (round.solicitanteId === activeProfile.id ||
                              activeProfile.role === 'admin') && (
                              <button
                                type="button"
                                onClick={() => onResendReminder(p.id, v.userId)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#346A47] bg-[#EBF4EE] rounded hover:bg-[#DCECE1] shrink-0"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Reenviar
                              </button>
                            )}
                          {v.decisao === 'aprovado' && (
                            <CheckCircle2
                              className="w-4 h-4 text-[#4B9866] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          {v.decisao === 'reprovado' && (
                            <XCircle
                              className="w-4 h-4 text-[#CE4247] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
