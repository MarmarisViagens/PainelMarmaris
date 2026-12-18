// Não existe requisição de servidor na versão estática.
export function getRequest(): never {
  throw new Error("Esta função ainda não funciona na versão do GitHub Pages.");
}
