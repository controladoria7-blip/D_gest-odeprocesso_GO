import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  XCircle,
  MinusCircle,
} from 'lucide-react';
import {
  ActionPlanStatus,
  IndicatorStatus,
  ProcessStatus,
} from '../types/bpm';

type AnyStatus = ProcessStatus | IndicatorStatus | ActionPlanStatus;

interface StatusConfig {
  text: string;
  colorClass: string;
  bgClass: string;
  icon: typeof CheckCircle2;
}

const STATUS_MAP: Record<AnyStatus, StatusConfig> = {
  Vigente: {
    text: 'Vigente',
    colorClass: 'text-[#346A47]',
    bgClass: 'bg-[#EBF4EE]',
    icon: CheckCircle2,
  },
  'Na meta': {
    text: 'Na meta',
    colorClass: 'text-[#346A47]',
    bgClass: 'bg-[#EBF4EE]',
    icon: CheckCircle2,
  },
  Concluído: {
    text: 'Concluído',
    colorClass: 'text-[#346A47]',
    bgClass: 'bg-[#EBF4EE]',
    icon: CheckCircle2,
  },
  'Em revisão': {
    text: 'Em revisão',
    colorClass: 'text-[#8C6D1F]',
    bgClass: 'bg-[#F8F3E4]',
    icon: Clock,
  },
  Atenção: {
    text: 'Atenção',
    colorClass: 'text-[#8C6D1F]',
    bgClass: 'bg-[#F8F3E4]',
    icon: AlertTriangle,
  },
  'Em andamento': {
    text: 'Em andamento',
    colorClass: 'text-[#346A47]',
    bgClass: 'bg-[#EBF4EE]',
    icon: Clock,
  },
  'Revisão vencida': {
    text: 'Revisão vencida',
    colorClass: 'text-[#B32D32]',
    bgClass: 'bg-[#FCEBEC]',
    icon: XCircle,
  },
  'Fora da meta': {
    text: 'Fora da meta',
    colorClass: 'text-[#B32D32]',
    bgClass: 'bg-[#FCEBEC]',
    icon: XCircle,
  },
  Atrasado: {
    text: 'Atrasado',
    colorClass: 'text-[#B32D32]',
    bgClass: 'bg-[#FCEBEC]',
    icon: AlertTriangle,
  },
  Rascunho: {
    text: 'Rascunho',
    colorClass: 'text-[#546064]',
    bgClass: 'bg-[#EEF1F2]',
    icon: FileEdit,
  },
  'Em validação': {
    text: 'Em validação',
    colorClass: 'text-[#8C6D1F]',
    bgClass: 'bg-[#F8F3E4]',
    icon: Clock,
  },
  Reprovado: {
    text: 'Reprovado',
    colorClass: 'text-[#B32D32]',
    bgClass: 'bg-[#FCEBEC]',
    icon: XCircle,
  },
  Pendente: {
    text: 'Pendente',
    colorClass: 'text-[#546064]',
    bgClass: 'bg-[#EEF1F2]',
    icon: MinusCircle,
  },
  'Não iniciado': {
    text: 'Não iniciado',
    colorClass: 'text-[#546064]',
    bgClass: 'bg-[#EEF1F2]',
    icon: MinusCircle,
  },
};

export function StatusText({ status, subtle = false }: { status: AnyStatus; subtle?: boolean }) {
  const cfg = STATUS_MAP[status];
  const Icon = cfg.icon;
  if (subtle) {
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${cfg.colorClass}`}>
        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{cfg.text}</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap ${cfg.bgClass} ${cfg.colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.text}</span>
    </span>
  );
}
