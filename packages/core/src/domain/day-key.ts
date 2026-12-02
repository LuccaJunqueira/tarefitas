/**
 * Calcula a chave do dia (AAAA-MM-DD) em um fuso horario explicito.
 *
 * O fuso nunca vem do ambiente: quem chama decide. Assim o resultado e o mesmo
 * rodando no Windows, no CI ou no servidor, independente de `TZ`.
 *
 * @throws {RangeError} se `timeZone` nao for um fuso IANA valido.
 */
export function dayKey(date: Date, timeZone: string): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Data invalida.');
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return formatter.format(date);
}
