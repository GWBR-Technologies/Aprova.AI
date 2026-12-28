/** Projeção mais recente entre as linhas; sem linhas, o instante da leitura. */
export function latestAsOf(rows: { asOf: Date }[], now: Date): string {
  return rows.reduce((latest, r) => (r.asOf > latest ? r.asOf : latest), rows[0]?.asOf ?? now).toISOString();
}
