const express=require('express'),http=require('http'),{Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv);
app.use(express.static(__dirname+'/public'));
const MAX=4,rooms={};
const code=()=>{let c;do{c=String(Math.floor(1000+Math.random()*9000))}while(rooms[c]);return c};
const info=r=>({code:r.code,started:r.started,players:r.players.map(p=>({id:p.id,name:p.name,host:p.id===r.host}))});
const push=r=>io.to(r.code).emit('room',info(r));
io.on('connection',s=>{
  let r=null;
  const join=(rm,name)=>{r=rm;s.join(rm.code);rm.players.push({id:s.id,name:(name||'플레이어').slice(0,12)});push(rm)};
  s.on('create',(name,cb)=>{const c=code();rooms[c]={code:c,host:s.id,players:[],started:false,seed:0};join(rooms[c],name);cb&&cb({ok:true,code:c})});
  s.on('join',(c,name,cb)=>{const rm=rooms[String(c).trim()];
    if(!rm)return cb&&cb({ok:false,err:'방이 없습니다'});
    if(rm.started)return cb&&cb({ok:false,err:'이미 시작됨'});
    if(rm.players.length>=MAX)return cb&&cb({ok:false,err:'방이 가득 찼습니다'});
    join(rm,name);cb&&cb({ok:true,code:rm.code})});
  s.on('start',()=>{if(!r||r.host!==s.id||r.started||r.players.length<MAX)return;
    r.started=true;r.seed=Math.floor(Math.random()*2**31);
    io.to(r.code).emit('start',{seed:r.seed,players:r.players.map(p=>({id:p.id,name:p.name}))});push(r)});
  s.on('disconnect',()=>{if(!r)return;r.players=r.players.filter(p=>p.id!==s.id);
    if(!r.players.length){delete rooms[r.code];return}
    if(r.host===s.id)r.host=r.players[0].id;
    io.to(r.code).emit('left',{id:s.id});push(r)});
});
srv.listen(process.env.PORT||3000,()=>console.log('listening'));
