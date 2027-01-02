// Builds a fish: a shaped body with painted skin, fins with rays, glassy eyes. Nose at +x, one unit long.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, noise, fbm, merge } from './util.mjs';
// top / bot / wide: half-heights along the body from nose (0) to tail root (1).
// fins: dorsal = list of [from, to, height, shape]  shape: spiny | soft | low;  tail: fork | round | wide
const LOOK = {
  bluegill:{ top:[.02,.1,.175,.205,.195,.15,.085,.045], bot:[.02,.09,.16,.19,.17,.11,.06,.042], wide:[.015,.05,.068,.07,.06,.042,.024,.014], dorsal:[[.3,.62,.085,'spiny'],[.6,.86,.12,'soft']], anal:[.62,.86,.1], tail:['fork',.17,.19,.22], pec:[.15,.055], eye:[.115,.055,.03],
    back:'#3d5230', side:'#8f9a4e', belly:'#e8a040', fin:'#55603a', draw:'bars', bar:'rgba(38,56,52,.42)', bars:7, cheek:'#4a7fae', spot:'ear' },
  perch:{ top:[.018,.07,.12,.145,.135,.1,.06,.035], bot:[.018,.065,.1,.115,.1,.075,.045,.032], wide:[.014,.045,.06,.064,.055,.04,.024,.013], dorsal:[[.27,.56,.1,'spiny'],[.6,.8,.085,'soft']], anal:[.64,.79,.07], tail:['fork',.16,.14,.28], pec:[.13,.03], eye:[.095,.035,.022],
    back:'#4c5a24', side:'#d8b23a', belly:'#f4ecd0', fin:'#d9722b', dfin:'#7c7640', draw:'bars', bar:'rgba(44,58,26,.82)', bars:7, taper:true },
  trout:{ top:[.015,.055,.09,.108,.104,.082,.052,.036], bot:[.018,.055,.085,.102,.095,.072,.046,.034], wide:[.014,.042,.058,.062,.056,.042,.025,.014], dorsal:[[.42,.58,.085,'soft']], adipose:[.8,.03], anal:[.68,.79,.065], tail:['fork',.15,.14,.16], pec:[.115,.035], eye:[.08,.02,.019],
    back:'#4f6b46', side:'#b9c3b0', belly:'#f1efe6', fin:'#8a8f6c', draw:'trout', stripe:'#d8506a' },
  bass:{ top:[.02,.075,.12,.142,.138,.11,.068,.044], bot:[.026,.085,.125,.138,.122,.09,.056,.04], wide:[.022,.06,.078,.082,.07,.05,.03,.016], dorsal:[[.34,.56,.07,'spiny'],[.57,.78,.1,'soft']], anal:[.66,.8,.075], tail:['fork',.17,.165,.18], pec:[.13,.04], eye:[.085,.045,.022], mouth:.13,
    back:'#37502a', side:'#8c9a50', belly:'#efead2', fin:'#5f6b3e', draw:'bass', bar:'rgba(24,38,18,.8)' },
  carp:{ top:[.018,.075,.135,.165,.155,.115,.068,.042], bot:[.02,.065,.11,.13,.122,.092,.056,.038], wide:[.018,.055,.078,.088,.078,.055,.032,.016], dorsal:[[.36,.78,.1,'carp']], anal:[.74,.85,.075], tail:['fork',.18,.185,.34], pec:[.135,.05], eye:[.085,.03,.016], barbels:1,
    back:'#6b5522', side:'#c99a3e', belly:'#f0dca2', fin:'#a9652d', draw:'scales' },
  catfish:{ top:[.02,.06,.09,.108,.098,.076,.05,.034], bot:[.022,.055,.092,.108,.092,.07,.046,.032], wide:[.035,.082,.092,.082,.064,.045,.026,.014], dorsal:[[.3,.4,.13,'sail']], adipose:[.78,.04], anal:[.6,.86,.075], tail:['fork',.18,.165,.42], pec:[.13,.04], eye:[.1,.03,.013], barbels:3,
    back:'#3f4a52', side:'#7f8b8f', belly:'#e9e6da', fin:'#4e585c', draw:'specks', smooth:true },
  pike:{ top:[.008,.026,.056,.075,.08,.078,.062,.032], bot:[.014,.03,.055,.072,.078,.072,.054,.03], wide:[.022,.032,.046,.055,.055,.046,.03,.013], dorsal:[[.76,.91,.085,'soft']], anal:[.78,.91,.075], tail:['fork',.14,.125,.34], pec:[.225,.045], eye:[.14,.014,.014], mouth:.14,
    back:'#3a4f26', side:'#6f8440', belly:'#efe9cb', fin:'#a5692f', draw:'pike' },
  chub:{ top:[.02,.065,.095,.106,.1,.078,.05,.034], bot:[.02,.06,.09,.102,.092,.068,.044,.032], wide:[.018,.05,.06,.062,.054,.04,.024,.013], dorsal:[[.42,.56,.09,'soft']], anal:[.64,.76,.07], tail:['fork',.16,.14,.3], pec:[.12,.035], eye:[.08,.025,.022],
    back:'#4d5238', side:'#a7a688', belly:'#f2ecd8', fin:'#a08a5c', draw:'scales', fine:true },
  brook:{ top:[.016,.06,.1,.118,.112,.088,.056,.038], bot:[.02,.06,.095,.112,.102,.076,.048,.035], wide:[.016,.045,.06,.064,.057,.042,.025,.014], dorsal:[[.42,.58,.09,'soft']], adipose:[.8,.032], anal:[.67,.79,.075], tail:['fork',.15,.145,.08], pec:[.115,.042], eye:[.08,.022,.02],
    back:'#2f4630', side:'#54683f', belly:'#e0702c', fin:'#d8602a', dfin:'#55663a', draw:'char' },
  smallmouth:{ top:[.02,.07,.11,.13,.126,.1,.062,.042], bot:[.024,.075,.112,.125,.112,.084,.053,.039], wide:[.02,.055,.072,.076,.065,.048,.029,.016], dorsal:[[.33,.56,.065,'spiny'],[.56,.77,.1,'soft']], anal:[.66,.8,.075], tail:['fork',.16,.155,.2], pec:[.13,.04], eye:[.085,.04,.022], mouth:.1, eyeC:'#d8502e',
    back:'#4a4220', side:'#9a8440', belly:'#eadfb8', fin:'#6e6234', draw:'bars', bar:'rgba(48,38,14,.5)', bars:10 },
  grayling:{ top:[.014,.05,.085,.104,.102,.082,.052,.034], bot:[.016,.05,.08,.095,.09,.07,.045,.032], wide:[.013,.04,.056,.06,.054,.041,.024,.013], dorsal:[[.28,.6,.13,'wing']], adipose:[.8,.028], anal:[.69,.79,.06], tail:['fork',.16,.14,.36], pec:[.115,.034], eye:[.075,.02,.021],
    back:'#3f4f68', side:'#93a0b4', belly:'#e9ecf0', fin:'#7d8a9c', dfin:'#7a5fa8', draw:'specks', bar:'x' },
  brown:{ top:[.016,.058,.096,.114,.11,.087,.056,.039], bot:[.02,.058,.09,.108,.1,.076,.049,.036], wide:[.016,.045,.061,.065,.059,.044,.026,.015], dorsal:[[.42,.58,.088,'soft']], adipose:[.8,.032], anal:[.67,.79,.07], tail:['fork',.15,.145,.06], pec:[.115,.038], eye:[.08,.022,.019], mouth:.1,
    back:'#5a4520', side:'#b98d3c', belly:'#f0d894', fin:'#9a7334', draw:'brown' },
  walleye:{ top:[.014,.046,.078,.096,.094,.076,.05,.034], bot:[.018,.05,.08,.094,.088,.068,.044,.032], wide:[.018,.044,.058,.062,.055,.041,.025,.014], dorsal:[[.28,.48,.1,'spiny'],[.55,.74,.09,'soft']], anal:[.6,.72,.075], tail:['fork',.16,.145,.3], pec:[.125,.036], eye:[.09,.026,.026], mouth:.11, eyeC:'#a9b58c',
    back:'#4a4a22', side:'#a9943f', belly:'#f4efd8', fin:'#8f7f3e', draw:'bass', bar:'rgba(50,44,16,.4)' },
  salmon:{ top:[.014,.05,.092,.118,.114,.088,.055,.038], bot:[.022,.056,.094,.114,.104,.078,.049,.035], wide:[.016,.045,.064,.07,.063,.046,.027,.015], dorsal:[[.43,.57,.085,'soft']], adipose:[.8,.03], anal:[.67,.8,.075], tail:['fork',.15,.16,.18], pec:[.13,.04], eye:[.09,.018,.014], mouth:.13,
    back:'#39483c', side:'#a8433a', belly:'#d8a89a', fin:'#7c4a3e', draw:'trout', stripe:'#c8322c', few:true },
  ironback:{ top:[.01,.03,.066,.088,.088,.07,.044,.026], bot:[.012,.026,.05,.066,.066,.054,.036,.022], wide:[.02,.046,.07,.08,.074,.056,.034,.015], dorsal:[[.8,.9,.07,'soft']], anal:[.84,.91,.05], tail:['fork',.15,.14,.36,1.25], pec:[.2,.06], eye:[.1,.012,.009], barbels:2, smooth:true, scutes:true,
    back:'#39403f', side:'#77786a', belly:'#dcd8c4', fin:'#4d534f', draw:'specks' },
  crappie:{ top:[.016,.075,.145,.18,.172,.135,.078,.044], bot:[.02,.08,.14,.168,.155,.112,.064,.042], wide:[.014,.045,.06,.064,.055,.04,.024,.013], dorsal:[[.4,.72,.095,'soft']], anal:[.52,.84,.09], tail:['fork',.17,.17,.16], pec:[.13,.04], eye:[.1,.045,.029], mouth:.1,
    back:'#39443c', side:'#b4bda8', belly:'#eef0e4', fin:'#59645a', draw:'patches', bar:'rgba(20,28,24,.6)' },
  cisco:{ top:[.01,.042,.07,.086,.084,.066,.042,.028], bot:[.012,.045,.074,.088,.084,.062,.04,.028], wide:[.012,.036,.048,.052,.046,.034,.021,.012], dorsal:[[.44,.56,.1,'soft']], adipose:[.8,.026], anal:[.68,.79,.06], tail:['fork',.16,.14,.5], pec:[.11,.032], eye:[.07,.014,.023],
    back:'#3e6a78', side:'#d3dfe4', belly:'#ffffff', fin:'#9fb2b8', draw:'plain' },
  koi:{ top:[.02,.07,.118,.138,.13,.1,.062,.04], bot:[.022,.066,.108,.126,.116,.088,.054,.038], wide:[.02,.062,.086,.094,.082,.058,.033,.017], dorsal:[[.36,.74,.1,'carp']], anal:[.73,.84,.08], tail:['fork',.21,.19,.3], pec:[.17,.05], eye:[.085,.03,.016], barbels:1,
    back:'#f3ece0', side:'#fbf6ec', belly:'#ffffff', fin:'#f6ddc4', draw:'koi' },
  striper:{ top:[.014,.052,.09,.11,.107,.084,.053,.036], bot:[.018,.055,.09,.106,.1,.076,.048,.034], wide:[.016,.046,.062,.066,.058,.042,.026,.015], dorsal:[[.3,.5,.105,'spiny'],[.55,.74,.095,'soft']], anal:[.62,.76,.08], tail:['fork',.17,.16,.34], pec:[.13,.036], eye:[.085,.024,.021], mouth:.11,
    back:'#3a4b50', side:'#cdd6d4', belly:'#ffffff', fin:'#75848a', draw:'lines' },
  char:{ top:[.014,.054,.09,.106,.102,.08,.05,.034], bot:[.018,.056,.088,.104,.096,.072,.046,.032], wide:[.016,.044,.06,.064,.057,.042,.025,.014], dorsal:[[.42,.57,.09,'soft']], adipose:[.8,.032], anal:[.67,.79,.08], tail:['fork',.155,.145,.26], pec:[.13,.045], eye:[.08,.02,.019],
    back:'#31504e', side:'#a0603c', belly:'#e23a1c', fin:'#d2492a', dfin:'#465a52', draw:'pale', dot:'rgba(250,196,170,.8)' },
  laker:{ top:[.014,.05,.082,.1,.1,.084,.053,.036], bot:[.02,.054,.088,.108,.102,.078,.049,.034], wide:[.02,.05,.064,.068,.06,.045,.027,.015], dorsal:[[.44,.58,.085,'soft']], adipose:[.8,.032], anal:[.68,.8,.07], tail:['fork',.165,.16,.42], pec:[.125,.04], eye:[.09,.018,.017], mouth:.13,
    back:'#38443a', side:'#5f6c5a', belly:'#dfe0cf', fin:'#77694e', draw:'pale', dot:'rgba(226,226,196,.72)', dots:420 },
  burbot:{ top:[.018,.044,.064,.07,.066,.058,.046,.03], bot:[.022,.05,.074,.082,.07,.056,.042,.028], wide:[.036,.074,.076,.064,.052,.042,.028,.014], dorsal:[[.34,.44,.05,'soft'],[.47,.94,.055,'soft']], anal:[.52,.94,.055], tail:['fork',.11,.085,.02], pec:[.12,.05], eye:[.09,.022,.013], barbels:1, mouth:.1,
    back:'#4a3f22', side:'#8a7440', belly:'#e4d9b4', fin:'#6b5930', draw:'patches', bar:'rgba(40,28,10,.55)', smooth:true },
  foreman:{ top:[.018,.06,.096,.112,.1,.08,.054,.036], bot:[.024,.066,.108,.126,.106,.08,.052,.034], wide:[.05,.105,.108,.094,.072,.05,.029,.015], dorsal:[[.3,.4,.12,'sail']], adipose:[.78,.042], anal:[.58,.86,.08], tail:['fork',.17,.165,.34], pec:[.15,.05], eye:[.11,.026,.009], barbels:3, smooth:true, mouth:.1,
    back:'#2b3236', side:'#56605f', belly:'#c9c6b4', fin:'#3b4446', draw:'old' },
  smelt:{ top:[.01,.036,.056,.068,.066,.052,.033,.024], bot:[.014,.04,.06,.07,.066,.05,.031,.022], wide:[.012,.032,.042,.046,.042,.031,.019,.011], dorsal:[[.46,.57,.085,'soft']], adipose:[.8,.025], anal:[.64,.8,.06], tail:['fork',.15,.15,.42], pec:[.11,.03], eye:[.06,.016,.02], mouth:.09,
    back:'#5f7f78', side:'#d5dfe6', belly:'#ffffff', fin:'#a5b4b8', draw:'plain' },
  goldeye:{ top:[.016,.07,.105,.118,.112,.088,.054,.036], bot:[.024,.085,.135,.15,.138,.1,.058,.036], wide:[.014,.04,.052,.055,.049,.036,.022,.012], dorsal:[[.56,.68,.085,'soft']], anal:[.56,.84,.1], tail:['fork',.17,.17,.4], pec:[.13,.036], eye:[.068,.026,.031], mouth:.07,
    back:'#5c7488', side:'#d8d6c0', belly:'#fbf8ea', fin:'#a59a78', draw:'scales', fine:true },
  sauger:{ top:[.013,.044,.075,.09,.088,.072,.049,.034], bot:[.018,.044,.07,.082,.078,.061,.042,.032], wide:[.014,.042,.056,.06,.054,.04,.025,.014], dorsal:[[.3,.5,.12,'spiny'],[.56,.76,.095,'soft']], anal:[.63,.75,.075], tail:['fork',.155,.145,.28], pec:[.12,.035], eye:[.085,.02,.021], mouth:.13,
    back:'#5b4a2c', side:'#b99d5d', belly:'#f5f0e0', fin:'#8b7238', draw:'patches', bar:'rgba(52,38,18,.55)' },
  whitefish:{ top:[.012,.055,.108,.136,.128,.097,.058,.038], bot:[.018,.05,.082,.1,.096,.073,.046,.033], wide:[.014,.042,.058,.063,.056,.042,.025,.014], dorsal:[[.42,.55,.1,'soft']], adipose:[.8,.036], anal:[.68,.8,.075], tail:['fork',.16,.16,.36], pec:[.12,.036], eye:[.07,.02,.018], mouth:.05,
    back:'#6d7c70', side:'#cfd6d4', belly:'#ffffff', fin:'#8f989a', draw:'scales', fine:true },
  cutthroat:{ top:[.015,.053,.088,.107,.104,.082,.052,.036], bot:[.018,.055,.085,.102,.095,.072,.046,.034], wide:[.014,.042,.058,.062,.056,.042,.025,.014], dorsal:[[.42,.58,.085,'soft']], adipose:[.8,.03], anal:[.68,.79,.065], tail:['fork',.15,.14,.14], pec:[.115,.036], eye:[.085,.02,.017], mouth:.115,
    back:'#6e6a34', side:'#d9a95a', belly:'#f0cf9a', fin:'#c07b42', draw:'trout', stripe:'#d86a4a' },
  dolly:{ top:[.014,.05,.086,.106,.102,.081,.051,.035], bot:[.018,.053,.085,.102,.095,.071,.045,.033], wide:[.014,.042,.058,.062,.057,.042,.025,.014], dorsal:[[.42,.56,.085,'soft']], adipose:[.8,.032], anal:[.68,.79,.07], tail:['fork',.155,.15,.2], pec:[.12,.038], eye:[.082,.018,.016], mouth:.12,
    back:'#40584f', side:'#8fa39a', belly:'#f0b9a6', fin:'#c8705e', draw:'pink' },
  sheefish:{ top:[.012,.045,.078,.1,.1,.08,.051,.036], bot:[.022,.056,.085,.103,.098,.074,.047,.034], wide:[.016,.044,.058,.064,.058,.043,.026,.015], dorsal:[[.42,.54,.1,'soft']], adipose:[.8,.034], anal:[.68,.8,.085], tail:['fork',.175,.18,.36], pec:[.13,.038], eye:[.09,.018,.014], mouth:.13,
    back:'#54707f', side:'#dfe7ea', belly:'#ffffff', fin:'#8299a5', draw:'plain' },
  queen:{ top:[.015,.052,.088,.11,.108,.086,.055,.038], bot:[.02,.056,.09,.11,.104,.079,.05,.036], wide:[.018,.048,.064,.07,.064,.048,.029,.016], dorsal:[[.42,.57,.11,'soft']], adipose:[.8,.045], anal:[.68,.81,.1], tail:['fork',.18,.19,.3], pec:[.14,.055], eye:[.085,.018,.014], mouth:.12, smooth:true,
    back:'#a9c6dd', side:'#eaf3fb', belly:'#ffffff', fin:'#cfe4f5', draw:'frost' },
  whitebass:{ top:[.014,.06,.112,.138,.132,.1,.06,.038], bot:[.018,.06,.104,.124,.116,.086,.053,.036], wide:[.015,.044,.06,.064,.055,.04,.025,.014], dorsal:[[.3,.52,.1,'spiny'],[.55,.74,.095,'soft']], anal:[.62,.77,.09], tail:['fork',.17,.17,.36], pec:[.13,.036], eye:[.09,.032,.025], mouth:.09,
    back:'#4c5f66', side:'#dfe5e2', belly:'#ffffff', fin:'#8b979c', draw:'lines' },
  drum:{ top:[.018,.08,.142,.158,.138,.104,.064,.036], bot:[.022,.06,.09,.104,.1,.078,.048,.032], wide:[.018,.05,.066,.07,.06,.043,.026,.014], dorsal:[[.28,.48,.1,'spiny'],[.48,.86,.085,'soft']], anal:[.64,.73,.08], tail:['fork',.15,.13,.05], pec:[.16,.04], eye:[.09,.035,.022],
    back:'#5c5f6a', side:'#aeb1b6', belly:'#f3f1ea', fin:'#6f7078', draw:'scales', fine:true },
  kokanee:{ top:[.014,.052,.1,.13,.122,.09,.054,.037], bot:[.02,.055,.092,.11,.1,.074,.047,.034], wide:[.015,.043,.06,.064,.057,.042,.025,.014], dorsal:[[.43,.57,.085,'soft']], adipose:[.8,.03], anal:[.67,.8,.08], tail:['fork',.15,.15,.24], pec:[.13,.04], eye:[.085,.02,.018], mouth:.13,
    back:'#a3241b', side:'#d8382a', belly:'#e8796a', fin:'#a8322a', head:'#3f6a3c', draw:'plain' },
  steelhead:{ top:[.013,.046,.082,.102,.1,.079,.05,.035], bot:[.017,.05,.082,.1,.094,.07,.045,.033], wide:[.014,.04,.057,.062,.057,.042,.025,.014], dorsal:[[.43,.57,.085,'soft']], adipose:[.8,.03], anal:[.68,.79,.065], tail:['fork',.16,.155,.16], pec:[.12,.036], eye:[.08,.018,.016], mouth:.11,
    back:'#39566a', side:'#d6dcde', belly:'#ffffff', fin:'#8f9ca2', draw:'trout', stripe:'#e58fa0', few:true },
  bowfin:{ top:[.018,.052,.078,.088,.086,.078,.064,.046], bot:[.022,.056,.08,.09,.086,.072,.056,.042], wide:[.03,.064,.07,.068,.06,.05,.036,.02], dorsal:[[.34,.93,.065,'soft']], anal:[.66,.78,.05], tail:['fork',.15,.12,-.22], pec:[.14,.05], eye:[.08,.024,.014], mouth:.13,
    back:'#3c4524', side:'#7d8142', belly:'#dfe0ae', fin:'#4f6a3a', draw:'patches', bar:'rgba(28,34,12,.42)' },
  muskie:{ top:[.015,.044,.068,.082,.086,.083,.065,.034], bot:[.021,.044,.064,.079,.083,.077,.057,.032], wide:[.03,.043,.053,.058,.058,.049,.032,.014], dorsal:[[.76,.91,.09,'soft']], anal:[.78,.91,.08], tail:['fork',.15,.14,.36], pec:[.225,.048], eye:[.14,.015,.014], mouth:.145,
    back:'#5a5a34', side:'#b9ad72', belly:'#f3eed6', fin:'#a5552f', draw:'tiger' },
  bluecat:{ top:[.02,.062,.102,.128,.11,.082,.053,.036], bot:[.024,.06,.1,.118,.1,.074,.048,.033], wide:[.04,.09,.1,.09,.07,.048,.028,.015], dorsal:[[.3,.4,.12,'sail']], adipose:[.78,.042], anal:[.54,.87,.085], tail:['fork',.18,.17,.46], pec:[.14,.045], eye:[.1,.02,.011], barbels:3, smooth:true,
    back:'#3f566e', side:'#8297ab', belly:'#eef1f2', fin:'#4f667e', draw:'plain' },
  admiral:{ top:[.014,.05,.082,.1,.099,.083,.055,.037], bot:[.022,.056,.086,.102,.097,.076,.05,.035], wide:[.022,.052,.066,.07,.063,.048,.029,.016], dorsal:[[.46,.59,.085,'soft']], adipose:[.8,.038], anal:[.69,.81,.085], tail:['fork',.165,.165,.24], pec:[.14,.048], eye:[.09,.018,.012], mouth:.15, smooth:true,
    back:'#3b2f33', side:'#8d4a35', belly:'#d9b59a', fin:'#b0281f', draw:'old' },
  minnow:{ top:[.016,.05,.078,.09,.085,.068,.045,.03], bot:[.018,.055,.085,.098,.088,.066,.042,.028], wide:[.014,.04,.05,.052,.046,.034,.02,.012], dorsal:[[.42,.55,.09,'soft']], anal:[.62,.74,.07], tail:['fork',.18,.15,.4], pec:[.12,.032], eye:[.085,.016,.026],
    back:'#4f7486', side:'#dfeaf0', belly:'#ffffff', fin:'#b9ccd2', draw:'plain' },
  moonjaw:{ top:[.01,.032,.068,.09,.095,.09,.07,.036], bot:[.02,.04,.068,.088,.094,.085,.062,.034], wide:[.026,.04,.056,.066,.066,.054,.034,.015], dorsal:[[.75,.91,.1,'soft']], anal:[.77,.91,.09], tail:['fork',.16,.165,.38], pec:[.225,.055], eye:[.145,.018,.015], mouth:.155,
    back:'#1d2a3c', side:'#6c8798', belly:'#dfe9ea', fin:'#35506a', draw:'moon' },
};
const curve = (a, t) => { const n = a.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, p0 = a[Math.max(0, i - 1)], p1 = a[i], p2 = a[i + 1], p3 = a[Math.min(n, i + 2)]; return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); };
const X0 = .5, BODY = .83; // nose, and how much of the length is body
const css = c => '#' + c.getHexString();

