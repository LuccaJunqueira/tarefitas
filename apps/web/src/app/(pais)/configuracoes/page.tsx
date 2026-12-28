import { loadParentSettings } from '@/shared/preferences/load';
import { SettingsForm } from './settings-form';

export default async function ConfiguracoesPage() {
  const data = await loadParentSettings();
  if (!data) {
    return (
      <div className="tf-settings-layout">
        <h1>Ajustes</h1>
        <p role="alert">
          Nao foi possivel carregar os ajustes agora. Entre novamente e tente de novo.
        </p>
      </div>
    );
  }

  return (
    <div className="tf-settings-layout">
      <h1 style={{ marginTop: 0 }}>Ajustes de leitura e ambiente</h1>
      <SettingsForm data={data} />
    </div>
  );
}
