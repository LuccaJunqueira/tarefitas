import { familyTimeZone } from '@/shared/family-time-zone';
import { FamilyPanel } from './family-panel';

export default async function PainelPage() {
  return <FamilyPanel familyTimeZone={await familyTimeZone()} />;
}
