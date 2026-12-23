import { useState, useRef, useEffect } from 'react';
import { Bell, CheckCheck, Mail, Menu, UserCircle2 } from 'lucide-react';
import { ActiveProfile, AppNotification, NavSection, UserRole } from '../types/bpm';
import { DEMO_PROFILES } from '../data/seed';
import { formatDateTimeBR } from '../utils/rules';

interface HeaderProps {
  activeSection: NavSection;
  activeProfile: ActiveProfile;
  onChangeProfile: (profile: ActiveProfile) => void;
  onOpenMobileMenu: () => void;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onOpenNotification: (n: AppNotification) => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  cadeia: 'Cadeia de valor',
  processos: 'Inventário de processos',
  validacoes: 'Minhas validações',
  indicadores: 'Indicadores de desempenho',
  pop: 'Procedimentos (POP)',
  planos: 'Planos de ação',
  instrucoes: 'Instruções de trabalho',
  manuais: 'Manuais',
  mapas: 'Mapas de processo',
  relatorios: 'Relatórios',
  configuracoes: 'Configurações',
};

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  area_manager: 'Responsável pela área',
  viewer: 'Consulta',
};

export function Header({
  activeSection,
  activeProfile,
  onChangeProfile,
  onOpenMobileMenu,
  notifications,
  onMarkAllRead,
  onOpenNotification,
}: HeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  const visibleNotifications = notifications.filter(
    (n) => !n.destinatarioId || n.destinatarioId === activeProfile.id
  );
  const unreadCount = visibleNotifications.filter((n) => !n.lida).length;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    if (notifOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [notifOpen]);

  return (
    <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#D5E4DA] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu lateral"
          className="lg:hidden p-2 rounded-lg text-[#346A47] hover:bg-[#EBF4EE] shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-[#346A47] truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-2 bg-[#F6F8F6] border border-[#D5E4DA] rounded-lg px-2.5 py-1.5">
          <UserCircle2 className="w-4 h-4 text-[#4B9866] shrink-0 hidden sm:block" aria-hidden="true" />
          <label htmlFor="profile-switcher" className="sr-only">
            Alternar perfil de demonstração
          </label>
          <select
            id="profile-switcher"
            value={activeProfile.id}
            onChange={(e) => {
              const found = DEMO_PROFILES.find((p) => p.id === e.target.value);
              if (found) onChangeProfile(found);
            }}
            className="bg-transparent text-xs sm:text-sm font-medium text-[#1E2B22] focus:outline-none max-w-[125px] sm:max-w-none truncate"
          >
            {DEMO_PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({ROLE_LABELS[p.role]})
              </option>
            ))}
          </select>
        </div>

        <div className="relative" ref={popRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label={`Notificações${unreadCount > 0 ? `, ${unreadCount} não lidas` : ''}`}
            aria-expanded={notifOpen}
            className="relative p-2 rounded-lg text-[#346A47] hover:bg-[#EBF4EE] transition-colors"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#CE4247] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-[340px] max-w-[calc(100vw-2rem)] bg-white border border-[#D5E4DA] rounded-xl shadow-xl overflow-hidden z-40">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#E3ECE6] bg-[#FAFBF9]">
                <span className="text-sm font-bold text-[#346A47]">Notificações</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#4B9866] hover:text-[#346A47]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Marcar lidas
                  </button>
                )}
              </div>

              <div className="px-4 py-1.5 bg-[#F8F3E4] border-b border-[#EEDFA9] text-[11px] text-[#6B5315] flex items-center gap-1.5">
                <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>E-mail em modo simulação (sem SMTP configurado)</span>
              </div>

              <div className="max-h-[340px] overflow-y-auto divide-y divide-[#EEF3F0]">
                {visibleNotifications.length === 0 ? (
                  <p className="p-4 text-xs text-[#6B7E72] text-center">
                    Nenhuma notificação para {activeProfile.name}.
                  </p>
                ) : (
                  visibleNotifications.slice(0, 15).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onOpenNotification(n);
                        setNotifOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3 hover:bg-[#F4F8F5] transition-colors ${
                        !n.lida ? 'bg-[#F8FBF9]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={`text-xs font-semibold leading-snug ${!n.lida ? 'text-[#1E2B22]' : 'text-[#526458]'}`}>
                          {n.titulo}
                        </span>
                        {!n.lida && (
                          <span className="text-[10px] font-bold text-[#CE4247] shrink-0">Nova</span>
                        )}
                      </div>
                      <p className="text-xs text-[#5F7366] mt-1 line-clamp-2">{n.mensagem}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-[11px] text-[#7A8C80]">
                        <span>{n.destinatarioNome ?? n.areaDestino}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTimeBR(n.dataHora)}</span>
                        {n.emailSimulado && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-[#8C6D1F]">
                              <Mail className="w-3 h-3" aria-hidden="true" />
                              E-mail simulado
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
