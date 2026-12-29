// The Last Box • original silent animatic. All poses are evaluated on the scene clock.
import { Film, Layer, Scene, useTime } from '@motionhub/runtime';

export const film = { width: 540, height: 960, fps: 24 };
const ink = '#201b32', paper = '#fff1c8', gold = '#ffb447', red = '#d83936';
const ease = (v: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, v)), 3);

function Clerk({ blink, look }: { blink: boolean; look: number }) {
  return <g stroke={ink} strokeWidth={7} strokeLinejoin="round">
    <path fill="#286968" d="M65 720 Q59 552 146 506 L374 488 Q452 499 481 720Z"/>
    <path fill={paper} d="M148 505 L271 650 383 493Z"/>
    <path fill={red} d="M237 550 L306 550 282 600 308 699 243 699 259 600Z"/>
    <path fill="#a34b36" d="M113 408 Q85 335 83 206 L178 257 Q270 223 360 250 L442 183 425 395 Q413 547 273 561 Q128 555 113 408Z"/>
    <path fill={gold} d="M119 321 Q151 255 259 312 Q349 241 409 300 L402 403 Q393 496 273 544 Q138 499 119 415Z"/>
    <path fill="#f77d36" d="M230 405 L307 405 266 470Z"/>
    {[188, 341].map(x => <g key={x} transform={'translate(' + x + ' 369)'}>
      <rect x="-71" y="-58" width="142" height="118" rx="25" fill={paper}/>
      {!blink && <ellipse cx={look} cy="30" rx="12" ry="20" fill={ink}/>}
      <path fill="#d87e41" d={blink ? 'M-60 -3H60V43H-60Z' : 'M-60 -31H60V12H-60Z'} stroke="none"/>
      <path d={blink ? 'M-66 43H66' : 'M-66 12H66'}/>
    </g>)}
    <path d="M257 366H272 M167 439l12 11m17 -7 8 10m139 -12 10 -9" fill="none"/>
  </g>;
}

function Counter({ shot }: { shot: 1 | 2 | 3 }) {
  const t = useTime();
  const close = shot === 2;
  const hit = ease((t - .38) / .16);
  const lift = ease((t - .85) / .45);
  const y = shot === 1 ? 663 - 108 * ease((t - 1.5) / .5)
    : close ? 555 + 181 * hit - 173 * lift : 563 + 40 * ease((t - 2) / .6);
  const extra = close ? Math.floor(ease((t - 1.6) / 1.2) * 2) : shot === 3 ? 2 + Math.floor(10 * ease(t / 1.2)) : 0;
  const zoom = close ? 2.25 : shot === 1 ? 1 + .06 * ease(t / 3) : 1;
  const eye = shot === 3 ? 23 - 48 * ease((t - 1.5) / .09) : 23;
  return <svg width="540" height="960" viewBox="0 0 540 960" style={{background:'#413c68'}}>
    <g transform={close ? 'translate(270 550) scale(2.25) translate(-335 -723)' : 'translate(270 480) scale(' + zoom + ') translate(-270 -480)'}>
      <path fill="#7773a7" d="M0 0H540L0 610Z"/>
      <g stroke={ink} strokeWidth="7" fill="#282542">
        <path d="M-10 149H560 M42 0V421 M492 0V370"/>
        <circle cx="271" cy="124" r="83" fill={paper}/>
        <path d="M271 59V124L317 127" fill="none"/>
      </g>
      <Clerk blink={shot === 3 && t > 1.8 && t < 1.93} look={eye}/>
      <g stroke={ink} strokeWidth="7" strokeLinejoin="round">
        <path fill="#bf6245" d="M-10 661H550V980H-10Z"/>
        <path fill="#80394b" stroke="none" d="M0 881L539 696V960H0Z"/>
        <path fill={paper} d="M100 691L427 678 482 936 53 945Z"/>
        <path d="M134 727H282 M126 748H223" strokeWidth="5"/>
        <rect x="323" y="706" width="64" height="54" fill="none" strokeWidth="4"/>
        {((close && hit === 1) || shot === 3) && <path d="M331 729l17 17 33 -36" fill="none" stroke={red} strokeWidth="10"/>}
        {Array.from({length: extra}, (_, i) => <rect key={i} x={330 - (i % 4) * 75} y={773 + Math.floor(i / 4) * 52} width="57" height="42" fill="none" strokeWidth="4"/>)}
        {/* Anchor the elbow to the coat as the hand comes down. */}
        <path fill="#286968" d={'M409 565 Q465 533 482 ' + (y - 10) + ' Q456 ' + (y + 7) + ' 406 ' + (y - 43) + ' L440 ' + (y - 79) + ' L425 593'}/>
        <g transform={'translate(355 ' + y + ')'}>
          <path fill={red} d="M-47 -3V-24H-17L-20 -91Q-43 -141 0 -144Q43 -141 20 -91L17 -24H47V-3Z"/>
          <path fill={ink} d="M-47 -10H47V0H-47Z"/>
          <path fill="#286968" d="M92 -99Q164 -72 112 13L44 -27 46 -82Z"/>
          <path fill={gold} d="M89 -74Q33 -117 -19 -96Q-53 -82 -24 -69Q-42 -48 -17 -44Q-14 -21 35 -33L68 -35Z"/>
          <path fill="none" strokeWidth="4" d="M-24 -69L12 -74 M-17 -44L12 -51"/>
        </g>
      </g>
    </g>
  </svg>;
}

export default function Main() {
  return <Film>
    <Scene id="s01-night-shift" duration={4}><Layer id="raise-stamp"><Counter shot={1}/></Layer></Scene>
    <Scene id="s02-last-box" duration={3}><Layer id="paperwork"><Counter shot={2}/></Layer></Scene>
    <Scene id="s03-overtime" duration={5}><Layer id="reaction"><Counter shot={3}/></Layer></Scene>
  </Film>;
}
