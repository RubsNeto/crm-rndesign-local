import { useMediaQuery } from "./useMediaQuery";
import { createContext, useContext } from "react";

/** Documentation can reduce motion locally; it never overrides a system preference to reduce. */
export const ReducedMotionPreviewContext = createContext(false);
export const useReducedMotionPreference = () => {
  const system = useMediaQuery("(prefers-reduced-motion: reduce)", true);
  return useContext(ReducedMotionPreviewContext) || system;
};
