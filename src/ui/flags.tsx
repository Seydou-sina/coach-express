// Les drapeaux des sélections, dessinés en code (3:2). Un pays sans dessin a un drapeau neutre à ses initiales.

import type { ReactNode } from 'react';

const V = (a: string, b: string, c: string) => (
  <>
    <rect width={10} height={20} fill={a} />
    <rect x={10} width={10} height={20} fill={b} />
    <rect x={20} width={10} height={20} fill={c} />
  </>
);
const H = (a: string, b: string, c: string) => (
  <>
    <rect width={30} height={7} fill={a} />
    <rect y={6.67} width={30} height={7} fill={b} />
    <rect y={13.33} width={30} height={6.67} fill={c} />
  </>
);

const FLAGS: Record<string, ReactNode> = {
  ma: (
    <>
      <rect width={30} height={20} fill="#c1272d" />
      <polygon points="15.00,6.00 16.19,8.86 19.28,9.11 16.93,11.13 17.65,14.14 15.00,12.53 12.35,14.14 13.07,11.13 10.72,9.11 13.81,8.86" fill="none" stroke="#006233" strokeWidth={1.2} />
    </>
  ),
  dz: (
    <>
      <rect width={15} height={20} fill="#006233" />
      <rect x={15} width={15} height={20} fill="#fff" />
      <circle cx={15} cy={10} r={5} fill="#d21034" />
      <circle cx={16.500} cy={10} r={4} fill="#fff" />
      <rect x={15} y={6} width={1.500} height={8} fill="#fff" />
    </>
  ),
  ci: V('#f77f00', '#fff', '#009e60'),
  gn: V('#ce1126', '#fcd116', '#009460'),
  tn: (
    <>
      <rect width={30} height={20} fill="#e70013" />
      <circle cx={15} cy={10} r={5} fill="#fff" />
      <circle cx={15.500} cy={10} r={3.200} fill="#e70013" />
      <circle cx={16.500} cy={10} r={2.700} fill="#fff" />
    </>
  ),
  cm: (
    <>
      {V('#007a5e', '#ce1126', '#fcd116')}
      <polygon points="15.00,7.00 15.79,8.91 17.85,9.07 16.28,10.42 16.76,12.43 15.00,11.35 13.24,12.43 13.72,10.42 12.15,9.07 14.21,8.91" fill="#fcd116" />
    </>
  ),
  cd: (
    <>
      <rect width={30} height={20} fill="#007fff" />
      <path d="M0 17 25 0h5v3L5 20H0z" fill="#f7d618" />
      <path d="M0 18.500 27 0h3v1.500L3 20H0z" fill="#ce1021" />
      <polygon points="5.00,1.50 5.79,3.41 7.85,3.57 6.28,4.92 6.76,6.93 5.00,5.85 3.24,6.93 3.72,4.92 2.15,3.57 4.21,3.41" fill="#f7d618" />
    </>
  ),
  bf: (
    <>
      <rect width={30} height={10} fill="#ef2b2d" />
      <rect y={10} width={30} height={10} fill="#009e49" />
      <polygon points="15.00,6.80 15.85,8.84 18.04,9.01 16.37,10.44 16.88,12.59 15.00,11.44 13.12,12.59 13.63,10.44 11.96,9.01 14.15,8.84" fill="#fcd116" />
    </>
  ),
  cv: (
    <>
      <rect width={30} height={20} fill="#003893" />
      <rect y={10} width={30} height={4} fill="#fff" />
      <rect y={11.300} width={30} height={1.400} fill="#cf2027" />
    </>
  ),
  bj: (
    <>
      <rect width={30} height={10} fill="#fcd116" />
      <rect y={10} width={30} height={10} fill="#e8112d" />
      <rect width={12} height={20} fill="#008751" />
    </>
  ),
  ga: H('#009e60', '#fcd116', '#3a75c4'),
  cg: (
    <>
      <rect width={30} height={20} fill="#fbde4a" />
      <path d="M0 0h20L0 20z" fill="#009543" />
      <path d="M30 0v20H10z" fill="#dc241f" />
    </>
  ),
  tg: (
    <>
      <rect width={30} height={20} fill="#006a4e" />
      <rect y={4} width={30} height={4} fill="#ffce00" />
      <rect y={12} width={30} height={4} fill="#ffce00" />
      <rect width={12} height={12} fill="#d21034" />
      <polygon points="6.00,3.00 6.79,4.91 8.85,5.07 7.28,6.42 7.76,8.43 6.00,7.35 4.24,8.43 4.72,6.42 3.15,5.07 5.21,4.91" fill="#fff" />
    </>
  ),
  ht: (
    <>
      <rect width={30} height={10} fill="#00209f" />
      <rect y={10} width={30} height={10} fill="#d21034" />
      <rect x={11} y={7} width={8} height={6} fill="#fff" />
    </>
  ),
  gw: (
    <>
      <rect width={30} height={10} fill="#fcd116" />
      <rect y={10} width={30} height={10} fill="#009e49" />
      <rect width={10} height={20} fill="#ce1126" />
      <polygon points="5.00,7.00 5.79,8.91 7.85,9.07 6.28,10.42 6.76,12.43 5.00,11.35 3.24,12.43 3.72,10.42 2.15,9.07 4.21,8.91" fill="#111" />
    </>
  ),
  mr: (
    <>
      <rect width={30} height={20} fill="#00a95c" />
      <rect width={30} height={3} fill="#d01c1f" />
      <rect y={17} width={30} height={3} fill="#d01c1f" />
      <path d="M9 9a6 6 0 0 0 12 0 6.500 5 0 0 1-12 0z" fill="#ffd700" />
      <polygon points="15.00,5.50 15.53,6.77 16.90,6.88 15.86,7.78 16.18,9.12 15.00,8.40 13.82,9.12 14.14,7.78 13.10,6.88 14.47,6.77" fill="#ffd700" />
    </>
  ),
  mg: (
    <>
      <rect width={30} height={10} fill="#fc3d32" />
      <rect y={10} width={30} height={10} fill="#007e3a" />
      <rect width={10} height={20} fill="#fff" />
    </>
  ),
  km: (
    <>
      <rect width={30} height={5} fill="#ffc61e" />
      <rect y={5} width={30} height={5} fill="#fff" />
      <rect y={10} width={30} height={5} fill="#ce1126" />
      <rect y={15} width={30} height={5} fill="#3a75c4" />
      <path d="M0 0 13 10 0 20z" fill="#3d8e33" />
    </>
  ),
  fr: V('#1f4fa3', '#fff', '#e1262d'),
  it: V('#119247', '#fff', '#ce2b37'),
  be: V('#111', '#fdda24', '#ef3340'),
  ml: V('#14b53a', '#fcd116', '#ce1126'),
  sn: (
    <>
      {V('#00853f', '#fdef42', '#e31b23')}
      <path d="M15 6.500l1.050 3.200h3.350l-2.700 2 1 3.200L15 12.900l-2.700 2 1-3.200-2.700-2h3.350z" fill="#00853f" />
    </>
  ),
  de: H('#111', '#dd0000', '#ffce00'),
  nl: H('#ae1c28', '#fff', '#21468b'),
  es: (
    <>
      <rect width={30} height={20} fill="#c60b1e" />
      <rect y={5} width={30} height={10} fill="#ffc400" />
    </>
  ),
  en: (
    <>
      <rect width={30} height={20} fill="#fff" />
      <path d="M13 0h4v20h-4zM0 8h30v4H0z" fill="#ce1124" />
    </>
  ),
  jp: (
    <>
      <rect width={30} height={20} fill="#fff" />
      <circle cx={15} cy={10} r={6} fill="#bc002d" />
    </>
  ),
  tr: (
    <>
      <rect width={30} height={20} fill="#e30a17" />
      <circle cx={12} cy={10} r={5} fill="#fff" />
      <circle cx={13.300} cy={10} r={4} fill="#e30a17" />
      <circle cx={18} cy={10} r={1.600} fill="#fff" />
    </>
  ),
  pt: (
    <>
      <rect width={30} height={20} fill="#da291c" />
      <rect width={12} height={20} fill="#046a38" />
      <circle cx={12} cy={10} r={3.500} fill="#ffe900" />
    </>
  ),
  br: (
    <>
      <rect width={30} height={20} fill="#009c3b" />
      <path d="M15 2.500 27 10 15 17.500 3 10z" fill="#ffdf00" />
      <circle cx={15} cy={10} r={4} fill="#002776" />
    </>
  ),
  ar: (
    <>
      {H('#74acdf', '#fff', '#74acdf')}
      <circle cx={15} cy={10} r={2} fill="#f6b40e" />
    </>
  ),
};

export function Flag({ nation, size = 24 }: { nation: string; size?: number }) {
  return (
    <svg className="flag" viewBox="0 0 30 20" width={size} height={(size * 2) / 3} aria-hidden="true">
      {FLAGS[nation] ?? (
        <>
          <rect width={30} height={20} fill="#5b6770" />
          <text x={15} y={14} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fff">
            {nation.slice(0, 2).toUpperCase()}
          </text>
        </>
      )}
    </svg>
  );
}
