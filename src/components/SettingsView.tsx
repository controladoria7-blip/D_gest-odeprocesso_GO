import { useState } from 'react';
import { Mail, Plus, RotateCcw, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { ActiveProfile, AppSettings } from '../types/bpm';
import { permissionsForProfile } from '../utils/rules';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsViewProps {
  settings: AppSettings;
  activeProfile: ActiveProfile;
  onSaveSettings: (settings: AppSettings) => void;
  onResetDemoData: () => void;
  onNotify: (msg: string) => void;
}

export function SettingsView({
  settings,
  activeProfile,
  onSaveSettings,
  onResetDemoData,
  onNotify,
}: SettingsViewProps) {
  const perms = permissionsForProfile(activeProfile);
  const [revisaoAnos, setRevisaoAnos] = useState(settings.revisaoPadraoAnos);
  const [emailSimulacao, setEmailSimulacao] = useState(settings.emailSimulacaoAtiva);
  const [emailRemetente, setEmailRemetente] = useState(settings.emailRemetente);
  const [areas, setAreas] = useState<string[]>(settings.areasCadastradas);
  const [newArea, setNewArea] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = () => {
    onSaveSettings({
      ...settings,
      revisaoPadraoAnos: Math.max(1, Math.min(10, Number(revisaoAnos) || 2)),
      emailSimulacaoAtiva: emailSimulacao,
      emailRemetente: emailRemetente.trim() || 'processos@ggoliveira.com.br',
      areasCadastradas: areas,
    });
    onNotify('Configurações salvas com sucesso.');
  };

  const handleAddArea = () => {
    const trimmed = newArea.trim();
    if (!trimmed) return;
    if (areas.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      onNotify('Esta área já está cadastrada.');
      return;
    }
    setAreas((prev) => [...prev, trimmed]);
    setNewArea('');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Review & Email Settings */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-base font-bold text-[#346A47]">Parâmetros gerais</h2>
          <p className="text-xs text-[#5F7366] mt-0.5">
            Ajuste o prazo padrão de revisão de documentos e o comportamento de notificações por e-mail.
          </p>
        </div>

        {!perms.canEditSettings && (
          <div className="p-3 rounded-lg bg-[#F8F3E4] border border-[#E7DAB2] text-xs text-[#8C6D1F]">
            Somente o perfil <strong>Administrador (Escritório de Processos)</strong> pode alterar as configurações do sistema.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cfg-rev" className="block text-xs font-semibold text-[#346A47] mb-1">
              Prazo padrão de revisão (anos)
            </label>
            <input
              id="cfg-rev"
              type="number"
              min={1}
              max={10}
              disabled={!perms.canEditSettings}
              value={revisaoAnos}
              onChange={(e) => setRevisaoAnos(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg tabular-nums disabled:bg-[#F3F6F4]"
            />
            <p className="text-[11px] text-[#6B7E72] mt-1">
              Aplicado automaticamente ao cadastrar novos processos e documentos.
            </p>
          </div>

          <div>
            <label htmlFor="cfg-mail" className="block text-xs font-semibold text-[#346A47] mb-1">
              E-mail remetente (notificações)
            </label>
            <input
              id="cfg-mail"
              type="email"
              disabled={!perms.canEditSettings}
              value={emailRemetente}
              onChange={(e) => setEmailRemetente(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
            />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#FAF6E9] border border-[#EADBB0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Mail className="w-5 h-5 text-[#C2A24E] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-xs font-bold text-[#6E5412]">
                Envio de e-mail simulado (sem servidor SMTP conectado)
              </div>
              <p className="text-xs text-[#7D6423] mt-0.5 leading-relaxed">
                As notificações de planos de ação são gravadas e exibidas em tempo real no sino do sistema. Como não há serviço de e-mail configurado neste ambiente, os disparos de e-mail são simulados e sinalizados visualmente.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#6E5412] shrink-0 cursor-pointer">
            <input
              type="checkbox"
              disabled={!perms.canEditSettings}
              checked={emailSimulacao}
              onChange={(e) => setEmailSimulacao(e.target.checked)}
              className="accent-[#346A47]"
            />
            Exibir aviso de simulação
          </label>
        </div>

        {/* Areas Management */}
        <div className="pt-2 border-t border-[#E3ECE6] space-y-3">
          <h3 className="text-sm font-bold text-[#346A47]">Áreas cadastradas</h3>
          <div className="flex gap-2">
            <input
              type="text"
              disabled={!perms.canEditSettings}
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddArea();
              }}
              placeholder="Adicionar nova área (ex.: Jurídico)"
              className="flex-1 px-3 py-2 text-sm border border-[#D5E4DA] rounded-lg disabled:bg-[#F3F6F4]"
            />
            <button
              type="button"
              disabled={!perms.canEditSettings}
              onClick={handleAddArea}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#4B9866] rounded-lg hover:bg-[#3A7D52] disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Adicionar
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {areas.map((a) => (
              <span
                key={a}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F6F8F6] border border-[#DCE8E0] text-xs font-medium text-[#2E3F34]"
              >
                {a}
                {perms.canEditSettings && (
                  <button
                    type="button"
                    onClick={() => setAreas((prev) => prev.filter((item) => item !== a))}
                    aria-label={`Remover área ${a}`}
                    className="text-[#8C979B] hover:text-[#CE4247]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>

        {perms.canEditSettings && (
          <div className="flex justify-end pt-2 border-t border-[#E3ECE6]">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
            >
              <Save className="w-4 h-4" />
              Salvar configurações
            </button>
          </div>
        )}
      </div>

      {/* RBAC Overview */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#4B9866]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#346A47]">Perfis de acesso</h2>
        </div>
        <p className="text-xs text-[#5F7366]">
          Use o seletor no cabeçalho superior para alternar entre os perfis de demonstração e validar as permissões em tempo real.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[520px]">
            <thead>
              <tr className="border-b border-[#E3ECE6] text-[#5F7366]">
                <th className="py-2 pr-4 font-semibold">Perfil</th>
                <th className="py-2 px-3 font-semibold">Cadeia e Inventário</th>
                <th className="py-2 px-3 font-semibold">Indicadores e Planos</th>
                <th className="py-2 pl-3 font-semibold">Exportações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3EF]">
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-[#1E2B22]">Administrador (Escritório de Processos)</td>
                <td className="py-2.5 px-3 text-[#346A47]">Criar, editar e excluir</td>
                <td className="py-2.5 px-3 text-[#346A47]">Acesso total</td>
                <td className="py-2.5 pl-3 text-[#346A47]">Sim</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-[#1E2B22]">Responsável pela área</td>
                <td className="py-2.5 px-3 text-[#5F7366]">Apenas consulta</td>
                <td className="py-2.5 px-3 text-[#8C6D1F]">Atualiza, cria planos e responde sua área</td>
                <td className="py-2.5 pl-3 text-[#346A47]">Sim</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-[#1E2B22]">Consulta</td>
                <td className="py-2.5 px-3 text-[#5F7366]">Apenas consulta</td>
                <td className="py-2.5 px-3 text-[#5F7366]">Apenas consulta</td>
                <td className="py-2.5 pl-3 text-[#346A47]">Sim</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Reset Demo Data */}
      <div className="bg-white border border-[#D5E4DA] rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#346A47]">Restaurar dados de demonstração</h3>
          <p className="text-xs text-[#6B7E72]">
            Recarrega os macroprocessos, processos, indicadores e o plano de exemplo originais do Grupo Geraldo Oliveira.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#CE4247] bg-white border border-[#F1CFD1] rounded-lg hover:bg-[#FCEBEC]"
        >
          <RotateCcw className="w-4 h-4" />
          Restaurar exemplo
        </button>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Restaurar dados de exemplo"
        description="Isso substituirá os dados salvos localmente neste navegador pelos dados iniciais de demonstração. Deseja continuar?"
        confirmLabel="Restaurar dados"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          onResetDemoData();
          setConfirmReset(false);
          onNotify('Dados de demonstração restaurados.');
        }}
      />
    </div>
  );
}
