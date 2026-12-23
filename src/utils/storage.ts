import { ActionPlan, AppStateData, ProcessItem } from '../types/bpm';
import { createSeedData, DEMO_PROFILES, SYSTEM_USERS } from '../data/seed';
import { migrateLegacyProcessStatus, resolveActionPlanOrigin } from './rules';

const STORAGE_KEY = 'ggo_bpm_state_v1';

function normalizeProcess(raw: ProcessItem): ProcessItem {
  const revMatch = /(\d+)/.exec(raw.revisaoNumero || '');
  const fallbackVersion = revMatch ? `${Math.max(1, parseInt(revMatch[1], 10))}.0` : '1.0';
  return {
    ...raw,
    status: migrateLegacyProcessStatus(raw.status),
    versao: raw.versao || fallbackVersion,
    historicoValidacao: Array.isArray(raw.historicoValidacao) ? raw.historicoValidacao : [],
  };
}

function normalizeActionPlan(raw: ActionPlan): ActionPlan {
  const origem = resolveActionPlanOrigin(raw);
  const existingLinks = Array.isArray(raw.usuariosVinculados) ? raw.usuariosVinculados : [];
  // Legacy records created before user-link visibility existed default to the creator/responsible + admin
  const fallbackLinks =
    existingLinks.length > 0
      ? existingLinks
      : SYSTEM_USERS.filter(
          (u) =>
            u.id === 'usr-camila' ||
            u.name.toLowerCase() === (raw.responsavel || '').toLowerCase()
        ).map((u) => ({
          userId: u.id,
          name: u.name,
          email: u.email,
          area: u.area,
          papel: u.id === 'usr-camila' ? ('compartilhado' as const) : ('notificado' as const),
          adicionadoEm: raw.criadoEm || new Date().toISOString(),
        }));

  return {
    ...raw,
    titulo: raw.titulo || raw.acaoCorretiva,
    origem,
    observacoes: raw.observacoes ?? '',
    anexos: Array.isArray(raw.anexos) ? raw.anexos : [],
    usuariosVinculados: fallbackLinks,
    historicoAtualizacoes: Array.isArray(raw.historicoAtualizacoes)
      ? raw.historicoAtualizacoes
      : [
          {
            id: `hist-${raw.id}-init`,
            dataHora: raw.criadoEm || new Date().toISOString(),
            usuarioId: raw.criadoPorId || 'usr-camila',
            usuarioNome: raw.criadoPorNome || raw.responsavel || 'Sistema',
            usuarioArea: 'Escritório de Processos',
            tipo: 'criado' as const,
            descricao: 'Plano de ação registrado.',
            statusNovo: raw.situacao,
          },
        ],
  };
}

export function loadAppState(): AppStateData {
  if (typeof window === 'undefined') {
    return createSeedData();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      saveAppState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<AppStateData>;
    const seed = createSeedData();
    const matchedProfile = parsed.activeProfile
      ? DEMO_PROFILES.find((p) => p.role === parsed.activeProfile?.role) ?? seed.activeProfile
      : seed.activeProfile;
    return {
      macroprocessos: Array.isArray(parsed.macroprocessos) ? parsed.macroprocessos : seed.macroprocessos,
      processos: Array.isArray(parsed.processos)
        ? parsed.processos.map(normalizeProcess)
        : seed.processos,
      indicadores: Array.isArray(parsed.indicadores) ? parsed.indicadores : seed.indicadores,
      planosAcao: Array.isArray(parsed.planosAcao)
        ? parsed.planosAcao.map(normalizeActionPlan)
        : seed.planosAcao,
      notificacoes: Array.isArray(parsed.notificacoes) ? parsed.notificacoes : seed.notificacoes,
      settings: parsed.settings ? { ...seed.settings, ...parsed.settings } : seed.settings,
      activeProfile: parsed.activeProfile?.id ? parsed.activeProfile : matchedProfile,
    };
  } catch {
    return createSeedData();
  }
}

export function saveAppState(state: AppStateData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Não foi possível salvar os dados localmente:', err);
  }
}

export function resetAppState(): AppStateData {
  const seed = createSeedData();
  saveAppState(seed);
  return seed;
}
