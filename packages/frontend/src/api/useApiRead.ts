import { useCallback, useEffect, useRef, useState } from "react";

export type ApiReadResult<T> = {
  data?: T;
  error?: unknown;
  request?: Request;
  response?: Response;
};

export type ApiReadState<T> =
  | { status: "loading"; data: undefined }
  | { status: "error"; data: undefined }
  | { status: "success"; data: T };

export function useApiRead<T>(load: () => Promise<ApiReadResult<T>>) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ApiReadState<T>>({
    status: "loading",
    data: undefined,
  });
  const loadRef = useRef(load);

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let active = true;
    setState({ status: "loading", data: undefined });
    void loadRef.current().then(
      (result) => {
        if (!active) {
          return;
        }
        if (result.error === undefined && result.data !== undefined) {
          setState({ status: "success", data: result.data });
        } else {
          setState({ status: "error", data: undefined });
        }
      },
      () => {
        if (active) {
          setState({ status: "error", data: undefined });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { ...state, retry };
}
