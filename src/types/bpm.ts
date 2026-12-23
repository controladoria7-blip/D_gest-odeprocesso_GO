export type NavSection =
  | 'cadeia'
  | 'processos'
  | 'validacoes'
  | 'indicadores'
  | 'pop'
  | 'planos'
  | 'instrucoes'
  | 'manuais'
  | 'mapas'
  | 'relatorios'
  | 'configuracoes';

export type MacroCategory = 'gestao' | 'finalistico' | 'apoio';

export type DocumentType = 'POP' | 'Política' | 'Instrução de trabalho' | 'Manual';

export type ProcessStatus =
  | 'Vigente'
  | 'Rascunho'
  | 'Em validação'
  | 'Reprovado'
  | 'Em revisão'
  | 'Revisão vencida';

export type IndicatorDirection = 'maior' | 'menor';

export type IndicatorStatus =
  | 'Na meta'
  | 'Atenção'
  | 'Fora da meta'
  | 'Pendente';

export type IndicatorPeriodicity = 'Mensal' | 'Bimestral' | 'Trimestral' | 'Semestral';

export type ActionPlanStatus =
  | 'Não iniciado'
  | 'Em andamento'
  | 'Concluído'
  | 'Atrasado';

export type UserRole = 'admin' | 'area_manager' | 'viewer';

export interface SystemUser {
  id: string;
  name: string;
  email: string;
  area: string;
  role: UserRole;
  roleLabel: string;
  switchable?: boolean;
}

export interface ActiveProfile {
  id: string;
  role: UserRole;
  name: string;
  area: string;
  email: string;
}

export interface Macroprocess {
  id: string;
  nome: string;
  categoria: MacroCategory;
  responsavel: string;
  posicao: number;
  objetivo: string;
}

export interface AttachmentInfo {
  name: string;
  type: string;
  size: number;
  dataUrl?: string;
  uploadedAt: string;
}

export interface SwimlaneStep {
  id: string;
  lane: string;
  type: 'start' | 'task' | 'decision' | 'end';
  label: string;
  col: number;
  next?: { targetId: string; label?: string }[];
}

export type ValidationDecision = 'pendente' | 'aprovado' | 'reprovado';

export type ValidationHistoryAction =
  | 'enviado'
  | 'aprovado'
  | 'reprovado'
  | 'reenviado'
  | 'cancelado';

export interface ValidationValidatorStatus {
  userId: string;
  name: string;
  email: string;
  area: string;
  decisao: ValidationDecision;
  decididoEm?: string; // ISO datetime
  motivo?: string;
  enviadoEm: string; // ISO datetime
  reenvios: number;
}

export interface ValidationRound {
  rodada: number;
  versao: string;
  solicitanteId: string;
  solicitanteNome: string;
  solicitanteEmail: string;
  solicitanteArea: string;
  mensagem: string;
  prazoResposta: string; // YYYY-MM-DD
  enviadoEm: string; // ISO datetime
  encerradoEm?: string; // ISO datetime
  resultado?: 'aprovado' | 'reprovado' | 'cancelado';
  validadores: ValidationValidatorStatus[];
}

export interface ValidationHistoryEntry {
  id: string;
  dataHora: string; // ISO datetime
  versao: string;
  rodada: number;
  usuarioId: string;
  usuarioNome: string;
  usuarioArea: string;
  acao: ValidationHistoryAction;
  motivo?: string;
}

export interface ProcessSnapshot {
  versao: string;
  revisaoNumero: string;
  macroprocessoId: string;
  processo: string;
  subprocesso: string;
  tipoDocumento: DocumentType;
  codigo: string;
  dataElaboracao: string;
  dataRevisao: string;
  responsavel: string;
  aprovador: string;
  area: string;
  objetivo: string;
  escopo: string;
  etapasResumo: string[];
  anexoDocumento?: AttachmentInfo;
  anexoMapa?: AttachmentInfo;
  mudancasVersao?: string;
  salvoEm: string; // ISO datetime
}

export interface ProcessItem {
  id: string;
  macroprocessoId: string;
  processo: string;
  subprocesso: string;
  tipoDocumento: DocumentType;
  codigo: string;
  versao: string;
  revisaoNumero: string;
  dataElaboracao: string; // YYYY-MM-DD
  dataRevisao: string; // YYYY-MM-DD
  status: ProcessStatus;
  responsavel: string;
  aprovador: string;
  area: string;
  objetivo: string;
  escopo: string;
  etapasResumo: string[];
  anexoDocumento?: AttachmentInfo;
  anexoMapa?: AttachmentInfo;
  swimlanes: string[];
  mapaEtapas: SwimlaneStep[];
  mudancasVersao?: string;
  validacaoAtual?: ValidationRound;
  historicoValidacao: ValidationHistoryEntry[];
  versaoAnterior?: ProcessSnapshot;
  versaoVigentePublicada?: ProcessSnapshot;
}

