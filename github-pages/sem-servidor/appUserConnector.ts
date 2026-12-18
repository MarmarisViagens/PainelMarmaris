// Conector do Google pelo Lovable: depende de servidor, fica desligado na versão estática.
const aviso = async (): Promise<never> => {
  throw new Error("O Google Agenda ainda não funciona na versão do GitHub Pages.");
};

export const authorizeAppUserOAuth = aviso;
export const callAsAppUser = aviso;
export const appUserReconnectRequired = aviso;
export const disconnectAppUser = aviso;
export const exchangeAppUserOAuthCode = aviso;
