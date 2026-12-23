import { createFileRoute } from "@tanstack/react-router";

// Aceita também as URLs profundas. O App ocupa toda a raiz do documento.
export const Route = createFileRoute("/$")({ ssr: false });
