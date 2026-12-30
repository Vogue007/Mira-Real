// Lista dos mapas de 330 m com Campo de Honra. Serve à página e ao servidor (sem tela, sem three.js).
// key: nome usado nas mensagens. layout(): caixas, relevo e física. scene(): desenho, só na página.
// entry: categoria das Arenas públicas que usa o mapa (definido pelo dono do jogo em 27/12/2026).
export const PLACES = Object.freeze([
  { key: 'vale', name: 'Vale Verde', about: 'Mata, ruínas e riacho', thumb: 'assets/honor/thumb_vale.webp', entry: 10, layout: () => import('./honor-layout.js?v=1'), scene: () => import('./honor-map.js?v=4') },
  { key: 'morro', name: 'Morro do Sol', about: 'Vielas, lajes e ladeiras', thumb: 'assets/honor/thumb_morro.webp', entry: 20, layout: () => import('./morro-layout.js?v=1'), scene: () => import('./morro-map.js?v=3') },
  { key: 'industrial', name: 'Área Industrial', about: 'Galpões, contêineres e tanques', thumb: 'assets/honor/thumb_industrial.webp', entry: 50, layout: () => import('./industrial-layout.js?v=1'), scene: () => import('./industrial-map.js?v=3') },
].map(Object.freeze));
export const placeOf = key => PLACES.find(p => p.key === key) || PLACES[0];
export const placeForEntry = entry => PLACES.find(p => p.entry === entry) || PLACES[0];
