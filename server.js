const express=require('express'),http=require('http'),{Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv,{maxHttpBufferSize:2e6});
app.use(express.static(__dirname+'/public'));
const MAX=4,rooms={};
const code=()=>{let c;do{c=String(Math.floor(1000+Math.random()*9000))}while(rooms[c]);return c};
const info=r=>({code:r.code,started:r.started,players:r.players.map(p=>({id:p.id,name:p.name,host:p.id===r.host}))});
const push=r=>io.to(r.code).emit('room',info(r));
function grant(r){
  if(r.holder||!r.lockQ.length)return;
  r.holder=r.lockQ.shift();io.to(r.holder).emit('granted');
  clearTimeout(r.lt);const h=r.holder;
  r.lt=setTimeout(()=>{if(r.holder===h){r.holder=null;grant(r)}},2000);
}
function check(r){
  if(!r.started)return;
  const req=r.players.filter(p=>!r.out.has(p.id));
  if(req.length<1)return;
  const n=req.filter(p=>r.ready[p.id]).length;
  if(n<req.length){io.to(r.code).emit('wait',{n,total:req.length,ready:req.filter(p=>r.ready[p.id]).map(p=>p.name),waiting:req.filter(p=>!r.ready[p.id]).map(p=>p.name)});return}
  const snaps={};req.forEach(p=>snaps[p.id]=r.ready[p.id]);
  r.ready={};
  io.to(r.code).emit('round',{snaps,seed:Math.floor(Math.random()*231)});
}
io.on('connection',s=>{
  let r=null;
  const join=(rm,name)=>{r=rm;s.join(rm.code);rm.players.push({id:s.id,name:(name||'').trim().slice(0,12)||('플레이어'+(rm.players.length+1))});push(rm)};
  s.on('create',(name,cb)=>{const c=code();rooms[c]={code:c,host:s.id,players:[],started:false,ready:{},out:new Set(),lockQ:[],holder:null};join(rooms[c],name);cb&&cb({ok:true,code:c})});
  s.on('join',(c,name,cb)=>{const rm=rooms[String(c).trim()];
    if(!rm)return cb&&cb({ok:false,err:'방이 없습니다'});
    if(rm.started)return cb&&cb({ok:false,err:'이미 시작됨'});
    if(rm.players.length>=MAX)return cb&&cb({ok:false,err:'방이 가득 찼습니다'});
    join(rm,name);cb&&cb({ok:true,code:rm.code})});
  s.on('chat',t=>{if(!r||r.started)return;const me=r.players.find(p=>p.id===s.id);if(!me)return;
    const text=String(t||'').trim().slice(0,200);if(text)io.to(r.code).emit('chat',{name:me.name,text})});
  s.on('start',()=>{if(!r||r.host!==s.id||r.started||r.players.length<1)return;
    r.started=true;r.ready={};r.out=new Set();
    const pl=r.players.map(p=>({id:p.id,name:p.name}));
    for(let k=0;pl.length<MAX;k++)pl.push({id:'ai'+k,name:'AI'+(k+1),ai:true});
    io.to(r.code).emit('start',{players:pl,seed:Math.floor(Math.random()*231)});push(r)});
  s.on('ready',snap=>{if(!r||!r.started||r.out.has(s.id))return;r.ready[s.id]=snap;check(r)});
  s.on('unready',cb=>{if(!r||!r.started||!r.ready[s.id]){cb&&cb({ok:false});return}delete r.ready[s.id];cb&&cb({ok:true});check(r)});
  s.on('lock',()=>{if(!r||!r.started)return;r.lockQ.push(s.id);grant(r)});
  s.on('unlock',()=>{if(!r||r.holder!==s.id)return;clearTimeout(r.lt);r.holder=null;grant(r)});
  s.on('pool',d=>{if(r&&r.started)s.to(r.code).emit('pool',d)});
  s.on('out',()=>{if(!r||!r.started)return;r.out.add(s.id);delete r.ready[s.id];check(r)});
  s.on('disconnect',()=>{if(!r)return;
    r.lockQ=r.lockQ.filter(i=>i!==s.id);if(r.holder===s.id){clearTimeout(r.lt);r.holder=null;grant(r)}
    if(r.started){r.out.add(s.id);delete r.ready[s.id];io.to(r.code).emit('left',{id:s.id});check(r)}
    else{r.players=r.players.filter(p=>p.id!==s.id);if(r.host===s.id&&r.players.length)r.host=r.players[0].id;push(r)}
    if(!r.players.some(p=>io.sockets.sockets.has(p.id)))delete rooms[r.code]});
});
srv.listen(process.env.PORT||3000,()=>console.log('listening'));
