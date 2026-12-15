import { LegalScreen } from '@/components/legal/LegalScreen';
import { LICENCES } from '@/constants/legal';

export default function LicencesScreen() {
  return <LegalScreen doc={LICENCES} />;
}
