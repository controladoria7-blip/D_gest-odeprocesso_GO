import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toPng } from 'html-to-image';
import { ActionPlan, Indicator, Macroprocess, ProcessItem } from '../types/bpm';
import {
  computeEffectivePlanStatus,
  computeEffectiveProcessStatus,
  computeIndicatorPeriodStatus,
  formatDateBR,
  formatDateTimeBR,
  formatIndicatorValue,
  formatMetaLabel,
  getPeriodEntry,
  resolveActionPlanOrigin,
} from './rules';

function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportProcessesExcel(
  processos: ProcessItem[],
  macroMap: Record<string, Macroprocess>,
  filename = 'inventario-processos-ggo.xlsx'
) {
  const rows = processos.map((p) => ({
    Macroprocesso: macroMap[p.macroprocessoId]?.nome ?? '—',
    Código: p.codigo,
    Versão: `v${p.versao || '1.0'}`,
    Revisão: p.revisaoNumero,
    'Tipo de Documento': p.tipoDocumento,
    Processo: p.processo,
    Subprocesso: p.subprocesso,
    Área: p.area,
    'Data de Elaboração': formatDateBR(p.dataElaboracao),
    'Próxima Revisão': formatDateBR(p.dataRevisao),
    Status: computeEffectiveProcessStatus(p),
    Responsável: p.responsavel,
    Aprovador: p.aprovador,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Processos');
  XLSX.writeFile(workbook, filename);
}

export function exportProcessesPDF(
  processos: ProcessItem[],
  macroMap: Record<string, Macroprocess>,
  title = 'Inventário de Processos e Documentos',
  filename = 'inventario-processos-ggo.pdf'
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(52, 106, 71);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('Grupo Geraldo Oliveira — Administração e Negócios', 32, 24);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`${title}  ·  Gerado em ${formatDateBR(new Date().toISOString().slice(0, 10))}`, 32, 42);

  const body = processos.map((p) => [
    p.codigo,
    `v${p.versao || '1.0'}`,
    macroMap[p.macroprocessoId]?.nome ?? '—',
    p.processo,
    p.subprocesso,
    p.tipoDocumento,
    formatDateBR(p.dataElaboracao),
    formatDateBR(p.dataRevisao),
    computeEffectiveProcessStatus(p),
  ]);

  autoTable(doc, {
    startY: 74,
    head: [['Código', 'Versão', 'Macroprocesso', 'Processo', 'Subprocesso', 'Tipo', 'Elaboração', 'Revisão', 'Status']],
    body,
    styles: { fontSize: 8, cellPadding: 5, textColor: [30, 43, 34] },
    headStyles: { fillColor: [75, 152, 102], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 248, 246] },
    margin: { left: 28, right: 28 },
  });

  doc.save(filename);
}

export function exportSingleProcessPDF(
  process: ProcessItem,
  macroName: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(52, 106, 71);
  doc.rect(0, 0, w, 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Grupo Geraldo Oliveira — Administração e Negócios', 40, 30);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`${process.tipoDocumento}  ·  ${process.codigo}  ·  ${process.revisaoNumero}`, 40, 50);

  doc.setTextColor(30, 43, 34);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(process.subprocesso, 40, 108);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(75, 95, 82);
  doc.text(`${macroName} / ${process.processo}`, 40, 126);

  autoTable(doc, {
    startY: 144,
    theme: 'grid',
    head: [['Campo', 'Informação']],
    body: [
      ['Código', process.codigo],
      ['Revisão', process.revisaoNumero],
      ['Status', computeEffectiveProcessStatus(process)],
      ['Data de Elaboração', formatDateBR(process.dataElaboracao)],
      ['Próxima Revisão', formatDateBR(process.dataRevisao)],
      ['Responsável / Elaborador', process.responsavel],
      ['Aprovador', process.aprovador],
      ['Área', process.area],
    ],
    headStyles: { fillColor: [75, 152, 102], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 340;
  let y = lastY + 26;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(52, 106, 71);
  doc.text('1. Objetivo', 40, y);
  y += 16;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 43, 34);
  const objLines = doc.splitTextToSize(process.objetivo || '—', w - 80);
  doc.text(objLines, 40, y);
  y += objLines.length * 14 + 16;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(52, 106, 71);
  doc.text('2. Escopo', 40, y);
  y += 16;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 43, 34);
  const escLines = doc.splitTextToSize(process.escopo || '—', w - 80);
  doc.text(escLines, 40, y);
  y += escLines.length * 14 + 16;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(52, 106, 71);
  doc.text('3. Descrição das Etapas', 40, y);
  y += 18;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 43, 34);
  process.etapasResumo.forEach((step, idx) => {
    const lines = doc.splitTextToSize(`${idx + 1}. ${step}`, w - 80);
    doc.text(lines, 40, y);
    y += lines.length * 14 + 6;
  });

  doc.save(`${process.codigo}.pdf`);
}

export function exportIndicatorsExcel(
  indicadores: Indicator[],
  processMap: Record<string, ProcessItem>,
  periodoKey?: string,
  filename = 'indicadores-desempenho-ggo.xlsx'
) {
  const rows = indicadores.map((ind) => {
    const entry = getPeriodEntry(ind, periodoKey);
    const status = computeIndicatorPeriodStatus(ind, periodoKey);
    return {
      Indicador: ind.nome,
      Processo: processMap[ind.processoId]?.subprocesso ?? '—',
      Área: ind.area,
      Período: entry?.periodoLabel ?? '—',
      Meta: formatMetaLabel(entry?.meta ?? ind.meta, ind.sentido, ind.unidade),
      'Valor Atingido': formatIndicatorValue(entry?.valorAtingido, ind.unidade),
      Status: status,
      Periodicidade: ind.periodicidade,
      Responsável: ind.responsavelAtualizacao,
      'Data da Apuração': formatDateBR(entry?.dataApuracao),
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Indicadores');
  XLSX.writeFile(workbook, filename);
}

export function exportIndicatorsPDF(
  indicadores: Indicator[],
  processMap: Record<string, ProcessItem>,
  periodoKey?: string,
  filename = 'indicadores-desempenho-ggo.pdf'
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(52, 106, 71);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('Grupo Geraldo Oliveira — Indicadores de Desempenho', 32, 24);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`Relatório consolidado  ·  Gerado em ${formatDateBR(new Date().toISOString().slice(0, 10))}`, 32, 42);

  const body = indicadores.map((ind) => {
    const entry = getPeriodEntry(ind, periodoKey);
    return [
      ind.nome,
      processMap[ind.processoId]?.subprocesso ?? '—',
      ind.area,
      entry?.periodoLabel ?? '—',
      formatMetaLabel(entry?.meta ?? ind.meta, ind.sentido, ind.unidade),
      formatIndicatorValue(entry?.valorAtingido, ind.unidade),
      computeIndicatorPeriodStatus(ind, periodoKey),
    ];
  });

  autoTable(doc, {
    startY: 74,
    head: [['Indicador', 'Processo', 'Área', 'Período', 'Meta', 'Atingido', 'Status']],
    body,
    styles: { fontSize: 9, cellPadding: 6, textColor: [30, 43, 34] },
    headStyles: { fillColor: [75, 152, 102], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 248, 246] },
    margin: { left: 32, right: 32 },
  });

  doc.save(filename);
}

export async function exportElementToPNG(element: HTMLElement, filename: string) {
  const dataUrl = await toPng(element, {
    backgroundColor: '#F6F8F6',
    pixelRatio: 2,
    cacheBust: true,
  });
  triggerDownload(dataUrl, filename);
  return dataUrl;
}

export async function exportElementToPDF(element: HTMLElement, title: string, filename: string) {
  const dataUrl = await toPng(element, {
    backgroundColor: '#F6F8F6',
    pixelRatio: 2,
    cacheBust: true,
  });

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  doc.setFillColor(52, 106, 71);
  doc.rect(0, 0, pageW, 50, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`Grupo Geraldo Oliveira — ${title}`, 28, 30);

  const imgProps = doc.getImageProperties(dataUrl);
  const availW = pageW - 48;
  const availH = pageH - 80;
  const ratio = Math.min(availW / imgProps.width, availH / imgProps.height);
  const drawW = imgProps.width * ratio;
  const drawH = imgProps.height * ratio;
  const offsetX = (pageW - drawW) / 2;
  const offsetY = 64;

  doc.addImage(dataUrl, 'PNG', offsetX, offsetY, drawW, drawH);
  doc.save(filename);
}

const HISTORY_ACTION_LABELS: Record<string, string> = {
  enviado: 'Enviado',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  reenviado: 'Reenviado',
  cancelado: 'Cancelado',
};

export function exportValidationHistoryExcel(process: ProcessItem) {
  const rows = process.historicoValidacao.map((h) => ({
    'Data e hora': formatDateTimeBR(h.dataHora),
    Código: process.codigo,
    Processo: process.subprocesso,
    Versão: `v${h.versao}`,
    Rodada: h.rodada,
    Usuário: h.usuarioNome,
    Área: h.usuarioArea,
    Ação: HISTORY_ACTION_LABELS[h.acao] ?? h.acao,
    'Motivo / Observação': h.motivo || '—',
  }));
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Histórico');
  XLSX.writeFile(workbook, `historico-validacao-${process.codigo}.xlsx`);
}

export function exportValidationHistoryPDF(process: ProcessItem, macroName: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(52, 106, 71);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`Histórico de Validação — ${process.codigo} (${process.subprocesso})`, 32, 24);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Grupo Geraldo Oliveira · ${macroName} · Gerado em ${formatDateBR(new Date().toISOString().slice(0, 10))}`,
    32,
    42
  );

  const body = process.historicoValidacao.map((h) => [
    formatDateTimeBR(h.dataHora),
    `v${h.versao} (R${h.rodada})`,
    `${h.usuarioNome} (${h.usuarioArea})`,
    HISTORY_ACTION_LABELS[h.acao] ?? h.acao,
    h.motivo || '—',
  ]);

  autoTable(doc, {
    startY: 74,
    head: [['Data e hora', 'Versão / Rodada', 'Usuário', 'Ação', 'Motivo / Observação']],
    body,
    styles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 43, 34] },
    headStyles: { fillColor: [75, 152, 102], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 248, 246] },
    margin: { left: 32, right: 32 },
  });

  doc.save(`historico-validacao-${process.codigo}.pdf`);
}

const ORIGIN_LABELS: Record<string, string> = {
  indicador: 'Indicador',
  processo: 'Processo',
  avulso: 'Avulso',
};

export function exportActionPlansExcel(
  planos: ActionPlan[],
  processMap: Record<string, ProcessItem>,
  indicatorMap: Record<string, Indicator>,
  filename = 'planos-de-acao-ggo.xlsx'
) {
  const rows = planos.map((pl) => {
    const origem = resolveActionPlanOrigin(pl);
    const proc = pl.processoId ? processMap[pl.processoId] : undefined;
    const ind = pl.indicadorId ? indicatorMap[pl.indicadorId] : undefined;
    return {
      Título: pl.titulo || pl.acaoCorretiva,
      Origem: ORIGIN_LABELS[origem] ?? origem,
      'Processo vinculado': proc ? `${proc.codigo} - ${proc.subprocesso}` : '—',
      'Indicador vinculado': ind ? `${ind.nome}${pl.periodoLabel ? ` (${pl.periodoLabel})` : ''}` : '—',
      Responsável: pl.responsavel,
      'Previsão de conclusão': formatDateBR(pl.prazo),
      'Última atualização': formatDateTimeBR(pl.atualizadoEm),
      Status: computeEffectivePlanStatus(pl),
      'Usuários vinculados': (pl.usuariosVinculados ?? [])
        .map((u) => `${u.name} (${u.papel === 'notificado' ? 'Notificado' : 'Compartilhado'})`)
        .join('; ') || '—',
      Anexos: (pl.anexos ?? []).length,
      Observações: pl.observacoes || '—',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Planos de ação');
  XLSX.writeFile(workbook, filename);
}

export function exportActionPlansPDF(
  planos: ActionPlan[],
  processMap: Record<string, ProcessItem>,
  indicatorMap: Record<string, Indicator>,
  viewerName: string,
  filename = 'planos-de-acao-ggo.pdf'
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(52, 106, 71);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Grupo Geraldo Oliveira — Planos de Ação', 32, 24);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Visão de ${viewerName} · Gerado em ${formatDateBR(new Date().toISOString().slice(0, 10))}`,
    32,
    42
  );

  const body = planos.map((pl) => {
    const origem = resolveActionPlanOrigin(pl);
    const proc = pl.processoId ? processMap[pl.processoId] : undefined;
    const ind = pl.indicadorId ? indicatorMap[pl.indicadorId] : undefined;
    return [
      pl.titulo || pl.acaoCorretiva,
      ORIGIN_LABELS[origem] ?? origem,
      [proc?.codigo, ind?.nome].filter(Boolean).join(' · ') || '—',
      pl.responsavel,
      formatDateBR(pl.prazo),
      formatDateBR(pl.atualizadoEm),
      computeEffectivePlanStatus(pl),
      String((pl.anexos ?? []).length),
    ];
  });

  autoTable(doc, {
    startY: 74,
    head: [['Título', 'Origem', 'Vínculo', 'Responsável', 'Previsão', 'Atualização', 'Status', 'Anexos']],
    body,
    styles: { fontSize: 8, cellPadding: 5, textColor: [30, 43, 34] },
    headStyles: { fillColor: [75, 152, 102], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 248, 246] },
    margin: { left: 28, right: 28 },
  });

  doc.save(filename);
}
