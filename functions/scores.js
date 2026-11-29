import {games} from './catalog.js';
export const zeroScores=members=>Object.fromEntries(members.map(uid=>[uid,{wins:0,draws:0,...Object.fromEntries(games.map(game=>[game.id,0]))}]));
