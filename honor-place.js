// O mapa de 330 m em uso agora na página. Quem importa estes nomes sempre vê os do mapa escolhido por usePlace().
import { placeOf } from './honor-maps.js?v=2';
export let KEY = '', NAME = '', LAYOUT = null, TERRAIN = null, WORLD = null, BOXES = [], BUILDINGS = [], BUSHES = [], PLAZA_Y = 0;
export async function usePlace(key) {
  const p = placeOf(key); if (KEY === p.key) return p; const m = await p.layout();
  ({ TERRAIN, WORLD, BOXES, BUILDINGS, BUSHES, PLAZA_Y } = m); LAYOUT = m; NAME = p.name; KEY = p.key; return p;
}
