import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbortError } from '../utils/api';

export function useAbortableAction() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const run = useCallback(
    async <T>(
      task: (signal: AbortSignal) => Promise<T>,
      fallbackErrorMessage: string
    ): Promise<T | undefined> => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const result = await task(controller.signal);
        if (controller.signal.aborted || !isMountedRef.current) {
          return undefined;
        }
        return result;
      } catch (err) {
        if (isAbortError(err) || !isMountedRef.current) {
          return undefined;
        }
        setError(err instanceof Error ? err.message : fallbackErrorMessage);
        return undefined;
      } finally {
        if (isMountedRef.current && abortControllerRef.current === controller) {
          setLoading(false);
        }
      }
    },
    []
  );

  const abort = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (isMountedRef.current) {
      setLoading(false);
    }
  }, []);

  return {
    loading,
    error,
    setError,
    run,
    abort,
  };
}
