/**
 * O endereço com `?demo` abre o app com dados fictícios. Ele usa outro banco e
 * nunca fala com o backup, para não encostar nos dados de quem já usa o app.
 */
export const emDemonstracao = new URLSearchParams(globalThis.location?.search).has('demo')
