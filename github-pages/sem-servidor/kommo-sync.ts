// A sincronização do Kommo só existe no servidor. Aqui o endereço fica vazio.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/kommo-sync")({});
