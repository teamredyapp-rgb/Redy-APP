/**
 * A full-screen page that slides up over a tab, with the body as its background:
 * an opened workout card, a finished workout.
 */

import type { ComponentProps, ReactNode } from 'react';
import { Modal, View } from 'react-native';

import { ArtPage } from './ArtPage';
import { IconButton } from './index';

export { type PageArt } from './ArtPage';

export function FullSheet({ visible, onClose, closeLabel = 'Close', actions, ...page }: {
  visible: boolean;
  onClose: () => void;
  closeLabel?: string;
  /** Round buttons on the right of the close button. */
  actions?: ReactNode;
} & Omit<ComponentProps<typeof ArtPage>, 'header'>) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <ArtPage
        {...page}
        header={(
          <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 4 }}>
            <IconButton icon="close" label={closeLabel} onPress={onClose} />
            <View style={{ flexDirection: 'row', gap: 8 }}>{actions}</View>
          </View>
        )}
      />
    </Modal>
  );
}
