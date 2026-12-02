import { useEffect, useState } from 'react';
import { isAbort } from '@/lib/http';
import { getProvider } from '@/providers/registry';
import type { SourceId, SubjectResult } from '@/providers/types';

/**
 * The members of a group subject, from its provider's `groupMembers`, fetched
 * when the component showing them mounts — on first open, not for every group
 * on screen.
 *
 * `members` is null while loading; a source with no notion of members answers
 * an empty list. A superseded request is aborted on unmount or a new handle.
 */
export function useGroupMembers(
  source: SourceId,
  handle: string,
): { members: SubjectResult[] | null; failed: boolean } {
  const provider = getProvider(source);
  const [members, setMembers] = useState<SubjectResult[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!provider.groupMembers) {
      setMembers([]);
      return;
    }
    const controller = new AbortController();
    setMembers(null);
    setFailed(false);
    provider
      .groupMembers(handle, controller.signal)
      .then((list) => setMembers(list ?? []))
      .catch((err) => {
        if (!isAbort(err)) setFailed(true);
      });
    return () => controller.abort();
  }, [provider, handle]);

  return { members, failed };
}
