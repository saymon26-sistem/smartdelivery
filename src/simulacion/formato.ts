/** Hora del día (segundos desde las 00:00) como HH:MM. */
export function formatoHora(t: number): string {
  const m = Math.floor(t / 60);
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Pesos colombianos con punto de miles: 14500 → "$14.500". */
export function formatoCOP(n: number): string {
  const signo = n < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/** Metros como kilómetros con coma decimal: 2140 → "2,1 km". */
export function formatoKm(metros: number): string {
  return `${(metros / 1000).toFixed(1).replace('.', ',')} km`;
}

/** Minutos para un ETA: nunca menos de 1. */
export function minutosEta(segundos: number): number {
  return Math.max(1, Math.ceil(segundos / 60));
}

/** Miles con punto: 1240 → "1.240". */
export function formatoMiles(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Calificación con coma decimal: 4.7 → "4,7". */
export function formatoCalificacion(n: number): string {
  return n.toFixed(1).replace('.', ',');
}
