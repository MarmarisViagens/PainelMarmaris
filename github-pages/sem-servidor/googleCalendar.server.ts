// Na versão estática o Google Agenda aparece sempre como "não conectado".
const aviso = async (): Promise<never> => {
  throw new Error("O Google Agenda ainda não funciona na versão do GitHub Pages.");
};

export const GOOGLE_CALENDAR_SCOPES: string[] = [];
export const getConnectionKeyForUser = async (): Promise<string | null> => null;
export const saveConnectionKeyForUser = aviso;
export const markReconnectRequired = aviso;
export const deleteConnectionForUser = aviso;
export const getSyncedEventId = aviso;
export const rememberSyncedEvent = aviso;
