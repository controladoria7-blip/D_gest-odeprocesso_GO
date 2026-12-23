import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Mail,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import {
  ActionPlan,
  ActionPlanHistoryEntry,
  ActionPlanStatus,
  ActionPlanUserLink,
  ActiveProfile,
  Indicator,
} from '../types/bpm';
import { SYSTEM_USERS } from '../data/seed';
import {
  computeEffectivePlanStatus,
  computeIndicatorStatus,
  formatDateBR,
  formatDateTimeBR,
  formatIndicatorValue,
  formatMetaLabel,
  getPendingAreas,
  permissionsForProfile,
} from '../utils/rules';
import { Modal } from './Modal';
import { StatusText } from './StatusText';

interface ActionPlanModalProps {
  open: boolean;
  onClose: () => void;
  indicator: Indicator | null;
  periodo: string;
  periodoLabel: string;
  existingPlan?: ActionPlan | null;
  areas: string[];
  activeProfile: ActiveProfile;
  emailSimulacaoAtiva: boolean;
  onSaveAndNotify: (plan: ActionPlan, notifyAreas: string[], message: string) => void;
  onAddResponse: (planId: string, autor: string, area: string, mensagem: string) => void;
  onResendNotification: (planId: string, area: string) => void;
  onNotify: (msg: string) => void;
}

const PLAN_STATUSES: ActionPlanStatus[] = ['Não iniciado', 'Em andamento', 'Concluído', 'Atrasado'];

