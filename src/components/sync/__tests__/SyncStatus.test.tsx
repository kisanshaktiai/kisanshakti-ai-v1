import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const getSyncMetadata = vi.fn();
vi.mock('@/services/localDB', () => ({ localDB: { getSyncMetadata: () => getSyncMetadata() } }));
vi.mock('@/services/syncService', () => ({ syncService: { performSync: vi.fn() } }));
vi.mock('@/hooks/useOfflineStatus', () => ({ useOfflineStatus: () => true }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

import { SyncStatus } from '../SyncStatus';

describe('SyncStatus', () => {
  // A sign-out clears the sync record; the next farmer on the same open app opened
  // the profile page and got an error screen (2026-12-04).
  it('keeps showing when there is no sync record', async () => {
    getSyncMetadata.mockResolvedValue(undefined);
    render(<SyncStatus />);
    await waitFor(() => expect(getSyncMetadata).toHaveBeenCalled());
    expect(await screen.findByText('sync.never_synced')).toBeTruthy();
  });

  it('shows the pending count from the record', async () => {
    getSyncMetadata.mockResolvedValue({ lastSyncTime: null, pendingChanges: 3, syncInProgress: false });
    render(<SyncStatus />);
    expect(await screen.findByText(/3 sync\.pending/)).toBeTruthy();
  });
});