export interface PeriodEntry {
  periodo: string; // e.g. '2026-11'
  periodoLabel: string; // e.g. 'Nov/2026'
  meta: number;
  valorAtingido: number | null;
  dataApuracao?: string; // YYYY-MM-DD
  analise?: string;
  evidencia?: AttachmentInfo;
}

export interface Indicator {
  id: string;
  nome: string;
  processoId: string;
  area: string;
  formula: string;
  unidade: string;
  meta: number;
  sentido: IndicatorDirection;
  periodicidade: IndicatorPeriodicity;
  faixaAtencaoPct: number; // default 10
  responsavelAtualizacao: string;
  areasRelacionadas: string[];
  ativo: boolean;
  historico: PeriodEntry[];
}

export interface ActionPlanResponse {
  id: string;
  autor: string;
  area: string;
  mensagem: string;
  dataHora: string; // ISO datetime
}

export interface AreaNotificationStatus {
  area: string;
  enviadoEm: string; // ISO datetime
  reenvios: number;
  respondido: boolean;
  canal: 'sistema' | 'sistema_email_simulado';
}

export type ActionPlanOrigin = 'indicador' | 'processo' | 'avulso';

export type ActionPlanUserRole = 'notificado' | 'compartilhado';

export interface ActionPlanUserLink {
  userId: string;
  name: string;
  email: string;
  area: string;
  papel: ActionPlanUserRole;
  adicionadoEm: string; // ISO datetime
}

export type ActionPlanHistoryType =
  | 'criado'
  | 'status'
  | 'atualizacao'
  | 'anexo'
  | 'compartilhamento'
  | 'resposta';

export interface ActionPlanHistoryEntry {
  id: string;
  dataHora: string; // ISO datetime
  usuarioId: string;
  usuarioNome: string;
  usuarioArea: string;
  tipo: ActionPlanHistoryType;
  descricao: string;
  statusAnterior?: ActionPlanStatus;
  statusNovo?: ActionPlanStatus;
}

export interface ActionPlan {
  id: string;
  titulo?: string;
  origem?: ActionPlanOrigin;
  indicadorId?: string;
  processoId?: string;
  periodo?: string; // e.g. '2026-11'
  periodoLabel?: string; // e.g. 'Nov/2026'
  causaProvavel: string;
  acaoCorretiva: string;
  comoSeraFeito: string;
  observacoes?: string;
  responsavel: string;
  prazo: string; // YYYY-MM-DD (previsão de conclusão)
  situacao: ActionPlanStatus;
  criadoEm: string;
  atualizadoEm: string;
  criadoPorId?: string;
  criadoPorNome?: string;
  mensagemNotificacao?: string;
  anexos?: AttachmentInfo[];
  usuariosVinculados?: ActionPlanUserLink[];
  historicoAtualizacoes?: ActionPlanHistoryEntry[];
  notificacoes: AreaNotificationStatus[];
  respostas: ActionPlanResponse[];
}

export type NotificationKind =
  | 'plano_acao'
  | 'indicador'
  | 'validacao_solicitacao'
  | 'validacao_decisao'
  | 'validacao_cancelada'
  | 'validacao_reenvio';

export interface AppNotification {
  id: string;
  titulo: string;
  mensagem: string;
  areaDestino: string;
  destinatarioId?: string;
  destinatarioNome?: string;
  tipo?: NotificationKind;
  processoId?: string;
  versao?: string;
  prazoResposta?: string;
  planoId?: string;
  indicadorId?: string;
  periodo?: string;
  dataHora: string;
  lida: boolean;
  emailSimulado: boolean;
}

export interface AppSettings {
  revisaoPadraoAnos: number;
  emailSimulacaoAtiva: boolean;
  emailRemetente: string;
  areasCadastradas: string[];
  organizacaoNome: string;
  organizacaoSubtitulo: string;
}

export interface AppStateData {
  macroprocessos: Macroprocess[];
  processos: ProcessItem[];
  indicadores: Indicator[];
  planosAcao: ActionPlan[];
  notificacoes: AppNotification[];
  settings: AppSettings;
  activeProfile: ActiveProfile;
}
