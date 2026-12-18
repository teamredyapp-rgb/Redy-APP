import { LegalScreen } from '@/components/legal/LegalScreen';
import { PRIVACY } from '@/constants/legal';

export default function PrivacyScreen() {
  return <LegalScreen doc={PRIVACY} />;
}
