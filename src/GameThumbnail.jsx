import React from 'react';
export function GameThumbnail({game}){const art={wordguess:'ABC',twenty:'?',rps:'✊',scramble:'Aa',dots:'⠿',darts:'◎',pool:'8',archery:'➶',hunt:'ABC'};return <div className={`extra-thumbnail ${game}`} aria-hidden="true"><span>{art[game]}</span>{game==='hunt'&&<small>FIND YOUR NEXT WORD</small>}</div>;}
