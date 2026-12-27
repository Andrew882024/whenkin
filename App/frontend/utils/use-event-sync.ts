/** Loads an event and refreshes visible pages. */
import { useEffect } from 'react';
import { ApiError } from '../api/client';
import type { MeetingEvent } from './types';

const EVENT_REFRESH_INTERVAL_MS = 10_000;

/** Event data and editor callbacks needed for loading and refreshing. */
type EventSyncOptions = {
  hasEvent: boolean;
  load: () => Promise<MeetingEvent>;
  applyEvent: (event: MeetingEvent) => void;
  markMissing: () => void;
  setError: (message: string) => void;
};

/**
 * React Hook that loads an event and refreshes visible pages or returning tabs.
 * Temporary background refresh errors keep the last data; an event that no longer exists
 * switches the editor to its unavailable state. Cleanup ignores late initial loads
 * and removes timers and listeners without aborting an already-sent request.
 * @param applyEvent - Merge fresh data while preserving the editor's local draft.
 */
export function useEventSync({
  hasEvent,
  load,
  applyEvent,
  markMissing,
  setError,
}: EventSyncOptions) {
  /**
   * Load the requested event and ignore responses arriving after the
   * effect is cleaned up.
   */
  useEffect(() => {
    // A reply may arrive after navigation; ignore it once this effect is cleaned up.
    let alive = true;
    // Load this event and distinguish a missing event from temporary failures.
    (async () => {
      try {
        const result = await load();
        if (!alive) {
          return;
        }
        applyEvent(result);
      } catch (e) {
        if (alive) {
          if (e instanceof ApiError && e.status === 404) {
            markMissing();
          }
          setError(e instanceof Error ? e.message : 'Could not load this event.');
        }
      }
    })();
    // Ignore a late initial-load response after leaving this event.
    return () => {
      alive = false;
    };
  }, [load, applyEvent, markMissing]);
  /**
   * Refresh visible event pages on a timer and when the user returns to
   * them.
   */
  useEffect(() => {
    if (!hasEvent) {
      return;
    }

    /** Close an event that no longer exists; transient refresh failures wait for a retry. */
    const refreshError = (error: unknown) => {
      if (error instanceof ApiError && error.status === 404) {
        markMissing();
      }
    };

    /** Refresh on the timer or returning focus/visibility, skipping hidden pages. */
    const refresh = () => {
      if (document.visibilityState === 'visible') {
        load().then(applyEvent).catch(refreshError);
      }
    };

    const timer = setInterval(refresh, EVENT_REFRESH_INTERVAL_MS);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    // Stop polling and remove focus/visibility listeners when synchronization stops.
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [hasEvent, load, applyEvent, markMissing]);
}
