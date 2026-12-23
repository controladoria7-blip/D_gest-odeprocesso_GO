import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  FileBarChart2,
  FileCheck2,
  FolderKanban,
  GitBranch,
  ListChecks,
  Network,
  ScrollText,
  Settings,
  X,
} from 'lucide-react';
import { NavSection } from '../types/bpm';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  overdueCount: number;
  outOfTargetCount: number;
  pendingValidationsCount: number;
  overdueActionPlansCount: number;
}

const MENU_ITEMS: { id: NavSection; label: string; icon: typeof Network }[] = [
  { id: 'cadeia', label: 'Cadeia de valor', icon: Network },
  { id: 'processos', label: 'Processos', icon: FolderKanban },
  { id: 'validacoes', label: 'Minhas validações', icon: ClipboardCheck },
  { id: 'indicadores', label: 'Indicadores', icon: BarChart3 },
  { id: 'pop', label: 'Procedimentos (POP)', icon: FileCheck2 },
  { id: 'planos', label: 'Planos de ação', icon: ListChecks },
  { id: 'instrucoes', label: 'Instruções de trabalho', icon: ClipboardList },
  { id: 'manuais', label: 'Manuais', icon: BookOpen },
  { id: 'mapas', label: 'Mapas de processo', icon: GitBranch },
  { id: 'relatorios', label: 'Relatórios', icon: FileBarChart2 },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
];

export function Sidebar({
  activeSection,
  onSelect,
  mobileOpen,
  onCloseMobile,
  overdueCount,
  outOfTargetCount,
  pendingValidationsCount,
  overdueActionPlansCount,
}: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#D5E4DA]">
      <div className="relative flex items-center justify-center px-4 py-3.5 border-b border-[#E3ECE6] shrink-0">
        <BrandLogo variant="full" className="w-full" />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu"
          className="lg:hidden absolute right-3 top-3 p-1.5 rounded-lg text-[#5F7366] hover:bg-[#EBF4EE]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Menu principal">
        {MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const countHint =
            item.id === 'processos' && overdueCount > 0
              ? overdueCount
              : item.id === 'validacoes' && pendingValidationsCount > 0
              ? pendingValidationsCount
              : item.id === 'indicadores' && outOfTargetCount > 0
              ? outOfTargetCount
              : item.id === 'planos' && overdueActionPlansCount > 0
              ? overdueActionPlansCount
              : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                isActive
                  ? 'bg-[#CE4247] text-white shadow-sm'
                  : 'text-[#2D3E33] hover:bg-[#EBF4EE] hover:text-[#346A47]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#4B9866]'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>
              {countHint > 0 && (
                <span
                  className={`text-xs font-semibold tabular-nums shrink-0 ${
                    isActive ? 'text-white/95' : 'text-[#CE4247]'
                  }`}
                  title={
                    item.id === 'processos'
                      ? `${countHint} com revisão vencida`
                      : item.id === 'validacoes'
                      ? `${countHint} validação(ões) pendente(s)`
                      : item.id === 'planos'
                      ? `${countHint} plano(s) de ação atrasado(s)`
                      : `${countHint} fora da meta`
                  }
                >
                  {countHint}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-[#E3ECE6] text-xs text-[#6B7E72] shrink-0">
        <div className="flex items-center gap-1.5 font-medium text-[#346A47]">
          <ScrollText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Dados salvos localmente</span>
        </div>
        <p className="mt-0.5 text-[11px] leading-snug text-[#788A7E]">
          Alterações persistem neste navegador entre sessões.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[256px] shrink-0 h-screen sticky top-0 z-30">
        {navContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navegação lateral"
        >
          <div
            className="fixed inset-0 bg-[#122017]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
