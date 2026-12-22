/**
 * Limpa o texto de uma mensagem: normaliza, junta espaços e retira caracteres de controlo, invisíveis
 * e de inversão de escrita (usados para disfarçar texto), e o excesso de acentos sobrepostos.
 * Não trata HTML: as mensagens são sempre mostradas como texto, nunca interpretadas.
 */
export function sanitizeChat(input: string): string {
  return input
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    // Mantém U+200D, que une emojis compostos.
    .replace(/(?!\u200D)[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Cn}]/gu, '')
    .replace(/(\p{Mn}{2})\p{Mn}+/gu, '$1')
    .replace(/^[\s\u200D]+|[\s\u200D]+$/gu, '')
    .replace(/ {2,}/g, ' ');
}
