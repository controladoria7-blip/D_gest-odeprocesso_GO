import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  GitBranch,
  History,
  Lock,
  Mail,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { ActiveProfile, ProcessItem } from '../types/bpm';
import {
  canUserDecideValidation,
  diffProcessSnapshots,
  formatDateBR,
  formatDateTimeBR,
  isValidationOverdue,
} from '../utils/rules';
import { exportSingleProcessPDF } from '../utils/exports';
import { Modal } from './Modal';
import { StatusText } from './StatusText';
import { ValidationHistoryTable } from './ValidationHistoryTable';

interface ValidationDecisionModalProps {
  open: boolean;
  process: ProcessItem | null;
  macroName: string;
  activeProfile: ActiveProfile;
  emailSimulacaoAtiva: boolean;
  onClose: () => void;
  onDecide: (processId: string, decisao: 'aprovado' | 'reprovado', motivo: string) => void;
  onResendReminder?: (processId: string, userId: string) => void;
  onViewMap: (process: ProcessItem) => void;
  onViewPublishedVersion?: (process: ProcessItem) => void;
  onNotify: (msg: string) => void;
}

export function ValidationDecisionModal({
  open,
  process,
  macroName,
  activeProfile,
  emailSimulacaoAtiva,
  onClose,
  onDecide,
  onResendReminder,
  onViewMap,
  onViewPublishedVersion,
  onNotify,
}: ValidationDecisionModalProps) {
  const [tab, setTab] = useState<'resumo' | 'documento' | 'historico'>('resumo');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setTab('resumo');
      setMotivo('');
      setError('');
    }
  }, [open, process?.id]);

  const diffs = useMemo(() => {
    if (!process) return [];
    const base = process.versaoAnterior ?? process.versaoVigentePublicada;
    return diffProcessSnapshots(base, process);
  }, [process]);

  if (!process) return null;

  const round = process.validacaoAtual;
  const overdue = isValidationOverdue(round);
  const canDecide = canUserDecideValidation(process, activeProfile.id);
  const approvedCount =
    round?.validadores.filter((v) => v.decisao === 'aprovado').length ?? 0;
  const totalValidators = round?.validadores.length ?? 0;

  const isRequester = round?.solicitanteId === activeProfile.id;
  const currentValidatorRecord = round?.validadores.find(
    (v) => v.userId === activeProfile.id
  );
  const hasRealPdf =
    process.anexoDocumento?.dataUrl &&
    process.anexoDocumento.type.toLowerCase().includes('pdf');

  const handleDecision = (decisao: 'aprovado' | 'reprovado') => {
    if (decisao === 'reprovado' && !motivo.trim()) {
      setError('Informe o motivo obrigatório para reprovar este processo.');
      return;
    }
    setError('');
    onDecide(process.id, decisao, motivo.trim());
    onClose();
  };

  const handleDownloadDoc = () => {
    if (process.anexoDocumento?.dataUrl) {
      const a = document.createElement('a');
      a.href = process.anexoDocumento.dataUrl;
      a.download = process.anexoDocumento.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      exportSingleProcessPDF(process, macroName);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Validação — ${process.codigo} (v${process.versao})`}
      subtitle={`${process.subprocesso} · ${macroName} / ${process.processo}`}
      size="xl"
      footer={
        canDecide ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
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
                onClick={() => handleDecision('reprovado')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#CE4247] rounded-lg hover:bg-[#B32D32]"
              >
                <XCircle className="w-4 h-4" />
                Reprovar
              </button>
              <button
                type="button"
                onClick={() => handleDecision('aprovado')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
              >
                <CheckCircle2 className="w-4 h-4" />
                Aprovar versão
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
          >
            Fechar
          </button>
        )
      }
    >
      <div className="space-y-4">
        {/* Top Metadata Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-[#F6F8F6] border border-[#DCE8E0] text-xs">
          <div>
            <span className="text-[#6B7E72] block">Versão / Rodada</span>
            <span className="font-bold text-[#1E2B22] tabular-nums">
              v{process.versao} · {process.revisaoNumero}
              {round ? ` (Rodada ${round.rodada})` : ''}
            </span>
          </div>
          <div>
            <span className="text-[#6B7E72] block">Status atual</span>
            <div className="mt-0.5">
              <StatusText status={process.status} subtle />
            </div>
          </div>
          <div>
            <span className="text-[#6B7E72] block">Solicitante</span>
            <span className="font-semibold text-[#1E2B22]">
              {round?.solicitanteNome ?? process.responsavel}
            </span>
            <span className="block text-[11px] text-[#6B7E72]">
              {round ? formatDateTimeBR(round.enviadoEm) : formatDateBR(process.dataElaboracao)}
            </span>
          </div>
          <div>
            <span className="text-[#6B7E72] block">Prazo de resposta</span>
            <span
              className={`font-bold tabular-nums inline-flex items-center gap-1 ${
                overdue ? 'text-[#CE4247]' : 'text-[#1E2B22]'
              }`}
            >
              {overdue && <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}
              {round ? formatDateBR(round.prazoResposta) : '—'}
              {overdue ? ' (Vencido)' : ''}
            </span>
            <span className="block text-[11px] text-[#6B7E72] tabular-nums">
              {totalValidators > 0
                ? `${approvedCount} de ${totalValidators} aprovaram`
                : 'Sem rodada ativa'}
            </span>
          </div>
        </div>

        {/* Sub-navigation Tabs + Map shortcut */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE8E0]">
          <div className="flex items-center gap-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'resumo'}
              onClick={() => setTab('resumo')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                tab === 'resumo'
                  ? 'border-[#346A47] text-[#346A47]'
                  : 'border-transparent text-[#5F7366] hover:text-[#346A47]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Resumo e alterações
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'documento'}
              onClick={() => setTab('documento')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                tab === 'documento'
                  ? 'border-[#346A47] text-[#346A47]'
                  : 'border-transparent text-[#5F7366] hover:text-[#346A47]'
              }`}
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              Documento (POP)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'historico'}
              onClick={() => setTab('historico')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                tab === 'historico'
                  ? 'border-[#346A47] text-[#346A47]'
                  : 'border-transparent text-[#5F7366] hover:text-[#346A47]'
              }`}
            >
              <History className="w-4 h-4" aria-hidden="true" />
              Histórico ({process.historicoValidacao.length})
            </button>
          </div>

          <div className="flex items-center gap-2 pb-1.5">
            {process.versaoVigentePublicada && onViewPublishedVersion && (
              <button
                type="button"
                onClick={() => onViewPublishedVersion(process)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#346A47] bg-[#EBF4EE] rounded-lg hover:bg-[#DCECE1]"
              >
                Ver v{process.versaoVigentePublicada.versao} vigente
              </button>
            )}
            <button
              type="button"
              onClick={() => onViewMap(process)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
            >
              <GitBranch className="w-3.5 h-3.5" />
              Ver mapa
            </button>
          </div>
        </div>

        {tab === 'resumo' && (
          <div className="space-y-4">
            {/* Requester message & what changed */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl border border-[#DCE8E0] bg-white space-y-1.5">
                <h3 className="text-xs font-bold text-[#346A47] uppercase tracking-wide">
                  O que mudou nesta versão (v{process.versao})
                </h3>
                <p className="text-sm text-[#1E2B22] whitespace-pre-line leading-relaxed">
                  {process.mudancasVersao || 'Nenhuma descrição informada.'}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-[#DCE8E0] bg-white space-y-1.5">
                <h3 className="text-xs font-bold text-[#346A47] uppercase tracking-wide">
                  Mensagem do solicitante
                </h3>
                <p className="text-sm text-[#1E2B22] whitespace-pre-line leading-relaxed">
                  {round?.mensagem || 'Sem mensagem adicional.'}
                </p>
              </div>
            </div>

            {/* Comparison with previous version */}
            <div className="border border-[#DCE8E0] rounded-xl overflow-hidden bg-white">
              <div className="px-4 py-2.5 bg-[#F6F8F6] border-b border-[#DCE8E0] flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#346A47]">
                  Comparação com a versão anterior
                  {(process.versaoAnterior ?? process.versaoVigentePublicada)
                    ? ` (v${(process.versaoAnterior ?? process.versaoVigentePublicada)!.versao} → v${process.versao})`
                    : ''}
                </h3>
                <span className="text-[11px] text-[#5F7366] tabular-nums">
                  {diffs.length} alteração(ões) detectada(s)
                </span>
              </div>
              {!(process.versaoAnterior ?? process.versaoVigentePublicada) ? (
                <p className="p-4 text-xs text-[#6B7E72]">
                  Primeira versão do processo — não há versão anterior publicada para comparar.
                </p>
              ) : diffs.length === 0 ? (
                <p className="p-4 text-xs text-[#6B7E72]">
                  Os metadados comparáveis são idênticos à versão anterior; confira o documento anexado.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[560px]">
                    <thead>
                      <tr className="border-b border-[#E7EFEA] text-[#5F7366]">
                        <th className="py-2 px-4 w-[160px]">Campo</th>
                        <th className="py-2 px-4 bg-[#FCEBEC]/40 text-[#8E2227]">Versão anterior</th>
                        <th className="py-2 px-4 bg-[#EBF4EE]/50 text-[#2B593B]">Nova versão</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3EF]">
                      {diffs.map((d) => (
                        <tr key={d.campo}>
                          <td className="py-2.5 px-4 font-semibold text-[#1E2B22] align-top">
                            {d.campo}
                          </td>
                          <td className="py-2.5 px-4 text-[#6C2E31] bg-[#FCEBEC]/20 whitespace-pre-line align-top">
                            {d.anterior}
                          </td>
                          <td className="py-2.5 px-4 text-[#1F4A2E] bg-[#EBF4EE]/25 whitespace-pre-line align-top font-medium">
                            {d.atual}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Validators Status List */}
            {round && (
              <div className="border border-[#DCE8E0] rounded-xl overflow-hidden bg-white">
                <div className="px-4 py-2.5 bg-[#F6F8F6] border-b border-[#DCE8E0] flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#346A47]">
                    Validadores da rodada {round.rodada} ({approvedCount}/{totalValidators} aprovados)
                  </h3>
                  {emailSimulacaoAtiva && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8C6D1F]">
                      <Mail className="w-3 h-3" aria-hidden="true" />
                      E-mail em modo simulação
                    </span>
                  )}
                </div>
                <div className="divide-y divide-[#EEF3EF]">
                  {round.validadores.map((v) => {
                    const isMe = v.userId === activeProfile.id;
                    return (
                      <div
                        key={v.userId}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#1E2B22]">
                            {v.name}{' '}
                            {isMe && (
                              <span className="text-[11px] text-[#4B9866] font-semibold">
                                (Você)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6B7E72]">
                            {v.area} · {v.email}
                            {v.reenvios > 0 && ` · ${v.reenvios} reenvio(s)`}
                          </div>
                          {v.motivo && (
                            <p className="mt-1 text-xs text-[#2E3F34] bg-[#F6F8F6] px-2.5 py-1 rounded">
                              <strong>Obs.:</strong> {v.motivo}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {v.decisao === 'aprovado' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EBF4EE] text-[#2F6B43] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Aprovado
                            </span>
                          )}
                          {v.decisao === 'reprovado' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FCEBEC] text-[#B32D32] font-semibold">
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              Reprovado
                            </span>
                          )}
                          {v.decisao === 'pendente' && (
                            <>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F8F3E4] text-[#8C6D1F] font-semibold">
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                Pendente
                              </span>
                              {onResendReminder &&
                                (isRequester || activeProfile.role === 'admin') &&
                                !round.resultado && (
                                  <button
                                    type="button"
                                    onClick={() => onResendReminder(process.id, v.userId)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded hover:bg-[#EBF4EE]"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    Reenviar aviso
                                  </button>
                                )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Decision Input Box */}
            {canDecide ? (
              <div className="p-4 rounded-xl border border-[#4B9866] bg-[#F8FBF9] space-y-2.5">
                <label
                  htmlFor="val-decision-motivo"
                  className="block text-xs font-bold text-[#346A47]"
                >
                  Parecer da validação (motivo obrigatório em caso de reprovação)
                </label>
                {error && (
                  <p role="alert" className="text-xs font-semibold text-[#B32D32]">
                    {error}
                  </p>
                )}
                <textarea
                  id="val-decision-motivo"
                  rows={3}
                  value={motivo}
                  onChange={(e) => {
                    setMotivo(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Registre observações de aprovação ou aponte exatamente o que precisa ser corrigido para reprovação..."
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6DEC9] rounded-lg"
                />
                <p className="text-[11px] text-[#5F7366]">
                  Sua decisão será registrada permanentemente no histórico e notificará o solicitante (sistema e e-mail simulado).
                </p>
              </div>
            ) : (
              process.status === 'Em validação' && (
                <div className="p-3.5 rounded-xl bg-[#F6F8F6] border border-[#DCE8E0] text-xs text-[#4A5E51] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#6B7E72] shrink-0" aria-hidden="true" />
                  <span>
                    {isRequester
                      ? 'Você é o solicitante desta rodada e não pode validar o próprio envio.'
                      : currentValidatorRecord
                      ? `Você já registrou sua decisão (${currentValidatorRecord.decisao}) nesta rodada.`
                      : 'Somente os validadores selecionados podem aprovar ou reprovar esta versão.'}
                  </span>
                </div>
              )
            )}
          </div>
        )}

        {tab === 'documento' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#4A5E51]">
                {process.anexoDocumento
                  ? `Arquivo anexado: ${process.anexoDocumento.name}`
                  : 'Nenhum arquivo externo anexado — visualização estruturada do processo.'}
              </div>
              <button
                type="button"
                onClick={handleDownloadDoc}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
              >
                <Download className="w-3.5 h-3.5" />
                {process.anexoDocumento ? 'Baixar anexo' : 'Baixar PDF'}
              </button>
            </div>

            {hasRealPdf ? (
              <div className="w-full h-[460px] rounded-xl border border-[#D5E4DA] overflow-hidden bg-[#F1F5F2]">
                <iframe
                  src={process.anexoDocumento!.dataUrl}
                  title={process.anexoDocumento!.name}
                  className="w-full h-full"
                />
              </div>
            ) : (
              <div className="border border-[#D5E4DA] rounded-xl bg-white p-5 space-y-4 text-sm text-[#243329]">
                <div>
                  <h4 className="text-xs font-bold text-[#346A47] uppercase mb-1">1. Objetivo</h4>
                  <p>{process.objetivo || '—'}</p>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[#346A47] uppercase mb-1">2. Escopo</h4>
                  <p>{process.escopo || '—'}</p>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[#346A47] uppercase mb-1">3. Etapas</h4>
                  <ol className="list-decimal list-inside space-y-1">
                    {(process.etapasResumo.length > 0 ? process.etapasResumo : ['—']).map(
                      (s, i) => (
                        <li key={i}>{s}</li>
                      )
                    )}
                  </ol>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'historico' && (
          <ValidationHistoryTable
            process={process}
            macroName={macroName}
            onNotify={onNotify}
          />
        )}
      </div>
    </Modal>
  );
}
