import { useMemo } from "react";
import { useAppDispatch } from "../store/hooks";
import { showToast } from "../store/toastSlice";

export const useToast = () => {
  const dispatch = useAppDispatch();

  return useMemo(
    () => ({
      success: (message: string) =>
        dispatch(showToast({ type: "success", message })),
      error: (message: string) =>
        dispatch(showToast({ type: "error", message })),
      info: (message: string) =>
        dispatch(showToast({ type: "info", message })),
    }),
    [dispatch],
  );
};
