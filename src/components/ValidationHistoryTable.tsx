import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { ProcessItem, ValidationHistoryAction } from '../types/bpm';
import { formatDateTimeBR } from '../utils/rules';
import { exportValidationHistoryExcel, exportValidationHistoryPDF } from '../utils/exports';

interface ValidationHistoryTableProps {
  process: ProcessItem;
  macroName: string;
  onNotify: (msg: string) => void;
}

const ACTION_CONFIG: Record<
  ValidationHistoryAction,
  { label: string; badgeClass: string; icon: typeof Send }
> = {
  enviado: {
    label: 'Enviado',
    badgeClass: 'bg-[#EBF4EE] text-[#346A47]',
    icon: Send,
  },
  reenviado: {
    label: 'Reenviado',
    badgeClass: 'bg-[#F8F3E4] text-[#8C6D1F]',
    icon: RotateCcw,
  },
  aprovado: {
    label: 'Aprovado',
    badgeClass: 'bg-[#EBF4EE] text-[#2F6B43]',
    icon: CheckCircle2,
  },
  reprovado: {
    label: 'Reprovado',
    badgeClass: 'bg-[#FCEBEC] text-[#B32D32]',
    icon: XCircle,
  },
  cancelado: {
    label: 'Cancelado',
    badgeClass: 'bg-[#EEF1F2] text-[#546064]',
    icon: XCircle,
  },
};

export function ValidationHistoryTable({
  process,
  macroName,
  onNotify,
}: ValidationHistoryTableProps) {
  const entries = [...process.historicoValidacao].sort((a, b) =>
    b.dataHora.localeCompare(a.dataHora)
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F6F8F6] border border-[#DCE8E0] text-xs text-[#4A5E51]">
          <Lock className="w-3.5 h-3.5 text-[#346A47] shrink-0" aria-hidden="true" />
          <span>Registro imutável — não pode ser editado nem apagado.</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => {
              exportValidationHistoryExcel(process);
              onNotify('Histórico de validação exportado em Excel.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => {
              exportValidationHistoryPDF(process, macroName);
              onNotify('Histórico de validação exportado em PDF.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#346A47] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#EBF4EE] disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar PDF
          </button>
        </div>
      </div>

      <div className="border border-[#D5E4DA] rounded-xl overflow-hidden bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#DCE8E0] bg-[#F6F8F6] text-xs font-semibold text-[#346A47]">
                <th className="py-2.5 px-4">Data e hora</th>
                <th className="py-2.5 px-3">Versão / Rodada</th>
                <th className="py-2.5 px-3">Usuário</th>
                <th className="py-2.5 px-3">Ação</th>
                <th className="py-2.5 px-4">Motivo / Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3EF] text-xs">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-[#6B7E72]">
                    Nenhum evento de validação registrado para este processo até o momento.
                  </td>
                </tr>
              ) : (
                entries.map((h) => {
                  const cfg = ACTION_CONFIG[h.acao];
                  const Icon = cfg.icon;
                  return (
                    <tr key={h.id} className="hover:bg-[#FAFBF9]">
                      <td className="py-3 px-4 tabular-nums text-[#3E5044] whitespace-nowrap">
                        {formatDateTimeBR(h.dataHora)}
                      </td>
                      <td className="py-3 px-3 tabular-nums font-medium text-[#1E2B22] whitespace-nowrap">
                        v{h.versao} · Rodada {h.rodada}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#1E2B22]">{h.usuarioNome}</div>
                        <div className="text-[11px] text-[#6B7E72]">{h.usuarioArea}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold ${cfg.badgeClass}`}
                        >
                          <Icon className="w-3 h-3" aria-hidden="true" />
                          {cfg.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#2E3F34] leading-relaxed">
                        {h.motivo || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
