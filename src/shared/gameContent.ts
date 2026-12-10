import type { ExecutivePower } from './types.ts';

export const STRATEGIC_TIPS: string[] = [
  'Recuerda que todos deben decir que son liberales. Puesto que el equipo Liberal tiene una mayoría en los votos, sería fácil bloquear a cualquiera que se revelara como fascista.',
  'Conforme se promulgan políticas Fascistas el gobierno adquiere más poder y el presidente obtiene poderes especiales que pueden ayudar a controlar o desequilibrar la partida.',
  'Presta atención a la conducta y comunicación no verbal de los demás jugadores; esta información puede darte pistas de sus intenciones y su afiliación partidaria.',
  'Ralentiza el juego y discute cada decisión. Los liberales quieren que el juego sea pausado y analizan cada voto; los fascistas suelen querer que el grupo tome decisiones apresuradas.',
  'Aunque los liberales tienen mayoría, necesitan establecer lazos de confianza y usar su voto para evitar que los fascistas accedan a poderes presidenciales.',
  'Pon mucha atención a la posición de los jugadores en el orden de turnos y quién será el próximo presidente; evita quedar forzado a votar por un candidato sospechoso.',
  'Después de que la tercera política fascista se ha promulgado, los fascistas pueden ganar inmediatamente eligiendo a Hitler como canciller. Vigila cada nominación.',
  'Si sospechas de un gobierno, recuerda observar el Marcador de Elecciones: tras tres votaciones rechazadas consecutivas, la primera carta del mazo se promulga sin debate.',
];

export const POWER_DETAILS: Record<
  ExecutivePower,
  { title: string; subtitle: string; description: string }
> = {
  POLICY_PEEK: {
    title: 'Ojeada de Políticas',
    subtitle: 'Poder Ejecutivo',
    description:
      'El Presidente examina en secreto las próximas 3 cartas del mazo de leyes sin alterar su orden.',
  },
  INVESTIGATE: {
    title: 'Investigación de Lealtad',
    subtitle: 'Poder Ejecutivo',
    description:
      'El Presidente investiga la afiliación partidaria (Liberal o Fascista) de un jugador que no haya sido investigado antes.',
  },
  SPECIAL_ELECTION: {
    title: 'Elecciones Extraordinarias',
    subtitle: 'Poder Ejecutivo',
    description:
      'El Presidente elige a cualquier otro jugador vivo para ser el próximo candidato presidencial. Después, el turno regresa al orden original.',
  },
  EXECUTION: {
    title: 'Ejecución',
    subtitle: 'Poder Ejecutivo',
    description:
      'El Presidente ejecuta formalmente a un jugador. Si es Hitler, ganan los Liberales; si no, su rol permanece secreto y no puede hablar ni votar.',
  },
};

export const ROLE_DISTRIBUTIONS: Record<
  number,
  { liberals: number; fascists: number; hitler: number }
> = {
  5: { liberals: 3, fascists: 1, hitler: 1 },
  6: { liberals: 4, fascists: 1, hitler: 1 },
  7: { liberals: 4, fascists: 2, hitler: 1 },
  8: { liberals: 5, fascists: 2, hitler: 1 },
  9: { liberals: 5, fascists: 3, hitler: 1 },
  10: { liberals: 6, fascists: 3, hitler: 1 },
};

export const RULES_SECTIONS = [
  {
    title: 'Objetivo del juego',
    items: [
      'Liberales ganan si promulgan 5 Leyes Liberales o si ejecutan a Hitler.',
      'Fascistas ganan si promulgan 6 Leyes Fascistas o si Hitler es elegido Canciller tras haberse promulgado al menos 3 Leyes Fascistas.',
      'Solo los Fascistas saben quién es Hitler. En partidas de 5–6 jugadores, Hitler también conoce a su compañero fascista; en partidas de 7–10 jugadores, Hitler desconoce quiénes son los fascistas.',
    ],
  },
  {
    title: '1. Elección de Gobierno',
    items: [
      'El candidato a Presidente nomina a un Canciller elegible.',
      'No pueden ser Canciller el último Canciller ni el último Presidente que formaron gobierno (en mesas de 5 jugadores vivos, solo el último Canciller es inelegible).',
      'Todos los jugadores vivos votan en secreto (Ja! o Nein) y pueden cambiar su voto mientras falten votos por emitir.',
      'Con empate o mayoría Nein, la elección falla y avanza el Marcador de Elecciones. Al llegar a 3 rechazos seguidos, se promulga la primera carta del mazo (ignorando poderes) y todos vuelven a ser elegibles.',
    ],
  },
  {
    title: '2. Sesión Legislativa (En Silencio)',
    items: [
      'El Presidente y el Canciller deben guardar absoluto silencio hasta que se promulgue la ley.',
      'El Presidente toma 3 cartas del mazo, descarta 1 en secreto y pasa 2 al Canciller.',
      'El Canciller elige 1 carta para promulgar y descarta la otra. Si quedan menos de 3 cartas en el mazo al terminar, se baraja automáticamente con el descarte.',
    ],
  },
  {
    title: '3. Poderes Presidenciales y Veto',
    items: [
      'Ojeada de Políticas, Investigación de Lealtad, Elecciones Extraordinarias y Ejecución son de un solo uso al promulgarse la ley fascista correspondiente.',
      'Investigación de Lealtad solo revela la afiliación del partido (Liberal o Fascista), nunca si un jugador es Hitler.',
      'Poder de Veto: se desbloquea permanentemente tras la 5.ª Ley Fascista. El Canciller puede proponer vetar sus 2 cartas; si el Presidente acepta, ambas se descartan y el Marcador de Elecciones avanza 1.',
    ],
  },
];