function palette(L, color) {
  const o = { ...L }; const shift = (k, c, t) => { o[k] = css(new THREE.Color(L[k] || L.fin).lerp(new THREE.Color(c), t)); };
  if (color === 'golden') { shift('back', '#d98310', .86); shift('side', '#ffc12e', .88); shift('belly', '#fff0b0', .8); shift('fin', '#ff9a1f', .85); o.bar = 'rgba(190,80,8,.5)'; o.stripe = '#ff7a2a'; }
  if (color === 'pearl') { shift('back', '#e9dfe2', .9); shift('side', '#fbf3f1', .92); shift('belly', '#ffffff', .9); shift('fin', '#f6c9cb', .9); o.bar = 'rgba(214,150,160,.35)'; o.stripe = '#ffa9b6'; o.eyeC = '#e0455c'; }
  if (color === 'midnight') { shift('back', '#0a0d1c', .9); shift('side', '#1f2a58', .9); shift('belly', '#4d5a96', .88); shift('fin', '#161b3c', .9); o.bar = 'rgba(4,6,18,.7)'; o.stripe = '#7a5cff'; o.eyeC = '#a8c8ff'; }
  if (o.dfin && color !== 'normal') o.dfin = o.fin; if (color !== 'normal') delete o.head;
  return o;
}
// the skin: u runs nose to tail, v runs from the back (0) to the belly (1)
function paint(L, seed, k = 1) {
  const W = 1024, H = 512, mk = () => { const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; c.getContext('2d').scale(k, k); return c; }, a = mk(), b = mk(), x = a.getContext('2d'), y = b.getContext('2d'), r = rng(seed + 11);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, L.back); g.addColorStop(.2, L.back); g.addColorStop(.46, L.side); g.addColorStop(.66, L.side); g.addColorStop(.84, L.belly); g.addColorStop(1, L.belly); x.fillStyle = g; x.fillRect(0, 0, W, H);
  y.fillStyle = '#808080'; y.fillRect(0, 0, W, H);
  const HEAD = ['pike', 'moon', 'tiger'].includes(L.draw) ? 270 : 225;
  // soft mottling
  for (let i = 0; i < 900; i++) { const px = r() * W, py = r() * H, s = 6 + r() * 26; x.fillStyle = r() < .5 ? 'rgba(0,0,0,.028)' : 'rgba(255,255,235,.03)'; x.beginPath(); x.ellipse(px, py, s * 1.5, s, 0, 0, 7); x.fill(); }
  const blob = (px, py, rx, ry, c, rot = 0) => { x.fillStyle = c; x.beginPath(); x.ellipse(px, py, rx, ry, rot, 0, 7); x.fill(); };
  if (L.draw === 'pink') for (let i = 0; i < 90; i++) { const px = HEAD + 10 + r() * (W - HEAD - 50), py = H * (.14 + r() * .52), s = 3.5 + r() * 4; blob(px, py, s * 1.7, s * 1.7, 'rgba(70,90,96,.25)'); blob(px, py, s, s, 'rgba(244,142,140,.95)'); }
  if (L.draw === 'frost') for (let i = 0; i < 260; i++) { const px = HEAD * .4 + r() * (W - HEAD * .5), py = H * r() * .8, s = 2 + r() * 4; blob(px, py, s, s, r() < .5 ? 'rgba(255,255,255,.9)' : 'rgba(128,170,206,.35)'); }
  if (L.head) { const h = x.createLinearGradient(0, 0, HEAD + 40, 0); h.addColorStop(0, L.head); h.addColorStop(.8, L.head); h.addColorStop(1, 'rgba(63,106,60,0)'); x.fillStyle = h; x.fillRect(0, 0, HEAD + 40, H * .8); }
  if (L.draw === 'tiger') for (let i = 0; i < 17; i++) { const px = HEAD - 10 + i * 46 + r() * 10; for (let k = 0; k < 15; k++) if (r() < .93) blob(px + Math.sin(k * .7 + i) * 9 + k * 1.5, H * .04 + k * 24, 8 + r() * 6, 17 + r() * 6, 'rgba(44,38,14,.5)', .15); }
  if (L.draw === 'bars') for (let i = 0; i < L.bars; i++) { const px = HEAD + 40 + i * (W - HEAD - 110) / (L.bars - 1), w = 26 + r() * 14, len = H * (L.taper ? .66 : .74) * (.88 + r() * .2); for (let k = 0; k < 26; k++) { const t = k / 26; x.globalAlpha = .34 * (1 - t * t * .55); blob(px + Math.sin(t * 5 + i) * 7, t * len, w * (L.taper ? 1.1 - t * .85 : 1 - t * .35), len / 17, L.bar); } x.globalAlpha = 1; }
  if (L.draw === 'trout') { const s = x.createLinearGradient(0, H * .37, 0, H * .65); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(.5, L.stripe); s.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = .72; x.fillStyle = s; x.fillRect(70, H * .37, W, H * .28); x.globalAlpha = 1; for (let i = 0; i < (L.few ? 150 : 620); i++) { const px = 90 + r() * (W - 90), py = Math.pow(r(), 1.5) * H * .64, s = (2.4 + r() * 3.6); if (px < HEAD && r() < .6) continue; blob(px, py, s, s * .95, 'rgba(22,24,20,.82)'); } }
  if (L.draw === 'char') { for (let i = 0; i < 260; i++) { const px = HEAD - 20 + r() * (W - HEAD), py = H * (.04 + r() * .58); if (py < H * .24) { x.strokeStyle = 'rgba(190,206,130,.55)'; x.lineWidth = 4; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 12, py + 9, px + 24, py - 3); x.stroke(); } else blob(px, py, 5 + r() * 5, 5 + r() * 4, 'rgba(226,218,140,.72)'); } for (let i = 0; i < 34; i++) { const px = HEAD + r() * (W - HEAD - 30), py = H * (.36 + r() * .26); blob(px, py, 11, 10, 'rgba(96,140,196,.85)'); blob(px, py, 5.5, 5, '#e0303a'); } }
  if (L.draw === 'brown') for (let i = 0; i < 190; i++) { const px = 110 + r() * (W - 120), py = H * (.03 + Math.pow(r(), 1.2) * .62), red = i % 5 === 0 && py > H * .3, s = 6 + r() * 5; blob(px, py, s * 1.7, s * 1.6, 'rgba(246,226,164,.5)'); blob(px, py, s, s * .95, red ? 'rgba(206,44,30,.95)' : 'rgba(34,22,12,.9)'); }
  if (L.scutes) for (const [v, s, n] of [[.03, 30, 13], [.44, 21, 24]]) for (let i = 0; i < n; i++) { const px = HEAD - 20 + i * (W - HEAD) / n, py = H * v; blob(px, py, s, s * .72, 'rgba(226,222,196,.8)'); blob(px - 5, py, s * .6, s * .36, 'rgba(120,118,100,.8)'); y.fillStyle = '#fff'; y.beginPath(); y.ellipse(px, py, s, s * .7, 0, 0, 7); y.fill(); }
  if (L.draw === 'bass') { for (let i = 0; i < 120; i++) { const t = i / 120, px = HEAD - 60 + t * (W - HEAD + 60); blob(px, H * .49 + Math.sin(i * 1.7) * 10, 17 + r() * 15, (19 + r() * 18) * (1 - t * .35), L.bar.replace('.8', '.34')); } for (let i = 0; i < 170; i++) blob(HEAD + r() * (W - HEAD), H * (.1 + r() * .32), 5 + r() * 12, 3 + r() * 6, 'rgba(25,38,18,.28)'); }
  if (L.draw === 'pike' || L.draw === 'moon') { const c = L.draw === 'moon' ? 'rgba(206,232,240,.72)' : 'rgba(226,224,146,.78)'; if (L.draw === 'pike') for (let row = 0; row < 8; row++) for (let i = 0; i < 24; i++) { const px = HEAD + 6 + i * 32 + (row % 2) * 16 + r() * 12, py = H * .13 + row * 36 + r() * 12; blob(px, py, 8 + r() * 9, 4 + r() * 3.4, c, r() * .4 - .2); } else for (let i = 0; i < 21; i++) { const px = HEAD + 10 + i * 37 + r() * 10; for (let k = 0; k < 9; k++) if (r() < .84) blob(px + Math.sin(k + i) * 8 + k * 2, H * .1 + k * 39 + r() * 12, 7 + r() * 5, 18 + r() * 9, 'rgba(12,20,36,.55)', .12); }
    for (let i = 0; i < 60; i++) blob(90 + r() * (HEAD - 90), H * (.1 + r() * .5), 3 + r() * 5, 2 + r() * 3, c.replace(/\.7\d/, '.4')); }
  if (L.draw === 'moon') { for (let i = 0; i < 8; i++) { x.strokeStyle = 'rgba(235,245,250,.5)'; x.lineWidth = 2 + r() * 2; const px = 330 + r() * 520, py = H * (.2 + r() * .5); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 24, py + 10, px + 30 + r() * 46, py + 30 + r() * 20); x.stroke(); } }
  if (L.draw === 'patches') for (let i = 0; i < 260; i++) blob((L.smooth ? 40 : HEAD - 70) + r() * W, H * (.02 + Math.pow(r(), 1.15) * .74), 8 + r() * 22, 6 + r() * 14, L.bar, r() * 2);
  if (L.draw === 'pale') for (let i = 0; i < (L.dots || 210); i++) { const s = 4 + r() * (L.dots ? 6 : 8), px = 110 + r() * (W - 110); blob(px, H * (.02 + r() * .64), s * 1.2, s, px < HEAD ? 'rgba(226,226,196,.25)' : L.dot); }
  if (L.draw === 'lines') for (let k = 0; k < 8; k++) { x.strokeStyle = 'rgba(22,30,36,.82)'; x.lineWidth = 9 - k * .5; for (let px = HEAD - 30; px < W; px += 46) { if (r() < .07) continue; x.beginPath(); x.moveTo(px, H * (.12 + k * .075) + Math.sin(px * .01) * 4); x.lineTo(px + 40, H * (.12 + k * .075) + Math.sin((px + 40) * .01) * 4); x.stroke(); } }
  if (L.draw === 'koi') { for (const [n, c, lo] of [[9, 'rgba(232,84,20,.94)', 34], [6, 'rgba(24,22,26,.9)', 12]]) for (let i = 0; i < n; i++) { const px = 40 + r() * (W - 80), py = r() * H * .5; for (let k = 0; k < 9; k++) blob(px + (r() - .5) * lo * 4, py + (r() - .5) * lo * 2.4, lo * (.7 + r()), lo * (.6 + r() * .8), c, r() * 3); } }
  if (L.draw === 'old') { for (let i = 0; i < 130; i++) blob(r() * W, H * r() * .7, 6 + r() * 26, 4 + r() * 12, r() < .5 ? 'rgba(14,18,20,.3)' : 'rgba(150,160,150,.16)', r() * 3); for (let i = 0; i < 11; i++) { x.strokeStyle = 'rgba(214,214,200,.5)'; x.lineWidth = 2 + r() * 3; const px = 120 + r() * 760, py = H * (.12 + r() * .5); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 26, py + 8, px + 34 + r() * 60, py + 24 + r() * 26); x.stroke(); } }
  if (L.draw === 'specks') for (let i = 0; i < 95; i++) blob(HEAD + r() * (W - HEAD), H * (.15 + r() * .5), 2.5 + r() * 4, 2.5 + r() * 4, 'rgba(18,22,24,.62)');
  // scales
  if (!L.smooth) { const big = L.draw === 'scales' && !L.fine, sw = big ? 44 : L.draw === 'trout' ? 12 : L.draw === 'bars' ? 25 : 17, sh = sw * .82; for (let px = HEAD - 6, i = 0; px < W + sw; px += sw * .72, i++) for (let py = -sh + (i % 2) * sh / 2; py < H * .97; py += sh) { const v = r(); x.strokeStyle = big ? 'rgba(74,44,10,.55)' : 'rgba(20,24,14,.17)'; x.lineWidth = big ? 2.4 : 1.1; x.beginPath(); x.ellipse(px, py, sw * .62, sh * .58, 0, -1.45, 1.45); x.stroke(); if (v < .5) { x.fillStyle = `rgba(255,250,215,${big ? .15 : .1})`; x.beginPath(); x.ellipse(px + sw * .2, py, sw * .3, sh * .34, 0, 0, 7); x.fill(); } y.strokeStyle = 'rgba(0,0,0,.55)'; y.lineWidth = big ? 4 : 1.6; y.beginPath(); y.ellipse(px, py, sw * .62, sh * .58, 0, -1.45, 1.45); y.stroke(); y.fillStyle = 'rgba(255,255,255,.18)'; y.beginPath(); y.ellipse(px + sw * .2, py, sw * .3, sh * .36, 0, 0, 7); y.fill(); } }
  // lateral line, gill cover, mouth
  x.strokeStyle = 'rgba(20,20,16,.32)'; x.lineWidth = 2; x.beginPath(); x.moveTo(HEAD, H * .4); x.bezierCurveTo(HEAD + 150, H * .36, 620, H * .47, W, H * .48); x.stroke();
  const gill = x.createRadialGradient(HEAD - 75, H * .5, 30, HEAD - 75, H * .5, 155); gill.addColorStop(0, 'rgba(255,255,230,.14)'); gill.addColorStop(.72, 'rgba(255,255,230,.05)'); gill.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gill; x.fillRect(0, 0, HEAD + 60, H);
  for (const [k, al, lw] of [[0, .55, 6], [-46, .2, 3]]) { x.strokeStyle = `rgba(14,12,8,${al})`; x.lineWidth = lw; x.beginPath(); x.ellipse(HEAD - 78 + k, H * .5, 78, H * .36, 0, -1.25, 1.35); x.stroke(); y.strokeStyle = 'rgba(0,0,0,.9)'; y.lineWidth = lw * 2; y.beginPath(); y.ellipse(HEAD - 78 + k, H * .5, 78, H * .36, 0, -1.25, 1.35); y.stroke(); }
  if (L.cheek) { x.globalAlpha = .55; x.strokeStyle = L.cheek; x.lineWidth = 6; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(50, H * (.5 + i * .055)); x.bezierCurveTo(100, H * (.48 + i * .06), 140, H * (.55 + i * .05), HEAD - 20, H * (.5 + i * .065)); x.stroke(); } x.globalAlpha = 1; }
  if (L.spot === 'ear') blob(HEAD + 10, H * .42, 21, 28, 'rgba(8,10,16,.93)');
  const mw = (L.mouth || .075) * W / BODY; x.strokeStyle = 'rgba(24,12,8,.85)'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(-6, H * .56); x.quadraticCurveTo(mw * .6, H * .58, mw, H * (L.mouth ? .69 : .64)); x.stroke(); y.strokeStyle = '#000'; y.lineWidth = 12; y.beginPath(); y.moveTo(-6, H * .56); y.quadraticCurveTo(mw * .6, H * .58, mw, H * (L.mouth ? .69 : .64)); y.stroke();
  blob(34, H * .4, 5, 7, 'rgba(10,8,6,.7)');
  const t = new THREE.CanvasTexture(a); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const u = new THREE.CanvasTexture(b); u.anisotropy = 4; return [t, u];
}
const finTex = (() => { const made = {}; return (c) => made[c] ||= (() => { const k = document.createElement('canvas'); k.width = 256; k.height = 128; const x = k.getContext('2d'), base = new THREE.Color(c); const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, css(base.clone().multiplyScalar(.8))); g.addColorStop(1, css(base.clone().lerp(new THREE.Color('#fff'), .25))); x.fillStyle = g; x.fillRect(0, 0, 256, 128); const r = rng(5); for (let i = 0; i < 34; i++) { const px = i * 7.6 + r() * 2; x.strokeStyle = 'rgba(20,14,6,.42)'; x.lineWidth = 1.7; x.beginPath(); x.moveTo(px, 128); x.lineTo(px, 0); x.stroke(); x.strokeStyle = 'rgba(255,245,210,.25)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px + 2.4, 128); x.lineTo(px + 2.4, 0); x.stroke(); } const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; })(); })();
// a fin as a sheet between a root line and an outer edge
function sheet(root, edge, n = 20, m = 5, puff = 0) { const pos = [], uv = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = root(i / n), b = edge(i / n), t = j / m; pos.push(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + Math.sin(i * 2.1) * puff * t); uv.push(i / n, t); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = i * (m + 1) + j; idx.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }

export function buildFish(data, small = false) { // small: lighter skin and few parts, for a lake full of them
  const L = palette(LOOK[data.sp], data.color), G = new THREE.Group(), U = { ft:{ value:0 }, bend:{ value:.5 }, curl:{ value:0 } };
  const wiggle = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'uniform float ft, bend, curl;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float bk = .5 - (modelPart * vec4(position, 1.)).x; transformed.z += (sin(bk*6.2 - ft*8.) * bk*bk*.34 * bend + curl*(bk - .5)*(bk - .5)) * 1.; }`).replace('void main() {', 'uniform mat4 modelPart; void main() {'); s.uniforms.modelPart = m.userData.part || (m.userData.part = { value:new THREE.Matrix4() }); }; return m; };
  const at = u => X0 - u * BODY, top = u => curve(L.top, u), bot = u => curve(L.bot, u), wide = u => curve(L.wide, u);
  // body
  const N = 56, M = 28, pos = [], uv = [], idx = []; const fat = 1 + .1 * (data.size - .3);
  for (let i = 0; i <= N; i++) { const u = Math.pow(i / N, 1.25), cap = Math.sqrt(smooth(0, .03, u) * .9 + .1) * (i === 0 ? .02 : 1); for (let j = 0; j <= M; j++) { const a = j / M * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), h = (c > 0 ? top(u) : bot(u) * fat) * cap; pos.push(at(u), c * h, Math.sign(s) * Math.pow(Math.abs(s), .86) * wide(u) * cap * 1.15); uv.push(u, 1 - Math.abs(j / M * 2 - 1)); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const k = i * (M + 1) + j; idx.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.map((v, i) => i % 2 ? 1 - v : v), 2)); g.setIndex(idx); g.computeVertexNormals();
  { const n = g.attributes.normal; for (let i = 0; i <= N; i++) { const a = i * (M + 1), b = a + M; const v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
  const [map, bump] = paint(L, data.seed % 1000, small ? .375 : 1), shiny = data.color !== 'normal';
  const skin = wiggle(new THREE.MeshPhysicalMaterial({ map, bumpMap:bump, bumpScale:1.6, roughness:shiny ? .28 : .36, metalness:shiny ? .35 : .12, clearcoat:.9, clearcoatRoughness:.18, iridescence:data.sp === 'moonjaw' || shiny ? .6 : .28, iridescenceIOR:1.35, side:THREE.DoubleSide, envMapIntensity:1.1 }));
  const body = new THREE.Mesh(g, skin); G.add(body);
  const finM = c => wiggle(new THREE.MeshPhysicalMaterial({ map:finTex(c), side:THREE.DoubleSide, roughness:.45, clearcoat:.5, transparent:true, opacity:.94 }));
  const fm = finM(L.fin), dm = L.dfin ? finM(L.dfin) : fm;
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); G.add(o); return o; };
  for (const [a, b, h, kind] of L.dorsal) add(sheet(t => { const u = lerp(a, b, t); return [at(u), top(u) * .93, 0]; }, t => { const u = lerp(a, b, t), lift = kind === 'spiny' ? Math.pow(Math.sin(Math.PI * clamp(t * .86 + .1)), .7) * (1 - .2 * Math.abs(Math.sin(t * 28))) : kind === 'carp' ? lerp(1, .5, smooth(0, .3, t)) * smooth(0, .03, t) * (1 - .6 * smooth(.9, 1, t)) : kind === 'sail' ? lerp(1, .35, t) : kind === 'wing' ? smooth(0, .12, t) * (.62 + .5 * smooth(.2, .85, t)) * (1 - .5 * smooth(.92, 1, t)) : Math.pow(Math.sin(Math.PI * clamp(t * .78 + .16)), .6); return [at(u) - h * (kind === 'sail' ? .55 : .42) * (kind === 'sail' ? 1 - t * .3 : 1), top(u) * .93 + h * lift, 0]; }, 40, 5, .004), dm);
  if (L.adipose) { const [u, h] = L.adipose; add(sheet(t => [at(u + t * .05), top(u + t * .05) * .9, 0], t => [at(u + t * .05) - h * .9, top(u) * .9 + h * Math.sin(Math.PI * (t * .7 + .2)), 0], 8, 3), dm); }
  { const [a, b, h] = L.anal; add(sheet(t => { const u = lerp(a, b, t); return [at(u), -bot(u) * .93, 0]; }, t => { const u = lerp(a, b, t); return [at(u) - h * .5, -bot(u) * .93 - h * Math.pow(Math.sin(Math.PI * clamp(t * .74 + .2)), .6), 0]; }, 18, 4, .004), fm); }
  { const [, len, h, fork, up = 1] = L.tail, r0 = top(1), r1 = bot(1); add(sheet(t => [at(1) + .012, lerp(r0, -r1, t), 0], t => { const k = Math.abs(t * 2 - 1); return [at(1) - len * (t < .5 ? lerp(1, up, 1 - t * 2) : 1) * (1 - fork * 1.5 * (1 - Math.pow(k, 1.3))) * (1 - .1 * Math.pow(k, 6)), lerp(h * (up > 1 ? 1.35 : 1), -h, t) * (.72 + .28 * k) * .92, 0]; }, 32, 7, .005), fm); }
  for (const s of [-1, 1]) {
    const [u, w] = L.pec, uu = u + .1, px = at(uu), py = -bot(uu) * .38, pz = wide(uu) * 1.03; // chest fins
    add(sheet(t => [px - t * .012, py - t * w * .6, s * pz], t => [px - .06 - w * 1.5 * Math.sin(Math.PI * (t * .8 + .15)), py - .01 - w * 1.9 * t, s * (pz + .05 + .03 * Math.sin(Math.PI * t))], 14, 4), fm);
    const v = L.draw === 'trout' || L.draw === 'pike' || L.draw === 'moon' || L.draw === 'scales' || L.smooth ? .5 : .33; // belly fins
    add(sheet(t => [at(v) - t * .025, -bot(v) * .93, s * wide(v) * .35], t => [at(v) - .045 - .045 * t, -bot(v) * .93 - .06 * (1 - t * .55), s * (wide(v) * .35 + .035)], 10, 3), fm);
    // eye
    const [eu, ey, er] = L.eye, c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 10, 64, 64, 62); gr.addColorStop(0, L.eyeC || '#f3c548'); gr.addColorStop(.62, L.eyeC || (L.draw === 'moon' ? '#d8f2ff' : '#b9852c')); gr.addColorStop(.9, '#231a10'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); x.fillStyle = '#050505'; x.beginPath(); x.ellipse(64, 64, 25, 28, 0, 0, 7); x.fill();
    const et = new THREE.CanvasTexture(c); et.colorSpace = THREE.SRGBColorSpace; const eg = new THREE.SphereGeometry(er, 20, 14), p = eg.attributes.position, q = eg.attributes.uv; for (let i = 0; i < p.count; i++) q.setXY(i, .5 + p.getX(i) / er * .5, .5 + p.getY(i) / er * .5); eg.scale(1, 1, .55);
    // sit on the side of the head at this height
    const hh = top(eu), sn = Math.sqrt(Math.max(.05, 1 - (ey / hh) ** 2)), ez = Math.pow(sn, .86) * wide(eu) * 1.15;
    eg.translate(at(eu), ey, s * (ez - er * .12)); add(eg, wiggle(new THREE.MeshPhysicalMaterial({ map:et, roughness:.08, clearcoat:1, clearcoatRoughness:.03, emissive:L.draw === 'moon' ? '#9fd8ff' : '#000', emissiveIntensity:.5, emissiveMap:et })));
    for (let i = 0; i < (L.barbels || 0); i++) { const len = L.barbels > 1 ? [.2, .11, .09, .08][i] : .045, bx = at(.02 + i * .012), by = i === 0 ? 0 : -bot(.04) * (.6 + i * .12), bz = s * wide(.03) * (i === 0 ? 1 : .8 - i * .2); const cv = new THREE.CatmullRomCurve3([new THREE.Vector3(bx, by, bz), new THREE.Vector3(bx - len * .25, by - len * .3, bz + s * len * .35), new THREE.Vector3(bx - len * .75, by - len * .62, bz + s * len * .5), new THREE.Vector3(bx - len, by - len * .6, bz + s * len * .42)]); const tg = new THREE.TubeGeometry(cv, 14, .0032, 5); add(tg, wiggle(new THREE.MeshStandardMaterial({ color:L.back, roughness:.4 }))); }
  }
  if (small) { const by = new Map(); for (const o of [...G.children]) { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); } for (const [m, list] of by) if (list.length > 1) { const g = merge(list.map(o => o.geometry)); for (const o of list) { G.remove(o); o.geometry.dispose(); } G.add(new THREE.Mesh(g, m)); } }
  G.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  G.userData = { U, dispose() { G.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map && o.material !== fm && o.material !== dm) o.material.map.dispose(); o.material.bumpMap?.dispose(); o.material.dispose(); } }); } };
  return G;
}

