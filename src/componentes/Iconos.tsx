import type { ReactNode } from 'react';

interface Props {
  tam?: number;
  className?: string;
}

/** Íconos propios de SmartDelivery, en SVG en línea (24×24, trazo). Son decorativos: el texto va al lado. */
function Base({ tam = 20, className, children }: Props & { children: ReactNode }) {
  return (
    <svg
      className={className}
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const IcoFlecha = (p: Props) => <Base {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Base>;
export const IcoDerecha = (p: Props) => <Base {...p}><path d="M9 6l6 6-6 6" /></Base>;
export const IcoBuscar = (p: Props) => <Base {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></Base>;
export const IcoCarrito = (p: Props) => <Base {...p}><path d="M3 4h2.5l2 11h10l2-8H7" /><circle cx="9.5" cy="19.5" r="1.3" /><circle cx="16.5" cy="19.5" r="1.3" /></Base>;
export const IcoCorazon = (p: Props & { lleno?: boolean }) => (
  <Base {...p}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" fill={p.lleno ? 'currentColor' : 'none'} /></Base>
);
export const IcoEstrella = (p: Props) => <Base {...p}><path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z" fill="var(--destacado)" stroke="#b07a00" strokeWidth="1" strokeLinejoin="round" /></Base>;
export const IcoPin = (p: Props) => <Base {...p}><path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" /><circle cx="12" cy="11" r="2.2" /></Base>;
export const IcoReloj = (p: Props) => <Base {...p}><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></Base>;
export const IcoSol = (p: Props) => <Base {...p}><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></Base>;
export const IcoLuna = (p: Props) => <Base {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></Base>;
export const IcoPersona = (p: Props) => <Base {...p}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></Base>;
export const IcoMas = (p: Props) => <Base {...p}><path d="M12 5v14M5 12h14" /></Base>;
export const IcoMenos = (p: Props) => <Base {...p}><path d="M5 12h14" /></Base>;
export const IcoCerrar = (p: Props) => <Base {...p}><path d="M6 6l12 12M18 6L6 18" /></Base>;
export const IcoPausa = (p: Props) => <Base {...p}><path d="M9 6v12M15 6v12" /></Base>;
export const IcoPlay = (p: Props) => <Base {...p}><path d="M8 5.5v13l10-6.5z" fill="currentColor" /></Base>;
export const IcoAjustes = (p: Props) => <Base {...p}><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></Base>;
export const IcoTelefono = (p: Props) => <Base {...p}><path d="M6 4h3l1.5 4-2 1.3a11 11 0 0 0 5.2 5.2l1.3-2 4 1.5v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z" /></Base>;
export const IcoMensaje = (p: Props) => <Base {...p}><path d="M4 6h16v10H9l-4 3v-3H4z" /></Base>;
export const IcoCheck = (p: Props) => <Base {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Base>;
export const IcoDobleFlecha = (p: Props) => <Base {...p}><path d="M6 6l6 6-6 6M12 6l6 6-6 6" /></Base>;
export const IcoMapa = (p: Props) => <Base {...p}><path d="M4 6.5l5-2 6 2 5-2v13l-5 2-6-2-5 2z" /><path d="M9 4.5v13M15 6.5v13" /></Base>;
export const IcoLista = (p: Props) => <Base {...p}><path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01" /></Base>;
export const IcoAlerta = (p: Props) => <Base {...p}><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" /></Base>;
export const IcoPulso = (p: Props) => <Base {...p}><path d="M3 12h4l2-6 4 12 2-6h6" /></Base>;
export const IcoCasa = (p: Props) => <Base {...p}><path d="M4 11l8-6.5 8 6.5M6 10v9h12v-9" /></Base>;
export const IcoCubiertos = (p: Props) => <Base {...p}><path d="M7 4v7M5 4v4a2 2 0 0 0 4 0V4M7 11v9M16 20V4c-2 1.5-3 4-3 7h3" /></Base>;

/** Logo propio de SmartDelivery: moto de reparto sobre fondo naranja. */
export function Logo({ tam = 34 }: { tam?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 34 34" aria-hidden="true" focusable="false">
      <rect width="34" height="34" rx="9" fill="#EA580C" />
      <path d="M9 22l5-10h7l4 10M11 22a3 3 0 1 0 6 0M19 22a3 3 0 1 0 6 0" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Un ícono por categoría del carrusel. */
export function IcoCategoria({ nombre, tam = 26 }: { nombre: string; tam?: number }) {
  switch (nombre) {
    case 'Pizza':
      return <Base tam={tam}><path d="M4 7c5-3 11-3 16 0L12 20z" /><circle cx="10.5" cy="9.5" r=".8" fill="currentColor" /><circle cx="14" cy="11" r=".8" fill="currentColor" /><circle cx="12" cy="14" r=".8" fill="currentColor" /></Base>;
    case 'Sushi':
      return <Base tam={tam}><ellipse cx="12" cy="8" rx="6.5" ry="3" /><path d="M5.5 8v6c0 1.7 2.9 3 6.5 3s6.5-1.3 6.5-3V8" /><path d="M9 8h6" /></Base>;
    case 'Hamburguesas':
      return <Base tam={tam}><path d="M4.5 10a7.5 6 0 0 1 15 0z" /><path d="M4 13.5h16" /><path d="M5 17h14a0 0 0 0 1 0 0 3 3 0 0 1-3 2.5H8A3 3 0 0 1 5 17z" /></Base>;
    case 'Arepas':
      return <Base tam={tam}><circle cx="12" cy="12" r="7.5" /><path d="M6.5 12h11" /><path d="M9 9.5c1-.7 2-.7 3 0s2 .7 3 0" /></Base>;
    case 'Saludable':
      return <Base tam={tam}><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" /><path d="M5 19c3-4 6-6 9-8" /></Base>;
    case 'Café':
      return <Base tam={tam}><path d="M5 9h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z" /><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 4c0 1.5 1 1.5 1 3M12 4c0 1.5 1 1.5 1 3" /></Base>;
    case 'Pollo':
      return <Base tam={tam}><path d="M14.5 4.5a5 5 0 0 1 5 5c0 3-3 4.5-5 5.5l-4.5 4a2 2 0 1 1-2.8-2.8l-1-1a2 2 0 1 1 2.8-2.8L10 9c1-2 2.5-4.500 4.500-4.500z" /></Base>;
    case 'Postres':
      return <Base tam={tam}><path d="M5 12h14v7H5z" /><path d="M5 12c0-3 3-5 7-5s7 2 7 5" /><path d="M12 4v3" /></Base>;
    case 'Mercado':
      return <Base tam={tam}><path d="M4 10h16l-1.5 9h-13z" /><path d="M8 10l3-5M16 10l-3-5" /></Base>;
    case 'Mexicana':
      return <Base tam={tam}><path d="M3.5 17a8.500 8.500 0 0 1 17 0z" /><path d="M8 17c0-2 1.800-3.500 4-3.500s4 1.500 4 3.500" /></Base>;
    case 'Asiática':
      return <Base tam={tam}><path d="M4 11h16a8 8 0 0 1-16 0z" /><path d="M9 4l4 6M13 3l3 7" /></Base>;
    default: // Almuerzo
      return <Base tam={tam}><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="3.500" /></Base>;
  }
}
