import { Download, FileText } from 'lucide-react';
import { ProcessItem } from '../types/bpm';
import { computeEffectiveProcessStatus, formatDateBR } from '../utils/rules';
import { exportSingleProcessPDF } from '../utils/exports';
import { Modal } from './Modal';
import { StatusText } from './StatusText';

interface DocumentViewerModalProps {
  process: ProcessItem | null;
  macroName: string;
  onClose: () => void;
}

export function DocumentViewerModal({ process, macroName, onClose }: DocumentViewerModalProps) {
  if (!process) return null;

  const effectiveStatus = computeEffectiveProcessStatus(process);
  const hasRealPdf =
    process.anexoDocumento?.dataUrl &&
    process.anexoDocumento.type.toLowerCase().includes('pdf');

  const handleDownload = () => {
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
      open={Boolean(process)}
      onClose={onClose}
      title={`${process.codigo} — ${process.subprocesso}`}
      subtitle={`${process.tipoDocumento} · ${process.revisaoNumero} · ${macroName} / ${process.processo}`}
      size="xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
          >
            <Download className="w-4 h-4" />
            {process.anexoDocumento ? 'Baixar documento anexado' : 'Baixar PDF'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Metadata Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#F6F8F6] border border-[#DCE8E0] text-xs">
          <div>
            <span className="text-[#6B7E72] block">Código / Revisão</span>
            <span className="font-semibold text-[#1E2B22] tabular-nums">
              {process.codigo} · {process.revisaoNumero}
            </span>
          </div>
          <div>
            <span className="text-[#6B7E72] block">Status</span>
            <div className="mt-0.5">
              <StatusText status={effectiveStatus} subtle />
            </div>
          </div>
          <div>
            <span className="text-[#6B7E72] block">Elaboração / Próxima revisão</span>
            <span className="font-semibold text-[#1E2B22] tabular-nums">
              {formatDateBR(process.dataElaboracao)} / {formatDateBR(process.dataRevisao)}
            </span>
          </div>
          <div>
            <span className="text-[#6B7E72] block">Elaborador / Aprovador</span>
            <span className="font-semibold text-[#1E2B22]">
              {process.responsavel} · {process.aprovador}
            </span>
          </div>
        </div>

        {/* Document Preview Body */}
        {hasRealPdf ? (
          <div className="w-full h-[540px] rounded-xl border border-[#D5E4DA] overflow-hidden bg-[#F1F5F2]">
            <iframe
              src={process.anexoDocumento!.dataUrl}
              title={process.anexoDocumento!.name}
              className="w-full h-full"
            />
          </div>
        ) : (
          <div className="border border-[#D5E4DA] rounded-xl bg-white shadow-sm overflow-hidden">
            {/* Simulated official PDF sheet */}
            <div className="bg-[#346A47] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src="/assets/aistudio/geraldo_oliveira_logo_fd939443.jpg"
                  alt="Emblema Grupo Geraldo Oliveira"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg object-contain bg-[#E6F0E6] p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs text-[#C7E1CE] font-medium">
                    Grupo Geraldo Oliveira · Administração e Negócios
                  </div>
                  <div className="text-base font-bold mt-0.5 truncate">
                    {process.tipoDocumento.toUpperCase()} — {process.subprocesso}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs tabular-nums shrink-0">
                <div className="font-bold">{process.codigo}</div>
                <div className="text-[#D4EAD9]">{process.revisaoNumero}</div>
              </div>
            </div>

            <div className="p-6 space-y-5 text-sm text-[#243329] leading-relaxed">
              {process.anexoDocumento && (
                <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#EBF4EE] border border-[#CFE1D5] text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#346A47] shrink-0" />
                    <span className="font-medium text-[#346A47] truncate">
                      Arquivo anexado: {process.anexoDocumento.name}
                    </span>
                  </div>
                  <span className="text-[#5F7366] shrink-0">
                    Pré-visualização estruturada
                  </span>
                </div>
              )}

              <section>
                <h3 className="text-xs font-bold text-[#346A47] uppercase tracking-wide mb-1.5">
                  1. Objetivo
                </h3>
                <p>{process.objetivo || 'Objetivo ainda não preenchido para este documento.'}</p>
              </section>

              <section>
                <h3 className="text-xs font-bold text-[#346A47] uppercase tracking-wide mb-1.5">
                  2. Escopo e aplicação
                </h3>
                <p>{process.escopo || 'Aplicável às áreas vinculadas ao macroprocesso.'}</p>
              </section>

              <section>
                <h3 className="text-xs font-bold text-[#346A47] uppercase tracking-wide mb-2">
                  3. Procedimento passo a passo
                </h3>
                <ol className="space-y-2 list-decimal list-inside">
                  {(process.etapasResumo.length > 0
                    ? process.etapasResumo
                    : ['Executar atividades conforme diretrizes do macroprocesso.']
                  ).map((step, idx) => (
                    <li key={idx} className="text-[#243329]">
                      {step}
                    </li>
                  ))}
                </ol>
              </section>

              <section className="pt-4 border-t border-[#E3ECE6] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-[#6B7E72] block">Elaborado por</span>
                  <span className="font-semibold text-[#1E2B22]">{process.responsavel}</span>
                </div>
                <div>
                  <span className="text-[#6B7E72] block">Aprovado por</span>
                  <span className="font-semibold text-[#1E2B22]">{process.aprovador}</span>
                </div>
                <div>
                  <span className="text-[#6B7E72] block">Vigência / Próxima revisão</span>
                  <span className="font-semibold text-[#1E2B22] tabular-nums">
                    {formatDateBR(process.dataRevisao)}
                  </span>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