export function ActionPlanModal({
  open,
  onClose,
  indicator,
  periodo,
  periodoLabel,
  existingPlan,
  areas,
  activeProfile,
  emailSimulacaoAtiva,
  onSaveAndNotify,
  onAddResponse,
  onResendNotification,
  onNotify,
}: ActionPlanModalProps) {
  const perms = permissionsForProfile(activeProfile);

  const [causa, setCausa] = useState('');
  const [acao, setAcao] = useState('');
  const [como, setComo] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [prazo, setPrazo] = useState('2027-01-31');
  const [situacao, setSituacao] = useState<ActionPlanStatus>('Em andamento');
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [notifMessage, setNotifMessage] = useState('');
  const [formError, setFormError] = useState('');

  // Response state
  const [replyText, setReplyText] = useState('');
  const [replyArea, setReplyArea] = useState('');

  const entry = useMemo(
    () => indicator?.historico.find((h) => h.periodo === periodo),
    [indicator, periodo]
  );

  const resultStatus = useMemo(() => {
    if (!indicator || !entry) return 'Pendente' as const;
    return computeIndicatorStatus(
      entry.valorAtingido,
      entry.meta ?? indicator.meta,
      indicator.sentido,
      indicator.faixaAtencaoPct
    );
  }, [indicator, entry]);

  useEffect(() => {
    if (!open || !indicator) return;
    if (existingPlan) {
      setCausa(existingPlan.causaProvavel);
      setAcao(existingPlan.acaoCorretiva);
      setComo(existingPlan.comoSeraFeito);
      setResponsavel(existingPlan.responsavel);
      setPrazo(existingPlan.prazo);
      setSituacao(existingPlan.situacao);
      setSelectedAreas(existingPlan.notificacoes.map((n) => n.area));
      setNotifMessage(existingPlan.mensagemNotificacao ?? '');
    } else {
      setCausa('');
      setAcao('');
      setComo('');
      setResponsavel(indicator.responsavelAtualizacao || activeProfile.name);
      setPrazo('2027-01-31');
      setSituacao('Não iniciado');
      setSelectedAreas(
        indicator.areasRelacionadas.length > 0
          ? indicator.areasRelacionadas
          : [indicator.area]
      );
      setNotifMessage(
        `Solicitamos análise e posicionamento referente ao resultado de ${periodoLabel} do indicador "${indicator.nome}".`
      );
    }
    setReplyText('');
    setReplyArea(
      activeProfile.role === 'area_manager'
        ? activeProfile.area
        : existingPlan?.notificacoes.find((n) => !n.respondido)?.area ??
          indicator.areasRelacionadas[0] ??
          activeProfile.area
    );
    setFormError('');
  }, [open, indicator, existingPlan, periodoLabel, activeProfile]);

  if (!open || !indicator) return null;

  const canEditPlan = perms.canCreateOrEditPlan(indicator.area);
  const pendingAreas = existingPlan ? getPendingAreas(existingPlan) : [];
  const allTargetAreas = existingPlan ? existingPlan.notificacoes.map((n) => n.area) : selectedAreas;
  const canRespond = existingPlan ? perms.canRespondNotification(allTargetAreas) : false;

  const handleSave = () => {
    if (!causa.trim() || !acao.trim() || !responsavel.trim() || !prazo) {
      setFormError('Preencha causa provável, ação corretiva, responsável e prazo.');
      return;
    }
    if (selectedAreas.length === 0) {
      setFormError('Selecione ao menos uma área para notificar.');
      return;
    }
    const now = new Date().toISOString();
    const existingNotifMap = new Map(
      (existingPlan?.notificacoes ?? []).map((n) => [n.area.toLowerCase(), n])
    );
    const mergedNotifs = selectedAreas.map((area) => {
      const prev = existingNotifMap.get(area.toLowerCase());
      if (prev) return prev;
      return {
        area,
        enviadoEm: now,
        reenvios: 0,
        respondido: false,
        canal: emailSimulacaoAtiva ? ('sistema_email_simulado' as const) : ('sistema' as const),
      };
    });

    const existingLinks = existingPlan?.usuariosVinculados ?? [];
    const linkMap = new Map<string, ActionPlanUserLink>(
      existingLinks.map((u) => [u.userId, u])
    );

    if (!linkMap.has(activeProfile.id)) {
      linkMap.set(activeProfile.id, {
        userId: activeProfile.id,
        name: activeProfile.name,
        email: activeProfile.email,
        area: activeProfile.area,
        papel: 'compartilhado',
        adicionadoEm: now,
      });
    }

    const areaSet = new Set(selectedAreas.map((a) => a.toLowerCase()));
    for (const user of SYSTEM_USERS) {
      if (areaSet.has(user.area.toLowerCase()) && !linkMap.has(user.id)) {
        linkMap.set(user.id, {
          userId: user.id,
          name: user.name,
          email: user.email,
          area: user.area,
          papel: 'notificado',
          adicionadoEm: now,
        });
      }
    }

    const historyEntry: ActionPlanHistoryEntry = {
      id: `aph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dataHora: now,
      tipo: existingPlan
        ? existingPlan.situacao !== situacao
          ? 'status'
          : 'atualizacao'
        : 'criado',
      usuarioId: activeProfile.id,
      usuarioNome: activeProfile.name,
      usuarioArea: activeProfile.area,
      descricao: existingPlan
        ? existingPlan.situacao !== situacao
          ? `Status alterado de "${existingPlan.situacao}" para "${situacao}" pelo módulo de indicadores.`
          : 'Dados do plano atualizados pelo módulo de indicadores.'
        : `Plano de ação criado a partir do indicador "${indicator.nome}" (${periodoLabel}).`,
      statusAnterior: existingPlan?.situacao,
      statusNovo: situacao,
    };

    const plan: ActionPlan = {
      id: existingPlan ? existingPlan.id : `plano-${indicator.id}-${periodo}`,
      titulo: existingPlan?.titulo ?? `${indicator.nome} (${periodoLabel})`,
      origem: existingPlan?.origem ?? 'indicador',
      indicadorId: indicator.id,
      processoId: existingPlan?.processoId ?? indicator.processoId,
      periodo,
      periodoLabel,
      causaProvavel: causa.trim(),
      acaoCorretiva: acao.trim(),
      comoSeraFeito: como.trim(),
      responsavel: responsavel.trim(),
      prazo,
      situacao,
      observacoes: existingPlan?.observacoes ?? '',
      criadoEm: existingPlan?.criadoEm ?? now,
      criadoPorId: existingPlan?.criadoPorId ?? activeProfile.id,
      criadoPorNome: existingPlan?.criadoPorNome ?? activeProfile.name,
      atualizadoEm: now,
      mensagemNotificacao: notifMessage.trim(),
      notificacoes: mergedNotifs,
      respostas: existingPlan?.respostas ?? [],
      anexos: existingPlan?.anexos ?? [],
      usuariosVinculados: Array.from(linkMap.values()),
      historicoAtualizacoes: [...(existingPlan?.historicoAtualizacoes ?? []), historyEntry],
    };

    onSaveAndNotify(plan, selectedAreas, notifMessage.trim());
    onNotify(
      emailSimulacaoAtiva
        ? 'Plano salvo! Notificações registradas no sistema e e-mail simulado enviado.'
        : 'Plano salvo e notificações enviadas no sistema.'
    );
  };

  const handleSendReply = () => {
    if (!existingPlan) return;
    if (!replyText.trim()) {
      onNotify('Digite uma mensagem antes de enviar a resposta.');
      return;
    }
    onAddResponse(
      existingPlan.id,
      activeProfile.name,
      replyArea || activeProfile.area,
      replyText.trim()
    );
    setReplyText('');
    onNotify(`Resposta registrada em nome de ${replyArea || activeProfile.area}.`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Plano de ação — ${indicator.nome} (${periodoLabel})`}
      subtitle={`Meta: ${formatMetaLabel(entry?.meta ?? indicator.meta, indicator.sentido, indicator.unidade)} · Atingido: ${formatIndicatorValue(entry?.valorAtingido, indicator.unidade)}`}
      size="xl"
      zIndexClass="z-[60]"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
          >
            Fechar
          </button>
          {canEditPlan && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
            >
              <Send className="w-4 h-4" />
              Salvar e notificar
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {/* Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F6F8F6] border border-[#DCE8E0]">
          <div className="flex flex-wrap items-center gap-3">
            <StatusText status={resultStatus} />
            {existingPlan && (
              <StatusText status={computeEffectivePlanStatus(existingPlan)} />
            )}
            <span className="text-xs text-[#526458]">
              Área dona: <strong className="text-[#1E2B22]">{indicator.area}</strong>
            </span>
          </div>
          {emailSimulacaoAtiva && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C6D1F] bg-[#F8F3E4] px-2.5 py-1 rounded">
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              E-mail em modo simulação (sem servidor SMTP configurado)
            </span>
          )}
        </div>

        {formError && (
          <div className="p-3 rounded-lg bg-[#FCEBEC] border border-[#F1CFD1] text-xs font-medium text-[#B32D32]">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Action Plan Form */}
          <div className="lg:col-span-7 space-y-3.5">
            <h3 className="text-sm font-bold text-[#346A47]">
              Dados do plano de ação
            </h3>

            <div>
              <label htmlFor="ap-causa" className="block text-xs font-semibold text-[#346A47] mb-1">
                Causa provável *
              </label>
              <textarea
                id="ap-causa"
                rows={2}
                disabled={!canEditPlan}
                value={causa}
                onChange={(e) => setCausa(e.target.value)}
                placeholder="Ex.: Poucos fornecedores homologados"
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
              />
            </div>

            <div>
              <label htmlFor="ap-acao" className="block text-xs font-semibold text-[#346A47] mb-1">
                Ação corretiva *
              </label>
              <input
                id="ap-acao"
                type="text"
                disabled={!canEditPlan}
                value={acao}
                onChange={(e) => setAcao(e.target.value)}
                placeholder="Ex.: Homologar 3 novos fornecedores"
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
              />
            </div>

            <div>
              <label htmlFor="ap-como" className="block text-xs font-semibold text-[#346A47] mb-1">
                Como será feito
              </label>
              <textarea
                id="ap-como"
                rows={3}
                disabled={!canEditPlan}
                value={como}
                onChange={(e) => setComo(e.target.value)}
                placeholder="Detalhe etapas, critérios ou recursos necessários..."
                className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="ap-resp" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Responsável *
                </label>
                <input
                  id="ap-resp"
                  type="text"
                  disabled={!canEditPlan}
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                />
              </div>
              <div>
                <label htmlFor="ap-prazo" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Prazo *
                </label>
                <input
                  id="ap-prazo"
                  type="date"
                  disabled={!canEditPlan}
                  value={prazo}
                  onChange={(e) => setPrazo(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums disabled:bg-[#F3F6F4]"
                />
              </div>
              <div>
                <label htmlFor="ap-sit" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Situação
                </label>
                <select
                  id="ap-sit"
                  disabled={!canEditPlan}
                  value={situacao}
                  onChange={(e) => setSituacao(e.target.value as ActionPlanStatus)}
                  className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg bg-white disabled:bg-[#F3F6F4]"
                >
                  {PLAN_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Notification Target Selection */}
            <div className="pt-2 border-t border-[#E7EFEA] space-y-2.5">
              <span className="block text-xs font-semibold text-[#346A47]">
                Áreas notificadas
              </span>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...indicator.areasRelacionadas, ...areas])).map((area) => {
                  const checked = selectedAreas.includes(area);
                  return (
                    <label
                      key={area}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EBF4EE] border-[#4B9866] text-[#346A47] font-semibold'
                          : 'bg-white border-[#D5E4DA] text-[#526458] hover:bg-[#F6F8F6]'
                      } ${!canEditPlan ? 'opacity-70 pointer-events-none' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEditPlan}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedAreas((prev) => [...prev, area]);
                          else setSelectedAreas((prev) => prev.filter((a) => a !== area));
                        }}
                        className="accent-[#346A47]"
                      />
                      {area}
                    </label>
                  );
                })}
              </div>

              <div>
                <label htmlFor="ap-msg" className="block text-xs font-semibold text-[#346A47] mb-1">
                  Mensagem da notificação
                </label>
                <textarea
                  id="ap-msg"
                  rows={2}
                  disabled={!canEditPlan}
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
                />
              </div>
            </div>
          </div>

          {/* Right: Tracking & Responses */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-[#D5E4DA] bg-[#FAFBF9] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#346A47]">
                  Acompanhamento das áreas
                </h3>
                {existingPlan && pendingAreas.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#CE4247]">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {pendingAreas.length} pendente(s)
                  </span>
                )}
              </div>

              {!existingPlan ? (
                <p className="text-xs text-[#6B7E72]">
                  Ao clicar em <strong>Salvar e notificar</strong>, o sistema envia os avisos para as áreas selecionadas e libera o painel de respostas.
                </p>
              ) : (
                <div className="divide-y divide-[#E3ECE6]">
                  {existingPlan.notificacoes.map((n) => {
                    const isPending = pendingAreas.includes(n.area);
                    return (
                      <div key={n.area} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1E2B22] truncate">
                            {n.area}
                          </div>
                          <div className="text-[11px] text-[#6B7E72] flex items-center gap-1 mt-0.5">
                            {isPending ? (
                              <>
                                <Clock className="w-3 h-3 text-[#C2A24E]" aria-hidden="true" />
                                <span className="text-[#8C6D1F] font-medium">
                                  Aguardando resposta
                                </span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-[#4B9866]" aria-hidden="true" />
                                <span className="text-[#346A47] font-medium">Respondeu</span>
                              </>
                            )}
                            {n.reenvios > 0 && (
                              <span className="tabular-nums">· {n.reenvios} reenvio(s)</span>
                            )}
                          </div>
                        </div>
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => {
                              onResendNotification(existingPlan.id, n.area);
                              onNotify(
                                emailSimulacaoAtiva
                                  ? `Notificação reenviada para ${n.area} (sistema + e-mail simulado).`
                                  : `Notificação reenviada para ${n.area}.`
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#CE4247] bg-[#FCEBEC] rounded-md hover:bg-[#F7D7D9] whitespace-nowrap shrink-0"
                          >
                            <BellRing className="w-3 h-3" />
                            Reenviar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {existingPlan && (
              <div className="rounded-xl border border-[#D5E4DA] bg-white p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#346A47]">
                  Respostas e comentários ({existingPlan.respostas.length})
                </h3>

                <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1">
                  {existingPlan.respostas.length === 0 ? (
                    <p className="text-xs text-[#6B7E72] italic">
                      Nenhuma resposta registrada ainda.
                    </p>
                  ) : (
                    existingPlan.respostas.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 rounded-lg bg-[#F6F8F6] border border-[#E3ECE6] text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-semibold text-[#346A47]">
                            {r.autor} · {r.area}
                          </span>
                          <span className="text-[11px] text-[#6B7E72] tabular-nums">
                            {formatDateTimeBR(r.dataHora)}
                          </span>
                        </div>
                        <p className="text-[#243329] mt-1 leading-relaxed">{r.mensagem}</p>
                      </div>
                    ))
                  )}
                </div>

                {canRespond ? (
                  <div className="pt-2.5 border-t border-[#E3ECE6] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="reply-area" className="text-[11px] font-semibold text-[#5F7366]">
                        Responder como área:
                      </label>
                      <select
                        id="reply-area"
                        value={replyArea}
                        onChange={(e) => setReplyArea(e.target.value)}
                        className="text-xs border border-[#D5E4DA] rounded-md px-2 py-1 bg-white"
                      >
                        {Array.from(new Set([activeProfile.area, ...allTargetAreas])).map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Escreva a resposta ou atualização da área..."
                      className="w-full px-3 py-2 text-xs border border-[#D5E4DA] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleSendReply}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#4B9866] rounded-lg hover:bg-[#3A7D52]"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Registrar resposta
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#6B7E72] pt-2 border-t border-[#E3ECE6]">
                    Seu perfil atual (<strong>Consulta</strong>) pode visualizar as respostas, mas não registrar comentários.
                  </p>
                )}

                <div className="text-[11px] text-[#7A8C80] pt-1">
                  Prazo do plano: <strong className="tabular-nums">{formatDateBR(existingPlan.prazo)}</strong>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