// Half the width of each kind's shadow from nose to tail, with the notch of the tail in the second channel. One row a kind, for the water.
export const SHAPE_W = 128;
export function shadowShapes(ids) {
  const d = new Uint8Array(SHAPE_W * ids.length * 4), bump = (t, a, b) => t > a && t < b ? Math.sin((t - a) / (b - a) * Math.PI) : 0;
  ids.forEach((id, row) => { const k = LOOK[id], tl = k.tail[1], th = k.tail[2], cut = k.tail[3], end = 1 - tl * .9;
    for (let i = 0; i < SHAPE_W; i++) { const t = (i / (SHAPE_W - 1) - .03) / .94, u = clamp(t / end); // t runs from nose to tail tip
      let w = t < end ? Math.max((curve(k.top, u) + curve(k.bot, u)) * .5, curve(k.wide, u) * (k.barbels === 3 ? 1.35 : 1)) * 1.06 : 0, hole = 0;
      for (const f of [...k.dorsal, k.anal]) w += bump(u, f[0], f[1]) * f[2] * .22; // fins show a little
      w += bump(u, .2, .5) * k.pec[0] * .16; w *= Math.sqrt(clamp(t / .07)); // a round nose
      if (t >= end - .03) { const q = clamp((t - end + .03) / (tl * .9 + .03)); w = Math.max(w, (curve(k.top, 1) + curve(k.bot, 1)) * .5 + (th - .035) * Math.pow(q, .8)); hole = Math.max(0, (q - (1 - cut * 1.6)) / (cut * 1.6)) * th * .8; }
      const o = (row * SHAPE_W + i) * 4; d[o] = clamp(w / .4) * 255; d[o + 1] = clamp(hole / .4) * 255; d[o + 3] = 255; } });
  return d;
}
