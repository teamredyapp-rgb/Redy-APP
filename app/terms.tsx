import { LegalScreen } from '@/components/legal/LegalScreen';
import { TERMS } from '@/constants/legal';

export default function TermsScreen() {
  return <LegalScreen doc={TERMS} />;
}
