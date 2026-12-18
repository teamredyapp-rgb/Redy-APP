/**
 * Report or block another person. Used from the friends list, incoming
 * requests, the Link Up lobby and the Link Up summary.
 *
 * The report reasons live in the sheet rather than an Alert: Android shows at
 * most three Alert buttons, which would drop Cancel.
 */

import { useState } from 'react';
import { Alert } from 'react-native';

import { ListRow, Txt } from '@/components/ui';
import { CLOSE_MS, Sheet } from '@/components/ui/Sheet';
import { blockPlayer, isMissingMigration, reportPlayer, type ReportReason } from '@/lib/social';
import { space } from '@/theme';

export interface SafetyTarget { id: string; name: string }

const REASONS: { id: ReportReason; label: string }[] = [
  { id: 'abusive', label: 'Abuse or harassment' },
  { id: 'impersonation', label: 'Pretending to be someone' },
  { id: 'inappropriate_name', label: 'Inappropriate name' },
  { id: 'other', label: 'Something else' },
];

function failure(title: string, e: unknown) {
  Alert.alert(title, isMissingMigration(e)
    ? 'This isn’t available right now. Try again later.'
    : 'Check your connection and try again.');
}

export function SafetySheet({ target, onClose, onBlocked }: {
  /** The person being acted on; null keeps the sheet closed. */
  target: SafetyTarget | null;
  onClose: () => void;
  onBlocked?: (id: string) => void;
}) {
  const [reporting, setReporting] = useState(false);
  // Keeps the name on screen while the sheet animates away
  const [shown, setShown] = useState(target);
  if (target && target !== shown) { setShown(target); setReporting(false); }
  if (!shown) return null;

  /** Close first: iOS can't present an alert over a modal that is going away. */
  const afterClose = (run: () => void) => {
    onClose();
    setTimeout(run, CLOSE_MS + 40);
  };

  const report = (reason: ReportReason) => afterClose(() => {
    reportPlayer(shown.id, reason)
      .then(() => Alert.alert('Report sent', 'Thanks. We will review it. You can also block this person.'))
      .catch(e => failure("Couldn't send the report", e));
  });

  const block = () => afterClose(() => {
    Alert.alert(
      `Block ${shown.name}?`,
      'They will be removed from your friends, you won’t be matched in a Link Up, and neither of you can send the other a request.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block', style: 'destructive',
          onPress: () => {
            blockPlayer(shown.id)
              .then(() => { onBlocked?.(shown.id); Alert.alert(`${shown.name} is blocked`); })
              .catch(e => failure("Couldn't block this person", e));
          },
        },
      ],
    );
  });

  return (
    <Sheet
      visible={!!target}
      onClose={onClose}
      onBack={reporting ? () => setReporting(false) : undefined}
      title={reporting ? `Report ${shown.name}` : shown.name}
    >
      {reporting ? (
        <>
          <Txt variant="sub" tone="muted" style={{ marginBottom: space.sm }}>What is the problem?</Txt>
          {REASONS.map((r, i) => (
            <ListRow
              key={r.id}
              title={r.label}
              divider={i < REASONS.length - 1}
              onPress={() => report(r.id)}
            />
          ))}
        </>
      ) : (
        <>
          <ListRow
            icon="flag-outline"
            title="Report"
            sub="Tell us about abuse or a fake account"
            tone="danger"
            onPress={() => setReporting(true)}
          />
          <ListRow
            icon="ban-outline"
            title="Block"
            sub="Stops requests and Link Ups between you"
            tone="danger"
            divider={false}
            onPress={block}
          />
        </>
      )}
    </Sheet>
  );
}
