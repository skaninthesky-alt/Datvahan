const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = innerWidth, H = innerHeight;
canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio; ctx.scale(devicePixelRatio, devicePixelRatio);
addEventListener('resize', () => { W = innerWidth; H = innerHeight; canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio; ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0); });

const $ = id => document.getElementById(id);
const menu = $('menu'), hud = $('hud'), help = $('help');
const params = new URLSearchParams(location.search);
$('roomInput').value = params.get('room') || '';
$('serverInput').value = params.get('server') || localStorage.getItem('abyssServer') || (location.hostname === 'localhost' ? 'ws://localhost:8080' : '');
$('randomRoom').onclick = () => $('roomInput').value = Math.random().toString(36).slice(2, 8);

let ws, meId = null, state = { players:{}, orbs:[], beasts:[], world:{w:4200,h:4200}, tick:0 };
let mouse = { x: W/2, y: H/2 }, keys = {}, alive = false, room = 'reef';
let pulses = [];

canvas.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') send({type:'dash'}); if (e.code === 'KeyE') { send({type:'pulse'}); pulses.push({t:0}); } });
addEventListener('keyup', e => keys[e.code] = false);
canvas.addEventListener('mousedown', () => keys.Mouse = true);
canvas.addEventListener('mouseup', () => keys.Mouse = false);

$('playBtn').onclick = () => startGame();
$('copyLink').onclick = async () => {
  const url = new URL(location.href); url.searchParams.set('room', room); url.searchParams.set('server', $('serverInput').value.trim());
  await navigator.clipboard.writeText(url.toString()); $('copyLink').textContent = 'Đã copy!'; setTimeout(()=> $('copyLink').textContent='Copy link mời bạn', 1200);
};

function startGame(){
  const name = ($('nameInput').value || 'Diver').trim().slice(0,16);
  room = ($('roomInput').value || Math.random().toString(36).slice(2,8)).trim().slice(0,18);
  const server = $('serverInput').value.trim();
  if(!server) return alert('Nhập Server URL trước. Local dùng ws://localhost:8080');
  localStorage.setItem('abyssServer', server);
  ws = new WebSocket(server);
  ws.onopen = () => send({type:'join', name, room});
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if(msg.type === 'welcome'){ meId = msg.id; alive = true; menu.classList.add('hidden'); hud.classList.remove('hidden'); help.classList.remove('hidden'); $('roomLabel').textContent = `Room: ${room}`; }
    if(msg.type === 'state') state = msg.state;
    if(msg.type === 'dead') alive = false;
  };
  ws.onclose = () => alert('Mất kết nối server. Kiểm tra Render server URL.');
}
function send(obj){ if(ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }

setInterval(() => {
  if(!meId || !state.players[meId]) return;
  const angle = Math.atan2(mouse.y - H/2, mouse.x - W/2);
  const thrust = keys.KeyW || keys.Mouse || keys.ArrowUp;
  send({type:'input', angle, thrust});
}, 33);

function drawFish(p, isMe){
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle || 0);
  const r = p.r;
  const grad = ctx.createRadialGradient(0,0,0,0,0,r*2.2); grad.addColorStop(0, p.color); grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(0,0,r*2.2,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = p.color; ctx.beginPath(); ctx.ellipse(0,0,r*1.45,r*.78,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.moveTo(-r*1.15,0); ctx.lineTo(-r*2.1,-r*.72); ctx.lineTo(-r*1.85,0); ctx.lineTo(-r*2.1,r*.72); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(r*.72,-r*.22,Math.max(2,r*.13),0,Math.PI*2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = isMe ? '#fef08a' : '#bae6fd'; ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(p.name, p.x, p.y - p.r - 14);
}
function draw(){
  requestAnimationFrame(draw);
  const me = state.players[meId];
  ctx.clearRect(0,0,W,H);
  if(!me){ drawMenuBackdrop(); return; }
  const camX = me.x - W/2, camY = me.y - H/2;
  ctx.save(); ctx.translate(-camX, -camY);
  drawWorld();
  for(const o of state.orbs){ ctx.fillStyle = o.c; ctx.shadowColor = o.c; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(o.x,o.y,o.r,0,Math.PI*2); ctx.fill(); }
  ctx.shadowBlur = 0;
  for(const b of state.beasts) drawBeast(b);
  Object.values(state.players).forEach(p => drawFish(p, p.id === meId));
  pulses = pulses.filter(p => p.t < 35); for(const p of pulses){ p.t += 1; ctx.strokeStyle = `rgba(103,232,249,${1-p.t/35})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(me.x,me.y,p.t*18,0,Math.PI*2); ctx.stroke(); }
  ctx.restore();
  drawDarkness(); drawHud(me);
}
function drawWorld(){
  const {w,h}=state.world; ctx.strokeStyle='rgba(125,211,252,.05)'; ctx.lineWidth=1;
  for(let x=0;x<w;x+=160){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke(); }
  for(let y=0;y<h;y+=160){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
  ctx.strokeStyle='rgba(34,211,238,.35)'; ctx.lineWidth=8; ctx.strokeRect(0,0,w,h);
}
function drawBeast(b){
  ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(b.a); ctx.fillStyle='rgba(15,23,42,.95)'; ctx.strokeStyle='#fb7185'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.ellipse(0,0,b.r*1.7,b.r,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#fb7185'; ctx.beginPath(); ctx.arc(b.r*.8,-b.r*.2,3,0,Math.PI*2); ctx.arc(b.r*.8,b.r*.2,3,0,Math.PI*2); ctx.fill(); ctx.restore();
}
function drawDarkness(){
  const me = state.players[meId]; const radius = Math.min(330 + me.score * .35, 620);
  ctx.save(); ctx.fillStyle='rgba(0,0,0,.72)'; ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='destination-out';
  let g=ctx.createRadialGradient(W/2,H/2,30,W/2,H/2,radius); g.addColorStop(0,'rgba(0,0,0,1)'); g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(W/2,H/2,radius,0,Math.PI*2); ctx.fill(); ctx.restore();
}
function drawHud(me){
  $('stats').innerHTML = `Mass: <b>${Math.floor(me.score)}</b> · Size: <b>${Math.floor(me.r)}</b>`;
  const top = Object.values(state.players).sort((a,b)=>b.score-a.score).slice(0,6);
  $('leaderboard').innerHTML = '<b>Leaderboard</b>' + top.map((p,i)=>`<div><span>${i+1}. ${p.name}</span><b>${Math.floor(p.score)}</b></div>`).join('');
}
function drawMenuBackdrop(){
  ctx.fillStyle='rgba(6,182,212,.08)'; for(let i=0;i<70;i++){ const x=(i*97+Date.now()/40)%W; const y=(i*53)%H; ctx.beginPath(); ctx.arc(x,y,1+(i%3),0,Math.PI*2); ctx.fill(); }
}
draw();
