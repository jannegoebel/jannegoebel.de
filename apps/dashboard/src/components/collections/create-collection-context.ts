import { createContext, useContext } from "react";

export const CreateCollection = createContext<() => void>(() => {});

/** Opens "Create collection", from wherever the button is. */
export const useCreateCollection = () => useContext(CreateCollection);
