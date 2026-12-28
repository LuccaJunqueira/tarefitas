import { loadChildSettings } from '@/shared/preferences/load';
import { ChildSettingsForm } from './child-settings-form';

export default async function MeusAjustesPage() {
  const data = await loadChildSettings();
  if (!data) {
    return (
      <div data-audience="child">
        <h1>Meus ajustes</h1>
        <p role="alert">Nao foi possivel carregar os ajustes agora. Tente de novo.</p>
      </div>
    );
  }
  return <ChildSettingsForm data={data} />;
}
